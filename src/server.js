const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const QRCode = require('qrcode');
const db = require('./db');
const realtime = require('./realtime');
const printer = require('./printer');
const security = require('./security');
const notifier = require('./notifier');
const v2Catalog = require('./v2Catalog');
const dispatchEngine = require('./dispatchEngine');
const inventory = require('./inventory');

const app = express();
const DEFAULT_PORT = Number(process.env.PORT) || 3200;
const UPLOADS_DIR = path.join(__dirname, '..', 'public', 'uploads');
try { if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true }); } catch {}

app.set('trust proxy', 1);
const bigJson = express.json({ limit: '18mb' });
const smallJson = express.json({ limit: '5mb' });
app.use((req, res, next) => (req.path === '/api/admin/upload-media' ? bigJson : smallJson)(req, res, next));
app.use(security.securityHeadersAndShield);

// Compression Gzip native haute performance (divise le poids JSON/HTML/JS/CSS par ~4 sans dépendance externe)
app.use((req, res, next) => {
  if (req.path === '/api/events' || req.path.startsWith('/uploads/')) return next();
  const ae = String(req.headers['accept-encoding'] || '');
  if (!ae.includes('gzip')) return next();

  const origJson = res.json.bind(res);
  res.json = (body) => {
    const str = JSON.stringify(body);
    if (str.length < 1024) return origJson(body);
    zlib.gzip(Buffer.from(str, 'utf8'), { level: 4 }, (err, gz) => {
      if (err || res.headersSent) return origJson(body);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', gz.length);
      res.end(gz);
    });
    return res;
  };
  next();
});

// Health check (Render + UptimeRobot ping pour garder le site éveillé 24h/24)
app.get('/health', (req, res) => {
  res.json({ ok: true, db: db.getDbMode(), sse: realtime.getStats().totalClients, time: new Date().toISOString() });
});

// Images uploadées servies depuis le cache RAM / base de données (persistantes & ultra-rapides)
app.get('/uploads/:filename', async (req, res, next) => {
  const fname = path.basename(String(req.params.filename || ''));
  if (!/^[a-zA-Z0-9._-]+$/.test(fname)) return res.status(400).end();
  try {
    const asset = await db.getMediaAsset(fname);
    if (asset) {
      const buf = asset.buffer || Buffer.from(asset.data_b64, 'base64');
      res.setHeader('Content-Type', asset.mime_type);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
      const range = String(req.headers.range || '').match(/^bytes=(\d*)-(\d*)$/);
      if (range && (range[1] || range[2])) {
        let start = range[1] ? parseInt(range[1], 10) : buf.length - parseInt(range[2], 10);
        let end = range[1] && range[2] ? parseInt(range[2], 10) : buf.length - 1;
        start = Math.max(0, start); end = Math.min(buf.length - 1, end);
        if (start > end || start >= buf.length) {
          res.setHeader('Content-Range', `bytes */${buf.length}`);
          return res.status(416).end();
        }
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${buf.length}`);
        res.setHeader('Content-Length', end - start + 1);
        return res.end(buf.subarray(start, end + 1));
      }
      res.setHeader('Content-Length', buf.length);
      return res.end(buf);
    }
  } catch {}
  next();
});

app.use(express.static(path.join(__dirname, '..', 'public'), {
  index: false,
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

// Cache géocodage RAM (max 1 000 adresses, TTL 24h) + API Adresse France (50+ req/s) avec fallback Nominatim
const geoCache = new Map();
function geoCacheGet(key) {
  const hit = geoCache.get(key);
  if (!hit) return undefined;
  if (Date.now() > hit.exp) { geoCache.delete(key); return undefined; }
  return hit.val;
}
function geoCacheSet(key, val) {
  if (geoCache.size >= 1000) {
    const first = geoCache.keys().next().value;
    if (first) geoCache.delete(first);
  }
  geoCache.set(key, { val, exp: Date.now() + 24 * 60 * 60 * 1000 });
}

async function geocodeAddress(address) {
  const clean = String(address || '').trim();
  if (clean.length < 4) return null;
  const key = 'fwd:' + clean.toLowerCase();
  const cached = geoCacheGet(key);
  if (cached !== undefined) return cached;

  // 1. API Adresse officielle France (rapide, sans blocage 1 req/s, ultra précise sur Metz)
  try {
    const banUrl = `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(clean)}&limit=1`;
    const r = await fetch(banUrl, { signal: AbortSignal.timeout(2500) });
    if (r.ok) {
      const d = await r.json();
      const coords = d?.features?.[0]?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length === 2) {
        const res = { lat: Number(coords[1]), lng: Number(coords[0]) };
        geoCacheSet(key, res);
        return res;
      }
    }
  } catch {}

  // 2. Fallback OpenStreetMap Nominatim
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(clean)}`;
    const r = await fetch(url, {
      headers: { 'User-Agent': 'WS-Originals-Delivery/2.3' },
      signal: AbortSignal.timeout(3000)
    });
    const data = await r.json();
    if (Array.isArray(data) && data[0]) {
      const res = { lat: Number(data[0].lat), lng: Number(data[0].lon) };
      geoCacheSet(key, res);
      return res;
    }
  } catch {}
  return null;
}

async function reverseGeocode(lat, lng) {
  const rLat = Number(lat).toFixed(4);
  const rLng = Number(lng).toFixed(4);
  const key = `rev:${rLat},${rLng}`;
  const cached = geoCacheGet(key);
  if (cached !== undefined) return cached;

  try {
    const banUrl = `https://api-adresse.data.gouv.fr/reverse/?lon=${encodeURIComponent(lng)}&lat=${encodeURIComponent(lat)}`;
    const r = await fetch(banUrl, { signal: AbortSignal.timeout(2500) });
    if (r.ok) {
      const d = await r.json();
      const label = d?.features?.[0]?.properties?.label;
      if (label) {
        geoCacheSet(key, label);
        return label;
      }
    }
  } catch {}

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;
    const r = await fetch(url, {
      headers: { 'User-Agent': 'WS-Originals-Delivery/2.3' },
      signal: AbortSignal.timeout(3000)
    });
    const data = await r.json();
    if (data && data.address) {
      const a = data.address;
      const road = [a.house_number, a.road || a.pedestrian || a.suburb].filter(Boolean).join(' ');
      const city = [a.postcode, a.city || a.town || a.village].filter(Boolean).join(' ');
      const label = [road, city].filter(Boolean).join(', ') || data.display_name;
      geoCacheSet(key, label);
      return label;
    }
  } catch {}
  return null;
}

async function enrichOrderWithQr(order, baseUrl) {
  if (!order) return null;
  const driverScanUrl = `${baseUrl}/?ticket=${order.ticketQrToken}`;
  const clientCloseUrl = `${baseUrl}/?complete=${order.clientQrToken}`;
  const [ticketQrDataUrl, clientQrDataUrl] = await Promise.all([
    QRCode.toDataURL(driverScanUrl, { width: 240, margin: 1 }),
    QRCode.toDataURL(clientCloseUrl, { width: 240, margin: 1 })
  ]);
  return { ...order, driverScanUrl, clientCloseUrl, ticketQrDataUrl, clientQrDataUrl };
}

async function dispatchOrderToKitchen(order, baseUrl) {
  const store = await db.getStore();
  const driverScanUrl = `${baseUrl}/?ticket=${order.ticketQrToken}`;
  let printResult = { printed: false };
  if (order.status === 'PREPARING') {
    inventory.deductStockForOrder(order).catch(() => {});
  }
  // N'imprime JAMAIS avant acceptation manuelle (status === 'PREPARING')
  if (order.status === 'PREPARING' && store.printer?.autoPrint) {
    printResult = await printer.printKitchenTicket(order, driverScanUrl);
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
  const [stats, unreadNotifications] = await Promise.all([
    db.getTodayStats(),
    db.getUnreadNotificationCount()
  ]);
  realtime.emit('admin', 'order_new', {
    order: fresh,
    printResult,
    stats,
    notification: notif,
    unreadNotifications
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

let fleetEmitTimer = null;
let lastFleetEmitAt = 0;
async function emitFleetSnapshot({ notifyDrivers = true, immediate = false } = {}) {
  const now = Date.now();
  if (!immediate && (now - lastFleetEmitAt) < 1500) {
    if (!fleetEmitTimer) {
      fleetEmitTimer = setTimeout(async () => {
        fleetEmitTimer = null;
        try { await emitFleetSnapshot({ notifyDrivers, immediate: true }); } catch {}
      }, 1500);
    }
    return null;
  }
  lastFleetEmitAt = now;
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
  const [store, freshUser, allDelivery] = await Promise.all([
    db.getStore(),
    db.getUserById(driverUser.id),
    db.getDriverActiveOrders()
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
      distanceToRestoKm: distToResto
    },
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
  const fleet = (await emitFleetSnapshot({ immediate: true })) || await computeFleetSnapshot();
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

// --- BOOTSTRAP UNIFIÉ V2 ---
app.get('/api/bootstrap', async (req, res) => {
  try {
    const user = await db.getUserByToken(getAuthToken(req));
    const isAdmin = user?.role === 'admin';
    const [store, menu, polls, reviews, myOrders, loyalty] = await Promise.all([
      db.getPublicStore(),
      db.getMenuWithRatings(isAdmin),
      db.getPolls(user?.id || null, isAdmin),
      isAdmin ? db.getReviews(null) : Promise.resolve([]),
      user ? db.getUserOrders(user.id) : Promise.resolve([]),
      user ? db.getUserLoyalty(user.id) : Promise.resolve(null)
    ]);
    res.json({ store, menu, polls, reviews, user, myOrders, loyalty, v2Catalog: v2Catalog.getPublicV2Catalog() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- DEVIS PANIER EN DIRECT V2 (Menus, Extras, Zones Metz, Promos, Fidélité) ---
app.post('/api/quote', async (req, res) => {
  try {
    const user = await db.getUserByToken(getAuthToken(req));
    const quote = await db.quoteOrder({
      user,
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

// --- AUTHENTIFICATION ---
app.post('/api/auth/register', security.rateLimit('register', 25, 10 * 60 * 1000), async (req, res) => {
  try {
    let { lat, lng, address } = req.body;
    if ((lat == null || lng == null) && address) {
      const geo = await geocodeAddress(address);
      if (geo) { lat = geo.lat; lng = geo.lng; }
    }
    const created = await db.registerClient({ ...req.body, lat, lng });
    const notif = await db.addAdminNotification({
      type: 'user',
      title: `Nouveau client inscrit : ${created.user.fullName}`,
      body: `${created.user.phone} • ${created.user.address}`
    });
    realtime.emit('admin', 'user_registered', {
      user: { ...created.user, ordersCount: 0, totalSpent: 0, lastOrderAt: null },
      notification: notif,
      unreadNotifications: await db.getUnreadNotificationCount()
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/login', security.rateLimit('login', 30, 5 * 60 * 1000), async (req, res) => {
  try {
    const appContext = ['client', 'manager', 'driver'].includes(req.body?.appContext) ? req.body.appContext : 'client';
    const result = await db.loginAccount({
      identifier: req.body.identifier || req.body.phone || req.body.username,
      password: req.body.password
    });
    const u = result.user;
    const p = u?.permissions || {};
    const isAdminAcct = u.role === 'admin' || p.canManageOrders || p.canManageMenu || p.canManageStore || p.canManageUsers;
    const isDriverAcct = !isAdminAcct && (u.role === 'driver' || Boolean(p.canDeliver));

    if (appContext === 'client') {
      if (isAdminAcct) {
        await db.logoutToken(result.token);
        return res.status(403).json({ error: 'Connexion impossible ici : utilisez l’application dédiée WS Manager (/manager) pour ce compte administrateur.' });
      }
      if (isDriverAcct) {
        await db.logoutToken(result.token);
        return res.status(403).json({ error: 'Connexion impossible ici : utilisez l’application dédiée WS Driver (/driver) pour ce compte livreur.' });
      }
    } else if (appContext === 'manager' && !isAdminAcct) {
      await db.logoutToken(result.token);
      return res.status(403).json({ error: 'Accès réservé aux comptes administrateurs WS Manager.' });
    } else if (appContext === 'driver' && !isDriverAcct) {
      await db.logoutToken(result.token);
      return res.status(403).json({ error: 'Accès réservé aux comptes livreurs WS Driver.' });
    }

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
    const review = await db.addReview({ menuItemId: req.body.menuItemId || null, user: req.user, rating: req.body.rating, comment: req.body.comment });
    const allAdminReviews = await db.getReviews(null);
    const fullRev = allAdminReviews.find(r => r.id === review.id) || review;
    const notif = await db.addAdminNotification({
      type: 'review',
      title: `Nouvel avis privé (${review.rating}/5) de ${req.user.fullName}`,
      body: `${fullRev.itemName ? `[${fullRev.itemName}] ` : ''}${review.comment}`
    });
    realtime.emit('admin', 'review_new', {
      review: fullRev,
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

// --- PAIEMENT & COMMANDE V2 (Menus, Extras, Click & Collect, Zones Metz, Promos, Fidélité, Espèces, Revolut, Stripe) ---
app.post('/api/orders/checkout', requireAuth, requirePerm('canOrder'), security.inspectCheckoutAntiCheat, async (req, res) => {
  try {
    const { items, generalNotes, scheduledFor, paymentMethod, fulfillmentType = 'delivery', promoCode = '', loyaltyRewardId = '' } = req.body;
    const store = await db.getStore();
    const baseUrl = await getBaseUrl(req);

    if (!store.isOpen && !scheduledFor) {
      return res.status(400).json({ error: 'La boutique est fermée pour les commandes immédiates. Planifiez votre commande en avance !' });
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
      user: req.user, items, generalNotes, scheduledFor,
      fulfillmentType, promoCode, loyaltyRewardId, clientLat, clientLng
    };

    const provider = store.paymentProvider || (store.stripeSecretKey ? 'stripe' : 'test');

    // MODE ESPÈCES (à la livraison ou au comptoir Click & Collect)
    if (paymentMethod === 'cash') {
      if (store.allowCashPayment === false) {
        return res.status(400).json({ error: 'Le paiement en espèces est temporairement désactivé.' });
      }
      const changeNote = req.body.cashChangeFor ? ` [Monnaie à prévoir sur ${String(req.body.cashChangeFor).slice(0, 20)}]` : '';
      const order = await db.createOrder({
        ...commonOpts,
        generalNotes: (generalNotes ? String(generalNotes).trim() : '') + changeNote,
        paymentMethod: fulfillmentType === 'pickup' ? 'espèces au comptoir' : 'espèces à la livraison',
        paymentStatus: 'CASH_ON_DELIVERY'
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
        unreadNotifications: await db.getUnreadNotificationCount()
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
    msg = await db.addOrderMessage(order.id, {
      sender: 'driver', senderName: driver.name,
      text: `Bonjour ${order.customerName}, j’ai récupéré votre commande ${order.orderNumber}, je suis en route.`
    });
  }

  const fresh = await db.getOrderById(order.id);
  const enriched = await enrichOrderWithQr(fresh, await getBaseUrl(req));
  if (!alreadyOutWithMe) {
    realtime.emit(`order:${order.id}`, 'driver_on_the_way', { order: enriched });
    if (msg) realtime.emit(`order:${order.id}`, 'chat_message', { orderId: order.id, message: msg });
  }
  realtime.emit(`order:${order.id}`, 'order_updated', { order: enriched });
  realtime.emit('admin', 'order_updated', { order: fresh, stats: await db.getTodayStats() });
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
  const order = await db.getOrderByClientToken(req.params.clientQrToken);
  if (!order) return res.status(404).json({ error: 'QR Code client invalide.' });
  await db.updateOrderFields(order.id, { status: 'DELIVERED', isLate: false, routeStopIndex: 0, deliveredAt: new Date().toISOString() });
  if (order.driverId) await reindexDriverRouteStops(order.driverId);
  const msg = await db.addOrderMessage(order.id, {
    sender: 'driver', senderName: order.driver?.name || req.user.fullName,
    text: `Commande ${order.orderNumber} livrée et clôturée. Bon appétit !`
  });
  const fresh = await db.getOrderById(order.id);
  const enriched = await enrichOrderWithQr(fresh, await getBaseUrl(req));
  realtime.emit(`order:${order.id}`, 'order_delivered', { order: enriched });
  realtime.emit(`order:${order.id}`, 'chat_message', { orderId: order.id, message: msg });
  realtime.emit(`order:${order.id}`, 'order_updated', { order: enriched });
  realtime.emit('admin', 'order_updated', { order: fresh });
  realtime.emit('driver', 'order_updated', { order: fresh });
  await emitFleetSnapshot();
  res.json({ order: enriched });
});

// --- ESPACE ADMINSHOP V2 ---
app.get('/api/admin/state', requireRole('admin'), async (req, res) => {
  try {
    const [store, menu, orders, users, polls, reviews, notifications, unreadNotifications, stats, promos, analytics, fleet] = await Promise.all([
      db.getSafeAdminStore(),
      db.getMenuWithRatings(true),
      db.getRecentPaidOrders(100),
      db.getAllUsersWithStats(),
      db.getPolls(req.user.id, true),
      db.getReviews(null),
      db.getAdminNotifications(60),
      db.getUnreadNotificationCount(),
      db.getTodayStats(),
      db.getPromoCodes(),
      db.getAdvancedAnalytics('service'),
      computeFleetSnapshot()
    ]);
    res.json({ store, menu, orders, users, polls, reviews, notifications, unreadNotifications, stats, promos, analytics, fleet, security: security.getSecurityReport() });
  } catch (err) {
    res.status(500).json({ error: err.message });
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
    const fleet = (await emitFleetSnapshot({ immediate: true })) || await computeFleetSnapshot();
    res.json({ ok: true, order: fresh, fleet });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/fleet/create-driver', requirePerm('canManageUsers'), async (req, res) => {
  try {
    const drv = await db.createDriverAccount(req.body);
    const [users, fleet] = await Promise.all([db.getAllUsersWithStats(), emitFleetSnapshot({ immediate: true })]);
    realtime.emit('admin', 'users_updated', { users });
    res.status(201).json({ driver: drv, users, fleet: fleet || await computeFleetSnapshot() });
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

// Statistiques avancées, Clôture de Service (Ticket Z) & Export Comptabilité CSV (Excel FR)
app.get('/api/admin/analytics', requireRole('admin'), async (req, res) => {
  res.json(await db.getAdvancedAnalytics(req.query.days ?? 'service'));
});

app.post('/api/admin/service/start-new', requirePerm('canManageOrders'), async (req, res) => {
  try {
    const shift = await db.startNewServiceShift();
    const [stats, analytics, store] = await Promise.all([
      db.getTodayStats(),
      db.getAdvancedAnalytics('service'),
      db.getSafeAdminStore()
    ]);
    realtime.emit('admin', 'store_updated', { store });
    res.json({ ok: true, ...shift, stats, analytics, store });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/admin/service/ticket-z', requireRole('admin'), async (req, res) => {
  const period = req.query.days || 'service';
  const [store, a] = await Promise.all([db.getStore(), db.getAdvancedAnalytics(period)]);
  const autoprint = req.query.autoprint === '1';
  const driversHtml = (a.driverBreakdown || []).length
    ? a.driverBreakdown.map(d => `
        <tr>
          <td>${escapeHtml(d.driverName)} (${d.deliveriesCount} cmd)</td>
          <td class="r">${d.cashToHandIn.toFixed(2)} €</td>
        </tr>`).join('')
    : '<tr><td colspan="2" style="color:#555;">Aucune course livreur sur cette période.</td></tr>';

  res.send(`<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8" /><title>Ticket Z — ${escapeHtml(store.restaurantName)}</title>
  <style>
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Courier New',Courier,monospace; background:#e5e7eb; padding:18px; display:flex; justify-content:center; }
    .ticket { width:80mm; background:#fff; color:#000; padding:14px; box-shadow:0 6px 24px rgba(0,0,0,0.16); }
    .head { text-align:center; border-bottom:2px solid #000; padding-bottom:10px; margin-bottom:10px; }
    .ws { font-size:32px; font-weight:900; letter-spacing:6px; background:#000; color:#fff; display:inline-block; padding:3px 16px; border-radius:4px; }
    .sec { border-top:1px dashed #000; padding:8px 0; margin-top:6px; font-size:12px; }
    .sec-title { font-weight:900; text-transform:uppercase; margin-bottom:5px; font-size:11.5px; }
    .row { display:flex; justify-content:space-between; margin:3px 0; }
    .row.big { font-size:15px; font-weight:900; border-top:2px solid #000; padding-top:6px; margin-top:6px; }
    table { width:100%; border-collapse:collapse; font-size:11.5px; }
    td { padding:3px 0; }
    .r { text-align:right; font-weight:700; }
    .no-print { text-align:center; margin-top:14px; }
    .btn { background:#000; color:#fff; border:none; padding:9px 16px; border-radius:6px; cursor:pointer; font-family:sans-serif; font-weight:700; }
    @media print { body { background:#fff; padding:0; } .ticket { box-shadow:none; width:100%; } .no-print { display:none; } }
  </style></head><body><div class="ticket">
    <div class="head">
      <div class="ws">WS</div>
      <div style="font-weight:900;margin-top:6px;">TICKET Z — CLÔTURE CAISSE</div>
      <div style="font-size:11px;margin-top:2px;">${escapeHtml(store.restaurantName)}</div>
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
      <div class="sec-title">Canaux</div>
      <div class="row"><span>Livraison (${a.deliveryCount})</span><span>${a.deliveryRevenue.toFixed(2)} €</span></div>
      <div class="row"><span>Click &amp; Collect (${a.pickupCount})</span><span>${a.pickupRevenue.toFixed(2)} €</span></div>
      <div class="row"><span>Panier moy. (avec livr.)</span><span>${a.avgBasket.toFixed(2)} €</span></div>
      <div class="row"><span>Panier moy. (hors livr.)</span><span>${a.avgBasketWithoutDelivery.toFixed(2)} €</span></div>
    </div>

    <div class="sec">
      <div class="sec-title">Espèces livreurs à remettre</div>
      <table><tbody>${driversHtml}</tbody></table>
    </div>

    <div class="sec" style="text-align:center;font-size:11px;">
      <strong>Économie vs Uber Eats (30%)</strong><br/>+${a.uberEatsSaved30.toFixed(2)} € conservés en direct
    </div>

    <div class="no-print"><button class="btn" onclick="window.print()">Imprimer / PDF Ticket Z</button></div>
  </div>${autoprint ? '<script>window.onload=()=>setTimeout(()=>window.print(),300);</script>' : ''}</body></html>`);
});

app.get('/api/admin/export/orders.csv', requireRole('admin'), async (req, res) => {
  const days = req.query.days ?? 'service';
  const orders = await db.getOrdersForExport(days);
  const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Date', 'N° Commande', 'Client', 'Téléphone', 'Type', 'Zone / Adresse', 'Livreur', 'Articles', 'Paiement', 'Statut', 'Sous-total (€)', 'Remise Promo (€)', 'Remise Fidélité (€)', 'Net Produits hors livr. (€)', 'Livraison (€)', 'Total TTC (€)'].join(';');
  const lines = orders.map(o => [
    new Date(o.createdAt).toLocaleString('fr-FR'),
    o.orderNumber,
    o.customerName,
    o.customerPhone,
    o.fulfillmentType === 'pickup' ? 'Click & Collect' : 'Livraison',
    o.fulfillmentType === 'pickup' ? 'Sur place' : (o.deliveryZoneName || o.address),
    o.driver?.name || '',
    (o.items || []).map(i => `${i.qty}x ${i.name}`).join(' + '),
    o.paymentMethod,
    o.status,
    o.subtotal.toFixed(2).replace('.', ','),
    (o.promoDiscount || 0).toFixed(2).replace('.', ','),
    (o.loyaltyDiscount || 0).toFixed(2).replace('.', ','),
    Math.max(0, o.total - o.deliveryFee).toFixed(2).replace('.', ','),
    o.deliveryFee.toFixed(2).replace('.', ','),
    o.total.toFixed(2).replace('.', ',')
  ].map(csvEsc).join(';'));

  const bom = '\uFEFF';
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="originals-compta-${days}.csv"`);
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

// Upload média (images, GIF animés, vidéos MP4/WebM) persistant en base
app.post('/api/admin/upload-media', requirePerm('canManageMenu'), async (req, res) => {
  try {
    const dataUrl = String(req.body?.dataUrl || '');
    const match = dataUrl.match(/^data:((?:image\/(?:jpeg|png|webp|gif))|(?:video\/(?:mp4|webm)))(?:;[a-z0-9=._-]+)*;base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) return res.status(400).json({ error: 'Format non supporté (JPG, PNG, WEBP, GIF, MP4 ou WebM).' });
    const mime = match[1].toLowerCase();
    const extMap = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm' };
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length > 12 * 1024 * 1024) return res.status(400).json({ error: 'Fichier trop lourd (12 Mo max).' });
    const filename = `media-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${extMap[mime]}`;
    await db.saveMediaAsset(filename, mime, match[2]);
    res.status(201).json({ url: `/uploads/${filename}`, mediaType: mime.startsWith('video') ? 'video' : 'image' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Accepte d'un coup toutes les commandes payées en attente
app.post('/api/admin/orders/accept-all', requirePerm('canManageOrders'), async (req, res) => {
  try {
    const store = await db.getStore();
    const baseUrl = await getBaseUrl(req);
    const pending = await db.getPendingAcceptanceOrders();
    const prepMs = (Number(store.prepMinutesBeforeLate) || 15) * 60 * 1000;
    let accepted = 0;
    for (const order of pending) {
      const now = Date.now();
      const schedMs = order.scheduledFor ? new Date(order.scheduledFor).getTime() : null;
      const targetStatus = (schedMs && schedMs > now + prepMs) ? 'SCHEDULED' : 'PREPARING';
      const targetDue = schedMs ? Math.max(now + prepMs, schedMs) : now + prepMs;
      const acc = await db.acceptOrderAtomic(order.id, targetStatus, new Date(targetDue).toISOString());
      if (!acc) continue;
      accepted++;
      if (acc.status === 'PREPARING') inventory.deductStockForOrder(acc).catch(() => {});
      if (acc.status === 'PREPARING' && store.printer?.autoPrint) {
        printer.printKitchenTicket(acc, `${baseUrl}/?ticket=${acc.ticketQrToken}`).catch(() => {});
      }
      const fresh = await db.getOrderById(order.id);
      const enriched = await enrichOrderWithQr(fresh, baseUrl);
      realtime.emit(`order:${fresh.id}`, 'order_accepted', { order: enriched });
      realtime.emit(`order:${fresh.id}`, 'order_updated', { order: enriched });
      realtime.emit('admin', 'order_updated', { order: fresh });
      if (fresh.status === 'PREPARING' && fresh.fulfillmentType !== 'pickup') realtime.emit('driver', 'order_new', { order: fresh });
    }
    realtime.emit('admin', 'order_updated', { stats: await db.getTodayStats() });
    await emitFleetSnapshot();
    res.json({ accepted });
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
  if (accepted.status === 'PREPARING') inventory.deductStockForOrder(accepted).catch(() => {});

  let printResult = { printed: false };
  if (accepted.status === 'PREPARING' && store.printer?.autoPrint) {
    printResult = await printer.printKitchenTicket(accepted, `${baseUrl}/?ticket=${accepted.ticketQrToken}`);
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

// Demande d'annulation + remboursement par le client (1 SEULE demande autorisée par commande, validation admin requise)
app.post('/api/orders/:id/request-cancel', requireAuth, async (req, res) => {
  try {
    const updated = await db.requestOrderCancelAtomic(req.params.id, req.user.id, req.body?.reason || 'Demande d’annulation client');
    const baseUrl = await getBaseUrl(req);
    const enriched = await enrichOrderWithQr(updated, baseUrl);
    const notif = await db.addAdminNotification({
      type: 'order',
      title: `Demande d’annulation : ${updated.orderNumber}`,
      body: `${updated.customerName} (${updated.total.toFixed(2)} €) — Motif : ${updated.cancelReason}`,
      orderId: updated.id
    });
    const unreadNotifications = await db.getUnreadNotificationCount();
    realtime.emit('admin', 'order_updated', { order: updated, notification: notif, unreadNotifications, cancelAlert: true });
    realtime.emit(`order:${updated.id}`, 'order_updated', { order: enriched });
    res.json({ order: enriched });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Décision Admin sur une demande d'annulation client (Autoriser + rembourser OU Refuser)
app.post('/api/admin/orders/:id/cancel-decision', requirePerm('canManageOrders'), async (req, res) => {
  try {
    const decision = req.body?.decision === 'approve' ? 'approve' : 'reject';
    const note = String(req.body?.note || '').trim();
    const order = await db.getOrderById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Commande introuvable.' });
    if (!order.cancelRequested || order.cancelStatus !== 'PENDING') {
      return res.status(400).json({ error: 'Aucune demande d’annulation en attente.' });
    }
    let refund = { attempted: false, ok: false, message: '' };
    let refundStatus = 'NOT_APPLICABLE';
    if (decision === 'approve' && order.paymentStatus === 'PAID') {
      refund = await tryAutoRefundOrder(order);
      refundStatus = refund.ok ? 'REFUNDED' : (refund.attempted ? 'MANUAL_REQUIRED' : 'REFUNDED');
    }
    const updated = await db.resolveOrderCancelAtomic(order.id, { decision, note: note || refund.message, refundStatus });
    const baseUrl = await getBaseUrl(req);
    const enriched = await enrichOrderWithQr(updated, baseUrl);
    realtime.emit(`order:${updated.id}`, 'order_updated', { order: enriched, refund });
    realtime.emit('admin', 'order_updated', { order: updated, stats: await db.getTodayStats() });
    realtime.emit('driver', 'order_updated', { order: updated });
    await emitFleetSnapshot();
    res.json({ order: updated, refund });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ==================== GESTION STOCKS, ACHATS, DLC, RECETTES, PERTES & RENTABILITÉ (WS MANAGER) ====================
app.get('/api/admin/inventory/overview', requireRole('admin'), async (req, res) => {
  try {
    const period = String(req.query.period || '30');
    res.json(await inventory.getInventoryOverview(period));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/inventory/items', requireRole('admin'), async (req, res) => {
  try {
    const item = await inventory.upsertInventoryItem(req.body || {});
    res.status(201).json({ item, overview: await inventory.getInventoryOverview(req.body?.period || '30') });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/admin/inventory/items/:id', requireRole('admin'), async (req, res) => {
  try {
    await inventory.deleteInventoryItem(req.params.id);
    res.json({ deleted: true, overview: await inventory.getInventoryOverview(req.query.period || '30') });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/inventory/purchases', requireRole('admin'), async (req, res) => {
  try {
    const result = await inventory.recordPurchase(req.body || {});
    res.status(201).json({ result, overview: await inventory.getInventoryOverview(req.body?.period || '30') });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/admin/inventory/purchases/:id', requireRole('admin'), async (req, res) => {
  try {
    await inventory.deletePurchase(req.params.id);
    res.json({ deleted: true, overview: await inventory.getInventoryOverview(req.query.period || '30') });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/inventory/losses', requireRole('admin'), async (req, res) => {
  try {
    const result = await inventory.recordLoss(req.body || {});
    res.status(201).json({ result, overview: await inventory.getInventoryOverview(req.body?.period || '30') });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/inventory/audit', requireRole('admin'), async (req, res) => {
  try {
    const result = await inventory.auditInventoryStock(req.body?.itemId, req.body?.actualQty, req.body?.notes);
    res.json({ result, overview: await inventory.getInventoryOverview(req.body?.period || '30') });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/admin/inventory/recipes/:menuItemId', requireRole('admin'), async (req, res) => {
  try {
    await inventory.setMenuItemRecipe(req.params.menuItemId, req.body?.ingredients || []);
    res.json({ ok: true, overview: await inventory.getInventoryOverview(req.body?.period || '30') });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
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
  const updated = await db.updateOrderFields(order.id, {
    status,
    isLate: status === 'PREPARING' ? order.isLate : false,
    deliveredAt: status === 'DELIVERED' ? new Date().toISOString() : order.deliveredAt
  });
  const enriched = await enrichOrderWithQr(updated, await getBaseUrl(req));
  realtime.emit(`order:${order.id}`, 'order_updated', { order: enriched });
  realtime.emit('admin', 'order_updated', { order: updated, stats: await db.getTodayStats() });
  realtime.emit('driver', 'order_updated', { order: updated });
  await emitFleetSnapshot();
  res.json({ order: updated });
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
    .ticket { width:80mm; background:#fff; color:#000; padding:14px; box-shadow:0 10px 30px rgba(0,0,0,0.18); border-radius:4px; }
    .ws-head { text-align:center; border-bottom:3px solid #000; padding-bottom:10px; margin-bottom:10px; }
    .ws-logo { font-size:40px; font-weight:900; letter-spacing:8px; background:#000; color:#fff; display:inline-block; padding:4px 20px; border-radius:4px; }
    .ws-sub { font-size:11px; font-weight:900; margin-top:7px; letter-spacing:0.06em; }
    .order-box { text-align:center; border:3px solid #000; padding:10px 8px; margin:10px 0; }
    .order-num { font-size:30px; font-weight:900; letter-spacing:1px; }
    .mode-pill { display:inline-block; margin-top:6px; background:#000; color:#fff; padding:4px 10px; font-weight:900; font-size:12px; letter-spacing:0.04em; }
    .sched { background:#000; color:#fff; padding:6px; font-size:12px; font-weight:900; text-align:center; margin:8px 0; }
    .meta { font-size:12px; line-height:1.55; border-bottom:2px dashed #000; padding-bottom:8px; margin-bottom:10px; }
    table { width:100%; border-collapse:collapse; font-size:13.5px; margin-bottom:10px; }
    td { padding:6px 0; vertical-align:top; border-bottom:1px dotted #9ca3af; }
    tr:last-child td { border-bottom:none; }
    .qty { width:34px; font-weight:900; font-size:15px; }
    .inst { font-size:11.5px; font-weight:900; background:#f3f4f6; border-left:4px solid #000; padding:4px 6px; margin-top:4px; }
    .price { text-align:right; white-space:nowrap; font-weight:900; }
    .totals { border-top:2px solid #000; border-bottom:2px solid #000; padding:8px 0; margin:10px 0; font-size:13px; }
    .trow { display:flex; justify-content:space-between; margin:3px 0; }
    .trow.big { font-size:19px; font-weight:900; margin-top:6px; padding-top:6px; border-top:1px dashed #000; }
    .pay-banner { text-align:center; border:2px solid #000; padding:6px; font-size:12px; font-weight:900; margin:8px 0; }
    .qr-box { text-align:center; margin-top:10px; }
    .qr-box img { width:168px; height:168px; }
    .qr-note { font-size:11px; font-weight:900; margin-top:4px; line-height:1.4; }
    .no-print { margin-top:14px; text-align:center; }
    .btn { background:#000; color:#fff; border:none; padding:10px 18px; border-radius:6px; cursor:pointer; font-family:sans-serif; font-weight:bold; }
    @media print { body { background:#fff; padding:0; } .ticket { box-shadow:none; width:100%; } .no-print { display:none; } }
  </style></head><body><div class="ticket">
    <div class="ws-head"><div class="ws-logo">WS</div><div class="ws-sub">TICKET CUISINE • ${escapeHtml(order.restaurantName)}</div></div>
    <div class="order-box">
      <div class="order-num">${escapeHtml(order.orderNumber)}</div>
      <div class="mode-pill">${order.fulfillmentType === 'pickup' ? 'CLICK &amp; COLLECT — SUR PLACE' : 'LIVRAISON WS DRIVER'}</div>
    </div>
    <div class="pay-banner">${order.paymentStatus === 'CASH_ON_DELIVERY' ? 'À ENCAISSER EN ESPÈCES : ' + order.total.toFixed(2) + ' €' : 'COMMANDE PAYÉE EN LIGNE (' + escapeHtml(String(order.paymentMethod || '').toUpperCase()) + ')'}</div>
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
      ${order.promoDiscount > 0 ? `<div class="trow"><span>Remise promo</span><span>-${order.promoDiscount.toFixed(2)} €</span></div>` : ''}
      ${order.loyaltyDiscount > 0 ? `<div class="trow"><span>Remise fidélité</span><span>-${order.loyaltyDiscount.toFixed(2)} €</span></div>` : ''}
      <div class="trow"><span>Livraison</span><span>${order.deliveryFee.toFixed(2)} €</span></div>
      <div class="trow big"><span>${order.paymentStatus === 'CASH_ON_DELIVERY' ? 'À ENCAISSER' : 'TOTAL PAYÉ'}</span><span>${order.total.toFixed(2)} €</span></div>
    </div>
    <div class="qr-box">
      <img src="${enriched.ticketQrDataUrl}" alt="QR Livreur" />
      <div class="qr-note">WS DRIVER : SCANNER CE QR CODE<br/>POUR DÉMARRER LA LIVRAISON + GPS</div>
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
    <div class="qr"><img src="${enriched.clientQrDataUrl}" width="165" alt="QR Ticket" /><div style="font-size:12px;color:#475569;margin-top:6px;">Présentez ce ticket au livreur pour clôturer votre commande.</div><div class="no-print"><button class="btn" onclick="window.print()">Imprimer / Enregistrer PDF</button></div></div>
  </div></body></html>`);
});

// --- 3 APPLICATIONS WS DISTINCTES (WS Client /, WS Manager /manager, WS Driver /driver) ---
const INDEX_HTML_PATH = path.join(__dirname, '..', 'public', 'index.html');
function sendAppShell(res, appMode) {
  let html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
  if (appMode === 'manager') {
    html = html
      .replace('<title>Original’s V2 — Commande directe WS</title>', '<title>WS Manager — Gestion Restaurant</title>')
      .replace('href="/manifest.json"', 'href="/manifest-manager.json"')
      .replace('href="/images/icon-512.png"', 'href="/images/logo-manager-512.png"')
      .replace('<body>', '<body data-ws-app="manager">');
  } else if (appMode === 'driver') {
    html = html
      .replace('<title>Original’s V2 — Commande directe WS</title>', '<title>WS Driver — Livreur GPS</title>')
      .replace('href="/manifest.json"', 'href="/manifest-driver.json"')
      .replace('href="/images/icon-512.png"', 'href="/images/logo-driver-512.png"')
      .replace('<body>', '<body data-ws-app="driver">');
  } else {
    html = html
      .replace('<title>Original’s V2 — Commande directe WS</title>', '<title>WS — Original’s Metz</title>')
      .replace('href="/images/icon-512.png"', 'href="/images/logo-ws-512.png"')
      .replace('<body>', '<body data-ws-app="client">');
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.send(html);
}

app.get(['/manager', '/manager/*'], (req, res) => sendAppShell(res, 'manager'));
app.get(['/driver', '/driver/*'], (req, res) => sendAppShell(res, 'driver'));
app.get('*', (req, res) => sendAppShell(res, 'client'));

// --- SURVEILLANCE AUTOMATIQUE (verrou anti-chevauchement) ---
let cronRunning = false;
setInterval(async () => {
  if (cronRunning) return;
  cronRunning = true;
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
  } finally {
    cronRunning = false;
  }
}, 10000);

process.on('unhandledRejection', (err) => {
  console.error('[UNHANDLED REJECTION]', err?.message || err);
});
process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]', err?.message || err);
});

let activeHttpServer = null;
async function startServer(port) {
  await db.init();
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`\n🚀 Original’s WS (${db.getDbMode().toUpperCase()}) prêt sur http://localhost:${port}\n`);
  });
  activeHttpServer = server;
  // Évite les erreurs 502 Bad Gateway derrière Render / Cloudflare sous forte charge
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && !process.env.PORT) {
      startServer(port + 1);
    } else {
      console.error(err);
      process.exit(1);
    }
  });
}

process.on('SIGTERM', () => {
  if (activeHttpServer) activeHttpServer.close(() => process.exit(0));
  else process.exit(0);
});

startServer(DEFAULT_PORT);
