const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const QRCode = require('qrcode');
const db = require('./db');
const realtime = require('./realtime');
const printer = require('./printer');
const security = require('./security');
const notifier = require('./notifier');
const v2Catalog = require('./v2Catalog');
const dispatchEngine = require('./dispatchEngine');
const mailer = require('./mailer');

const app = express();
const DEFAULT_PORT = Number(process.env.PORT) || 3300;
const UPLOADS_DIR = path.join(__dirname, '..', 'public', 'uploads');
try { if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true }); } catch {}

app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));
app.use(security.securityHeadersAndShield);

// Health check (Render + UptimeRobot ping pour garder le site éveillé 24h/24 gratuitement)
app.get('/health', (req, res) => {
  res.json({ ok: true, db: db.getDbMode(), time: new Date().toISOString() });
});

// Images uploadées servies depuis la base de données (persistantes même sur Render Free !)
app.get('/uploads/:filename', async (req, res, next) => {
  const fname = path.basename(String(req.params.filename || ''));
  if (!/^[a-zA-Z0-9._-]+$/.test(fname)) return res.status(400).end();
  try {
    const asset = await db.getMediaAsset(fname);
    if (asset) {
      const buf = Buffer.from(asset.data_b64, 'base64');
      res.setHeader('Content-Type', asset.mime_type);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(buf);
    }
  } catch {}
  next();
});

app.use(express.static(path.join(__dirname, '..', 'public'), {
  maxAge: '1h',
  setHeaders: (res, filePath) => {
    if (/\.(html|js|css)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }
}));

// --- SÉCURITÉ & HELPERS ---
function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function getBaseUrl(req) {
  if (process.env.BASE_URL) return process.env.BASE_URL.replace(/\/+$/, '');
  if (process.env.RENDER_EXTERNAL_URL) return process.env.RENDER_EXTERNAL_URL.replace(/\/+$/, '');
  if (req && req.headers && req.headers.host) {
    const host = String(req.headers.host);
    if (/^[a-zA-Z0-9.-]+(:\d+)?$/.test(host)) {
      const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
      return `${proto}://${host}`;
    }
  }
  const stored = (await db.getStore()).baseUrl;
  return stored || `http://localhost:${DEFAULT_PORT}`;
}

function getAuthToken(req) {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) return h.slice(7).trim();
  return String(req.query.token || '').trim();
}

async function requireAuth(req, res, next) {
  try {
    const user = await db.getUserByToken(getAuthToken(req));
    if (!user) return res.status(401).json({ error: 'Veuillez vous connecter.' });
    if (user.permissions?.isBlocked) return res.status(403).json({ error: 'Votre compte a été suspendu par l’administrateur.' });
    req.user = user;
    next();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

function requireRole(...roles) {
  return async (req, res, next) => {
    try {
      const user = await db.getUserByToken(getAuthToken(req));
      if (!user) return res.status(401).json({ error: 'Connexion requise.' });
      if (user.permissions?.isBlocked) return res.status(403).json({ error: 'Compte suspendu.' });
      const hasAdminAccess = roles.includes('admin') && (user.role === 'admin' || user.permissions?.canManageOrders || user.permissions?.canManageMenu || user.permissions?.canManageStore || user.permissions?.canManageUsers);
      const hasDriverAccess = roles.includes('driver') && (user.role === 'driver' || user.permissions?.canDeliver);
      if (!roles.includes(user.role) && !hasAdminAccess && !hasDriverAccess) {
        return res.status(403).json({ error: 'Permission insuffisante.' });
      }
      req.user = user;
      next();
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  };
}

function requirePerm(permKey) {
  return async (req, res, next) => {
    try {
      const user = await db.getUserByToken(getAuthToken(req));
      if (!user) return res.status(401).json({ error: 'Connexion requise.' });
      if (user.permissions?.isBlocked) return res.status(403).json({ error: 'Compte suspendu.' });
      if (user.id === 'sys-admin' || user.permissions?.[permKey]) {
        req.user = user;
        return next();
      }
      return res.status(403).json({ error: 'Vous n’avez pas la permission pour cette action.' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  };
}

async function geocodeAddress(address) {
  if (!address || String(address).trim().length < 4) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`;
    const r = await fetch(url, {
      headers: { 'User-Agent': 'WS-Originals-Delivery/2.2' },
      signal: AbortSignal.timeout(3500)
    });
    const data = await r.json();
    if (Array.isArray(data) && data[0]) return { lat: Number(data[0].lat), lng: Number(data[0].lon) };
  } catch {}
  return null;
}

async function reverseGeocode(lat, lng) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;
    const r = await fetch(url, {
      headers: { 'User-Agent': 'WS-Originals-Delivery/2.2' },
      signal: AbortSignal.timeout(3500)
    });
    const data = await r.json();
    if (data && data.address) {
      const a = data.address;
      const road = [a.house_number, a.road || a.pedestrian || a.suburb].filter(Boolean).join(' ');
      const city = [a.postcode, a.city || a.town || a.village].filter(Boolean).join(' ');
      return [road, city].filter(Boolean).join(', ') || data.display_name;
    }
  } catch {}
  return null;
}

function buildPaymentQrMeta(order, baseUrl) {
  const ch = String(order.paymentChannel || (order.paymentStatus === 'CASH_ON_DELIVERY' ? 'cash' : 'online')).toLowerCase();
  const isCash = ch === 'cash';
  const isRib = ch === 'rib';
  const pmCode = isCash ? 'CASH' : (isRib ? 'RIB' : 'ONLINE');
  const amtCents = isCash ? Math.round(Number(order.total || 0) * 100) : 0;
  const seal = order.cashQrSeal || db.computeOrderQrSeal({
    orderNumber: order.orderNumber,
    paymentChannel: ch,
    total: order.total,
    ticketQrToken: order.ticketQrToken
  });
  const driverScanUrl = `${baseUrl}/?ticket=${order.ticketQrToken}&pm=${pmCode}&amt=${amtCents}&seal=${seal}`;
  const clientCloseUrl = isCash
    ? `${baseUrl}/?complete=${order.clientQrToken}&pm=CASH&amt=${amtCents}&pin=${order.cashConfirmCode || ''}&seal=${seal}`
    : `${baseUrl}/?complete=${order.clientQrToken}&pm=${pmCode}&amt=0&seal=${seal}`;
  const qrColors = isCash
    ? { dark: '#92400e', light: '#fffbeb' }
    : (isRib ? { dark: '#1d4ed8', light: '#eff6ff' } : { dark: '#14532d', light: '#f0fdf4' });
  const qrPaymentLabel = isCash
    ? `QR ESPÈCES CERTIFIÉ • À ENCAISSER : ${Number(order.total || 0).toFixed(2).replace('.', ',')} €`
    : (isRib ? 'QR VIREMENT RIB • 0,00 € À ENCAISSER' : 'QR PAYÉ EN LIGNE • 0,00 € À ENCAISSER');
  return { pmCode, amtCents, seal, driverScanUrl, clientCloseUrl, qrColors, qrPaymentLabel, qrTheme: ch };
}

async function enrichOrderWithQr(order, baseUrl) {
  if (!order) return null;
  const meta = buildPaymentQrMeta(order, baseUrl);
  const [ticketQrDataUrl, clientQrDataUrl] = await Promise.all([
    QRCode.toDataURL(meta.driverScanUrl, { width: 250, margin: 1, color: meta.qrColors }),
    QRCode.toDataURL(meta.clientCloseUrl, { width: 250, margin: 1, color: meta.qrColors })
  ]);
  return {
    ...order,
    driverScanUrl: meta.driverScanUrl,
    clientCloseUrl: meta.clientCloseUrl,
    ticketQrDataUrl,
    clientQrDataUrl,
    qrPaymentMode: meta.pmCode,
    qrPaymentLabel: meta.qrPaymentLabel,
    qrTheme: meta.qrTheme
  };
}

async function dispatchOrderToKitchen(order, baseUrl) {
  const store = await db.getStore();
  const qrMeta = buildPaymentQrMeta(order, baseUrl);
  let printResult = { printed: false };
  // N'imprime JAMAIS avant acceptation manuelle (status === 'PREPARING')
  if (order.status === 'PREPARING' && store.printer?.autoPrint) {
    printResult = await printer.printKitchenTicket(order, qrMeta.driverScanUrl);
  }
  const fresh = await db.getOrderById(order.id);
  const enriched = await enrichOrderWithQr(fresh, baseUrl);
  const summary = notifier.buildOrderSummary(fresh);
  const isWaitingAccept = fresh.status === 'AWAITING_ACCEPTANCE';
  const notif = await db.addAdminNotification({
    type: 'order',
    title: isWaitingAccept ? `À ACCEPTER : ${summary.title}` : summary.title,
    body: `${fresh.customerName} (${fresh.customerPhone}) • ${(fresh.items || []).map(i => `${i.qty}x ${i.name}`).join(', ')}`,
    orderId: fresh.id
  });
  realtime.emit('admin', 'order_new', {
    order: fresh,
    printResult,
    stats: await db.getTodayStats(),
    cashReconciliation: await db.getCashReconciliation(),
    notification: notif,
    unreadNotifications: await db.getUnreadNotificationCount(),
    users: await db.getAllUsersWithStats()
  });
  if (fresh.status === 'PREPARING' && fresh.fulfillmentType !== 'pickup') {
    realtime.emit('driver', 'order_new', { order: fresh });
    emitFleetSnapshot().catch(() => {});
  }
  realtime.emit(`order:${fresh.id}`, 'order_updated', { order: enriched });
  notifier.notifyNewOrder(fresh, store, baseUrl).catch(() => {});
  return { order: enriched, printResult };
}

async function computeFleetSnapshot() {
  const [store, drivers, activeDeliveryOrders] = await Promise.all([
    db.getStore(),
    db.getDriversFleet(),
    db.getDriverActiveOrders()
  ]);
  return dispatchEngine.buildFleetOverview(store, drivers, activeDeliveryOrders);
}

async function emitFleetSnapshot({ notifyDrivers = true } = {}) {
  const fleet = await computeFleetSnapshot();
  realtime.emit('admin', 'fleet_updated', { fleet });
  if (notifyDrivers) {
    realtime.emit('driver', 'fleet_updated', {
      unassignedCount: fleet.unassignedOrders.length,
      recommendedDriverId: fleet.recommendedDriverId
    });
  }
  return fleet;
}

async function reindexDriverRouteStops(driverId) {
  if (!driverId) return;
  const [store, drv, carried] = await Promise.all([
    db.getStore(),
    db.getUserById(driverId),
    db.getDriverCarriedOrders(driverId)
  ]);
  if (!carried.length) return;
  const origin = (drv && drv.driverLat != null && drv.driverLng != null)
    ? { lat: drv.driverLat, lng: drv.driverLng }
    : { lat: Number(store.lat) || 49.1315, lng: Number(store.lng) || 6.1710 };
  const route = dispatchEngine.optimizeDriverRoute(origin, carried);
  for (const st of route.stops) {
    await db.updateOrderFields(st.orderId, { routeStopIndex: st.stopIndex });
  }
}

async function computeDriverState(driverUser) {
  const [store, freshUser, allDelivery, cashBox] = await Promise.all([
    db.getStore(),
    db.getUserById(driverUser.id),
    db.getDriverActiveOrders(),
    db.getDriverCashSummary(driverUser.id)
  ]);
  const drv = freshUser || driverUser;
  const resto = { name: store.restaurantName, address: store.address, lat: Number(store.lat) || 49.1315, lng: Number(store.lng) || 6.1710 };
  const carriedOrders = allDelivery.filter(o => o.driverId === drv.id || (o.driver?.id && o.driver.id === drv.id));
  const availableOrders = allDelivery.filter(o => !o.driverId && !(o.driver?.id));
  const origin = (drv.driverLat != null && drv.driverLng != null)
    ? { lat: drv.driverLat, lng: drv.driverLng }
    : resto;
  const route = dispatchEngine.optimizeDriverRoute(origin, carriedOrders);
  const suggestedBatches = dispatchEngine.suggestOptimalBatches(resto, availableOrders, 4);
  const distToResto = (drv.driverLat != null && drv.driverLng != null)
    ? Number(dispatchEngine.roadKm(drv.driverLat, drv.driverLng, resto.lat, resto.lng).toFixed(2))
    : null;
  return {
    restaurant: resto,
    driver: {
      id: drv.id, fullName: drv.fullName, phone: drv.phone,
      driverLat: drv.driverLat, driverLng: drv.driverLng,
      driverLocAt: drv.driverLocAt, driverOnline: drv.driverOnline,
      driverCashFloat: drv.driverCashFloat || 0,
      distanceToRestoKm: distToResto
    },
    cashBox,
    carriedOrders,
    route,
    availableOrders,
    suggestedBatches
  };
}

async function assignOrdersToDriverInternal(driverUser, orderIds, baseUrl, { startNow = false } = {}) {
  const store = await db.getStore();
  const ids = [...new Set((Array.isArray(orderIds) ? orderIds : []).map(String).filter(Boolean))].slice(0, 12);
  if (!ids.length) throw new Error('Sélectionnez au moins une commande.');

  const nowIso = new Date().toISOString();
  const locObj = (driverUser.driverLat != null && driverUser.driverLng != null)
    ? { lat: driverUser.driverLat, lng: driverUser.driverLng, updatedAt: driverUser.driverLocAt || nowIso }
    : null;

  const updatedOrders = [];
  for (const oid of ids) {
    const ord = await db.getOrderById(oid);
    if (!ord) continue;
    if (!['PAID', 'CASH_ON_DELIVERY'].includes(ord.paymentStatus)) continue;
    if (ord.fulfillmentType === 'pickup') continue;
    if (!['PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(ord.status)) continue;

    const nextDriver = {
      ...(ord.driver || {}),
      id: driverUser.id,
      name: driverUser.fullName || driverUser.username || 'Livreur WS',
      phone: driverUser.phone || store.phone,
      assignedAt: ord.driver?.assignedAt || nowIso,
      startedAt: startNow ? (ord.driver?.startedAt || nowIso) : (ord.driver?.startedAt || null),
      location: locObj || ord.driver?.location || null
    };
    const nextStatus = startNow ? 'OUT_FOR_DELIVERY' : ord.status;
    await db.updateOrderFields(ord.id, {
      driverId: driverUser.id,
      status: nextStatus,
      isLate: startNow ? false : ord.isLate,
      driver: nextDriver
    });

    if (startNow && ord.status !== 'OUT_FOR_DELIVERY') {
      const msg = await db.addOrderMessage(ord.id, {
        sender: 'driver', senderName: nextDriver.name,
        text: `Bonjour ${ord.customerName}, j’ai récupéré votre commande ${ord.orderNumber}, je suis en route !`
      });
      const fresh = await db.getOrderById(ord.id);
      const enriched = await enrichOrderWithQr(fresh, baseUrl);
      realtime.emit(`order:${ord.id}`, 'driver_on_the_way', { order: enriched });
      realtime.emit(`order:${ord.id}`, 'chat_message', { orderId: ord.id, message: msg });
      realtime.emit(`order:${ord.id}`, 'order_updated', { order: enriched });
    } else {
      const fresh = await db.getOrderById(ord.id);
      const enriched = await enrichOrderWithQr(fresh, baseUrl);
      realtime.emit(`order:${ord.id}`, 'order_updated', { order: enriched });
    }
    updatedOrders.push(await db.getOrderById(ord.id));
  }

  if (!updatedOrders.length) throw new Error('Aucune commande éligible à attribuer.');

  // Recalcule et sauvegarde l'ordre optimal des arrêts (route_stop_index) pour toutes les commandes portées par ce livreur
  const carried = await db.getDriverCarriedOrders(driverUser.id);
  const origin = (driverUser.driverLat != null && driverUser.driverLng != null)
    ? { lat: driverUser.driverLat, lng: driverUser.driverLng }
    : { lat: Number(store.lat) || 49.1315, lng: Number(store.lng) || 6.1710 };
  const route = dispatchEngine.optimizeDriverRoute(origin, carried);
  for (const st of route.stops) {
    await db.updateOrderFields(st.orderId, { routeStopIndex: st.stopIndex });
  }

  for (const ord of updatedOrders) {
    const fresh = await db.getOrderById(ord.id);
    realtime.emit('admin', 'order_updated', { order: fresh });
    realtime.emit('driver', 'order_updated', { order: fresh });
  }
  const fleet = await emitFleetSnapshot();
  return { route, carriedOrders: await db.getDriverCarriedOrders(driverUser.id), fleet };
}

// --- TEMPS RÉEL (SSE AUTHENTIFIÉ) ---
app.get('/api/events', async (req, res) => {
  const requested = String(req.query.channels || 'public').split(',').map(s => s.trim()).filter(Boolean);
  const user = await db.getUserByToken(getAuthToken(req)).catch(() => null);
  const allowed = [];

  for (const ch of requested) {
    if (ch === 'public') {
      allowed.push('public');
    } else if (ch === 'admin' && (user?.role === 'admin' || user?.permissions?.canManageOrders || user?.permissions?.canManageMenu || user?.permissions?.canManageStore || user?.permissions?.canManageUsers)) {
      allowed.push('admin');
    } else if (ch === 'driver' && (user?.role === 'driver' || user?.role === 'admin' || user?.permissions?.canDeliver)) {
      allowed.push('driver');
    } else if (ch.startsWith('order:') && user) {
      const oid = ch.slice(6);
      const ord = await db.getOrderById(oid).catch(() => null);
      if (ord && (user.role === 'admin' || user.role === 'driver' || user.permissions?.canDeliver || user.permissions?.canManageOrders || ord.userId === user.id)) {
        allowed.push(ch);
      }
    }
  }
  realtime.subscribe(req, res, allowed.length ? allowed : ['public']);
});

// --- GÉOCODAGE & GÉOCODAGE INVERSÉ ---
app.get('/api/geo/reverse', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return res.status(400).json({ error: 'Coordonnées invalides' });
  const address = await reverseGeocode(lat, lng);
  res.json({ address: address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng });
});

app.get('/api/geo/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 3) return res.status(400).json({ error: 'Indiquez une adresse complète.' });
  const geo = await geocodeAddress(q);
  if (!geo) return res.status(404).json({ error: 'Adresse introuvable sur la carte.' });
  res.json(geo);
});

// --- BOOTSTRAP UNIFIÉ WS V3 (MULTI-RESTAURANTS) ---
app.get('/api/bootstrap', async (req, res) => {
  try {
    const user = await db.getUserByToken(getAuthToken(req));
    const isAdmin = user?.role === 'admin';
    const [store, restaurants, menu, polls, reviews, myOrders, loyalty] = await Promise.all([
      db.getPublicStore(),
      db.getRestaurants(isAdmin),
      db.getMenuWithRatings(isAdmin),
      db.getPolls(user?.id || null, isAdmin),
      isAdmin ? db.getReviews(null) : Promise.resolve([]),
      user ? db.getUserOrders(user.id) : Promise.resolve([]),
      user ? db.getUserLoyalty(user.id) : Promise.resolve(null)
    ]);
    res.json({ store, restaurants, menu, polls, reviews, user, myOrders, loyalty, v2Catalog: v2Catalog.getPublicV2Catalog() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- DEVIS PANIER EN DIRECT V3 (Multi-restaurants, Menus, Extras, Zones, Promos, Fidélité) ---
app.post('/api/quote', async (req, res) => {
  try {
    const user = await db.getUserByToken(getAuthToken(req));
    const quote = await db.quoteOrder({
      user,
      restaurantId: req.body.restaurantId || null,
      items: req.body.items || [],
      fulfillmentType: req.body.fulfillmentType || 'delivery',
      promoCode: req.body.promoCode || '',
      loyaltyRewardId: req.body.loyaltyRewardId || '',
      lat: req.body.lat ?? null,
      lng: req.body.lng ?? null
    });
    res.json(quote);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/loyalty/me', requireAuth, async (req, res) => {
  res.json(await db.getUserLoyalty(req.user.id));
});

// --- AUTHENTIFICATION & VÉRIFICATION EMAIL 6 CHIFFRES ---
app.post('/api/auth/register', security.rateLimit('register', 8, 10 * 60 * 1000), async (req, res) => {
  try {
    let { lat, lng, address } = req.body;
    if ((lat == null || lng == null) && address) {
      const geo = await geocodeAddress(address);
      if (geo) { lat = geo.lat; lng = geo.lng; }
    }
    const created = await db.registerClient({ ...req.body, lat, lng });
    const store = await db.getStore();
    const mailRes = await mailer.sendVerificationCodeEmail({
      to: created.user.email,
      fullName: created.user.fullName,
      code: created.verificationCode,
      store
    });
    const notif = await db.addAdminNotification({
      type: 'user',
      title: `Nouveau client inscrit : ${created.user.fullName}`,
      body: `${created.user.email} • ${created.user.phone} • ${created.user.address}`
    });
    realtime.emit('admin', 'user_registered', {
      user: created.user,
      users: await db.getAllUsersWithStats(),
      notification: notif,
      unreadNotifications: await db.getUnreadNotificationCount()
    });
    res.status(201).json({
      user: created.user,
      token: created.token,
      emailVerification: {
        required: true,
        sent: mailRes.sent,
        mode: mailRes.mode,
        previewCode: mailRes.previewCode || null,
        error: mailRes.error || null
      }
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/verify-email', requireAuth, security.rateLimit('verify_email', 15, 10 * 60 * 1000), async (req, res) => {
  try {
    const user = await db.verifyUserEmailCode(req.user.id, req.body.code);
    realtime.emit('admin', 'users_updated', { users: await db.getAllUsersWithStats() });
    res.json({ ok: true, user });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/resend-code', requireAuth, security.rateLimit('resend_code', 6, 10 * 60 * 1000), async (req, res) => {
  try {
    const { user, verificationCode } = await db.regenerateEmailCode(req.user.id);
    const store = await db.getStore();
    const mailRes = await mailer.sendVerificationCodeEmail({
      to: user.email,
      fullName: user.fullName,
      code: verificationCode,
      store
    });
    res.json({
      ok: true,
      emailVerification: {
        sent: mailRes.sent,
        mode: mailRes.mode,
        previewCode: mailRes.previewCode || null,
        error: mailRes.error || null
      }
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/login', security.rateLimit('login', 12, 5 * 60 * 1000), async (req, res) => {
  try {
    const result = await db.loginAccount({
      identifier: req.body.identifier || req.body.phone || req.body.username,
      password: req.body.password
    });
    res.json(result);
  } catch (err) {
    security.addStrike(security.getClientIp(req), 'Échec connexion (mot de passe incorrect)');
    res.status(401).json({ error: err.message });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  await db.logoutToken(getAuthToken(req));
  res.json({ ok: true });
});

app.put('/api/auth/me', requireAuth, async (req, res) => {
  try {
    let { lat, lng, address } = req.body;
    if (address && (lat == null || lng == null)) {
      const geo = await geocodeAddress(address);
      if (geo) { lat = geo.lat; lng = geo.lng; }
    }
    res.json({ user: await db.updateUserProfile(req.user.id, { ...req.body, lat, lng }) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- AVIS PRIVÉS & SONDAGES ---
app.get('/api/reviews/:itemId', requireRole('admin'), async (req, res) => {
  res.json({ reviews: await db.getReviews(req.params.itemId) });
});

app.post('/api/reviews', requireAuth, requirePerm('canReview'), security.rateLimit('reviews', 10, 60 * 60 * 1000), async (req, res) => {
  try {
    const review = await db.addReview({ restaurantId: req.body.restaurantId || null, menuItemId: req.body.menuItemId || null, user: req.user, rating: req.body.rating, comment: req.body.comment });
    const allAdminReviews = await db.getReviews(null);
    const fullRev = allAdminReviews.find(r => r.id === review.id) || review;
    const notif = await db.addAdminNotification({
      type: 'review',
      title: `Nouvel avis privé (${review.rating}/5) de ${req.user.fullName}`,
      body: `${fullRev.itemName ? `[${fullRev.itemName}] ` : ''}${review.comment}`
    });
    realtime.emit('admin', 'review_new', {
      review: fullRev,
      reviews: allAdminReviews,
      notification: notif,
      unreadNotifications: await db.getUnreadNotificationCount()
    });
    res.status(201).json({ ok: true, message: 'Merci ! Votre avis a été transmis en privé à la direction.' });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.post('/api/polls/:id/vote', requireAuth, requirePerm('canReview'), async (req, res) => {
  try {
    const poll = await db.votePoll({ pollId: req.params.id, userId: req.user.id, optionIndex: req.body.optionIndex });
    realtime.emit('public', 'polls_updated', { polls: await db.getPolls(null, false) });
    res.json({ poll });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// --- PAIEMENT & COMMANDE WS V3 (Multi-restaurants + Sécurité email vérifié) ---
app.post('/api/orders/checkout', requireAuth, requirePerm('canOrder'), security.inspectCheckoutAntiCheat, async (req, res) => {
  try {
    const { restaurantId = null, items, generalNotes, scheduledFor, paymentMethod, fulfillmentType = 'delivery', promoCode = '', loyaltyRewardId = '' } = req.body;
    const store = await db.getStore();
    const baseUrl = await getBaseUrl(req);

    if (req.user.role === 'client' && store.requireEmailVerification !== false && !req.user.emailVerified) {
      return res.status(403).json({
        error: 'Sécurité compte : saisissez d’abord le code à 6 chiffres reçu par email avant de commander.',
        requireEmailVerification: true
      });
    }

    const targetRest = await db.getRestaurantById(restaurantId || db.DEFAULT_RESTAURANT_ID);
    if (!targetRest) return res.status(404).json({ error: 'Restaurant introuvable.' });
    if (!targetRest.isOpen && !scheduledFor) {
      return res.status(400).json({ error: `${targetRest.name} est fermé pour les commandes immédiates. Planifiez votre commande en avance !` });
    }
    if (scheduledFor) {
      const target = new Date(scheduledFor).getTime();
      if (Number.isNaN(target) || target < Date.now() + 10 * 60 * 1000) {
        return res.status(400).json({ error: 'Choisissez une heure planifiée au moins 15 min à l’avance.' });
      }
    }

    let clientLat = req.user.lat;
    let clientLng = req.user.lng;
    if (fulfillmentType !== 'pickup' && (clientLat == null || clientLng == null) && req.user.address) {
      const geo = await geocodeAddress(req.user.address);
      if (geo) {
        clientLat = geo.lat; clientLng = geo.lng;
        await db.updateUserProfile(req.user.id, { lat: geo.lat, lng: geo.lng });
      }
    }

    const commonOpts = {
      user: req.user, restaurantId: targetRest.id, items, generalNotes, scheduledFor,
      fulfillmentType, promoCode, loyaltyRewardId, clientLat, clientLng
    };

    const provider = store.paymentProvider || (store.stripeSecretKey ? 'stripe' : 'test');

    // MODE ESPÈCES (à la livraison ou au comptoir Click & Collect — QR Espèces scellé + calcul monnaie)
    if (paymentMethod === 'cash') {
      if (store.allowCashPayment === false) {
        return res.status(400).json({ error: 'Le paiement en espèces est temporairement désactivé.' });
      }
      let cashBillNum = Number(req.body.cashClientBill || 0);
      if ((!Number.isFinite(cashBillNum) || cashBillNum <= 0) && req.body.cashChangeFor) {
        const m = String(req.body.cashChangeFor).match(/(\d+(?:[.,]\d+)?)/);
        if (m) cashBillNum = Number(m[1].replace(',', '.'));
      }
      if (!Number.isFinite(cashBillNum) || cashBillNum < 0 || cashBillNum > 500) cashBillNum = 0;
      const changeNote = cashBillNum > 0
        ? ` [Billet client : ${cashBillNum.toFixed(2).replace('.', ',')} €]`
        : (req.body.cashChangeFor ? ` [Monnaie : ${String(req.body.cashChangeFor).slice(0, 24)}]` : '');
      const order = await db.createOrder({
        ...commonOpts,
        generalNotes: (generalNotes ? String(generalNotes).trim() : '') + changeNote,
        paymentMethod: fulfillmentType === 'pickup' ? 'espèces au comptoir' : 'espèces à la livraison',
        paymentStatus: 'CASH_ON_DELIVERY',
        cashClientBill: cashBillNum
      });
      const result = await dispatchOrderToKitchen(order, baseUrl);
      return res.status(201).json({ ...result, loyalty: await db.getUserLoyalty(req.user.id) });
    }

    // MODE VIREMENT BANCAIRE DIRECT SUR RIB / IBAN (NON acceptée tant que l'argent n'est pas vérifié)
    if (paymentMethod === 'bank_rib' || provider === 'bank_rib') {
      if (!store.bankIban) {
        return res.status(400).json({ error: 'Le RIB / IBAN bancaire du restaurant n’est pas encore configuré.' });
      }
      if (paymentMethod === 'bank_rib' && provider !== 'bank_rib' && !store.allowBankTransfer) {
        return res.status(400).json({ error: 'Le paiement par virement bancaire (RIB) est désactivé.' });
      }
      const transferOrder = await db.createOrder({
        ...commonOpts,
        paymentMethod: 'virement bancaire (RIB)',
        paymentStatus: 'AWAITING_TRANSFER'
      });
      const enriched = await enrichOrderWithQr(transferOrder, baseUrl);
      const notif = await db.addAdminNotification({
        type: 'order',
        title: `Virement RIB en attente ${transferOrder.orderNumber} — ${transferOrder.total.toFixed(2).replace('.', ',')} €`,
        body: `${transferOrder.customerName} (${transferOrder.customerPhone}) • Commande NON acceptée tant que le virement n’est pas vérifié`,
        orderId: transferOrder.id
      });
      realtime.emit('admin', 'order_pending_payment', {
        order: transferOrder,
        notification: notif,
        unreadNotifications: await db.getUnreadNotificationCount(),
        users: await db.getAllUsersWithStats()
      });
      return res.status(201).json({
        order: enriched,
        bankTransfer: {
          holderName: store.bankHolderName || store.restaurantName,
          bankName: store.bankName || '',
          iban: store.bankIban,
          bic: store.bankBic || '',
          reference: transferOrder.orderNumber,
          amount: transferOrder.total
        },
        loyalty: await db.getUserLoyalty(req.user.id)
      });
    }

    // MODE SUMUP HOSTED CHECKOUT (Carte Visa / Mastercard / Apple Pay / Google Pay — PCI-DSS 3D Secure)
    if (provider === 'sumup') {
      if (!store.sumupApiKey || !store.sumupMerchantCode) {
        return res.status(400).json({ error: 'SumUp n’est pas encore configuré : renseignez votre Code Marchand et votre Clé API dans ADMINSHOP → Réglages & Banque.' });
      }
      const pendingOrder = await db.createOrder({
        ...commonOpts,
        paymentMethod: 'sumup (' + (paymentMethod || 'carte') + ')',
        paymentStatus: 'PENDING'
      });
      const sumupRes = await fetch('https://api.sumup.com/v0.1/checkouts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${store.sumupApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          checkout_reference: `${pendingOrder.orderNumber}-${pendingOrder.id.slice(0, 8)}`,
          amount: Number(pendingOrder.total.toFixed(2)),
          currency: 'EUR',
          merchant_code: store.sumupMerchantCode,
          description: `Commande ${pendingOrder.orderNumber} — ${store.restaurantName}`,
          redirect_url: `${baseUrl}/api/sumup/success?order_id=${pendingOrder.id}`,
          return_url: `${baseUrl}/api/sumup/webhook`,
          hosted_checkout: { enabled: true }
        }),
        signal: AbortSignal.timeout(10000)
      });
      const sumupData = await sumupRes.json().catch(() => ({}));
      if (!sumupRes.ok || !sumupData.hosted_checkout_url) {
        return res.status(400).json({
          error: sumupData.message || sumupData.error_message || 'Erreur API SumUp : vérifiez votre Clé API (sup_sk_...) et votre Code Marchand.'
        });
      }
      await db.updateOrderFields(pendingOrder.id, { stripeSessionId: sumupData.id });
      return res.json({ checkoutUrl: sumupData.hosted_checkout_url, orderId: pendingOrder.id });
    }

    if (provider === 'stripe') {
      if (!store.stripeSecretKey || !store.stripeSecretKey.startsWith('sk_')) {
        return res.status(400).json({ error: 'Stripe n’est pas encore configuré : renseignez votre clé secrète (sk_...) dans ADMINSHOP → Réglages & Banque.' });
      }
      const pendingOrder = await db.createOrder({ ...commonOpts, paymentMethod: paymentMethod || 'stripe', paymentStatus: 'PENDING' });
      const params = new URLSearchParams();
      params.append('mode', 'payment');
      params.append('success_url', `${baseUrl}/api/stripe/success?session_id={CHECKOUT_SESSION_ID}&order_id=${pendingOrder.id}`);
      params.append('cancel_url', `${baseUrl}/?payment=cancelled`);
      params.append('metadata[orderId]', pendingOrder.id);
      params.append('metadata[orderNumber]', pendingOrder.orderNumber);
      params.append('line_items[0][price_data][currency]', 'eur');
      params.append('line_items[0][price_data][product_data][name]', `Commande ${pendingOrder.orderNumber} — ${store.restaurantName}`);
      params.append('line_items[0][price_data][product_data][description]', pendingOrder.items.map(i => `${i.qty}x ${i.name}`).join(', ').slice(0, 240));
      params.append('line_items[0][price_data][unit_amount]', String(Math.round(pendingOrder.total * 100)));
      params.append('line_items[0][quantity]', '1');

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${store.stripeSecretKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
        signal: AbortSignal.timeout(8000)
      });
      const stripeData = await stripeRes.json();
      if (!stripeRes.ok) return res.status(400).json({ error: stripeData.error?.message || 'Erreur Stripe.' });
      await db.updateOrderFields(pendingOrder.id, { stripeSessionId: stripeData.id });
      return res.json({ checkoutUrl: stripeData.url, orderId: pendingOrder.id });
    }

    const order = await db.createOrder({
      ...commonOpts,
      paymentMethod: (paymentMethod || 'apple_pay') + ' (test 0€)',
      paymentStatus: 'PAID'
    });
    const result = await dispatchOrderToKitchen(order, baseUrl);
    res.status(201).json({ ...result, loyalty: await db.getUserLoyalty(req.user.id) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

function computePostPaymentStatus(store, order) {
  if (!store.autoAcceptOrders) return 'AWAITING_ACCEPTANCE';
  const prepMs = (Number(store.prepMinutesBeforeLate) || 15) * 60 * 1000;
  const schedMs = order.scheduledFor ? new Date(order.scheduledFor).getTime() : null;
  return (schedMs && schedMs > Date.now() + prepMs) ? 'SCHEDULED' : 'PREPARING';
}

async function verifyAndFinalizeSumUpOrder(order, baseUrl, maxRetries = 1) {
  const store = await db.getStore();
  if (!order || !order.stripeSessionId || !store.sumupApiKey) return null;
  if (order.paymentStatus === 'PAID') return order;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const r = await fetch(`https://api.sumup.com/v0.1/checkouts/${encodeURIComponent(order.stripeSessionId)}`, {
      headers: { Authorization: `Bearer ${store.sumupApiKey}` },
      signal: AbortSignal.timeout(8000)
    });
    if (!r.ok) return null;
    const s = await r.json().catch(() => ({}));
    const st = String(s.status || '').toUpperCase();
    const expectedCents = Math.round(Number(order.total) * 100);
    const actualCents = Math.round(Number(s.amount) * 100);

    if (st === 'PAID' && String(s.currency || '').toUpperCase() === 'EUR' && actualCents === expectedCents) {
      const targetStatus = computePostPaymentStatus(store, order);
      const locked = await db.markOrderPaidAtomic(order.id, targetStatus);
      if (locked) await dispatchOrderToKitchen(locked, baseUrl);
      return db.getOrderById(order.id);
    }
    if (st === 'FAILED' || st === 'EXPIRED') return null;
    // SumUp peut mettre 1 à 3 secondes à passer de PENDING à PAID après 3D Secure
    if (attempt < maxRetries - 1) {
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
  }
  return null;
}

app.get('/api/sumup/success', async (req, res) => {
  try {
    const order = await db.getOrderById(req.query.order_id);
    if (!order) return res.redirect('/?payment=unpaid');
    const verified = await verifyAndFinalizeSumUpOrder(order, await getBaseUrl(req), 4);
    if (!verified || verified.paymentStatus !== 'PAID') {
      return res.redirect('/?payment=unpaid');
    }
    res.redirect(`/?order=${order.id}&paid=1`);
  } catch {
    res.redirect('/?payment=unpaid');
  }
});

app.post('/api/sumup/webhook', async (req, res) => {
  try {
    const checkoutId = req.body?.id;
    if (checkoutId) {
      const order = await db.getOrderByStripeSession(String(checkoutId));
      if (order) await verifyAndFinalizeSumUpOrder(order, await getBaseUrl(req));
    }
    res.json({ received: true });
  } catch {
    res.status(400).json({ received: false });
  }
});

async function verifyAndFinalizeStripeOrder(order, sessionId, baseUrl) {
  const store = await db.getStore();
  if (!order || !store.stripeSecretKey || !sessionId) return null;
  if (order.paymentStatus === 'PAID') return order;
  if (order.stripeSessionId !== sessionId) return null;

  const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: `Bearer ${store.stripeSecretKey}` },
    signal: AbortSignal.timeout(8000)
  });
  const s = await r.json();
  const expectedCents = Math.round(order.total * 100);
  if (s.payment_status !== 'paid' || s.metadata?.orderId !== order.id || Number(s.amount_total) !== expectedCents) {
    return null;
  }

  const targetStatus = computePostPaymentStatus(store, order);
  const locked = await db.markOrderPaidAtomic(order.id, targetStatus);
  if (locked) await dispatchOrderToKitchen(locked, baseUrl);
  return db.getOrderById(order.id);
}

app.get('/api/stripe/success', async (req, res) => {
  try {
    const { session_id, order_id } = req.query;
    const order = (await db.getOrderById(order_id)) || (await db.getOrderByStripeSession(session_id));
    if (!order) return res.redirect('/?payment=unpaid');
    const verified = await verifyAndFinalizeStripeOrder(order, String(session_id || ''), await getBaseUrl(req));
    if (!verified || verified.paymentStatus !== 'PAID') {
      return res.redirect('/?payment=unpaid');
    }
    res.redirect(`/?order=${order.id}&paid=1`);
  } catch {
    res.redirect('/?payment=unpaid');
  }
});

app.post('/api/stripe/webhook', async (req, res) => {
  try {
    const session = req.body?.data?.object;
    if (req.body?.type === 'checkout.session.completed' && session?.id && session?.metadata?.orderId) {
      const order = await db.getOrderById(session.metadata.orderId);
      if (order) await verifyAndFinalizeStripeOrder(order, session.id, await getBaseUrl(req));
    }
    res.json({ received: true });
  } catch {
    res.status(400).json({ received: false });
  }
});

// --- SUIVI COMMANDE & CHAT ---
app.get('/api/orders/:id', requireAuth, async (req, res) => {
  const order = await db.getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Commande introuvable.' });
  const canViewAny = req.user.role === 'admin' || req.user.role === 'driver' || req.user.permissions?.canDeliver || req.user.permissions?.canManageOrders;
  if (!canViewAny && order.userId !== req.user.id) return res.status(403).json({ error: 'Accès non autorisé.' });
  let bankTransfer = null;
  if (order.paymentStatus === 'AWAITING_TRANSFER') {
    const fullStore = await db.getStore();
    if (fullStore.bankIban) {
      bankTransfer = {
        holderName: fullStore.bankHolderName || fullStore.restaurantName,
        bankName: fullStore.bankName || '',
        iban: fullStore.bankIban,
        bic: fullStore.bankBic || '',
        reference: order.orderNumber,
        amount: order.total
      };
    }
  }
  res.json({ order: await enrichOrderWithQr(order, await getBaseUrl(req)), store: await db.getPublicStore(), bankTransfer });
});

app.post('/api/orders/:id/messages', requireAuth, requirePerm('canChat'), async (req, res) => {
  const order = await db.getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Commande introuvable.' });
  const canViewAny = req.user.role === 'admin' || req.user.role === 'driver' || req.user.permissions?.canDeliver || req.user.permissions?.canManageOrders;
  if (!canViewAny && order.userId !== req.user.id) return res.status(403).json({ error: 'Accès non autorisé.' });
  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Message vide.' });
  const sender = req.user.role === 'admin' ? 'restaurant' : (req.user.role === 'driver' ? 'driver' : 'client');
  const msg = await db.addOrderMessage(order.id, { sender, senderName: req.user.fullName, text });
  realtime.emit(`order:${order.id}`, 'chat_message', { orderId: order.id, message: msg });
  realtime.emit('admin', 'chat_message', { orderId: order.id, orderNumber: order.orderNumber, message: msg });
  res.status(201).json({ message: msg });
});

// --- ESPACE LIVREUR (MULTI-COMMANDES + ITINÉRAIRE OPTIMISÉ + PRÉSENCE GPS FLOTTE) ---
app.get('/api/driver/orders', requireRole('driver', 'admin'), async (req, res) => {
  res.json({ orders: await db.getDriverActiveOrders() });
});

app.get('/api/driver/fleet-state', requireRole('driver', 'admin'), async (req, res) => {
  try {
    res.json(await computeDriverState(req.user));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Ping GPS temps réel du livreur : met à jour sa position pour l'Admin + TOUTES les commandes portées sur lui
app.post('/api/driver/presence', requireRole('driver', 'admin'), async (req, res) => {
  try {
    const lat = req.body.lat != null ? Number(req.body.lat) : null;
    const lng = req.body.lng != null ? Number(req.body.lng) : null;
    const online = req.body.online !== false;
    const updatedDriver = await db.updateDriverPresence(req.user.id, { lat, lng, online });

    if (lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)) {
      const loc = { lat, lng, updatedAt: new Date().toISOString() };
      const carried = await db.getDriverCarriedOrders(req.user.id);
      for (const ord of carried) {
        const nextDrv = { ...(ord.driver || {}), id: req.user.id, name: req.user.fullName, phone: req.user.phone || ord.restaurantPhone, location: loc };
        await db.updateOrderFields(ord.id, { driver: nextDrv });
        realtime.emit(`order:${ord.id}`, 'driver_location', { orderId: ord.id, location: loc });
      }
    }
    await emitFleetSnapshot({ notifyDrivers: false });
    res.json(await computeDriverState(updatedDriver || req.user));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Le livreur prend 1 ou plusieurs commandes (sélection manuelle ou lot optimal le plus proche calculé par l'algo)
app.post('/api/driver/take-batch', requireRole('driver', 'admin'), async (req, res) => {
  try {
    const baseUrl = await getBaseUrl(req);
    let orderIds = Array.isArray(req.body.orderIds) ? req.body.orderIds : [];
    if (req.body.autoClosest) {
      const state = await computeDriverState(req.user);
      const bestBatch = state.suggestedBatches?.[0];
      if (!bestBatch || !bestBatch.orderIds.length) {
        return res.status(400).json({ error: 'Aucune commande disponible à regrouper pour le moment.' });
      }
      orderIds = bestBatch.orderIds;
    }
    const freshDriver = (await db.getUserById(req.user.id)) || req.user;
    await assignOrdersToDriverInternal(freshDriver, orderIds, baseUrl, { startNow: Boolean(req.body.startNow) });
    res.json(await computeDriverState(freshDriver));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Démarrer toute la tournée d'un coup (toutes les commandes portées passent EN LIVRAISON + clients notifiés)
app.post('/api/driver/start-tour', requireRole('driver', 'admin'), async (req, res) => {
  try {
    const baseUrl = await getBaseUrl(req);
    const freshDriver = (await db.getUserById(req.user.id)) || req.user;
    const carried = await db.getDriverCarriedOrders(freshDriver.id);
    if (!carried.length) return res.status(400).json({ error: 'Prenez ou attendez au moins une commande avant de démarrer la tournée.' });
    await assignOrdersToDriverInternal(freshDriver, carried.map(o => o.id), baseUrl, { startNow: true });
    res.json(await computeDriverState(freshDriver));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/driver/by-ticket/:ticketQrToken', requireRole('driver', 'admin'), async (req, res) => {
  const order = await db.getOrderByTicketToken(req.params.ticketQrToken);
  if (!order) return res.status(404).json({ error: 'QR Code ticket invalide.' });
  res.json({ order: await enrichOrderWithQr(order, await getBaseUrl(req)) });
});

app.post('/api/driver/scan-ticket/:ticketQrToken', requireRole('driver', 'admin'), async (req, res) => {
  const order = await db.getOrderByTicketToken(req.params.ticketQrToken);
  if (!order) return res.status(404).json({ error: 'QR Code ticket invalide.' });
  // Vérification du sceau cryptographique si présent dans le QR scanné
  const scannedSeal = String(req.body?.seal || req.query?.seal || '').trim();
  const scannedPm = String(req.body?.pm || req.query?.pm || '').trim().toUpperCase();
  const expectedPm = order.paymentChannel === 'cash' ? 'CASH' : (order.paymentChannel === 'rib' ? 'RIB' : 'ONLINE');
  if (scannedSeal && !db.verifyOrderQrSeal(order, scannedSeal)) {
    security.addStrike(security.getClientIp(req), `QR ticket falsifié détecté sur ${order.orderNumber}`);
    return res.status(403).json({ error: 'Sécurité : QR Code altéré ou falsifié détecté et bloqué.' });
  }
  if (scannedPm && scannedPm !== expectedPm) {
    security.addStrike(security.getClientIp(req), `Incohérence moyen de paiement QR (${scannedPm} vs ${expectedPm}) sur ${order.orderNumber}`);
    return res.status(403).json({ error: 'Sécurité : le moyen de paiement du QR Code ne correspond pas à la commande.' });
  }
  if (!['PAID', 'CASH_ON_DELIVERY'].includes(order.paymentStatus)) {
    return res.status(400).json({ error: 'Commande non payée : livraison impossible tant que le paiement n’est pas versé.' });
  }
  if (order.status === 'AWAITING_ACCEPTANCE' || order.status === 'PENDING_PAYMENT' || order.status === 'CANCELLED') {
    return res.status(400).json({ error: 'Commande non encore acceptée par la cuisine.' });
  }
  if (order.status === 'DELIVERED') return res.status(400).json({ error: 'Déjà livrée.' });

  const store = await db.getStore();
  const alreadyOutWithMe = order.status === 'OUT_FOR_DELIVERY' && order.driverId === req.user.id;
  const freshDriver = (await db.getUserById(req.user.id)) || req.user;
  const locObj = (freshDriver.driverLat != null && freshDriver.driverLng != null)
    ? { lat: freshDriver.driverLat, lng: freshDriver.driverLng, updatedAt: freshDriver.driverLocAt || new Date().toISOString() }
    : (order.driver?.location || null);
  const driver = {
    ...(order.driver || {}),
    id: req.user.id,
    name: String(req.body.driverName || freshDriver.fullName || 'Livreur WS').trim(),
    phone: String(req.body.driverPhone || freshDriver.phone || store.phone).trim(),
    startedAt: order.driver?.startedAt || new Date().toISOString(),
    location: locObj
  };

  await db.updateOrderFields(order.id, { driverId: req.user.id, status: 'OUT_FOR_DELIVERY', isLate: false, driver });
  await reindexDriverRouteStops(req.user.id);
  let msg = null;
  if (!alreadyOutWithMe) {
    const cashLine = order.paymentChannel === 'cash'
      ? ` (Paiement espèces : ${order.total.toFixed(2).replace('.', ',')} € — gardez votre QR / code ${order.cashConfirmCode} à portée).`
      : '';
    msg = await db.addOrderMessage(order.id, {
      sender: 'driver', senderName: driver.name,
      text: `Bonjour ${order.customerName}, j’ai récupéré votre commande ${order.orderNumber}, je suis en route !${cashLine}`
    });
  }

  const fresh = await db.getOrderById(order.id);
  const enriched = await enrichOrderWithQr(fresh, await getBaseUrl(req));
  if (!alreadyOutWithMe) {
    realtime.emit(`order:${order.id}`, 'driver_on_the_way', { order: enriched });
    if (msg) realtime.emit(`order:${order.id}`, 'chat_message', { orderId: order.id, message: msg });
  }
  realtime.emit(`order:${order.id}`, 'order_updated', { order: enriched });
  realtime.emit('admin', 'order_updated', { order: fresh, stats: await db.getTodayStats(), cashReconciliation: await db.getCashReconciliation() });
  realtime.emit('driver', 'order_updated', { order: fresh });
  await emitFleetSnapshot();
  const fleetState = await computeDriverState(freshDriver);
  res.json({ order: enriched, fleetState });
});

app.post('/api/driver/location/:ticketQrToken', requireRole('driver', 'admin'), async (req, res) => {
  const order = await db.getOrderByTicketToken(req.params.ticketQrToken);
  if (!order) return res.status(404).json({ error: 'Commande introuvable.' });
  const lat = Number(req.body.lat), lng = Number(req.body.lng);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return res.status(400).json({ error: 'GPS invalide.' });
  const loc = { lat, lng, updatedAt: new Date().toISOString() };
  await db.updateDriverPresence(req.user.id, { lat, lng, online: true });
  const driver = { ...(order.driver || {}), id: req.user.id, location: loc };
  await db.updateOrderFields(order.id, { driverId: order.driverId || req.user.id, driver });
  realtime.emit(`order:${order.id}`, 'driver_location', { orderId: order.id, location: loc });
  // Propage aussi la position GPS aux autres commandes portées par ce même livreur
  const carried = await db.getDriverCarriedOrders(req.user.id);
  for (const other of carried) {
    if (other.id === order.id) continue;
    await db.updateOrderFields(other.id, { driver: { ...(other.driver || {}), location: loc } });
    realtime.emit(`order:${other.id}`, 'driver_location', { orderId: other.id, location: loc });
  }
  await emitFleetSnapshot({ notifyDrivers: false });
  res.json({ ok: true, location: loc });
});

app.post('/api/driver/complete/:clientQrToken', requireRole('driver', 'admin'), async (req, res) => {
  try {
    const order = await db.getOrderByClientToken(req.params.clientQrToken);
    if (!order) return res.status(404).json({ error: 'QR Code client invalide.' });
    const scannedSeal = String(req.body?.seal || req.query?.seal || '').trim();
    if (scannedSeal && !db.verifyOrderQrSeal(order, scannedSeal)) {
      security.addStrike(security.getClientIp(req), `QR client falsifié détecté sur ${order.orderNumber}`);
      return res.status(403).json({ error: 'Sécurité : QR Code client falsifié détecté.' });
    }
    const freshDriver = (await db.getUserById(req.user.id)) || req.user;
    const completed = await db.certifyCashDelivery({
      orderId: order.id,
      driverUser: freshDriver,
      cashReceivedFromClient: req.body?.cashReceived,
      cashPin: req.body?.cashPin || req.query?.pin || '',
      scannedSeal,
      allowAdminBypass: req.user.role === 'admin' && Boolean(req.body?.adminBypass)
    });
    if (order.driverId) await reindexDriverRouteStops(order.driverId);

    const isCash = completed.paymentChannel === 'cash';
    const driverLabel = completed.cashCollectedByName || completed.driver?.name || freshDriver.fullName;
    const chatText = isCash
      ? `Commande ${completed.orderNumber} livrée & encaissement espèces certifié : ${completed.cashCollected.toFixed(2).replace('.', ',')} € (reçu ${completed.cashReceivedFromClient.toFixed(2).replace('.', ',')} €, monnaie rendue ${completed.cashChangeReturned.toFixed(2).replace('.', ',')} €) • Certificat ${completed.cashCertHash}.`
      : `Commande ${completed.orderNumber} livrée et clôturée. Bon appétit !`;
    const msg = await db.addOrderMessage(order.id, { sender: 'driver', senderName: driverLabel, text: chatText });

    const enriched = await enrichOrderWithQr(completed, await getBaseUrl(req));
    const cashReconciliation = await db.getCashReconciliation();
    if (isCash) {
      const drvBox = cashReconciliation.drivers.find(d => d.driverId === freshDriver.id);
      const notif = await db.addAdminNotification({
        type: 'cash',
        title: `Espèces certifiées (${completed.cashCollected.toFixed(2).replace('.', ',')} €) — ${driverLabel}`,
        body: `${completed.orderNumber} (${completed.restaurantName}) • Reçu ${completed.cashReceivedFromClient.toFixed(2).replace('.', ',')} €, monnaie rendue ${completed.cashChangeReturned.toFixed(2).replace('.', ',')} € • Sur lui maintenant : ${(drvBox?.totalCashOnHand ?? completed.cashCollected).toFixed(2).replace('.', ',')} € • ${completed.cashCertHash}`,
        orderId: completed.id
      });
      realtime.emit('admin', 'cash_certified', {
        order: completed,
        cashReconciliation,
        notification: notif,
        unreadNotifications: await db.getUnreadNotificationCount()
      });
    }

    realtime.emit(`order:${order.id}`, 'order_delivered', { order: enriched });
    realtime.emit(`order:${order.id}`, 'chat_message', { orderId: order.id, message: msg });
    realtime.emit(`order:${order.id}`, 'order_updated', { order: enriched });
    realtime.emit('admin', 'order_updated', { order: completed, stats: await db.getTodayStats(), cashReconciliation });
    realtime.emit('driver', 'order_updated', { order: completed });
    await emitFleetSnapshot();
    const fleetState = await computeDriverState(freshDriver);
    res.json({ order: enriched, fleetState });
  } catch (err) {
    res.status(400).json({ error: err.message, requireCashCert: err.message.includes('Certification espèces') });
  }
});

// --- ESPACE ADMIN WS V3 (MULTI-RESTAURANTS + COMPTA AVANCÉE + TICKET COMMUN) ---
app.get('/api/admin/state', requireRole('admin'), async (req, res) => {
  try {
    const restFilter = req.query.restaurantId || 'all';
    const [store, restaurants, menu, orders, users, polls, reviews, notifications, unreadNotifications, stats, promos, analytics, fleet, commonTickets, cashReconciliation] = await Promise.all([
      db.getSafeAdminStore(),
      db.getRestaurants(true),
      db.getMenuWithRatings(true),
      db.getRecentPaidOrders(150, restFilter),
      db.getAllUsersWithStats(),
      db.getPolls(req.user.id, true),
      db.getReviews(null),
      db.getAdminNotifications(60),
      db.getUnreadNotificationCount(),
      db.getTodayStats(restFilter),
      db.getPromoCodes(),
      db.getAdvancedAnalytics({ period: 'service', restaurantId: restFilter }),
      computeFleetSnapshot(),
      db.getCommonTickets(40),
      db.getCashReconciliation({ restaurantId: restFilter })
    ]);
    res.json({
      store, restaurants, maxRestaurants: db.MAX_RESTAURANTS, menu, orders, users, polls, reviews,
      notifications, unreadNotifications, stats, promos, analytics, fleet, commonTickets, cashReconciliation,
      security: security.getSecurityReport()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CRUD Restaurants (jusqu'à 5 restaurants gérés par l'admin unique)
app.get('/api/admin/restaurants', requireRole('admin'), async (req, res) => {
  res.json({ restaurants: await db.getRestaurants(true), maxRestaurants: db.MAX_RESTAURANTS });
});

app.post('/api/admin/restaurants', requirePerm('canManageStore'), async (req, res) => {
  try {
    const created = await db.createRestaurant(req.body);
    const [allAdmin, allPub] = await Promise.all([db.getRestaurants(true), db.getRestaurants(false)]);
    realtime.emit('public', 'restaurants_updated', { restaurants: allPub });
    realtime.emit('admin', 'restaurants_updated', { restaurants: allAdmin });
    res.status(201).json({ restaurant: created, restaurants: allAdmin, maxRestaurants: db.MAX_RESTAURANTS });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/admin/restaurants/:id', requirePerm('canManageStore'), async (req, res) => {
  try {
    const updated = await db.updateRestaurant(req.params.id, req.body);
    const [allAdmin, allPub] = await Promise.all([db.getRestaurants(true), db.getRestaurants(false)]);
    realtime.emit('public', 'restaurants_updated', { restaurants: allPub });
    realtime.emit('admin', 'restaurants_updated', { restaurants: allAdmin });
    res.json({ restaurant: updated, restaurants: allAdmin });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/admin/restaurants/:id', requirePerm('canManageStore'), async (req, res) => {
  try {
    await db.deleteRestaurant(req.params.id);
    const [allAdmin, allPub, pubMenu, adminMenu] = await Promise.all([
      db.getRestaurants(true), db.getRestaurants(false),
      db.getMenuWithRatings(false), db.getMenuWithRatings(true)
    ]);
    realtime.emit('public', 'restaurants_updated', { restaurants: allPub });
    realtime.emit('admin', 'restaurants_updated', { restaurants: allAdmin });
    realtime.emit('public', 'menu_updated', { menu: pubMenu });
    realtime.emit('admin', 'menu_updated', { menu: adminMenu });
    res.json({ deleted: true, restaurants: allAdmin, menu: adminMenu });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Test de connexion SMTP / Resend pour l'envoi des codes de vérification client
app.post('/api/admin/email/test', requirePerm('canManageStore'), async (req, res) => {
  try {
    const to = String(req.body?.to || '').trim();
    if (!to || !to.includes('@')) return res.status(400).json({ error: 'Indiquez une adresse email de destination pour le test.' });
    const store = await db.getStore();
    const result = await mailer.testEmailConnection({ to, store });
    if (!result.ok) return res.status(400).json({ error: result.message });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Flotte & Dispatch Admin (positions GPS livreurs, commandes portées, attribution au plus proche du resto)
app.get('/api/admin/fleet', requirePerm('canManageOrders'), async (req, res) => {
  try {
    res.json({ fleet: await computeFleetSnapshot() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/fleet/assign', requirePerm('canManageOrders'), async (req, res) => {
  try {
    const driverUser = await db.getUserById(req.body.driverId);
    if (!driverUser) return res.status(404).json({ error: 'Livreur introuvable.' });
    const orderIds = Array.isArray(req.body.orderIds) ? req.body.orderIds : (req.body.orderId ? [req.body.orderId] : []);
    const result = await assignOrdersToDriverInternal(driverUser, orderIds, await getBaseUrl(req), { startNow: Boolean(req.body.startNow) });
    realtime.emit('driver', 'driver_assigned', {
      driverId: driverUser.id,
      driverName: driverUser.fullName,
      orderCount: orderIds.length
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/fleet/unassign', requirePerm('canManageOrders'), async (req, res) => {
  try {
    const ord = await db.getOrderById(req.body.orderId);
    if (!ord) return res.status(404).json({ error: 'Commande introuvable.' });
    const prevDriverId = ord.driverId;
    await db.updateOrderFields(ord.id, {
      driverId: null,
      routeStopIndex: 0,
      status: ord.status === 'OUT_FOR_DELIVERY' ? 'READY_FOR_PICKUP' : ord.status,
      driver: {}
    });
    if (prevDriverId) await reindexDriverRouteStops(prevDriverId);
    const fresh = await db.getOrderById(ord.id);
    realtime.emit('admin', 'order_updated', { order: fresh });
    realtime.emit('driver', 'order_updated', { order: fresh });
    const fleet = await emitFleetSnapshot();
    res.json({ ok: true, order: fresh, fleet });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/fleet/create-driver', requirePerm('canManageUsers'), async (req, res) => {
  try {
    const drv = await db.createDriverAccount(req.body);
    const [users, fleet] = await Promise.all([db.getAllUsersWithStats(), emitFleetSnapshot()]);
    realtime.emit('admin', 'users_updated', { users });
    res.status(201).json({ driver: drv, users, fleet });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Codes Promo Admin
app.get('/api/admin/promos', requireRole('admin'), async (req, res) => {
  res.json({ promos: await db.getPromoCodes() });
});
app.post('/api/admin/promos', requirePerm('canManageStore'), async (req, res) => {
  try {
    res.status(201).json({ promos: await db.upsertPromoCode(req.body) });
  } catch (err) { res.status(400).json({ error: err.message }); }
});
app.patch('/api/admin/promos/:code', requirePerm('canManageStore'), async (req, res) => {
  res.json({ promos: await db.togglePromoCode(req.params.code, req.body.active) });
});
app.delete('/api/admin/promos/:code', requirePerm('canManageStore'), async (req, res) => {
  res.json({ promos: await db.deletePromoCode(req.params.code) });
});

// Fidélité Admin (offrir/ajuster des points)
app.post('/api/admin/users/:id/loyalty', requirePerm('canManageUsers'), async (req, res) => {
  try {
    const pts = await db.adjustUserLoyaltyPoints(req.params.id, req.body.delta, req.body.reason || 'Bonus offert par Original’s');
    const users = await db.getAllUsersWithStats();
    res.json({ loyaltyPoints: pts, users });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// --- CONTRÔLE CAISSE ESPÈCES ANTI-VOL LIVREURS (AU CENTIME PRÈS) ---
app.get('/api/admin/cash-reconciliation', requireRole('admin'), async (req, res) => {
  try {
    res.json(await db.getCashReconciliation({ restaurantId: req.query.restaurantId || 'all' }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/drivers/:id/cash-float', requirePerm('canManageOrders'), async (req, res) => {
  try {
    const updatedDriver = await db.setDriverCashFloat(req.params.id, req.body?.amount ?? 0);
    const cashReconciliation = await db.getCashReconciliation();
    realtime.emit('admin', 'cash_certified', { cashReconciliation });
    realtime.emit('driver', 'fleet_updated', { driverId: updatedDriver.id });
    res.json({ ok: true, driver: updatedDriver, cashReconciliation });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/cash-handovers', requirePerm('canManageOrders'), async (req, res) => {
  try {
    const result = await db.recordDriverCashHandover({
      driverId: req.body?.driverId,
      handedAmount: req.body?.handedAmount,
      newFloat: req.body?.newFloat,
      notes: req.body?.notes || '',
      verifiedBy: req.user?.fullName || 'ADMINSHOP'
    });
    const h = result.handover;
    if (h.status === 'SHORTAGE_ALERT') {
      const missStr = Math.abs(h.discrepancy).toFixed(2).replace('.', ',');
      security.logEvent(
        'CASH_SHORTAGE',
        security.getClientIp(req),
        `ALERTE ÉCART CAISSE (${h.receiptNumber}) : ${h.driverName} a remis ${h.handedAmount.toFixed(2)} € au lieu de ${h.expectedAmount.toFixed(2)} € (MANQUANT -${missStr} €) sur ${h.orderNumbers.join(', ')}`,
        'critical'
      );
      const notif = await db.addAdminNotification({
        type: 'cash_alert',
        title: `ALERTE MANQUANT CAISSE (-${missStr} €) — ${h.driverName}`,
        body: `Remise ${h.receiptNumber} : attendu ${h.expectedAmount.toFixed(2)} €, compté ${h.handedAmount.toFixed(2)} € sur ${h.orderNumbers.join(', ')} • ${h.certHash}`
      });
      realtime.emit('admin', 'cash_certified', {
        cashReconciliation: result.reconciliation,
        notification: notif,
        unreadNotifications: await db.getUnreadNotificationCount(),
        security: security.getSecurityReport()
      });
    } else {
      realtime.emit('admin', 'cash_certified', { cashReconciliation: result.reconciliation });
    }
    realtime.emit('driver', 'fleet_updated', { driverId: h.driverId });
    res.status(201).json({ ...result, security: security.getSecurityReport() });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Statistiques avancées multi-restaurants, Tickets de caisse communs, Ticket Z & Export CSV
app.get('/api/admin/analytics', requireRole('admin'), async (req, res) => {
  res.json(await db.getAdvancedAnalytics({
    period: req.query.days ?? 'service',
    restaurantId: req.query.restaurantId || 'all',
    fromDate: req.query.fromDate || null,
    toDate: req.query.toDate || null
  }));
});

app.post('/api/admin/service/start-new', requirePerm('canManageOrders'), async (req, res) => {
  try {
    const restId = req.body?.restaurantId || 'all';
    const shift = await db.startNewServiceShift(restId);
    const [stats, analytics, store, restaurants] = await Promise.all([
      db.getTodayStats(restId),
      db.getAdvancedAnalytics({ period: 'service', restaurantId: restId }),
      db.getSafeAdminStore(),
      db.getRestaurants(true)
    ]);
    realtime.emit('admin', 'store_updated', { store });
    res.json({ ok: true, ...shift, stats, analytics, store, restaurants });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// TICKET DE CAISSE COMMUN (multi-restaurants consolidé + lignes optionnelles + historique)
app.get('/api/admin/accounting/common-tickets', requireRole('admin'), async (req, res) => {
  res.json({ commonTickets: await db.getCommonTickets(50) });
});

app.post('/api/admin/accounting/common-tickets', requirePerm('canManageOrders'), async (req, res) => {
  try {
    const ticket = await db.createCommonTicket({
      title: req.body?.title,
      period: req.body?.period || 'service',
      fromDate: req.body?.fromDate || null,
      toDate: req.body?.toDate || null,
      restaurantIds: req.body?.restaurantIds || ['all'],
      extraLines: req.body?.extraLines || [],
      vatRate: req.body?.vatRate ?? 10,
      notes: req.body?.notes || '',
      createdBy: req.user?.fullName || 'ADMINSHOP'
    });
    res.status(201).json({ ticket, commonTickets: await db.getCommonTickets(50) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/admin/accounting/common-tickets/:id', requirePerm('canManageOrders'), async (req, res) => {
  await db.deleteCommonTicket(req.params.id);
  res.json({ deleted: true, commonTickets: await db.getCommonTickets(50) });
});

app.get('/api/admin/accounting/common-tickets/:id/print', requireRole('admin'), async (req, res) => {
  const tk = await db.getCommonTicketById(req.params.id);
  if (!tk) return res.status(404).send('Ticket commun introuvable.');
  const ht = tk.vatRate > 0 ? Number((tk.totalTtc / (1 + tk.vatRate / 100)).toFixed(2)) : tk.totalTtc;
  const restRows = (tk.restaurantBreakdown || []).length
    ? tk.restaurantBreakdown.map(r => `
        <tr>
          <td><strong>${escapeHtml(r.restaurantName)}</strong><div style="font-size:10px;color:#444;">${r.ordersCount} cmd • Prod ${r.netProductRevenue.toFixed(2)} € + Livr ${r.deliveryFees.toFixed(2)} €</div></td>
          <td class="r">${r.totalRevenue.toFixed(2)} €</td>
        </tr>`).join('')
    : '<tr><td colspan="2" style="color:#555;">Aucune commande sur cette sélection.</td></tr>';
  const extraRows = (tk.extraLines || []).length
    ? tk.extraLines.map(l => `<tr><td>${escapeHtml(l.label)}</td><td class="r">${l.amount >= 0 ? '+' : ''}${l.amount.toFixed(2)} €</td></tr>`).join('')
    : '';

  res.send(`<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8" /><title>${escapeHtml(tk.ticketNumber)} — Ticket de caisse commun WS</title>
  <style>
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Courier New',Courier,monospace; background:#e5e7eb; padding:18px; display:flex; justify-content:center; }
    .ticket { width:84mm; background:#fff; color:#000; padding:15px; box-shadow:0 8px 28px rgba(0,0,0,0.18); }
    .head { text-align:center; border-bottom:2px solid #000; padding-bottom:10px; margin-bottom:10px; }
    .ws { font-size:30px; font-weight:900; letter-spacing:6px; background:#111215; color:#f3e7d3; display:inline-block; padding:4px 16px; border-radius:4px; }
    .sec { border-top:1px dashed #000; padding:8px 0; margin-top:6px; font-size:12px; }
    .sec-title { font-weight:900; text-transform:uppercase; margin-bottom:6px; font-size:11px; letter-spacing:0.5px; }
    .row { display:flex; justify-content:space-between; margin:3px 0; }
    .row.big { font-size:15.5px; font-weight:900; border-top:2px solid #000; padding-top:7px; margin-top:7px; }
    table { width:100%; border-collapse:collapse; font-size:11.5px; }
    td { padding:4px 0; vertical-align:top; }
    .r { text-align:right; font-weight:700; white-space:nowrap; }
    .no-print { text-align:center; margin-top:14px; }
    .btn { background:#111215; color:#fff; border:none; padding:9px 16px; border-radius:6px; cursor:pointer; font-family:sans-serif; font-weight:700; }
    @media print { body { background:#fff; padding:0; } .ticket { box-shadow:none; width:100%; } .no-print { display:none; } }
  </style></head><body><div class="ticket">
    <div class="head">
      <div class="ws">WS</div>
      <div style="font-weight:900;margin-top:6px;">TICKET DE CAISSE COMMUN</div>
      <div style="font-size:12px;font-weight:700;margin-top:2px;">${escapeHtml(tk.ticketNumber)}</div>
      <div style="font-size:11px;margin-top:3px;">${escapeHtml(tk.title)}</div>
      <div style="font-size:10px;margin-top:3px;">Période : ${escapeHtml(tk.periodLabel)}</div>
      <div style="font-size:10px;">Édité le ${escapeHtml(new Date(tk.createdAt).toLocaleString('fr-FR'))}</div>
    </div>

    <div class="sec" style="border-top:none;padding-top:0;">
      <div class="sec-title">Détail par restaurant</div>
      <table><tbody>${restRows}</tbody></table>
    </div>

    ${extraRows ? `<div class="sec"><div class="sec-title">Lignes additionnelles</div><table><tbody>${extraRows}</tbody></table></div>` : ''}

    <div class="sec">
      <div class="sec-title">Consolidation financière</div>
      <div class="row"><span>Total commandes</span><strong>${tk.ordersCount}</strong></div>
      <div class="row"><span>Net produits (hors livr.)</span><strong>${tk.netProducts.toFixed(2)} €</strong></div>
      <div class="row"><span>Frais de livraison</span><span>+${tk.deliveryFees.toFixed(2)} €</span></div>
      <div class="row"><span>Remises accordées</span><span>-${tk.discounts.toFixed(2)} €</span></div>
      <div class="row big"><span>TOTAL COMMUN TTC</span><span>${tk.totalTtc.toFixed(2)} €</span></div>
    </div>

    <div class="sec">
      <div class="sec-title">TVA (${tk.vatRate}%)</div>
      <div class="row"><span>Montant HT</span><span>${ht.toFixed(2)} €</span></div>
      <div class="row"><span>TVA collectée</span><span>${tk.vatAmount.toFixed(2)} €</span></div>
    </div>

    <div class="sec">
      <div class="sec-title">Ventilation des encaissements</div>
      <div class="row"><span>Espèces</span><strong>${tk.cashTotal.toFixed(2)} €</strong></div>
      <div class="row"><span>CB / Apple Pay / SumUp</span><strong>${tk.onlineTotal.toFixed(2)} €</strong></div>
      <div class="row"><span>Virements RIB</span><strong>${tk.ribTotal.toFixed(2)} €</strong></div>
    </div>

    ${tk.notes ? `<div class="sec"><div class="sec-title">Notes</div><div style="font-size:11px;">${escapeHtml(tk.notes)}</div></div>` : ''}

    <div class="no-print"><button class="btn" onclick="window.print()">Imprimer / PDF</button></div>
  </div></body></html>`);
});

// TICKET Z DU SERVICE DE LA JOURNÉE (par restaurant ou consolidé)
app.get('/api/admin/service/ticket-z', requireRole('admin'), async (req, res) => {
  const period = req.query.days || 'service';
  const restaurantId = req.query.restaurantId || 'all';
  const [store, restObj, a] = await Promise.all([
    db.getStore(),
    restaurantId !== 'all' ? db.getRestaurantById(restaurantId) : Promise.resolve(null),
    db.getAdvancedAnalytics({ period, restaurantId })
  ]);
  const autoprint = req.query.autoprint === '1';
  const scopeTitle = restObj ? restObj.name : 'Tous les restaurants WS';
  const cashDrvList = a.cashReconciliation?.drivers || [];
  const driversHtml = cashDrvList.length
    ? cashDrvList.filter(d => d.unsettledCashCount > 0 || d.settledCashCount > 0 || d.inProgressCashCount > 0 || d.cashFloat > 0).map(d => `
        <tr>
          <td>
            <strong>${escapeHtml(d.driverName)}</strong>
            <div style="font-size:10px;color:#444;">Fond ${d.cashFloat.toFixed(2)} € • En poche : ${d.totalCashOnHand.toFixed(2)} € • Remis ${d.settledCashAmount.toFixed(2)} €${d.shortageTotal < 0 ? ` • MANQUANT ${d.shortageTotal.toFixed(2)} €` : ''}</div>
          </td>
          <td class="r">${d.amountDueToRestaurant.toFixed(2)} €</td>
        </tr>`).join('') || '<tr><td colspan="2" style="color:#555;">Aucune espèce livreur en cours.</td></tr>'
    : '<tr><td colspan="2" style="color:#555;">Aucune course livreur sur cette période.</td></tr>';
  const restHtml = (!restObj && (a.restaurantBreakdown || []).length > 1)
    ? `<div class="sec"><div class="sec-title">Répartition restaurants</div>${a.restaurantBreakdown.map(r => `<div class="row"><span>${escapeHtml(r.restaurantName)} (${r.ordersCount})</span><strong>${r.totalRevenue.toFixed(2)} €</strong></div>`).join('')}</div>`
    : '';

  res.send(`<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8" /><title>Ticket Z Service — ${escapeHtml(scopeTitle)}</title>
  <style>
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Courier New',Courier,monospace; background:#e5e7eb; padding:18px; display:flex; justify-content:center; }
    .ticket { width:80mm; background:#fff; color:#000; padding:14px; box-shadow:0 6px 24px rgba(0,0,0,0.16); }
    .head { text-align:center; border-bottom:2px solid #000; padding-bottom:10px; margin-bottom:10px; }
    .ws { font-size:30px; font-weight:900; letter-spacing:6px; background:#111215; color:#f3e7d3; display:inline-block; padding:3px 16px; border-radius:4px; }
    .sec { border-top:1px dashed #000; padding:8px 0; margin-top:6px; font-size:12px; }
    .sec-title { font-weight:900; text-transform:uppercase; margin-bottom:5px; font-size:11.5px; }
    .row { display:flex; justify-content:space-between; margin:3px 0; }
    .row.big { font-size:15px; font-weight:900; border-top:2px solid #000; padding-top:6px; margin-top:6px; }
    table { width:100%; border-collapse:collapse; font-size:11.5px; }
    td { padding:3px 0; }
    .r { text-align:right; font-weight:700; }
    .no-print { text-align:center; margin-top:14px; }
    .btn { background:#111215; color:#fff; border:none; padding:9px 16px; border-radius:6px; cursor:pointer; font-family:sans-serif; font-weight:700; }
    @media print { body { background:#fff; padding:0; } .ticket { box-shadow:none; width:100%; } .no-print { display:none; } }
  </style></head><body><div class="ticket">
    <div class="head">
      <div class="ws">WS</div>
      <div style="font-weight:900;margin-top:6px;">TICKET Z — SERVICE DU JOUR</div>
      <div style="font-size:11.5px;font-weight:700;margin-top:2px;">${escapeHtml(scopeTitle)}</div>
      <div style="font-size:10.5px;">${escapeHtml(a.periodLabel)}</div>
      <div style="font-size:10px;margin-top:3px;">Édité le ${escapeHtml(new Date().toLocaleString('fr-FR'))}</div>
      ${a.period === 'service' ? `<div style="font-size:10px;">Début service : ${escapeHtml(new Date(a.serviceStartedAt).toLocaleString('fr-FR'))}</div>` : ''}
    </div>

    <div class="sec" style="border-top:none;padding-top:0;">
      <div class="sec-title">Chiffre d’affaires</div>
      <div class="row"><span>Commandes validées</span><strong>${a.ordersCount}</strong></div>
      <div class="row"><span>Commandes refusées</span><span>${a.cancelledCount}</span></div>
      <div class="row"><span>Sous-total brut</span><span>${a.grossSubtotal.toFixed(2)} €</span></div>
      <div class="row"><span>Remises (Promo+Fidélité)</span><span>-${a.totalDiscounts.toFixed(2)} €</span></div>
      <div class="row"><strong>NET PRODUITS (hors livr.)</strong><strong>${a.netProductRevenue.toFixed(2)} €</strong></div>
      <div class="row"><span>Frais de livraison</span><span>+${a.totalDeliveryFees.toFixed(2)} €</span></div>
      <div class="row big"><span>TOTAL TTC (avec livr.)</span><span>${a.totalRevenue.toFixed(2)} €</span></div>
    </div>

    ${restHtml}

    <div class="sec">
      <div class="sec-title">Estimation TVA (10%)</div>
      <div class="row"><span>Total HT</span><span>${a.revenueHT10.toFixed(2)} €</span></div>
      <div class="row"><span>TVA collectée (10%)</span><span>${a.vat10Amount.toFixed(2)} €</span></div>
    </div>

    <div class="sec">
      <div class="sec-title">Encaissements</div>
      <div class="row"><span>Espèces (${a.cashCount})</span><strong>${a.cashRevenue.toFixed(2)} €</strong></div>
      <div class="row"><span>CB / Apple Pay / SumUp (${a.onlineCount})</span><strong>${a.onlineRevenue.toFixed(2)} €</strong></div>
      <div class="row"><span>Virements RIB (${a.ribCount})</span><strong>${a.ribRevenue.toFixed(2)} €</strong></div>
    </div>

    <div class="sec">
      <div class="sec-title">Canaux &amp; Temps</div>
      <div class="row"><span>Livraison (${a.deliveryCount})</span><span>${a.deliveryRevenue.toFixed(2)} €</span></div>
      <div class="row"><span>Click &amp; Collect (${a.pickupCount})</span><span>${a.pickupRevenue.toFixed(2)} €</span></div>
      <div class="row"><span>Panier moy. (avec livr.)</span><span>${a.avgBasket.toFixed(2)} €</span></div>
      <div class="row"><span>Panier moy. (hors livr.)</span><span>${a.avgBasketWithoutDelivery.toFixed(2)} €</span></div>
      ${a.busiestHour ? `<div class="row"><span>Heure de pointe</span><strong>${a.busiestHour.hour} (${a.busiestHour.orders} cmd)</strong></div>` : ''}
    </div>

    <div class="sec">
      <div class="sec-title">Espèces livreurs à remettre</div>
      <table><tbody>${driversHtml}</tbody></table>
    </div>

    <div class="sec" style="text-align:center;font-size:11px;">
      <strong>Commande directe WS — 0 % commission</strong>
    </div>

    <div class="no-print"><button class="btn" onclick="window.print()">Imprimer / PDF Ticket Z</button></div>
  </div>${autoprint ? '<script>window.onload=()=>setTimeout(()=>window.print(),300);</script>' : ''}</body></html>`);
});

app.get('/api/admin/export/orders.csv', requireRole('admin'), async (req, res) => {
  const days = req.query.days ?? 'service';
  const restaurantId = req.query.restaurantId || 'all';
  const orders = await db.getOrdersForExport({
    period: days, restaurantId,
    fromDate: req.query.fromDate || null,
    toDate: req.query.toDate || null
  });
  const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Date', 'Heure exacte', 'N° Commande', 'Restaurant', 'Client', 'Téléphone', 'Type', 'Zone / Adresse', 'Livreur', 'Articles', 'Paiement', 'Statut', 'Sous-total (€)', 'Remise Promo (€)', 'Remise Fidélité (€)', 'Net Produits hors livr. (€)', 'Livraison (€)', 'Total TTC (€)', 'Billet client (€)', 'Monnaie à prévoir (€)', 'Espèces encaissées (€)', 'Monnaie rendue (€)', 'Certificat QR/PIN', 'Remis caisse'].join(';');
  const lines = orders.map(o => {
    const dt = new Date(o.createdAt);
    return [
      dt.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' }),
      dt.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      o.orderNumber,
      o.restaurantName,
      o.customerName,
      o.customerPhone,
      o.fulfillmentType === 'pickup' ? 'Click & Collect' : 'Livraison',
      o.fulfillmentType === 'pickup' ? 'Sur place' : (o.deliveryZoneName || o.address),
      o.cashCollectedByName || o.driver?.name || '',
      (o.items || []).map(i => `${i.qty}x ${i.name}`).join(' + '),
      o.paymentMethod,
      o.status,
      o.subtotal.toFixed(2).replace('.', ','),
      (o.promoDiscount || 0).toFixed(2).replace('.', ','),
      (o.loyaltyDiscount || 0).toFixed(2).replace('.', ','),
      Math.max(0, o.total - o.deliveryFee).toFixed(2).replace('.', ','),
      o.deliveryFee.toFixed(2).replace('.', ','),
      o.total.toFixed(2).replace('.', ','),
      (o.cashClientBill || 0).toFixed(2).replace('.', ','),
      (o.cashChangeToPrepare || 0).toFixed(2).replace('.', ','),
      (o.cashCollected || 0).toFixed(2).replace('.', ','),
      (o.cashChangeReturned || 0).toFixed(2).replace('.', ','),
      o.cashCertHash || '',
      o.paymentChannel === 'cash' ? (o.cashSettled ? 'OUI' : 'NON') : 'N/A'
    ].map(csvEsc).join(';');
  });

  const bom = '\uFEFF';
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="ws-compta-${restaurantId}-${days}.csv"`);
  res.send(bom + [header, ...lines].join('\r\n'));
});

app.get('/api/admin/users', requirePerm('canManageUsers'), async (req, res) => {
  res.json({ users: await db.getAllUsersWithStats() });
});

app.put('/api/admin/users/:id/permissions', requirePerm('canManageUsers'), async (req, res) => {
  try {
    const updated = await db.updateUserPermissions(req.params.id, {
      role: req.body.role,
      permissions: req.body.permissions
    });
    const users = await db.getAllUsersWithStats();
    realtime.emit('admin', 'users_updated', { users });
    res.json({ user: updated, users });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/admin/users/:id', requirePerm('canManageUsers'), async (req, res) => {
  try {
    await db.deleteUserAccount(req.params.id);
    const users = await db.getAllUsersWithStats();
    realtime.emit('admin', 'users_updated', { users });
    res.json({ deleted: true, users });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Upload d'image produit stocké en base de données (persistant sur Render Free + disque local)
app.post('/api/admin/upload-image', requirePerm('canManageMenu'), async (req, res) => {
  try {
    const dataUrl = String(req.body?.dataUrl || '');
    const match = dataUrl.match(/^data:(image\/(jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return res.status(400).json({ error: 'Format image non supporté (JPG, PNG ou WEBP requis).' });
    const mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    const ext = match[2] === 'jpeg' ? 'jpg' : match[2];
    const b64 = match[3];
    const buf = Buffer.from(b64, 'base64');
    if (buf.length > 4 * 1024 * 1024) return res.status(400).json({ error: 'Image trop lourde (4 Mo max).' });
    const filename = `prod-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    await db.saveMediaAsset(filename, mime, b64);
    try { fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf); } catch {}
    res.status(201).json({ url: `/uploads/${filename}` });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/admin/reviews/:id', requireRole('admin'), async (req, res) => {
  await db.deleteReview(req.params.id);
  const reviews = await db.getReviews(null);
  realtime.emit('admin', 'reviews_updated', { reviews });
  res.json({ deleted: true, reviews });
});

app.post('/api/admin/notifications/read', requireRole('admin'), async (req, res) => {
  const unread = await db.markAdminNotificationsRead(req.body?.id || null);
  res.json({ unreadNotifications: unread, notifications: await db.getAdminNotifications(60) });
});

app.post('/api/admin/notifications/test', requireRole('admin'), async (req, res) => {
  const store = await db.getStore();
  const baseUrl = await getBaseUrl(req);
  const notif = await db.addAdminNotification({
    type: 'test',
    title: 'Test Notification Commande Original’s',
    body: 'Votre système de notifications temps réel fonctionne.'
  });
  const external = await notifier.sendExternalPush({
    title: 'Test Original’s WS — Notifications actives',
    body: 'Vous recevrez une alerte instantanée sur chaque nouvelle commande client.',
    store,
    clickUrl: baseUrl
  });
  res.json({
    ok: true,
    notification: notif,
    notifications: await db.getAdminNotifications(60),
    unreadNotifications: await db.getUnreadNotificationCount(),
    external
  });
});

// Acceptation manuelle par le restaurateur (passe en Préparation + imprime le ticket + prévient client & livreur)
app.post('/api/admin/orders/:id/accept', requirePerm('canManageOrders'), async (req, res) => {
  const order = await db.getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Commande introuvable.' });
  if (!['PAID', 'CASH_ON_DELIVERY'].includes(order.paymentStatus)) {
    return res.status(400).json({ error: 'Paiement en ligne non reçu : impossible d’accepter tant que l’argent n’a pas été versé.' });
  }
  if (order.status !== 'AWAITING_ACCEPTANCE') {
    return res.status(400).json({ error: 'Cette commande a déjà été traitée.' });
  }
  const store = await db.getStore();
  const baseUrl = await getBaseUrl(req);
  const now = Date.now();
  const prepMs = (Number(store.prepMinutesBeforeLate) || 15) * 60 * 1000;
  const schedMs = order.scheduledFor ? new Date(order.scheduledFor).getTime() : null;
  const targetStatus = (schedMs && schedMs > now + prepMs) ? 'SCHEDULED' : 'PREPARING';
  const targetDue = schedMs ? Math.max(now + prepMs, schedMs) : now + prepMs;

  const accepted = await db.acceptOrderAtomic(order.id, targetStatus, new Date(targetDue).toISOString());
  if (!accepted) return res.status(400).json({ error: 'Impossible d’accepter cette commande.' });

  let printResult = { printed: false };
  if (accepted.status === 'PREPARING' && store.printer?.autoPrint) {
    const qrMeta = buildPaymentQrMeta(accepted, baseUrl);
    printResult = await printer.printKitchenTicket(accepted, qrMeta.driverScanUrl);
  }
  const fresh = await db.getOrderById(order.id);
  const enriched = await enrichOrderWithQr(fresh, baseUrl);
  realtime.emit(`order:${fresh.id}`, 'order_accepted', { order: enriched });
  realtime.emit(`order:${fresh.id}`, 'order_updated', { order: enriched });
  realtime.emit('admin', 'order_updated', { order: fresh, stats: await db.getTodayStats() });
  if (fresh.status === 'PREPARING' && fresh.fulfillmentType !== 'pickup') {
    realtime.emit('driver', 'order_new', { order: fresh });
  }
  await emitFleetSnapshot();
  res.json({ order: fresh, printResult });
});

// Remboursement automatique SumUp / Stripe si le restaurateur refuse une commande déjà payée en ligne
async function tryAutoRefundOrder(order) {
  if (!order || order.paymentStatus !== 'PAID' || !order.stripeSessionId) {
    return { attempted: false, ok: false, message: '' };
  }
  const store = await db.getStore();
  // Remboursement SumUp réel
  if (String(order.paymentMethod || '').toLowerCase().startsWith('sumup') && store.sumupApiKey) {
    try {
      const ckRes = await fetch(`https://api.sumup.com/v0.1/checkouts/${encodeURIComponent(order.stripeSessionId)}`, {
        headers: { Authorization: `Bearer ${store.sumupApiKey}` },
        signal: AbortSignal.timeout(8000)
      });
      const ck = await ckRes.json().catch(() => ({}));
      const txnId = ck.transaction_id || ck.transactions?.find(t => String(t.status || '').toUpperCase() === 'SUCCESSFUL')?.id || ck.transactions?.[0]?.id;
      if (!txnId) {
        return { attempted: true, ok: false, message: 'ID transaction SumUp introuvable — vérifiez et remboursez dans votre app SumUp.' };
      }
      const refRes = await fetch(`https://api.sumup.com/v0.1/me/refund/${encodeURIComponent(txnId)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${store.sumupApiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Number(order.total.toFixed(2)) }),
        signal: AbortSignal.timeout(8000)
      });
      if (refRes.ok || refRes.status === 204) {
        return { attempted: true, ok: true, message: `Client remboursé automatiquement (${order.total.toFixed(2)} €) via SumUp.` };
      }
      const errBody = await refRes.json().catch(() => ({}));
      return { attempted: true, ok: false, message: `Remboursement auto SumUp non effectué (${errBody.message || refRes.status}) — remboursez depuis votre app SumUp.` };
    } catch {
      return { attempted: true, ok: false, message: 'Erreur réseau remboursement SumUp — remboursez le client depuis votre app SumUp.' };
    }
  }
  // Remboursement Stripe réel
  if (String(order.stripeSessionId).startsWith('cs_') && store.stripeSecretKey) {
    try {
      const sRes = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(order.stripeSessionId)}`, {
        headers: { Authorization: `Bearer ${store.stripeSecretKey}` },
        signal: AbortSignal.timeout(8000)
      });
      const sess = await sRes.json().catch(() => ({}));
      if (!sess.payment_intent) {
        return { attempted: true, ok: false, message: 'PaymentIntent Stripe introuvable — remboursez depuis votre tableau de bord Stripe.' };
      }
      const p = new URLSearchParams();
      p.append('payment_intent', String(sess.payment_intent));
      const rRes = await fetch('https://api.stripe.com/v1/refunds', {
        method: 'POST',
        headers: { Authorization: `Bearer ${store.stripeSecretKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: p.toString(),
        signal: AbortSignal.timeout(8000)
      });
      if (rRes.ok) {
        return { attempted: true, ok: true, message: `Client remboursé automatiquement (${order.total.toFixed(2)} €) via Stripe.` };
      }
      return { attempted: true, ok: false, message: 'Remboursement auto Stripe échoué — remboursez depuis votre dashboard Stripe.' };
    } catch {
      return { attempted: true, ok: false, message: 'Erreur réseau remboursement Stripe — remboursez depuis votre dashboard Stripe.' };
    }
  }
  return { attempted: false, ok: false, message: '' };
}

// Refus manuel par le restaurateur (+ remboursement auto si payée en ligne sur SumUp / Stripe)
app.post('/api/admin/orders/:id/reject', requirePerm('canManageOrders'), async (req, res) => {
  const order = await db.getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Commande introuvable.' });
  const rejected = await db.rejectOrderAtomic(order.id);
  if (!rejected) return res.status(400).json({ error: 'Cette commande ne peut plus être refusée.' });
  const refund = await tryAutoRefundOrder(order);
  const enriched = await enrichOrderWithQr(rejected, await getBaseUrl(req));
  realtime.emit(`order:${rejected.id}`, 'order_rejected', { order: enriched, refund });
  realtime.emit(`order:${rejected.id}`, 'order_updated', { order: enriched });
  realtime.emit('admin', 'order_updated', { order: rejected, stats: await db.getTodayStats() });
  res.json({ order: rejected, refund });
});

// Test en direct de la connexion réelle à l'API SumUp avant de prendre de l'argent réel
app.post('/api/admin/payments/test-sumup', requirePerm('canManageStore'), async (req, res) => {
  try {
    const store = await db.getStore();
    if (!store.sumupApiKey || !store.sumupMerchantCode) {
      return res.status(400).json({ error: 'Enregistrez d’abord votre Code Marchand et votre Clé API SumUp (sup_sk_...), puis cliquez sur Tester.' });
    }
    const r = await fetch('https://api.sumup.com/v0.1/me', {
      headers: { Authorization: `Bearer ${store.sumupApiKey}` },
      signal: AbortSignal.timeout(8000)
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      return res.status(400).json({ error: `Clé API SumUp refusée par SumUp (${r.status}) : ${data.message || data.error_message || 'vérifiez votre clé sup_sk_...'}` });
    }
    const realCode = data.merchant_profile?.merchant_code || '';
    const companyName = data.merchant_profile?.company_name || data.account?.username || 'Compte SumUp';
    if (realCode && realCode.toUpperCase() !== store.sumupMerchantCode.toUpperCase()) {
      return res.status(400).json({
        error: `Clé API valide (${companyName}), mais votre Code Marchand SumUp réel est "${realCode}" (et non "${store.sumupMerchantCode}"). Corrigez-le et enregistrez.`
      });
    }
    res.json({
      ok: true,
      companyName,
      merchantCode: realCode || store.sumupMerchantCode,
      message: `Connexion SumUp confirmée en direct (${companyName} — ${realCode || store.sumupMerchantCode}). Prêt pour encaisser !`
    });
  } catch (err) {
    res.status(400).json({ error: 'Impossible de joindre api.sumup.com : ' + err.message });
  }
});

app.post('/api/admin/orders/:id/confirm-payment', requirePerm('canManageOrders'), async (req, res) => {
  const order = await db.getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Commande introuvable.' });
  const store = await db.getStore();
  const prepMs = (Number(store.prepMinutesBeforeLate) || 15) * 60 * 1000;
  const schedMs = order.scheduledFor ? new Date(order.scheduledFor).getTime() : null;
  const targetStatus = (schedMs && schedMs > Date.now() + prepMs) ? 'SCHEDULED' : 'PREPARING';
  const locked = await db.markOrderPaidAtomic(order.id, targetStatus);
  if (locked) await dispatchOrderToKitchen(locked, await getBaseUrl(req));
  res.json({ order: await db.getOrderById(order.id) });
});

app.post('/api/admin/security/unban', requirePerm('canManageStore'), (req, res) => {
  if (req.body?.ip) security.unbanIp(String(req.body.ip));
  res.json({ security: security.getSecurityReport() });
});

app.post('/api/admin/security/ban', requirePerm('canManageStore'), (req, res) => {
  if (req.body?.ip) security.banIpManual(String(req.body.ip), req.body.reason || 'Banni par ADMINSHOP');
  res.json({ security: security.getSecurityReport() });
});

app.put('/api/admin/store', requirePerm('canManageStore'), async (req, res) => {
  try {
    await db.updateStore(req.body);
    const [pubStore, safeAdmin] = await Promise.all([db.getPublicStore(), db.getSafeAdminStore()]);
    realtime.emit('public', 'store_updated', { store: pubStore });
    realtime.emit('admin', 'store_updated', { store: safeAdmin });
    res.json({ store: safeAdmin });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/admin/menu/:id/availability', requirePerm('canManageMenu'), async (req, res) => {
  const item = await db.toggleMenuItemAvailability(req.params.id, req.body.available);
  if (!item) return res.status(404).json({ error: 'Article introuvable.' });
  const [pubMenu, adminMenu] = await Promise.all([db.getMenuWithRatings(false), db.getMenuWithRatings(true)]);
  realtime.emit('public', 'menu_updated', { menu: pubMenu });
  realtime.emit('admin', 'menu_updated', { menu: adminMenu });
  res.json({ item, menu: adminMenu });
});

app.post('/api/admin/menu', requirePerm('canManageMenu'), async (req, res) => {
  const item = await db.upsertMenuItem(req.body);
  const [pubMenu, adminMenu] = await Promise.all([db.getMenuWithRatings(false), db.getMenuWithRatings(true)]);
  realtime.emit('public', 'menu_updated', { menu: pubMenu });
  realtime.emit('admin', 'menu_updated', { menu: adminMenu });
  res.status(201).json({ item, menu: adminMenu });
});

app.put('/api/admin/menu/:id', requirePerm('canManageMenu'), async (req, res) => {
  const item = await db.updateMenuItem(req.params.id, req.body);
  if (!item) return res.status(404).json({ error: 'Article introuvable.' });
  const [pubMenu, adminMenu] = await Promise.all([db.getMenuWithRatings(false), db.getMenuWithRatings(true)]);
  realtime.emit('public', 'menu_updated', { menu: pubMenu });
  realtime.emit('admin', 'menu_updated', { menu: adminMenu });
  res.json({ item, menu: adminMenu });
});

app.delete('/api/admin/menu/:id', requirePerm('canManageMenu'), async (req, res) => {
  await db.deleteMenuItem(req.params.id);
  const [pubMenu, adminMenu] = await Promise.all([db.getMenuWithRatings(false), db.getMenuWithRatings(true)]);
  realtime.emit('public', 'menu_updated', { menu: pubMenu });
  realtime.emit('admin', 'menu_updated', { menu: adminMenu });
  res.json({ deleted: true, menu: adminMenu });
});

app.post('/api/admin/polls', requireRole('admin'), async (req, res) => {
  try {
    const poll = await db.createPoll(req.body);
    realtime.emit('public', 'polls_updated', { polls: await db.getPolls(null, false) });
    res.status(201).json({ poll });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.delete('/api/admin/polls/:id', requireRole('admin'), async (req, res) => {
  await db.deletePoll(req.params.id);
  realtime.emit('public', 'polls_updated', { polls: await db.getPolls(null, false) });
  res.json({ deleted: true });
});

app.post('/api/admin/orders/:id/status', requirePerm('canManageOrders'), async (req, res) => {
  const order = await db.getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Introuvable.' });
  const { status } = req.body;
  if (!['SCHEDULED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].includes(status)) {
    return res.status(400).json({ error: 'Statut invalide.' });
  }
  if ((!['PAID', 'CASH_ON_DELIVERY'].includes(order.paymentStatus) || order.status === 'AWAITING_ACCEPTANCE') && status !== 'CANCELLED') {
    return res.status(400).json({ error: 'Acceptez d’abord cette commande (et vérifiez le paiement) avant de changer son statut.' });
  }
  let updated;
  if (status === 'DELIVERED' && order.paymentChannel === 'cash' && !order.cashCertHash) {
    const assignedDriver = order.driverId ? await db.getUserById(order.driverId) : null;
    updated = await db.certifyCashDelivery({
      orderId: order.id,
      driverUser: assignedDriver || { id: order.driverId || req.user.id, fullName: order.driver?.name || req.user.fullName },
      allowAdminBypass: true
    });
  } else {
    updated = await db.updateOrderFields(order.id, {
      status,
      isLate: status === 'PREPARING' ? order.isLate : false,
      deliveredAt: status === 'DELIVERED' ? new Date().toISOString() : order.deliveredAt
    });
  }
  const enriched = await enrichOrderWithQr(updated, await getBaseUrl(req));
  const cashReconciliation = await db.getCashReconciliation();
  realtime.emit(`order:${order.id}`, 'order_updated', { order: enriched });
  realtime.emit('admin', 'order_updated', { order: updated, stats: await db.getTodayStats(), cashReconciliation });
  realtime.emit('driver', 'order_updated', { order: updated });
  await emitFleetSnapshot();
  res.json({ order: updated, cashReconciliation });
});

// --- TICKET DE CAISSE CUISINE WS ---
app.get('/ticket/:id', requireRole('admin', 'driver'), async (req, res) => {
  const order = await db.getOrderById(req.params.id);
  if (!order) return res.status(404).send('Commande introuvable');
  if (!['PAID', 'CASH_ON_DELIVERY'].includes(order.paymentStatus)) {
    return res.status(403).send('Commande non acceptée : le paiement en ligne n’a pas encore été reçu.');
  }
  if (order.status === 'AWAITING_ACCEPTANCE' || order.status === 'PENDING_PAYMENT') {
    return res.status(403).send('Commande en attente d’acceptation manuelle : cliquez sur Accepter avant d’imprimer le ticket.');
  }
  const enriched = await enrichOrderWithQr(order, await getBaseUrl(req));
  const autoprint = req.query.autoprint === '1';
  const itemsHtml = order.items.map(it => `
    <tr>
      <td class="qty">${Number(it.qty)}x</td>
      <td class="name"><strong>${escapeHtml(it.name)}</strong>${it.instructions ? `<div class="inst">${escapeHtml(it.instructions)}</div>` : ''}</td>
      <td class="price">${(Number(it.price) * Number(it.qty)).toFixed(2)} €</td>
    </tr>
  `).join('');

  res.send(`<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8" /><title>Ticket ${escapeHtml(order.orderNumber)} — WS</title>
  <style>
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Courier New',Courier,monospace; background:#e5e7eb; padding:18px; display:flex; justify-content:center; }
    .ticket { width:80mm; background:#fff; color:#000; padding:14px; box-shadow:0 6px 24px rgba(0,0,0,0.18); }
    .ws-head { text-align:center; border-bottom:3px solid #000; padding-bottom:10px; margin-bottom:10px; }
    .ws-logo { font-size:44px; font-weight:900; letter-spacing:8px; background:#000; color:#fff; display:inline-block; padding:4px 20px; border-radius:4px; }
    .ws-sub { font-size:11px; font-weight:bold; margin-top:6px; }
    .order-box { text-align:center; border:2px solid #000; padding:8px; margin:10px 0; }
    .order-num { font-size:26px; font-weight:900; }
    .sched { background:#000; color:#fff; padding:5px; font-size:12px; font-weight:bold; text-align:center; margin:8px 0; }
    .meta { font-size:12px; line-height:1.5; border-bottom:1px dashed #000; padding-bottom:8px; margin-bottom:8px; }
    table { width:100%; border-collapse:collapse; font-size:13px; margin-bottom:10px; }
    td { padding:5px 0; vertical-align:top; }
    .qty { width:30px; font-weight:900; }
    .inst { font-size:11px; font-weight:bold; background:#f3f4f6; border-left:3px solid #000; padding:3px 5px; margin-top:3px; }
    .price { text-align:right; white-space:nowrap; font-weight:bold; }
    .totals { border-top:2px solid #000; border-bottom:2px solid #000; padding:8px 0; margin:10px 0; font-size:13px; }
    .trow { display:flex; justify-content:space-between; margin:3px 0; }
    .trow.big { font-size:18px; font-weight:900; margin-top:6px; }
    .qr-box { text-align:center; margin-top:10px; }
    .qr-box img { width:165px; height:165px; }
    .qr-note { font-size:11px; font-weight:bold; margin-top:4px; }
    .no-print { margin-top:14px; text-align:center; }
    .btn { background:#000; color:#fff; border:none; padding:10px 18px; border-radius:6px; cursor:pointer; font-family:sans-serif; font-weight:bold; }
    @media print { body { background:#fff; padding:0; } .ticket { box-shadow:none; width:100%; } .no-print { display:none; } }
  </style></head><body><div class="ticket">
    <div class="ws-head"><div class="ws-logo">WS</div><div class="ws-sub">TICKET CUISINE • ${order.paymentStatus === 'CASH_ON_DELIVERY' ? 'À ENCAISSER EN ESPÈCES' : 'COMMANDE PAYÉE'}</div></div>
    <div class="order-box"><div class="order-num">${escapeHtml(order.orderNumber)}</div><div><strong>${escapeHtml(order.restaurantName)}</strong></div>${order.fulfillmentType === 'pickup' ? '<div style="margin-top:6px;background:#000;color:#fff;padding:4px;font-weight:900;font-size:13px;">CLICK &amp; COLLECT — SUR PLACE</div>' : ''}</div>
    ${order.scheduledFor ? `<div class="sched">PLANIFIÉE : ${escapeHtml(new Date(order.scheduledFor).toLocaleString('fr-FR'))}</div>` : ''}
    <div class="meta">
      <div><strong>Date :</strong> ${escapeHtml(new Date(order.createdAt).toLocaleString('fr-FR'))}</div>
      <div><strong>Client :</strong> ${escapeHtml(order.customerName)}</div>
      <div><strong>Tél :</strong> ${escapeHtml(order.customerPhone)}</div>
      <div><strong>Adresse :</strong> ${escapeHtml(order.address)}</div>
      ${order.addressDetails ? `<div><strong>Accès :</strong> ${escapeHtml(order.addressDetails)}</div>` : ''}
      ${order.generalNotes ? `<div><strong>Note :</strong> ${escapeHtml(order.generalNotes)}</div>` : ''}
    </div>
    <table><tbody>${itemsHtml}</tbody></table>
    <div class="totals">
      <div class="trow"><span>Sous-total</span><span>${order.subtotal.toFixed(2)} €</span></div>
      <div class="trow"><span>Livraison</span><span>${order.deliveryFee.toFixed(2)} €</span></div>
      <div class="trow big"><span>${order.paymentStatus === 'CASH_ON_DELIVERY' ? 'À ENCAISSER (ESPÈCES)' : 'TOTAL PAYÉ'}</span><span>${order.total.toFixed(2)} €</span></div>
      ${order.paymentStatus === 'CASH_ON_DELIVERY' ? `<div class="trow" style="margin-top:5px;font-weight:bold;"><span>${order.cashClientBill > order.total ? `Billet client : ${order.cashClientBill.toFixed(2)} €` : 'Paiement espèces'}</span><span>${order.cashChangeToPrepare > 0 ? `Monnaie à prévoir : ${order.cashChangeToPrepare.toFixed(2)} €` : 'Compte exact'}</span></div>` : ''}
    </div>
    <div class="qr-box" style="border:2px solid ${order.paymentStatus === 'CASH_ON_DELIVERY' ? '#92400e' : '#14532d'};padding:9px;border-radius:6px;background:${order.paymentStatus === 'CASH_ON_DELIVERY' ? '#fffbeb' : '#f0fdf4'};">
      <div style="font-size:11px;font-weight:900;margin-bottom:6px;color:${order.paymentStatus === 'CASH_ON_DELIVERY' ? '#92400e' : '#14532d'};">${escapeHtml(enriched.qrPaymentLabel)}</div>
      <img src="${enriched.ticketQrDataUrl}" alt="QR Livreur" />
      <div class="qr-note">Sceau anti-vol : ${escapeHtml(order.cashQrSeal || '')}<br/>${order.paymentStatus === 'CASH_ON_DELIVERY' ? 'LIVREUR : SCANNER CE QR ESPÈCES + VALIDER AVEC PIN/QR CLIENT' : 'LIVREUR : SCANNER CE QR PAYÉ EN LIGNE (0,00 € À ENCAISSER)'}</div>
    </div>
    <div class="no-print"><button class="btn" onclick="window.print()">Imprimer ce ticket</button></div>
  </div>${autoprint ? '<script>window.onload=()=>setTimeout(()=>window.print(),300);</script>' : ''}</body></html>`);
});

// --- FACTURE / TICKET CLIENT WS ---
app.get('/invoice/:id', requireAuth, async (req, res) => {
  const order = await db.getOrderById(req.params.id);
  if (!order) return res.status(404).send('Commande introuvable');
  const canViewAny = req.user.role === 'admin' || req.user.role === 'driver' || req.user.permissions?.canDeliver || req.user.permissions?.canManageOrders;
  if (!canViewAny && order.userId !== req.user.id) return res.status(403).send('Accès interdit');
  const enriched = await enrichOrderWithQr(order, await getBaseUrl(req));
  const itemsHtml = order.items.map(it => `
    <tr>
      <td><strong>${Number(it.qty)}x ${escapeHtml(it.name)}</strong>${it.instructions ? `<div style="font-size:12px;color:#64748b;">${escapeHtml(it.instructions)}</div>` : ''}</td>
      <td style="text-align:right;font-weight:700;">${(Number(it.price) * Number(it.qty)).toFixed(2)} €</td>
    </tr>
  `).join('');
  res.send(`<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>Ticket ${escapeHtml(order.orderNumber)} — WS</title>
  <style>
    body { font-family:system-ui,sans-serif; background:#f1f5f9; padding:24px; color:#0f172a; }
    .inv { max-width:520px; margin:0 auto; background:#fff; border-radius:16px; padding:26px; box-shadow:0 12px 32px rgba(0,0,0,0.08); }
    .top { display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #0f172a; padding-bottom:14px; margin-bottom:18px; }
    .ws { background:#000; color:#fff; font-weight:900; font-size:22px; padding:4px 13px; border-radius:8px; letter-spacing:3px; }
    table { width:100%; border-collapse:collapse; margin:16px 0; }
    td { padding:8px 0; border-bottom:1px solid #e2e8f0; }
    .tot { font-size:18px; font-weight:900; display:flex; justify-content:space-between; margin-top:12px; }
    .qr { text-align:center; margin-top:20px; padding-top:16px; border-top:1px dashed #cbd5e1; }
    .btn { margin-top:16px; background:#000; color:#fff; border:none; padding:10px 18px; border-radius:10px; font-weight:700; cursor:pointer; }
    @media print { body { background:#fff; padding:0; } .inv { box-shadow:none; } .no-print { display:none; } }
  </style></head><body><div class="inv">
    <div class="top">
      <div><span class="ws">WS</span><div style="font-weight:800;margin-top:6px;">${escapeHtml(order.restaurantName)}</div></div>
      <div style="text-align:right;font-size:13px;"><strong>TICKET ${escapeHtml(order.orderNumber)}</strong><br/>${escapeHtml(new Date(order.createdAt).toLocaleString('fr-FR'))}<br/><span style="color:${order.paymentStatus === 'PAID' ? '#15803d' : '#b45309'};font-weight:700;">${order.paymentStatus === 'CASH_ON_DELIVERY' ? 'ESPÈCES À LA LIVRAISON' : (order.paymentStatus === 'AWAITING_TRANSFER' ? 'VIREMENT RIB EN ATTENTE' : 'PAYÉE (' + escapeHtml(order.paymentMethod.toUpperCase()) + ')')}</span></div>
    </div>
    <div style="font-size:13px;line-height:1.6;"><strong>Client :</strong> ${escapeHtml(order.customerName)} (${escapeHtml(order.customerPhone)})<br/><strong>Livraison :</strong> ${escapeHtml(order.address)} ${order.addressDetails ? '• ' + escapeHtml(order.addressDetails) : ''}</div>
    <table><tbody>${itemsHtml}</tbody></table>
    <div style="display:flex;justify-content:space-between;font-size:14px;color:#475569;"><span>Sous-total</span><span>${order.subtotal.toFixed(2)} €</span></div>
    <div style="display:flex;justify-content:space-between;font-size:14px;color:#475569;margin-top:4px;"><span>Livraison</span><span>${order.deliveryFee.toFixed(2)} €</span></div>
    <div class="tot"><span>${order.paymentStatus === 'CASH_ON_DELIVERY' ? 'TOTAL À RÉGLER EN ESPÈCES' : (order.paymentStatus === 'AWAITING_TRANSFER' ? 'TOTAL À VIRER (RIB)' : 'TOTAL TTC PAYÉ')}</span><span>${order.total.toFixed(2)} €</span></div>
    ${order.paymentStatus === 'CASH_ON_DELIVERY' && order.cashClientBill > order.total ? `<div style="margin-top:8px;padding:8px 10px;border-radius:8px;background:#fffbeb;border:1px solid #f59e0b;font-size:12.5px;color:#92400e;"><strong>Billet prévu :</strong> ${order.cashClientBill.toFixed(2)} € • <strong>Monnaie à recevoir du livreur :</strong> ${order.cashChangeToPrepare.toFixed(2)} €</div>` : ''}
    ${order.paymentStatus === 'CASH_ON_DELIVERY' && order.cashCertHash ? `<div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:#f0fdf4;border:1px solid #16a34a;font-size:12.5px;color:#14532d;"><strong>✓ Encaissement espèces certifié</strong><br/>Livreur : <strong>${escapeHtml(order.cashCollectedByName || order.driver?.name || 'Livreur WS')}</strong> • Reçu : ${order.cashReceivedFromClient.toFixed(2)} € • Monnaie rendue : ${order.cashChangeReturned.toFixed(2)} €<br/>Certificat : <strong>${escapeHtml(order.cashCertHash)}</strong></div>` : ''}
    <div class="qr" style="background:${order.paymentStatus === 'CASH_ON_DELIVERY' ? '#fffbeb' : '#f0fdf4'};border:1.5px solid ${order.paymentStatus === 'CASH_ON_DELIVERY' ? '#d97706' : '#16a34a'};border-radius:12px;padding:14px;">
      <div style="font-size:12px;font-weight:800;color:${order.paymentStatus === 'CASH_ON_DELIVERY' ? '#92400e' : '#14532d'};margin-bottom:8px;">${escapeHtml(enriched.qrPaymentLabel)}</div>
      <img src="${enriched.clientQrDataUrl}" width="170" alt="QR Ticket" />
      ${order.paymentStatus === 'CASH_ON_DELIVERY' ? `<div style="margin-top:8px;font-size:13px;font-weight:800;color:#92400e;">Code certification client : <span style="letter-spacing:3px;font-size:17px;background:#fef3c7;padding:2px 8px;border-radius:6px;">${escapeHtml(order.cashConfirmCode || '')}</span></div><div style="font-size:11.5px;color:#78350f;margin-top:5px;">Présentez ce QR Espèces ou ce code au livreur uniquement après avoir réglé ${order.total.toFixed(2)} € et reçu votre monnaie.</div>` : `<div style="font-size:12px;color:#14532d;margin-top:6px;">Commande déjà payée en ligne (0,00 € à régler) — QR de clôture livraison.</div>`}
      <div style="font-size:10.5px;color:#64748b;margin-top:4px;">Sceau cryptographique : ${escapeHtml(order.cashQrSeal || '')}</div>
      <div class="no-print"><button class="btn" onclick="window.print()">Imprimer / Enregistrer PDF</button></div>
    </div>
  </div></body></html>`);
});

// --- APPLICATION UNIQUE UNIFIÉE (SPA) ---
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// --- SURVEILLANCE AUTOMATIQUE ---
setInterval(async () => {
  try {
    const store = await db.getStore();
    const now = Date.now();
    const prepMs = (Number(store.prepMinutesBeforeLate) || 15) * 60 * 1000;

    if (!store.isOpen && store.scheduledOpenAt) {
      const openTime = new Date(store.scheduledOpenAt).getTime();
      if (!Number.isNaN(openTime) && now >= openTime) {
        await db.updateStore({ isOpen: true, scheduledOpenAt: null });
        realtime.emit('public', 'store_updated', { store: await db.getPublicStore() });
        realtime.emit('admin', 'store_updated', { store: await db.getSafeAdminStore() });
      }
    }

    const allRests = await db.getRestaurants(true);
    let anyRestOpened = false;
    for (const r of allRests) {
      if (!r.isOpen && r.scheduledOpenAt) {
        const ot = new Date(r.scheduledOpenAt).getTime();
        if (!Number.isNaN(ot) && now >= ot) {
          await db.updateRestaurant(r.id, { isOpen: true, scheduledOpenAt: null });
          anyRestOpened = true;
        }
      }
    }
    if (anyRestOpened) {
      realtime.emit('public', 'restaurants_updated', { restaurants: await db.getRestaurants(false) });
      realtime.emit('admin', 'restaurants_updated', { restaurants: await db.getRestaurants(true) });
    }

    const active = await db.getActiveKitchenAndScheduledOrders();
    const lateOrderNumbers = [];

    for (const order of active) {
      if (order.status === 'SCHEDULED' && order.scheduledFor) {
        const startPrepAt = new Date(order.scheduledFor).getTime() - prepMs;
        if (now >= startPrepAt) {
          const promoted = await db.updateOrderFields(order.id, { status: 'PREPARING' });
          await dispatchOrderToKitchen(promoted, process.env.RENDER_EXTERNAL_URL || store.baseUrl || `http://localhost:${DEFAULT_PORT}`);
        }
      } else if (order.status === 'PREPARING' && order.dueAt) {
        const due = new Date(order.dueAt).getTime();
        if (!Number.isNaN(due) && now > due) {
          if (!order.isLate) await db.updateOrderFields(order.id, { isLate: true });
          lateOrderNumbers.push({ orderId: order.id, orderNumber: order.orderNumber });
        }
      }
    }

    if (lateOrderNumbers.length > 0) {
      realtime.emit('admin', 'orders_late_batch', { lateOrders: lateOrderNumbers });
    }
  } catch (err) {
    console.error('[CRON]', err.message);
  }
}, 10000);

async function startServer(port) {
  await db.init();
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`\n🚀 Original’s WS (${db.getDbMode().toUpperCase()}) prêt sur http://localhost:${port}\n`);
  });
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && !process.env.PORT) {
      startServer(port + 1);
    } else {
      console.error(err);
      process.exit(1);
    }
  });
}

startServer(DEFAULT_PORT);
