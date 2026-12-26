// ==================== WS V3 — APPLICATION UNIFIÉE (CLIENT MULTI-RESTAURANTS / WS GESTION / WS LIVREUR) ====================
const safeStorage = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  remove(k) { try { localStorage.removeItem(k); } catch {} }
};

const SVG = {
  user: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  bag: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/></svg>',
  logout: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
  phone: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  printer: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
  edit: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
  trash: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>',
  shield: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  truck: '<svg class="ico ico-sm" viewBox="0 0 24 24"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>',
  sliders: '<svg class="ico ico-sm" viewBox="0 0 24 24"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/></svg>',
  download: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  store: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
};

const SAUCES = ['Algérienne', 'Samouraï', 'Biggy', 'Ketchup', 'Mayo', 'Barbecue', 'Blanche', 'Andalouse', 'Sauce à part'];
const REMOVALS = ['Sans tomate', 'Sans oignon', 'Sans salade', 'Sans cornichon', 'Sans fromage', 'Sans sauce'];

// État global
let token = safeStorage.get('ws_auth_token') || '';
let user = null;
let store = null;
let restaurants = [];
let selectedRestaurantId = null;
let selectedHubCuisine = 'Toutes';
let menu = [];
let polls = [];
let reviews = [];
let myOrders = [];
let loyalty = null;
let v2Catalog = { menuUpgradePrice: 3.5, menuSides: [], menuDrinks: [], extras: [], loyaltyRewards: [], loyaltyPointsPerEuro: 10 };

let cartState = (() => {
  try {
    const raw = JSON.parse(safeStorage.get('ws_cart_v3') || 'null');
    if (raw && Array.isArray(raw.items)) return raw;
  } catch {}
  return { restaurantId: null, items: [] };
})();
let fulfillmentType = 'delivery';
let selectedLoyaltyRewardId = '';
let lastQuote = null;
let selectedCat = 'Tout';
let currentItem = null;
let pmQty = 1;
let pmIsMenu = false;
let pmSelectedExtras = new Set();
let pmRem = new Set();
let pmSau = new Set();
let itemStarVal = 5;
let storeStarVal = 5;
let selectedPay = 'apple_pay';
let schedMode = 'now';
let geoCoords = { lat: null, lng: null };
let trackedOrder = null;
let lastPreviewOtp = null;

// Admin state
let adminStore = null;
let adminRestaurants = [];
let maxRestaurants = 5;
let adminScopeRestId = 'all';
let adminOrders = [];
let adminUsers = [];
let adminPolls = [];
let adminPromos = [];
let adminAnalytics = null;
let adminCommonTickets = [];
let adminNotifications = [];
let unreadNotifications = 0;
let adminFleet = null;
let adminCashRec = null;
let cashHandoverTargetDriver = null;
let cashCompleteOrderCtx = null;
let cashModalQrScanner = null;
let adminOrderFilter = 'all';
let analyticsPeriod = 'service';
let accSubTab = 'overview';
let editingProductId = null;
let editingRestId = null;
let permTargetUserId = null;

// Driver state
let driverFleetState = null;
let driverOrders = [];
let activeDriverOrder = null;
let driverSelectedBatchIds = new Set();

// Maps, SSE & Timers
let clientMap = null, cDriverMarker = null, cHomeMarker = null, cRouteLine = null, clientMapMode = 'waze';
let driverMap = null, dDriverMarker = null, dHomeMarker = null, dRouteLine = null, driverMapMode = 'waze';
let driverTourMap = null, driverTourLayer = null;
let adminFleetMap = null, adminFleetLayer = null;
let gpsWatchId = null, simGpsTimer = null, fleetGpsWatchId = null, fleetSimTimer = null;
let html5Qr = null;
let publicSSE = null, roleSSE = null, orderSSE = null;
let audioCtx = null, continuousRingTimer = null, titleFlashTimer = null, lastLateSirenAt = 0, lateMutedUntil = 0;
let unackedOrderIds = new Set();
let deferredInstallPrompt = null;
let currentBankTransfer = null;

const FLEET_COLORS = ['#15803d', '#2563eb', '#b8863b', '#7c3aed', '#0f766e', '#be123c'];
const DEFAULT_DOC_TITLE = document.title;

const DEFAULT_A11Y = { theme: 'light', textSize: 'normal', readableFont: false, reduceMotion: false, soundsEnabled: true };
let a11y = { ...DEFAULT_A11Y, ...JSON.parse(safeStorage.get('ws_a11y_v1') || '{}') };

// ==================== UTILITAIRES ====================
function euro(n) { return `${Number(n || 0).toFixed(2).replace('.', ',')} €`; }
function esc(s) { return String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])); }
function saveCart() { safeStorage.set('ws_cart_v3', JSON.stringify(cartState)); }
function hasAdminAccess(u) {
  if (!u) return false;
  const p = u.permissions || {};
  return u.role === 'admin' || Boolean(p.canManageOrders || p.canManageMenu || p.canManageStore || p.canManageUsers);
}
function hasDriverAccess(u) {
  if (!u) return false;
  return u.role === 'driver' || Boolean(u.permissions?.canDeliver);
}
function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.remove('show'), 3800);
}
function closeModal(id) { document.getElementById(id)?.classList.remove('open'); }
function buildWazeEmbedUrl(lat, lng, zoom = 14) {
  return `https://embed.waze.com/iframe?zoom=${zoom}&lat=${Number(lat || 49.1315).toFixed(5)}&lon=${Number(lng || 6.1710).toFixed(5)}&pin=1&desc=1`;
}
function makePinIcon(label, bg) {
  return L.divIcon({
    className: '',
    html: `<div style="min-width:34px;height:34px;padding:0 9px;border-radius:999px;background:${bg};color:#fff;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;white-space:nowrap;">${label}</div>`,
    iconSize: [34, 34], iconAnchor: [17, 17]
  });
}
async function api(url, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(url, { ...opts, headers });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(d.error || 'Erreur serveur');
    err.data = d;
    err.status = r.status;
    throw err;
  }
  return d;
}

// ==================== ACCESSIBILITÉ & MENU LATÉRAL ====================
function applyA11y() {
  document.body.classList.remove('theme-dark', 'theme-contrast', 'readable-font', 'reduce-motion');
  document.documentElement.classList.remove('text-lg', 'text-xl');
  if (a11y.theme === 'dark') document.body.classList.add('theme-dark');
  if (a11y.theme === 'contrast') document.body.classList.add('theme-contrast');
  if (a11y.textSize === 'lg') document.documentElement.classList.add('text-lg');
  if (a11y.textSize === 'xl') document.documentElement.classList.add('text-xl');
  if (a11y.readableFont) document.body.classList.add('readable-font');
  if (a11y.reduceMotion) document.body.classList.add('reduce-motion');

  const syncBtn = (id, active) => document.getElementById(id)?.classList.toggle('active', active);
  syncBtn('accThemeLight', a11y.theme === 'light');
  syncBtn('accThemeDark', a11y.theme === 'dark');
  syncBtn('accThemeContrast', a11y.theme === 'contrast');
  syncBtn('accSizeNormal', a11y.textSize === 'normal');
  syncBtn('accSizeLg', a11y.textSize === 'lg');
  syncBtn('accSizeXl', a11y.textSize === 'xl');
  const syncChk = (id, val) => { const el = document.getElementById(id); if (el) el.checked = Boolean(val); };
  syncChk('accReadable', a11y.readableFont);
  syncChk('accReduceMotion', a11y.reduceMotion);
  syncChk('accSounds', a11y.soundsEnabled);
}
function setA11y(key, val) { a11y[key] = val; safeStorage.set('ws_a11y_v1', JSON.stringify(a11y)); applyA11y(); }
function openSideDrawer() {
  renderSideDrawerAccount();
  document.getElementById('drawerBackdrop').classList.add('open');
  document.getElementById('sideDrawer').classList.add('open');
}
function closeSideDrawer() {
  document.getElementById('drawerBackdrop').classList.remove('open');
  document.getElementById('sideDrawer').classList.remove('open');
}
function renderSideDrawerAccount() {
  const sn = document.getElementById('drawerStoreName');
  const us = document.getElementById('drawerUserSub');
  const box = document.getElementById('drawerAccountLinks');
  const callLink = document.getElementById('drawerCallResto');
  const revBtn = document.getElementById('drawerPrivateReviewBtn');
  const isAdmin = hasAdminAccess(user);
  const isDriver = !isAdmin && hasDriverAccess(user);

  if (sn) sn.textContent = isAdmin ? 'WS Gestion' : (isDriver ? 'WS Livreur' : 'WS');
  if (callLink) {
    const rest = getSelectedRestaurant();
    callLink.href = 'tel:' + String(rest?.phone || store?.phone || '0699658594').replace(/\s+/g, '');
    callLink.style.display = isAdmin ? 'none' : 'flex';
  }
  if (revBtn) revBtn.style.display = (isAdmin || isDriver) ? 'none' : 'flex';

  if (!user) {
    if (us) us.textContent = 'Non connecté';
    box.innerHTML = `
      <button class="drawer-link" onclick="closeSideDrawer(); openAuthModal('login')"><span class="drawer-link-left">${SVG.user} Se connecter</span></button>
      <button class="drawer-link" onclick="closeSideDrawer(); openAuthModal('register')"><span class="drawer-link-left">${SVG.edit} Créer un compte client</span></button>`;
    return;
  }

  const roleTxt = isAdmin ? 'Administrateur' : (isDriver ? 'Livreur' : (user.emailVerified ? 'Client vérifié' : 'Email à vérifier'));
  if (us) us.textContent = `${user.fullName} • ${roleTxt}`;

  if (isAdmin) {
    box.innerHTML = `
      <button class="drawer-link" onclick="closeSideDrawer(); openAuthModal()"><span class="drawer-link-left">${SVG.user} Mon profil gérant</span></button>
      <button class="drawer-link" onclick="closeSideDrawer(); switchAdminTab('orders')"><span class="drawer-link-left">${SVG.sliders} WS Gestion</span></button>
      <button class="drawer-link" style="color:var(--danger);" onclick="closeSideDrawer(); doLogout()"><span class="drawer-link-left">${SVG.logout} Déconnexion</span></button>`;
    return;
  }
  if (isDriver) {
    box.innerHTML = `
      <button class="drawer-link" onclick="closeSideDrawer(); openAuthModal()"><span class="drawer-link-left">${SVG.user} Mon profil livreur</span></button>
      <button class="drawer-link" onclick="closeSideDrawer(); driverBackToList()"><span class="drawer-link-left">${SVG.truck} Ma tournée &amp; Scanner QR</span></button>
      <button class="drawer-link" style="color:var(--danger);" onclick="closeSideDrawer(); doLogout()"><span class="drawer-link-left">${SVG.logout} Déconnexion</span></button>`;
    return;
  }
  box.innerHTML = `
    ${!user.emailVerified ? `<button class="drawer-link" style="color:var(--accent-dark);font-weight:700;" onclick="closeSideDrawer(); openEmailVerifyModal()"><span class="drawer-link-left">${SVG.shield} Vérifier mon email (code 6 chiffres)</span></button>` : ''}
    <button class="drawer-link" onclick="closeSideDrawer(); openAuthModal()"><span class="drawer-link-left">${SVG.user} Gérer mon compte</span></button>
    <button class="drawer-link" onclick="closeSideDrawer(); showClientHub()"><span class="drawer-link-left">${SVG.store} Choisir un restaurant</span></button>
    <button class="drawer-link" onclick="closeSideDrawer(); openMyOrders()"><span class="drawer-link-left">${SVG.bag} Mes commandes (${myOrders.length})</span></button>
    <button class="drawer-link" style="color:var(--danger);" onclick="closeSideDrawer(); doLogout()"><span class="drawer-link-left">${SVG.logout} Déconnexion</span></button>`;
}

// ==================== MOTEUR SONORE WS PRO ====================
async function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') await audioCtx.resume().catch(() => {});
  updateAudioBanner();
  return audioCtx.state === 'running';
}
function updateAudioBanner() {
  const b = document.getElementById('audioUnlockBanner');
  const btn = document.getElementById('admSoundBtn');
  if (!b) return;
  const audioOk = Boolean(audioCtx && audioCtx.state === 'running');
  const notifGranted = ('Notification' in window) ? Notification.permission === 'granted' : true;
  b.style.display = (audioOk && notifGranted) ? 'none' : 'flex';
  if (btn) btn.textContent = audioOk ? 'Son OK' : 'Son';
}
function playMarimbaNote(dest, freq, startTime, duration = 0.34, gainPeak = 0.55) {
  const osc = audioCtx.createOscillator();
  const h = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  const hg = audioCtx.createGain();
  osc.type = 'sine'; osc.frequency.setValueAtTime(freq, startTime);
  h.type = 'triangle'; h.frequency.setValueAtTime(freq * 2, startTime);
  g.gain.setValueAtTime(0.0001, startTime);
  g.gain.linearRampToValueAtTime(gainPeak, startTime + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  hg.gain.setValueAtTime(0.0001, startTime);
  hg.gain.linearRampToValueAtTime(gainPeak * 0.16, startTime + 0.008);
  hg.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.45);
  osc.connect(g); h.connect(hg); g.connect(dest); hg.connect(dest);
  osc.start(startTime); h.start(startTime);
  osc.stop(startTime + duration + 0.05); h.stop(startTime + duration + 0.05);
}
async function playOrderRingtone(styleOverride = null, volumeOverride = null) {
  if (!a11y.soundsEnabled) return;
  try {
    if (!await ensureAudio()) return;
    const style = styleOverride || adminStore?.notifications?.ringtone || 'ws_pro';
    const vol = volumeOverride ?? adminStore?.notifications?.soundVolume ?? 1.0;
    const master = audioCtx.createGain();
    master.gain.setValueAtTime(Math.max(0.2, Math.min(1, vol)) * 0.85, audioCtx.currentTime);
    master.connect(audioCtx.destination);
    const t0 = audioCtx.currentTime + 0.02;
    if (style === 'bell_service') {
      playMarimbaNote(master, 880, t0, 0.55, 0.55);
      playMarimbaNote(master, 1174.66, t0 + 0.18, 0.65, 0.55);
    } else if (style === 'rush_alert') {
      [587.33, 739.99, 880, 1174.66].forEach((f, i) => playMarimbaNote(master, f, t0 + i * 0.11, 0.36, 0.52));
    } else {
      playMarimbaNote(master, 523.25, t0, 0.38, 0.52);
      playMarimbaNote(master, 659.25, t0 + 0.13, 0.38, 0.54);
      playMarimbaNote(master, 783.99, t0 + 0.26, 0.44, 0.56);
      playMarimbaNote(master, 1046.5, t0 + 0.40, 0.58, 0.58);
    }
    if (navigator.vibrate) navigator.vibrate([120, 60, 160]);
  } catch {}
}
async function playChime() {
  if (!a11y.soundsEnabled) return;
  try {
    if (!await ensureAudio()) return;
    const t0 = audioCtx.currentTime + 0.01;
    playMarimbaNote(audioCtx.destination, 659.25, t0, 0.28, 0.35);
    playMarimbaNote(audioCtx.destination, 987.77, t0 + 0.12, 0.36, 0.38);
  } catch {}
}
async function requestAdminBrowserNotif(feedback = false) {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') { updateAudioBanner(); return true; }
  const res = await Notification.requestPermission().catch(() => 'denied');
  updateAudioBanner();
  if (feedback) showToast(res === 'granted' ? 'Notifications système activées.' : 'Notifications refusées.');
  return res === 'granted';
}
async function enableAdminAlertsAndAudio(feedback = false) {
  await ensureAudio();
  await playOrderRingtone();
  await requestAdminBrowserNotif(false);
  updateAudioBanner();
  if (feedback) showToast('Sonnerie WS Pro activée.');
}
function previewSelectedRingtone() {
  playOrderRingtone(document.getElementById('asRingtone')?.value || 'ws_pro', Number(document.getElementById('asVolume')?.value || 1));
}
function triggerNewOrderAlert(order) {
  unackedOrderIds.add(order.id);
  const bar = document.getElementById('newOrderAlert');
  const txt = document.getElementById('newOrderAlertText');
  if (bar && txt) {
    txt.textContent = `Nouvelle commande ${order.orderNumber} (${order.restaurantName}) — ${order.customerName} (${euro(order.total)})`;
    bar.classList.add('show');
  }
  playOrderRingtone();
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification(`WS • ${order.orderNumber} (${euro(order.total)})`, { body: `${order.restaurantName} — ${order.customerName}`, icon: '/images/ws-logo.jpg' }); } catch {}
  }
  if (!titleFlashTimer) {
    let flip = false;
    titleFlashTimer = setInterval(() => {
      flip = !flip;
      document.title = flip ? `(${unackedOrderIds.size}) Nouvelle commande — WS` : DEFAULT_DOC_TITLE;
    }, 1100);
  }
  if (adminStore?.notifications?.repeatUntilAck !== false && !continuousRingTimer) {
    continuousRingTimer = setInterval(() => {
      if (unackedOrderIds.size === 0) { stopContinuousRing(); return; }
      playOrderRingtone();
    }, 4500);
  }
}
function stopContinuousRing() {
  if (continuousRingTimer) { clearInterval(continuousRingTimer); continuousRingTimer = null; }
  if (titleFlashTimer) { clearInterval(titleFlashTimer); titleFlashTimer = null; }
  document.title = DEFAULT_DOC_TITLE;
}
function acknowledgeNewOrderAlarm() {
  unackedOrderIds.clear();
  stopContinuousRing();
  document.getElementById('newOrderAlert')?.classList.remove('show');
  markAllAdminNotifsRead();
}
function silenceOrderAlarm(orderId) {
  unackedOrderIds.delete(orderId);
  if (unackedOrderIds.size === 0) { stopContinuousRing(); document.getElementById('newOrderAlert')?.classList.remove('show'); }
}
async function playLateSiren() {
  const now = Date.now();
  if (now < lateMutedUntil || now - lastLateSirenAt < 14000) return;
  lastLateSirenAt = now;
  await playOrderRingtone('rush_alert', 1);
}
function muteLateAlarm() { lateMutedUntil = Date.now() + 120000; document.getElementById('lateAlert')?.classList.remove('show'); }

// PWA
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (!safeStorage.get('ws_pwa_dismissed')) {
    document.getElementById('pwaBar')?.classList.add('show');
    const b = document.getElementById('pwaInstallBtn');
    if (b) b.style.display = 'inline-flex';
  }
});
async function installPWA() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  document.getElementById('pwaBar')?.classList.remove('show');
  closeModal('installAppModal');
}
function dismissPWA() { safeStorage.set('ws_pwa_dismissed', '1'); document.getElementById('pwaBar')?.classList.remove('show'); }
function openInstallModal() {
  if (deferredInstallPrompt) { installPWA(); return; }
  const btn = document.getElementById('modalNativeInstallBtn');
  if (btn) btn.style.display = deferredInstallPrompt ? 'inline-flex' : 'none';
  document.getElementById('installAppModal').classList.add('open');
}

// ==================== BOOTSTRAP & ROUTAGE STRICT PAR RÔLE ====================
async function bootstrap() {
  applyA11y();
  const data = await api('/api/bootstrap');
  store = data.store;
  restaurants = data.restaurants || [];
  menu = data.menu || [];
  polls = data.polls || [];
  reviews = data.reviews || [];
  user = data.user;
  myOrders = data.myOrders || [];
  loyalty = data.loyalty || null;
  if (data.v2Catalog) v2Catalog = data.v2Catalog;
  if (!selectedRestaurantId && restaurants.length) selectedRestaurantId = restaurants[0].id;
  updateLoyaltyBadges();
  renderNavbar();
  connectPublicSSE();
  await routeByRoleAndUrl();
}

function getEffectiveWorkspace() {
  if (hasAdminAccess(user)) return 'admin';
  if (hasDriverAccess(user)) return 'driver';
  return 'client';
}

function getSelectedRestaurant() {
  return restaurants.find(r => r.id === selectedRestaurantId) || restaurants[0] || null;
}

function renderNavbar() {
  const titleEl = document.getElementById('navStoreName');
  const tagEl = document.getElementById('navRoleTag');
  const sub = document.getElementById('navSubtitle');
  const nav = document.getElementById('navActions');
  const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone;

  if (hasAdminAccess(user)) {
    titleEl.textContent = 'WS Gestion';
    tagEl.textContent = 'ADMIN';
    sub.textContent = 'Gestion multi-restaurants & comptabilité';
    nav.innerHTML = `<button class="btn btn-danger-soft btn-sm" onclick="doLogout()">${SVG.logout} Déconnexion</button>`;
  } else if (hasDriverAccess(user)) {
    const restoTel = 'tel:' + String(store?.phone || '0699658594').replace(/\s+/g, '');
    titleEl.textContent = 'WS Livreur';
    tagEl.textContent = 'GPS';
    sub.textContent = 'Scan QR • Tournée optimisée';
    nav.innerHTML = `
      <a href="${restoTel}" class="btn btn-soft btn-sm">${SVG.phone} Restaurant</a>
      <button class="btn btn-danger-soft btn-sm" onclick="doLogout()">${SVG.logout} Déconnexion</button>`;
  } else {
    titleEl.textContent = 'WS';
    tagEl.textContent = 'DIRECT';
    const openCnt = restaurants.filter(r => r.isOpen).length;
    sub.textContent = `${restaurants.length} restaurant${restaurants.length > 1 ? 's' : ''} (${openCnt} ouvert${openCnt > 1 ? 's' : ''}) • Aucun minimum`;
    nav.innerHTML = `
      ${!standalone ? `<button class="btn btn-soft btn-sm" onclick="openInstallModal()">${SVG.download} App</button>` : ''}
      ${user ? `<button class="btn btn-soft btn-sm" onclick="openMyOrders()">${SVG.bag} Commandes (${myOrders.length})</button>` : ''}
      <button class="btn btn-ink btn-sm" onclick="openAuthModal()">${SVG.user} ${user ? esc(user.fullName) : 'Connexion'}</button>`;
  }
}

function hideAllViews() {
  ['viewClientHub', 'viewClientMenu', 'viewLoyalty', 'viewMyOrders', 'viewOrderTrack', 'viewAdmin', 'viewDriver'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
  document.getElementById('cartFloat')?.classList.remove('show');
  const bn = document.getElementById('bottomNav');
  if (bn) bn.style.display = 'none';
}

function showBottomNav(activeKey = 'menu') {
  if (hasAdminAccess(user) || hasDriverAccess(user)) return;
  const bn = document.getElementById('bottomNav');
  if (bn) bn.style.display = 'flex';
  ['menu', 'loyalty', 'orders', 'account'].forEach(k => document.getElementById('bnav-' + k)?.classList.toggle('active', k === activeKey));
}

function updateLoyaltyBadges() {
  const pts = loyalty?.points ?? user?.loyaltyPoints ?? 0;
  const b = document.getElementById('bnavPtsBadge');
  if (b) { b.textContent = pts; b.style.display = (user && !hasAdminAccess(user) && !hasDriverAccess(user) && pts > 0) ? 'inline-block' : 'none'; }
}

async function routeByRoleAndUrl() {
  const params = new URLSearchParams(window.location.search);
  const qOrder = params.get('order');
  const qTicket = params.get('ticket');
  const qComplete = params.get('complete');
  const ws = getEffectiveWorkspace();

  if ((qTicket || qComplete) && !user) {
    showClientHub();
    openAuthModal('login');
    showToast('Connectez-vous avec votre compte Livreur.');
    return;
  }
  if (qTicket && ws === 'driver') {
    hideAllViews();
    document.getElementById('viewDriver').style.display = 'block';
    connectRoleSSE('driver');
    await driverScanAndAddTicket(qTicket, {
      pm: params.get('pm') || '',
      amt: params.get('amt') || '',
      seal: params.get('seal') || ''
    });
    history.replaceState({}, '', '/');
    return;
  }
  if (qComplete && ws === 'driver') {
    hideAllViews();
    document.getElementById('viewDriver').style.display = 'block';
    await completeOrderByClientToken(qComplete, {
      pm: params.get('pm') || '',
      pin: params.get('pin') || '',
      seal: params.get('seal') || ''
    });
    history.replaceState({}, '', '/');
    await loadDriverOrders();
    return;
  }
  if (params.get('payment') === 'unpaid' || params.get('payment') === 'cancelled') {
    history.replaceState({}, '', '/');
    showToast('Paiement non finalisé : la commande n’est pas validée tant que le paiement n’est pas reçu.');
  }
  if (qOrder && user && ws === 'client') {
    if (params.get('paid') === '1') { cartState = { restaurantId: null, items: [] }; saveCart(); }
    await openOrderTracking(qOrder);
    return;
  }
  if (ws === 'admin') {
    hideAllViews();
    document.getElementById('viewAdmin').style.display = 'block';
    await loadAdminState();
    connectRoleSSE('admin');
    return;
  }
  if (ws === 'driver') {
    hideAllViews();
    document.getElementById('viewDriver').style.display = 'block';
    connectRoleSSE('driver');
    await loadDriverOrders();
    return;
  }
  showClientHub();
}

function goHome() {
  history.replaceState({}, '', '/');
  if (orderSSE) { orderSSE.close(); orderSSE = null; }
  const ws = getEffectiveWorkspace();
  if (ws === 'admin') { renderNavbar(); switchAdminTab('orders'); return; }
  if (ws === 'driver') { driverBackToList(); return; }
  showClientHub();
}

function openClientSubTab(tab) {
  if (hasAdminAccess(user) || hasDriverAccess(user)) { routeByRoleAndUrl(); return; }
  if (tab === 'menu') { showClientHub(); return; }
  if (tab === 'loyalty') {
    hideAllViews();
    document.getElementById('viewLoyalty').style.display = 'block';
    showBottomNav('loyalty');
    renderLoyaltyView();
    return;
  }
  if (tab === 'orders') {
    if (!user) { openAuthModal('login'); showToast('Connectez-vous pour voir vos commandes.'); return; }
    hideAllViews();
    document.getElementById('viewMyOrders').style.display = 'block';
    showBottomNav('orders');
    renderMyOrdersPage();
  }
}
function openMyOrders() { openClientSubTab('orders'); }

// ==================== CLIENT : HUB MULTI-RESTAURANTS WS ====================
function showClientHub() {
  if (hasAdminAccess(user) || hasDriverAccess(user)) { routeByRoleAndUrl(); return; }
  hideAllViews();
  document.getElementById('viewClientHub').style.display = 'block';
  showBottomNav('menu');
  renderVerifyBanner();
  renderClientHub();
  renderPolls();
  renderCommunityReviews();
  renderCartFloat();
}

function renderVerifyBanner() {
  const b = document.getElementById('emailVerifyBanner');
  if (!b) return;
  const need = Boolean(user && user.role === 'client' && store?.requireEmailVerification !== false && !user.emailVerified);
  b.classList.toggle('show', need);
  if (need) {
    const em = document.getElementById('verifyBannerEmail');
    if (em) em.textContent = user.email || 'votre email';
  }
}

function formatRestDeliveryShort(r) {
  if (r.deliveryPricingMode === 'per_km') {
    if (!r.deliveryPricePerKm && !r.deliveryBaseFee) return 'Livraison offerte';
    return `${euro(r.deliveryPricePerKm)}/km`;
  }
  const z = r.deliveryZones || [];
  if (z.length && z.every(x => Number(x.fee) === 0)) return 'Livraison offerte';
  return z.length ? `Dès ${euro(z[0].fee)}` : euro(r.deliveryFee);
}

function renderClientHub() {
  const q = (document.getElementById('hubSearchInput')?.value || '').toLowerCase().trim();
  const cuisines = ['Toutes', ...new Set(restaurants.map(r => r.cuisine).filter(Boolean))];
  const cBar = document.getElementById('hubCuisinesBar');
  if (cBar) {
    cBar.innerHTML = cuisines.map(c =>
      `<button class="cat-pill ${c === selectedHubCuisine ? 'active' : ''}" onclick="selectedHubCuisine='${esc(c).replace(/'/g, "\\'")}'; renderClientHub();">${esc(c)}</button>`
    ).join('');
  }

  const list = restaurants.filter(r => {
    if (selectedHubCuisine !== 'Toutes' && r.cuisine !== selectedHubCuisine) return false;
    if (!q) return true;
    const restMatch = [r.name, r.cuisine, r.tagline, r.address].some(f => String(f || '').toLowerCase().includes(q));
    if (restMatch) return true;
    return menu.some(m => m.restaurantId === r.id && m.name.toLowerCase().includes(q));
  });

  const cntEl = document.getElementById('hubRestCount');
  if (cntEl) cntEl.textContent = `${list.length} adresse${list.length > 1 ? 's' : ''} disponible${list.length > 1 ? 's' : ''}`;

  const grid = document.getElementById('wsRestaurantsGrid');
  if (!grid) return;
  if (!list.length) {
    grid.innerHTML = '<div class="panel" style="grid-column:1/-1;text-align:center;color:var(--muted);padding:34px;">Aucun restaurant ne correspond à votre recherche.</div>';
    return;
  }

  grid.innerHTML = list.map(r => {
    const itemCnt = menu.filter(m => m.restaurantId === r.id && m.available).length;
    return `
      <div class="rest-card" onclick="openRestaurantMenu('${r.id}')">
        <div class="rest-card-media">
          <img src="${esc(r.bannerImg || '/images/ws-banner.jpg')}" alt="${esc(r.name)}" loading="lazy" />
          <div class="rest-card-badges">
            <span class="pill ${r.isOpen ? 'pill-open' : 'pill-closed'}">
              <span class="status-dot" style="background:${r.isOpen ? '#16a34a' : '#dc2626'};"></span>
              ${r.isOpen ? 'Ouvert' : 'Fermé'}
            </span>
            <span class="pill pill-glass">~${r.prepMinutes || 15} min</span>
          </div>
        </div>
        <div class="rest-card-body">
          <div class="rest-card-cuisine">${esc(r.cuisine)}</div>
          <div class="rest-card-title"><span>${esc(r.name)}</span><span style="font-size:13px;color:var(--accent-dark);">Voir la carte →</span></div>
          <div class="rest-card-tag">${esc(r.tagline || r.address)}</div>
          <div class="rest-card-foot">
            <span>${formatRestDeliveryShort(r)} • ${r.clickAndCollectEnabled ? 'Click & Collect 0 €' : 'Livraison'}</span>
            <span style="color:var(--muted);">${itemCnt} plat${itemCnt > 1 ? 's' : ''}</span>
          </div>
        </div>
      </div>`;
  }).join('');
}

function openRestaurantMenu(restId) {
  if (hasAdminAccess(user) || hasDriverAccess(user)) { routeByRoleAndUrl(); return; }
  selectedRestaurantId = restId;
  selectedCat = 'Tout';
  const r = getSelectedRestaurant();
  if (!r) return;
  hideAllViews();
  document.getElementById('viewClientMenu').style.display = 'block';
  showBottomNav('menu');

  // Switcher rapide vers les autres restaurants WS
  const sw = document.getElementById('quickRestPills');
  if (sw) {
    sw.innerHTML = restaurants.length > 1
      ? restaurants.map(x => `<button type="button" class="cat-pill ${x.id === r.id ? 'active' : ''}" style="padding:5px 12px;font-size:12px;" onclick="openRestaurantMenu('${x.id}')">${esc(x.name)}</button>`).join('')
      : '';
  }

  document.getElementById('restHeroImg').src = r.bannerImg || '/images/ws-banner.jpg';
  document.getElementById('restHeroCuisine').textContent = r.cuisine || 'WS';
  document.getElementById('heroTitle').textContent = r.name;
  document.getElementById('heroMeta').textContent = `${r.address} • ${r.hoursText} • ${formatRestDeliveryShort(r)} • Aucun minimum`;
  document.getElementById('heroCallResto').href = 'tel:' + String(r.phone || store?.phone || '').replace(/\s+/g, '');

  const pill = document.getElementById('heroStatusPill');
  const notice = document.getElementById('closedNotice');
  if (r.isOpen) {
    pill.className = 'pill pill-open';
    pill.innerHTML = '<span class="status-dot" style="background:#16a34a;"></span> Ouvert aux commandes';
    notice.classList.remove('show');
  } else {
    pill.className = 'pill pill-closed';
    pill.innerHTML = '<span class="status-dot" style="background:#dc2626;"></span> Fermé';
    notice.classList.add('show');
    document.getElementById('closedNoticeText').innerHTML = `${esc(r.name)} est fermé pour les commandes immédiates.${r.scheduledOpenAt ? ` Réouverture prévue le <strong>${new Date(r.scheduledOpenAt).toLocaleString('fr-FR')}</strong>.` : ''} Vous pouvez planifier votre commande en avance.`;
  }

  renderFulfillmentInfo();
  renderCats();
  renderMenu();
  renderCartFloat();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function setFulfillmentType(type) {
  const r = getSelectedRestaurant();
  if (type === 'pickup' && r?.clickAndCollectEnabled === false) {
    showToast('Le Click & Collect est désactivé sur ce restaurant.');
    return;
  }
  fulfillmentType = type === 'pickup' ? 'pickup' : 'delivery';
  ['ffDeliveryBtn', 'ffDeliveryBtn2', 'coDelivBtn'].forEach(id => document.getElementById(id)?.classList.toggle('active', fulfillmentType === 'delivery'));
  ['ffPickupBtn', 'ffPickupBtn2', 'coPickupBtn'].forEach(id => document.getElementById(id)?.classList.toggle('active', fulfillmentType === 'pickup'));
  renderFulfillmentInfo();
  renderCartFloat();
  if (document.getElementById('checkoutModal')?.classList.contains('open')) refreshCheckoutQuote();
}

function renderFulfillmentInfo() {
  const r = getSelectedRestaurant();
  const el = document.getElementById('fulfillInfoText');
  if (!el || !r) return;
  if (fulfillmentType === 'pickup') {
    el.innerHTML = `<strong style="color:var(--brand-dark);">Click &amp; Collect : 0,00 €</strong> • Retrait chez ${esc(r.name)} (~${r.prepMinutes || 15} min)`;
  } else {
    const zones = r.deliveryZones || [];
    const maxKm = zones.length ? zones[zones.length - 1].maxKm : 12;
    el.textContent = r.deliveryPricingMode === 'per_km'
      ? `Livraison au km : ${euro(r.deliveryPricePerKm || 0)}/km (jusqu’à ${maxKm} km)`
      : `Livraison : ${formatRestDeliveryShort(r)} (jusqu’à ${maxKm} km)`;
  }
}

function getRestaurantMenu(restId) {
  return menu.filter(m => m.restaurantId === (restId || selectedRestaurantId));
}

function renderCats() {
  const rMenu = getRestaurantMenu();
  const cats = ['Tout', ...new Set(rMenu.map(m => m.category))];
  document.getElementById('catsBar').innerHTML = cats.map(c =>
    `<button class="cat-pill ${c === selectedCat ? 'active' : ''}" onclick="selectedCat='${esc(c).replace(/'/g, "\\'")}'; renderCats(); renderMenu();">${esc(c)}</button>`
  ).join('');
}

function renderMenu() {
  const rMenu = getRestaurantMenu();
  const q = (document.getElementById('searchInput')?.value || '').toLowerCase().trim();
  const list = rMenu.filter(m => (selectedCat === 'Tout' || m.category === selectedCat) && (!q || m.name.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q)));
  const box = document.getElementById('menuContainer');
  if (!box) return;
  if (!list.length) {
    box.innerHTML = '<div class="panel" style="text-align:center;color:var(--muted);padding:34px;">Aucun plat dans cette catégorie pour ce restaurant.</div>';
    return;
  }
  const grouped = {};
  list.forEach(m => { (grouped[m.category] = grouped[m.category] || []).push(m); });
  box.innerHTML = Object.entries(grouped).map(([cat, items]) => `
    <div class="section-head"><h2>${esc(cat)}</h2><span style="font-size:12px;color:var(--muted);">${items.length} plat${items.length > 1 ? 's' : ''}</span></div>
    <div class="menu-grid">
      ${items.map(m => `
        <div class="food-card ${m.available ? '' : 'out'}" onclick="${m.available ? `openItemModal('${m.id}')` : ''}">
          <div class="food-body">
            <div class="food-title">${esc(m.name)}</div>
            <div class="food-badges">
              ${m.popular ? '<span class="badge-pop">Signature</span>' : ''}
              ${m.customizable ? '<span class="badge-menu">Formule Menu</span>' : ''}
              ${!m.available ? '<span class="badge-out">Rupture</span>' : ''}
            </div>
            <div class="food-price">${euro(m.price)}</div>
            <div class="food-desc">${esc(m.desc)}</div>
          </div>
          <div class="food-media">
            <img src="${esc(m.img)}" alt="${esc(m.name)}" loading="lazy" />
            ${m.available ? '<div class="fab-add">+</div>' : ''}
          </div>
        </div>`).join('')}
    </div>`).join('');
}

// ==================== PRODUIT & PANIER ====================
function openItemModal(id) {
  currentItem = menu.find(m => m.id === id);
  if (!currentItem) return;
  pmQty = 1; pmIsMenu = false; pmSelectedExtras = new Set(); pmRem = new Set(); pmSau = new Set();
  document.getElementById('pmTitle').textContent = currentItem.name;
  document.getElementById('pmImg').src = currentItem.img;
  document.getElementById('pmDesc').textContent = currentItem.desc;
  document.getElementById('pmPrice').textContent = euro(currentItem.price);
  document.getElementById('pmFreeNote').value = '';
  document.getElementById('pmQty').textContent = '1';

  const upgWrap = document.getElementById('pmMenuUpgradeWrap');
  const upgChk = document.getElementById('pmIsMenuToggle');
  if (currentItem.customizable) {
    upgWrap.style.display = 'block';
    upgWrap.classList.remove('active');
    upgChk.checked = false;
    document.getElementById('pmMenuChoices').style.display = 'none';
    document.getElementById('pmMenuSide').innerHTML = (v2Catalog.menuSides || []).map(s => `<option value="${s.id}">${esc(s.name)}${s.supplement > 0 ? ` (+${euro(s.supplement)})` : ' (inclus)'}</option>`).join('');
    document.getElementById('pmMenuDrink').innerHTML = (v2Catalog.menuDrinks || []).map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('');
    document.getElementById('pmCustomWrap').style.display = 'block';
    document.getElementById('pmExtrasList').innerHTML = (v2Catalog.extras || []).map(e =>
      `<div class="extra-row" data-eid="${e.id}" onclick="togglePmExtra('${e.id}',this)"><span>${esc(e.name)}</span><strong>+${euro(e.price)}</strong></div>`
    ).join('');
    document.getElementById('pmIngChips').innerHTML = REMOVALS.map(r => `<span class="chip" onclick="toggleChip(this,'rem','${r}')">${r}</span>`).join('');
    document.getElementById('pmSauceChips').innerHTML = SAUCES.map(s => `<span class="chip" onclick="toggleChip(this,'sau','${s}')">${s}</span>`).join('');
  } else {
    upgWrap.style.display = 'none';
    document.getElementById('pmCustomWrap').style.display = 'none';
  }
  switchProductTab('order');
  renderStars('itemStarPicker', itemStarVal, v => { itemStarVal = v; });
  updatePmTotal();
  document.getElementById('itemModal').classList.add('open');
}
function togglePmMenuUpgrade(checked) {
  pmIsMenu = checked;
  document.getElementById('pmMenuUpgradeWrap').classList.toggle('active', checked);
  document.getElementById('pmMenuChoices').style.display = checked ? 'block' : 'none';
  updatePmTotal();
}
function togglePmExtra(eid, el) {
  if (pmSelectedExtras.has(eid)) { pmSelectedExtras.delete(eid); el.classList.remove('selected'); }
  else { pmSelectedExtras.add(eid); el.classList.add('selected'); }
  updatePmTotal();
}
function toggleChip(el, type, val) {
  const set = type === 'rem' ? pmRem : pmSau;
  if (set.has(val)) { set.delete(val); el.classList.remove('selected'); }
  else { set.add(val); el.classList.add('selected'); }
}
function changePmQty(d) { pmQty = Math.max(1, Math.min(20, pmQty + d)); document.getElementById('pmQty').textContent = pmQty; updatePmTotal(); }
function computeCurrentUnitPrice() {
  if (!currentItem) return 0;
  let unit = currentItem.price;
  if (pmIsMenu && currentItem.customizable) {
    unit += v2Catalog.menuUpgradePrice || 3.5;
    const side = (v2Catalog.menuSides || []).find(s => s.id === document.getElementById('pmMenuSide')?.value);
    if (side?.supplement) unit += side.supplement;
  }
  for (const eid of pmSelectedExtras) {
    const ex = (v2Catalog.extras || []).find(e => e.id === eid);
    if (ex) unit += ex.price;
  }
  return Number(unit.toFixed(2));
}
function updatePmTotal() { document.getElementById('pmBtnTotal').textContent = euro(computeCurrentUnitPrice() * pmQty); }
function switchProductTab(tab) {
  document.getElementById('pmTabOrder').classList.toggle('active', tab === 'order');
  document.getElementById('pmTabReviews').classList.toggle('active', tab === 'reviews');
  document.getElementById('pmPaneOrder').style.display = tab === 'order' ? 'block' : 'none';
  document.getElementById('pmPaneReviews').style.display = tab === 'reviews' ? 'block' : 'none';
}

function addCurrentItemToCart() {
  if (!currentItem) return;
  const itemRestId = currentItem.restaurantId || selectedRestaurantId;
  if (cartState.items.length > 0 && cartState.restaurantId && cartState.restaurantId !== itemRestId) {
    const prevRest = restaurants.find(r => r.id === cartState.restaurantId)?.name || 'un autre restaurant';
    const nextRest = restaurants.find(r => r.id === itemRestId)?.name || 'ce restaurant';
    if (!confirm(`Votre panier contient des articles de ${prevRest}.\n\nVider le panier pour commander chez ${nextRest} ?`)) return;
    cartState = { restaurantId: itemRestId, items: [] };
  }
  cartState.restaurantId = itemRestId;
  const sideId = pmIsMenu ? document.getElementById('pmMenuSide')?.value : '';
  const drinkId = pmIsMenu ? document.getElementById('pmMenuDrink')?.value : '';
  const sideObj = (v2Catalog.menuSides || []).find(s => s.id === sideId);
  const drinkObj = (v2Catalog.menuDrinks || []).find(d => d.id === drinkId);
  const parts = [];
  if (pmIsMenu) parts.push(`FORMULE MENU (${sideObj?.name || 'Frites'} + ${drinkObj?.name || 'Boisson'})`);
  if (pmSelectedExtras.size) parts.push('Suppléments : ' + [...pmSelectedExtras].map(id => (v2Catalog.extras || []).find(e => e.id === id)?.name).filter(Boolean).join(', '));
  if (pmRem.size) parts.push([...pmRem].join(', '));
  if (pmSau.size) parts.push('Sauce : ' + [...pmSau].join(', '));
  const free = document.getElementById('pmFreeNote').value.trim();
  if (free) parts.push(free);

  cartState.items.push({
    id: currentItem.id, name: currentItem.name, price: computeCurrentUnitPrice(), qty: pmQty,
    isMenu: pmIsMenu, menuSideId: sideId, menuDrinkId: drinkId, extraIds: [...pmSelectedExtras],
    instructions: parts.join(' • ')
  });
  saveCart();
  closeModal('itemModal');
  renderCartFloat();
  showToast(`${pmQty}x ${currentItem.name} ajouté au panier.`);
}

function renderCartFloat() {
  const cf = document.getElementById('cartFloat');
  if (!cf) return;
  const visible = (document.getElementById('viewClientHub').style.display === 'block' || document.getElementById('viewClientMenu').style.display === 'block');
  if (!cartState.items.length || !visible || hasAdminAccess(user) || hasDriverAccess(user)) {
    cf.classList.remove('show');
    return;
  }
  const n = cartState.items.reduce((s, i) => s + i.qty, 0);
  const sub = cartState.items.reduce((s, i) => s + i.price * i.qty, 0);
  const restName = restaurants.find(r => r.id === cartState.restaurantId)?.name || 'WS';
  document.getElementById('cfCount').textContent = `${n} article${n > 1 ? 's' : ''} • ${restName}`;
  document.getElementById('cfSub').textContent = fulfillmentType === 'pickup' ? 'Click & Collect (0 €)' : 'Livraison directe WS';
  document.getElementById('cfTotal').textContent = euro(sub);
  cf.classList.add('show');
}

// ==================== CHECKOUT & EMAIL VERIFICATION ====================
async function openCheckout() {
  if (!cartState.items.length) return;
  if (!user) { openAuthModal('register'); showToast('Créez votre compte (avec code email) pour commander.'); return; }
  if (user.role === 'client' && store?.requireEmailVerification !== false && !user.emailVerified) {
    openEmailVerifyModal();
    showToast('Validez d’abord votre adresse email avec le code à 6 chiffres.');
    return;
  }
  const rest = restaurants.find(r => r.id === cartState.restaurantId) || getSelectedRestaurant();
  document.getElementById('coRestNameTag').textContent = rest ? `• ${rest.name}` : '';
  document.getElementById('coErr').textContent = '';
  document.getElementById('coUserBox').innerHTML = `<strong>${esc(user.fullName)}</strong> (${esc(user.phone)})<br/><span style="color:var(--muted);">${esc(user.address)}</span>`;
  document.getElementById('payOptCash').style.display = store?.allowCashPayment === false ? 'none' : 'block';
  document.getElementById('payOptBankRib').style.display = (store?.bankRibConfigured && (store?.paymentProvider === 'bank_rib' || store?.allowBankTransfer)) ? 'block' : 'none';
  if (store?.paymentProvider === 'bank_rib' && store?.bankRibConfigured) {
    const rb = document.getElementById('payOptBankRib');
    if (rb) pickPay(rb);
  }
  const loyBox = document.getElementById('coLoyaltyBox');
  const pts = loyalty?.points ?? user.loyaltyPoints ?? 0;
  if (store?.loyaltyEnabled !== false && pts >= 250) {
    loyBox.style.display = 'block';
    document.getElementById('coLoyAvailPts').textContent = pts;
    const opts = ['<option value="">Ne pas utiliser mes points</option>'].concat(
      (v2Catalog.loyaltyRewards || []).filter(r => pts >= r.pointsCost).map(r => `<option value="${r.id}" ${selectedLoyaltyRewardId === r.id ? 'selected' : ''}>${esc(r.name)} (${r.pointsCost} pts)</option>`)
    );
    document.getElementById('coLoyaltySelect').innerHTML = opts.join('');
  } else loyBox.style.display = 'none';

  renderCoItems();
  document.getElementById('checkoutModal').classList.add('open');
  await refreshCheckoutQuote();
}

function renderCoItems() {
  document.getElementById('coItemsList').innerHTML = cartState.items.map((it, idx) => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px;gap:8px;">
      <div><strong>${it.qty}x ${esc(it.name)}</strong>${it.instructions ? `<div style="font-size:11.5px;color:var(--amber);">${esc(it.instructions)}</div>` : ''}</div>
      <div style="display:flex;align-items:center;gap:8px;"><strong>${euro(it.price * it.qty)}</strong><button class="btn btn-soft btn-sm" style="padding:3px 7px;" onclick="removeCartItem(${idx})">✕</button></div>
    </div>`).join('');
}

function removeCartItem(idx) {
  cartState.items.splice(idx, 1);
  if (!cartState.items.length) cartState.restaurantId = null;
  saveCart();
  renderCartFloat();
  if (!cartState.items.length) { closeModal('checkoutModal'); return; }
  renderCoItems();
  refreshCheckoutQuote();
}

async function refreshCheckoutQuote() {
  try {
    const q = await api('/api/quote', {
      method: 'POST',
      body: JSON.stringify({
        restaurantId: cartState.restaurantId,
        items: cartState.items,
        fulfillmentType,
        promoCode: document.getElementById('coPromoInput')?.value || '',
        loyaltyRewardId: document.getElementById('coLoyaltySelect')?.value || ''
      })
    });
    lastQuote = q;
    document.getElementById('coSub').textContent = euro(q.subtotal);
    document.getElementById('coFee').textContent = euro(q.deliveryFee);
    document.getElementById('coTotal').textContent = euro(q.total);
    document.getElementById('coZoneInfo').textContent = q.outOfZone
      ? `Hors zone de livraison (${q.distanceKm} km) — choisissez le Click & Collect.`
      : (q.deliveryZoneName ? `${q.deliveryZoneName}${q.distanceKm != null ? ` (${q.distanceKm} km)` : ''}` : '');
    document.getElementById('coZoneInfo').style.color = q.outOfZone ? 'var(--danger)' : 'var(--brand-dark)';

    const pm = document.getElementById('coPromoMsg');
    pm.textContent = q.promoMessage || '';
    pm.style.color = q.promoValid ? 'var(--brand-dark)' : 'var(--danger)';
    document.getElementById('coPromoRow').style.display = q.promoDiscount > 0 ? 'flex' : 'none';
    document.getElementById('coPromoDisc').textContent = '-' + euro(q.promoDiscount);
    document.getElementById('coLoyRow').style.display = q.loyaltyDiscount > 0 ? 'flex' : 'none';
    document.getElementById('coLoyDisc').textContent = '-' + euro(q.loyaltyDiscount);
    document.getElementById('coPtsEarn').textContent = q.pointsToEarn > 0 ? `+${q.pointsToEarn} points fidélité WS offerts` : '';
    updateCheckoutCashPreview();
  } catch (err) { document.getElementById('coErr').textContent = err.message; }
}

function getSelectedCashBill() {
  const sel = document.getElementById('coCashChange')?.value || '0';
  if (sel === 'custom') {
    const v = Number(document.getElementById('coCashCustomBill')?.value || 0);
    return Number.isFinite(v) && v > 0 ? Number(v.toFixed(2)) : 0;
  }
  const n = Number(sel);
  return Number.isFinite(n) && n > 0 ? Number(n.toFixed(2)) : 0;
}

function updateCheckoutCashPreview() {
  const sel = document.getElementById('coCashChange')?.value || '0';
  const customEl = document.getElementById('coCashCustomBill');
  if (customEl) customEl.style.display = sel === 'custom' ? 'block' : 'none';
  const prev = document.getElementById('coCashChangePreview');
  if (!prev) return;
  const total = Number(lastQuote?.total || 0);
  const bill = getSelectedCashBill();
  if (!bill) {
    prev.textContent = total > 0 ? `Compte exact : vous réglez ${euro(total)} au livreur.` : '';
    return;
  }
  if (bill < total) {
    prev.textContent = `Billet (${euro(bill)}) inférieur au total (${euro(total)}) — choisissez un billet supérieur ou compte exact.`;
    return;
  }
  const change = Number(((Math.round(bill * 100) - Math.round(total * 100)) / 100).toFixed(2));
  prev.textContent = change > 0
    ? `Billet de ${euro(bill)} → le livreur préparera exactement ${euro(change)} de monnaie.`
    : `Compte exact : ${euro(total)} (0,00 € de monnaie).`;
}

function setSchedMode(m) {
  schedMode = m;
  document.getElementById('coNowBtn').classList.toggle('active', m === 'now');
  document.getElementById('coLaterBtn').classList.toggle('active', m === 'later');
  document.getElementById('coSchedWrap').style.display = m === 'later' ? 'block' : 'none';
}
function pickPay(el) {
  document.querySelectorAll('.pay-opt').forEach(x => x.classList.remove('active'));
  el.classList.add('active');
  selectedPay = el.dataset.pm;
  document.getElementById('cashChangeWrap').style.display = selectedPay === 'cash' ? 'block' : 'none';
  if (selectedPay === 'cash') updateCheckoutCashPreview();
  const btn = document.getElementById('coPayBtn');
  const hint = document.getElementById('coPayHint');
  if (selectedPay === 'cash') { btn.textContent = 'Confirmer la commande (Espèces)'; hint.textContent = 'QR Espèces certifié + code PIN 4 chiffres générés à la validation.'; }
  else if (selectedPay === 'bank_rib') { btn.textContent = 'Afficher le RIB et commander'; hint.textContent = 'Validation dès réception du virement bancaire.'; }
  else { btn.textContent = 'Payer et commander'; hint.textContent = store?.paymentProvider === 'test' ? 'Mode Test gratuit (0 € prélevé) • QR Payé en ligne.' : 'Paiement en ligne sécurisé • QR Payé en ligne.'; }
}

async function submitCheckout() {
  const errEl = document.getElementById('coErr');
  errEl.textContent = '';
  const btn = document.getElementById('coPayBtn');
  btn.disabled = true;
  try {
    const cashBill = selectedPay === 'cash' ? getSelectedCashBill() : 0;
    const res = await api('/api/orders/checkout', {
      method: 'POST',
      body: JSON.stringify({
        restaurantId: cartState.restaurantId,
        items: cartState.items,
        fulfillmentType,
        generalNotes: document.getElementById('coNotes').value.trim(),
        scheduledFor: schedMode === 'later' ? document.getElementById('coSchedInput').value : null,
        promoCode: document.getElementById('coPromoInput').value.trim(),
        loyaltyRewardId: document.getElementById('coLoyaltySelect')?.value || '',
        paymentMethod: selectedPay,
        cashClientBill: cashBill,
        cashChangeFor: cashBill > 0 ? `billet de ${euro(cashBill)}` : ''
      })
    });
    if (res.redirectUrl) { window.location.href = res.redirectUrl; return; }
    cartState = { restaurantId: null, items: [] };
    saveCart();
    renderCartFloat();
    closeModal('checkoutModal');
    if (res.loyalty) { loyalty = res.loyalty; updateLoyaltyBadges(); }
    if (res.order) {
      myOrders = [res.order, ...myOrders.filter(o => o.id !== res.order.id)];
      renderNavbar();
      await openOrderTracking(res.order.id);
      if (res.bankTransfer) openBankTransferModal(res.bankTransfer);
    }
  } catch (err) {
    if (err.data?.requireEmailVerification) {
      closeModal('checkoutModal');
      openEmailVerifyModal();
    } else errEl.textContent = err.message;
  } finally { btn.disabled = false; }
}

// ==================== AUTH & VÉRIFICATION EMAIL 6 CHIFFRES ====================
function openAuthModal(tab = 'login') {
  document.getElementById('lErr').textContent = '';
  document.getElementById('rErr').textContent = '';
  if (user) {
    document.getElementById('authGuestPane').style.display = 'none';
    document.getElementById('authUserPane').style.display = 'block';
    document.getElementById('authModalTitle').textContent = 'Mon profil WS';
    document.getElementById('upRoleLabel').textContent = user.role === 'admin' ? 'Administrateur' : (user.role === 'driver' ? 'Livreur' : 'Client');
    document.getElementById('upEmailBadge').textContent = user.email ? `${user.email} ${user.emailVerified ? '(vérifié)' : '(à vérifier)'}` : user.phone;
    document.getElementById('upName').value = user.fullName || '';
    document.getElementById('upPhoneInput').value = user.phone || '';
    document.getElementById('upAddr').value = user.address || '';
    document.getElementById('upDetails').value = user.addressDetails || '';
  } else {
    document.getElementById('authGuestPane').style.display = 'block';
    document.getElementById('authUserPane').style.display = 'none';
    document.getElementById('authModalTitle').textContent = 'Compte WS';
    switchAuthPane(tab);
  }
  document.getElementById('authModal').classList.add('open');
}
function switchAuthPane(p) {
  document.getElementById('atLogin').classList.toggle('active', p === 'login');
  document.getElementById('atReg').classList.toggle('active', p === 'register');
  document.getElementById('loginBox').style.display = p === 'login' ? 'block' : 'none';
  document.getElementById('regBox').style.display = p === 'register' ? 'block' : 'none';
}
async function geolocateAddress(inputId, stateId) {
  if (!navigator.geolocation) return showToast('GPS indisponible.');
  document.getElementById(stateId).textContent = 'Localisation...';
  navigator.geolocation.getCurrentPosition(async pos => {
    geoCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    try {
      const r = await api(`/api/geo/reverse?lat=${geoCoords.lat}&lng=${geoCoords.lng}`);
      document.getElementById(inputId).value = r.address;
      document.getElementById(stateId).textContent = 'Position GPS enregistrée.';
    } catch { document.getElementById(stateId).textContent = 'GPS actif.'; }
  }, () => { document.getElementById(stateId).textContent = 'Autorisez le GPS.'; });
}
async function doLogin() {
  try {
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: document.getElementById('lIdent').value.trim(), password: document.getElementById('lPass').value })
    });
    token = res.token; safeStorage.set('ws_auth_token', token);
    user = res.user;
    closeModal('authModal');
    await bootstrap();
    showToast(`Bienvenue ${user.fullName} !`);
  } catch (err) { document.getElementById('lErr').textContent = err.message; }
}
async function doRegister() {
  try {
    const res = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: document.getElementById('rName').value.trim(),
        email: document.getElementById('rEmail').value.trim(),
        phone: document.getElementById('rPhone').value.trim(),
        address: document.getElementById('rAddr').value.trim(),
        addressDetails: document.getElementById('rDetails').value.trim(),
        password: document.getElementById('rPass').value,
        lat: geoCoords.lat, lng: geoCoords.lng
      })
    });
    token = res.token; safeStorage.set('ws_auth_token', token);
    user = res.user;
    lastPreviewOtp = res.emailVerification?.previewCode || null;
    closeModal('authModal');
    await bootstrap();
    openEmailVerifyModal(res.emailVerification);
  } catch (err) { document.getElementById('rErr').textContent = err.message; }
}

function openEmailVerifyModal(evInfo = null) {
  if (!user) return;
  document.getElementById('evEmailLabel').textContent = user.email || '';
  document.getElementById('evCodeInput').value = '';
  document.getElementById('evErr').textContent = '';
  const pBox = document.getElementById('evPreviewBox');
  const codeToShow = evInfo?.previewCode || lastPreviewOtp;
  if (codeToShow) {
    pBox.style.display = 'block';
    pBox.innerHTML = `<strong>Mode aperçu (serveur email non configuré)</strong> — Votre code de vérification à 6 chiffres est : <strong style="font-size:16px;letter-spacing:3px;color:var(--ink);">${esc(codeToShow)}</strong>`;
  } else {
    pBox.style.display = 'none';
  }
  document.getElementById('emailVerifyModal').classList.add('open');
}

async function submitEmailVerification() {
  const errEl = document.getElementById('evErr');
  errEl.textContent = '';
  try {
    const code = document.getElementById('evCodeInput').value.trim();
    const res = await api('/api/auth/verify-email', { method: 'POST', body: JSON.stringify({ code }) });
    user = res.user;
    lastPreviewOtp = null;
    closeModal('emailVerifyModal');
    renderVerifyBanner();
    renderNavbar();
    showToast('Email vérifié ! Vous pouvez commander dans tous les restaurants WS.');
  } catch (err) { errEl.textContent = err.message; }
}

async function resendEmailVerificationCode() {
  try {
    const res = await api('/api/auth/resend-code', { method: 'POST' });
    lastPreviewOtp = res.emailVerification?.previewCode || null;
    openEmailVerifyModal(res.emailVerification);
    showToast(res.emailVerification?.sent ? 'Nouveau code envoyé par email.' : 'Nouveau code généré.');
  } catch (err) { document.getElementById('evErr').textContent = err.message; }
}

async function saveUserProfile() {
  try {
    const res = await api('/api/auth/me', {
      method: 'PUT',
      body: JSON.stringify({
        fullName: document.getElementById('upName').value,
        phone: document.getElementById('upPhoneInput').value,
        address: document.getElementById('upAddr').value,
        addressDetails: document.getElementById('upDetails').value,
        lat: geoCoords.lat ?? user.lat, lng: geoCoords.lng ?? user.lng
      })
    });
    user = res.user; renderNavbar(); closeModal('authModal'); showToast('Profil mis à jour.');
  } catch (err) { showToast(err.message); }
}

async function doLogout() {
  if (simGpsTimer) { clearInterval(simGpsTimer); simGpsTimer = null; }
  if (gpsWatchId !== null) { navigator.geolocation.clearWatch(gpsWatchId); gpsWatchId = null; }
  if (fleetSimTimer) { clearInterval(fleetSimTimer); fleetSimTimer = null; }
  if (fleetGpsWatchId !== null) { navigator.geolocation.clearWatch(fleetGpsWatchId); fleetGpsWatchId = null; }
  if (html5Qr) { await html5Qr.stop().catch(() => {}); html5Qr = null; }
  stopContinuousRing();
  unackedOrderIds.clear();
  document.getElementById('newOrderAlert')?.classList.remove('show');
  document.getElementById('lateAlert')?.classList.remove('show');
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  token = ''; safeStorage.remove('ws_auth_token');
  user = null; lastPreviewOtp = null;
  if (roleSSE) { roleSSE.close(); roleSSE = null; }
  if (orderSSE) { orderSSE.close(); orderSSE = null; }
  closeModal('authModal');
  history.replaceState({}, '', '/');
  await bootstrap();
}

// ==================== FIDÉLITÉ, AVIS, SONDAGES, SUIVI CLIENT ====================
function renderLoyaltyView() {
  const pts = loyalty?.points ?? user?.loyaltyPoints ?? 0;
  document.getElementById('loyPointsBig').textContent = pts;
  const rewards = loyalty?.rewards || v2Catalog.loyaltyRewards || [];
  const nextRew = rewards.find(r => pts < r.pointsCost) || rewards[rewards.length - 1];
  const pct = nextRew ? Math.min(100, Math.round((pts / nextRew.pointsCost) * 100)) : 100;
  document.getElementById('loyProgressFill').style.width = pct + '%';
  document.getElementById('loyNextHint').textContent = !user ? 'Connectez-vous pour cumuler 10 pts par euro.' : (pts < (nextRew?.pointsCost || 1000) ? `Encore ${nextRew.pointsCost - pts} pts pour : ${nextRew.name}` : 'Toutes les récompenses sont débloquées !');
  document.getElementById('loyRewardsGrid').innerHTML = rewards.map(r => {
    const ok = Boolean(user && pts >= r.pointsCost);
    const chosen = selectedLoyaltyRewardId === r.id;
    return `<div class="reward-card ${ok ? 'unlocked' : ''}"><div><span class="pill ${ok ? 'pill-open' : 'pill-neutral'}">${r.pointsCost} pts</span><div style="font-weight:700;font-size:14.5px;margin-top:8px;">${esc(r.name)}</div></div><button class="btn ${chosen ? 'btn-ink' : (ok ? 'btn-accent' : 'btn-soft')} btn-sm" ${ok ? '' : 'disabled'} onclick="selectedLoyaltyRewardId=selectedLoyaltyRewardId==='${r.id}'?'':'${r.id}';renderLoyaltyView();">${chosen ? 'Sélectionnée' : (ok ? 'Utiliser au panier' : `Manque ${Math.max(0, r.pointsCost - pts)} pts`)}</button></div>`;
  }).join('');
  const hist = loyalty?.history || [];
  document.getElementById('loyHistoryList').innerHTML = hist.length
    ? hist.map(h => `<div style="display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--border);font-size:13px;"><div><strong>${esc(h.reason)}</strong><div style="font-size:11px;color:var(--muted);">${new Date(h.createdAt).toLocaleString('fr-FR')}</div></div><strong style="color:${h.delta >= 0 ? 'var(--brand-dark)' : 'var(--amber)'};">${h.delta >= 0 ? '+' : ''}${h.delta} pts</strong></div>`).join('')
    : '<p style="color:var(--muted);font-size:13px;padding:12px 0;">Passez votre première commande pour cumuler des points.</p>';
}

function renderMyOrdersPage() {
  const labels = { PENDING_PAYMENT: 'Paiement en attente', AWAITING_ACCEPTANCE: 'En attente de validation', SCHEDULED: 'Planifiée', PREPARING: 'En préparation', READY_FOR_PICKUP: 'Prête', OUT_FOR_DELIVERY: 'En livraison', DELIVERED: 'Livrée', CANCELLED: 'Refusée' };
  document.getElementById('myOrdersPageList').innerHTML = myOrders.length
    ? myOrders.map(o => `<div style="border:1px solid var(--border);border-radius:12px;padding:13px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;"><div><strong>${o.orderNumber}</strong> • ${esc(o.restaurantName)} • ${euro(o.total)}<div style="font-size:12px;color:var(--muted);margin-top:3px;">${new Date(o.createdAt).toLocaleString('fr-FR')} • ${labels[o.status] || o.status}</div></div><button class="btn btn-ink btn-sm" onclick="openOrderTracking('${o.id}')">Suivre →</button></div>`).join('')
    : '<p style="text-align:center;color:var(--muted);padding:26px;">Aucune commande pour le moment.</p>';
}

function renderStars(id, val, cb) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = [1, 2, 3, 4, 5].map(n => `<span class="${n <= val ? 'lit' : ''}" data-n="${n}">★</span>`).join('');
  el.querySelectorAll('span').forEach(sp => sp.onclick = () => { cb(Number(sp.dataset.n)); renderStars(id, Number(sp.dataset.n), cb); });
}
function openStoreReviewModal() {
  if (!user) { openAuthModal('login'); showToast('Connectez-vous pour envoyer un avis.'); return; }
  renderStars('storeStarPicker', storeStarVal, v => { storeStarVal = v; });
  document.getElementById('storeRevText').value = '';
  document.getElementById('storeRevModal').classList.add('open');
}
async function submitStoreReview() {
  try {
    await api('/api/reviews', { method: 'POST', body: JSON.stringify({ restaurantId: selectedRestaurantId, rating: storeStarVal, comment: document.getElementById('storeRevText').value }) });
    closeModal('storeRevModal'); showToast('Merci, votre avis privé a été transmis à la direction WS.');
  } catch (err) { showToast(err.message); }
}
async function submitItemReview() {
  if (!user) { openAuthModal('login'); return; }
  try {
    await api('/api/reviews', { method: 'POST', body: JSON.stringify({ restaurantId: currentItem?.restaurantId || selectedRestaurantId, menuItemId: currentItem?.id, rating: itemStarVal, comment: document.getElementById('itemRevComment').value }) });
    document.getElementById('itemRevComment').value = '';
    showToast('Avis envoyé en privé à la direction.');
  } catch (err) { showToast(err.message); }
}
function renderPolls() {
  const box = document.getElementById('pollsContainer');
  if (!box) return;
  box.innerHTML = polls.length
    ? polls.map(p => `<div style="margin-bottom:14px;"><div style="font-weight:700;font-size:13.5px;margin-bottom:8px;">${esc(p.question)}</div>${p.options.map(o => `<div class="poll-opt ${p.userVote === o.index ? 'voted' : ''}" onclick="voteOnPoll('${p.id}',${o.index})"><div class="poll-fill" style="width:${o.percent}%;"></div><div class="poll-text"><span>${esc(o.label)}</span><span>${o.percent}% (${o.votes})</span></div></div>`).join('')}</div>`).join('')
    : '<p style="font-size:13px;color:var(--muted);">Aucun sondage actif.</p>';
}
async function voteOnPoll(pollId, idx) {
  if (!user) { openAuthModal('login'); return; }
  try {
    const r = await api(`/api/polls/${pollId}/vote`, { method: 'POST', body: JSON.stringify({ optionIndex: idx }) });
    polls = polls.map(p => p.id === pollId ? r.poll : p);
    renderPolls();
  } catch (err) { showToast(err.message); }
}
function renderCommunityReviews() {
  const box = document.getElementById('reviewsContainer');
  if (!box) return;
  box.innerHTML = `<p style="font-size:13px;color:var(--muted);line-height:1.6;margin-bottom:12px;">Vos retours sont strictement confidentiels et lus uniquement par l’équipe WS.</p><button class="btn btn-ink btn-sm" onclick="openStoreReviewModal()">Envoyer un avis privé</button>`;
}

function openBankTransferModal(info = null) {
  const d = info || currentBankTransfer;
  if (!d) return;
  currentBankTransfer = d;
  document.getElementById('btHolder').textContent = d.holderName || 'WS';
  document.getElementById('btBankRow').style.display = d.bankName ? 'block' : 'none';
  document.getElementById('btBankName').textContent = d.bankName || '';
  document.getElementById('btAmount').textContent = euro(d.amount);
  document.getElementById('btIban').textContent = d.iban || '';
  document.getElementById('btBicRow').style.display = d.bic ? 'block' : 'none';
  document.getElementById('btBic').textContent = d.bic || '';
  document.getElementById('btRef').textContent = d.reference || '';
  document.getElementById('bankTransferModal').classList.add('open');
}
function copyBankField(elId, label) {
  navigator.clipboard?.writeText(document.getElementById(elId)?.textContent || '').then(() => showToast(`${label} copié.`));
}

async function openOrderTracking(orderId) {
  const res = await api(`/api/orders/${orderId}`);
  trackedOrder = res.order;
  hideAllViews();
  document.getElementById('viewOrderTrack').style.display = 'block';
  renderTrackedOrder();
  switchClientMapMode('waze');
  connectOrderSSE(orderId);
}
function renderTrackedOrder() {
  const o = trackedOrder;
  if (!o) return;
  document.getElementById('trOrderNum').textContent = `${o.orderNumber} — ${o.restaurantName}`;
  document.getElementById('trTicketStore').textContent = o.restaurantName;
  document.getElementById('trCallRestoBtn').href = 'tel:' + String(o.restaurantPhone || store?.phone || '').replace(/\s+/g, '');
  document.getElementById('trInvoiceBtn').href = `/invoice/${o.id}?token=${encodeURIComponent(token)}`;
  document.getElementById('trWazeOpenBtn').href = (o.clientLat && o.clientLng) ? `https://waze.com/ul?ll=${o.clientLat},${o.clientLng}&navigate=yes` : `https://waze.com/ul?q=${encodeURIComponent(o.address)}&navigate=yes`;

  const badges = { PENDING_PAYMENT: ['Virement en attente', 'pill-closed'], AWAITING_ACCEPTANCE: ['En attente validation', 'pill-amber'], SCHEDULED: ['Planifiée', 'pill-neutral'], PREPARING: ['En préparation', 'pill-amber'], READY_FOR_PICKUP: ['Prête', 'pill-open'], OUT_FOR_DELIVERY: ['En route', 'pill-blue'], DELIVERED: ['Livrée', 'pill-open'], CANCELLED: ['Refusée', 'pill-closed'] };
  const [bTxt, bCls] = badges[o.status] || [o.status, 'pill-neutral'];
  const b = document.getElementById('trStatusBadge'); b.textContent = bTxt; b.className = `pill ${bCls}`;

  document.getElementById('trAcceptWaitBanner').style.display = o.status === 'AWAITING_ACCEPTANCE' ? 'flex' : 'none';
  document.getElementById('trBankTransferBanner').style.display = o.status === 'PENDING_PAYMENT' ? 'flex' : 'none';
  const drvStrip = document.getElementById('trDriverStrip');
  if (o.status === 'OUT_FOR_DELIVERY' && o.driver?.name) {
    drvStrip.style.display = 'flex';
    document.getElementById('trDriverName').textContent = `${o.driver.name} est en route`;
    document.getElementById('trCallDriverBtn').href = 'tel:' + String(o.driver.phone || '').replace(/\s+/g, '');
  } else drvStrip.style.display = 'none';

  const stepMap = { PREPARING: 1, READY_FOR_PICKUP: 2, OUT_FOR_DELIVERY: 3, DELIVERED: 4 };
  const stIdx = stepMap[o.status] || 0;
  [1, 2, 3, 4].forEach(n => {
    const el = document.getElementById('trSt' + n);
    el.className = 'step-pill' + (n < stIdx ? ' done' : (n === stIdx ? ' active' : ''));
  });
  document.getElementById('trMeta').innerHTML = `<strong>${esc(o.customerName)}</strong> (${esc(o.customerPhone)})<br/>${esc(o.address)}<br/>${new Date(o.createdAt).toLocaleString('fr-FR')}`;
  document.getElementById('trItems').innerHTML = o.items.map(i => `<div style="display:flex;justify-content:space-between;padding:4px 0;font-size:13px;"><span>${i.qty}x ${esc(i.name)}</span><strong>${euro(i.price * i.qty)}</strong></div>`).join('');
  document.getElementById('trSub').textContent = euro(o.subtotal);
  document.getElementById('trFee').textContent = euro(o.deliveryFee);
  document.getElementById('trTotal').textContent = euro(o.total);
  document.getElementById('trPromoRow').style.display = o.promoDiscount > 0 ? 'flex' : 'none';
  document.getElementById('trPromoVal').textContent = '-' + euro(o.promoDiscount);
  document.getElementById('trLoyRow').style.display = o.loyaltyDiscount > 0 ? 'flex' : 'none';
  document.getElementById('trLoyVal').textContent = '-' + euro(o.loyaltyDiscount);
  document.getElementById('trPtsEarned').textContent = o.loyaltyPointsEarned > 0 ? `+${o.loyaltyPointsEarned} pts fidélité crédités` : '';
  const isCash = o.paymentChannel === 'cash' || o.paymentStatus === 'CASH_ON_DELIVERY';
  const qrTheme = o.qrTheme || (isCash ? 'cash' : (o.paymentChannel === 'rib' ? 'rib' : 'online'));
  document.getElementById('trTotalLabel').textContent = isCash ? 'Total à régler (Espèces)' : 'Total payé';
  const qrFooter = document.getElementById('trQrFooter');
  if (qrFooter) qrFooter.className = `receipt-qr-footer qr-${qrTheme}`;
  const qrBadge = document.getElementById('trQrPayBadge');
  if (qrBadge) {
    qrBadge.className = `qr-mode-badge ${qrTheme}`;
    qrBadge.textContent = o.qrPaymentLabel || (isCash ? `QR ESPÈCES • À ENCAISSER ${euro(o.total)}` : 'QR PAYÉ EN LIGNE • 0,00 €');
  }
  const pinBox = document.getElementById('trCashPinBox');
  if (pinBox) {
    pinBox.style.display = isCash ? 'block' : 'none';
    if (isCash) {
      document.getElementById('trCashPinVal').textContent = o.cashConfirmCode || '----';
      document.getElementById('trCashBillInfo').textContent = o.cashClientBill > o.total
        ? `Billet prévu : ${euro(o.cashClientBill)} • Monnaie à recevoir : ${euro(o.cashChangeToPrepare)}`
        : `Montant exact à régler : ${euro(o.total)}`;
    }
  }
  const qrNote = document.getElementById('trQrNote');
  if (qrNote) {
    qrNote.textContent = isCash
      ? `Présentez ce QR Espèces (ou votre code ${o.cashConfirmCode || ''}) au livreur UNIQUEMENT après avoir payé ${euro(o.total)} et reçu votre monnaie.`
      : 'Commande déjà payée en ligne (0,00 € à régler au livreur) — QR de clôture livraison.';
  }
  const sealEl = document.getElementById('trQrSealVal');
  if (sealEl) sealEl.textContent = o.cashQrSeal ? `Sceau cryptographique : ${o.cashQrSeal}` : '';
  const certBanner = document.getElementById('trCashCertBanner');
  if (certBanner) {
    if (isCash && o.cashCertHash) {
      certBanner.style.display = 'block';
      certBanner.innerHTML = `<strong>✓ Encaissement espèces certifié au centime près</strong><br/>Livreur : <strong>${esc(o.cashCollectedByName || o.driver?.name || 'Livreur WS')}</strong> • Encaissé : <strong>${euro(o.cashCollected || o.total)}</strong> (Reçu ${euro(o.cashReceivedFromClient || o.total)} • Monnaie rendue ${euro(o.cashChangeReturned || 0)})<br/>Certificat : <code>${esc(o.cashCertHash)}</code>`;
    } else certBanner.style.display = 'none';
  }
  if (o.clientQrDataUrl) document.getElementById('trClientQr').src = o.clientQrDataUrl;
  renderChatFeed('trChatFeed', o.messages || [], 'client');
}
function renderChatFeed(id, msgs, myRole) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = msgs.length
    ? msgs.map(m => `<div class="bubble ${m.sender === myRole ? 'mine' : 'other'}"><small>${esc(m.senderName)} • ${new Date(m.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</small>${esc(m.text)}</div>`).join('')
    : '<p style="text-align:center;color:var(--muted);font-size:12.5px;margin:auto;">Aucun message.</p>';
  el.scrollTop = el.scrollHeight;
}
async function sendClientChat() {
  const inp = document.getElementById('trChatInput');
  const text = inp.value.trim();
  if (!text || !trackedOrder) return;
  inp.value = '';
  const r = await api(`/api/orders/${trackedOrder.id}/messages`, { method: 'POST', body: JSON.stringify({ text }) });
  if (r.message) { trackedOrder.messages.push(r.message); renderChatFeed('trChatFeed', trackedOrder.messages, 'client'); }
}
function switchClientMapMode(mode) {
  clientMapMode = mode;
  document.getElementById('cMapTabWaze').classList.toggle('active', mode === 'waze');
  document.getElementById('cMapTabLive').classList.toggle('active', mode === 'osm');
  document.getElementById('clientWazeWrap').style.display = mode === 'waze' ? 'block' : 'none';
  document.getElementById('clientMap').style.display = mode === 'osm' ? 'block' : 'none';
  if (mode === 'waze') {
    const loc = trackedOrder?.driver?.location;
    document.getElementById('clientWazeFrame').src = buildWazeEmbedUrl(loc?.lat || trackedOrder?.clientLat || 49.1315, loc?.lng || trackedOrder?.clientLng || 6.1710);
  } else initClientMap();
}
function initClientMap() {
  if (clientMap) { clientMap.remove(); clientMap = null; }
  const lat = trackedOrder?.clientLat || 49.1315, lng = trackedOrder?.clientLng || 6.1710;
  clientMap = L.map('clientMap').setView([lat, lng], 14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(clientMap);
  cHomeMarker = L.marker([lat, lng], { icon: makePinIcon('Client', '#2563eb') }).addTo(clientMap);
  cDriverMarker = null; cRouteLine = null;
  if (trackedOrder?.driver?.location) updateClientMapDriver(trackedOrder.driver.location);
  setTimeout(() => clientMap?.invalidateSize(), 100);
}
function updateClientMapDriver(loc) {
  if (!loc || !clientMap) return;
  const ll = [loc.lat, loc.lng];
  if (!cDriverMarker) cDriverMarker = L.marker(ll, { icon: makePinIcon('Livreur', '#15803d') }).addTo(clientMap);
  else cDriverMarker.setLatLng(ll);
  if (trackedOrder?.clientLat && trackedOrder?.clientLng) {
    const dest = [trackedOrder.clientLat, trackedOrder.clientLng];
    if (cRouteLine) cRouteLine.setLatLngs([ll, dest]);
    else cRouteLine = L.polyline([ll, dest], { color: '#15803d', weight: 4, dashArray: '8,7' }).addTo(clientMap);
  }
}

// ==================== WS GESTION (ADMIN CENTRALISÉ MULTI-RESTAURANTS) ====================
async function loadAdminState() {
  const data = await api(`/api/admin/state?restaurantId=${encodeURIComponent(adminScopeRestId)}`);
  adminStore = data.store;
  adminRestaurants = data.restaurants || [];
  maxRestaurants = data.maxRestaurants || 5;
  restaurants = adminRestaurants;
  menu = data.menu || [];
  adminOrders = data.orders || [];
  adminUsers = data.users || [];
  adminPolls = data.polls || [];
  adminPromos = data.promos || [];
  adminAnalytics = data.analytics || null;
  adminCommonTickets = data.commonTickets || [];
  adminFleet = data.fleet || null;
  adminCashRec = data.cashReconciliation || data.analytics?.cashReconciliation || null;
  reviews = data.reviews || [];
  adminNotifications = data.notifications || [];
  unreadNotifications = data.unreadNotifications || 0;

  populateRestaurantDropdowns();
  renderAdminStats(data.stats);
  renderAdminStoreBar();
  renderAdminOrders();
  renderAdminRestaurants();
  renderAdminFleet();
  renderAdminAnalytics();
  renderAdminCashReconciliation();
  renderCommonTickets();
  renderAdminMenu();
  renderAdminPromosAndReviews();
  renderAdminUsers();
  renderAdminNotifications();
  renderAdminSecurity(data.security);
  fillAdminSettings();
  updateAudioBanner();
}

function populateRestaurantDropdowns() {
  const gSel = document.getElementById('admGlobalRestSelect');
  if (gSel) {
    gSel.innerHTML = `<option value="all">Tous les restaurants (${adminRestaurants.length}/${maxRestaurants})</option>` +
      adminRestaurants.map(r => `<option value="${r.id}">${esc(r.name)} (${r.isOpen ? 'Ouvert' : 'Fermé'})</option>`).join('');
    gSel.value = adminScopeRestId;
  }
  const mf = document.getElementById('admMenuRestFilter');
  if (mf) {
    const prev = mf.value || 'all';
    mf.innerHTML = '<option value="all">Tous les restaurants</option>' + adminRestaurants.map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('');
    mf.value = prev;
  }
  const nm = document.getElementById('nmRest');
  if (nm) nm.innerHTML = adminRestaurants.map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('');
  const ep = document.getElementById('epRest');
  if (ep) ep.innerHTML = adminRestaurants.map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('');
  const pr = document.getElementById('prRest');
  if (pr) pr.innerHTML = '<option value="all">Tous les restaurants WS</option>' + adminRestaurants.map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('');

  // Cases à cocher du créateur de Ticket Commun
  const ctBox = document.getElementById('ctRestCheckboxes');
  if (ctBox) {
    ctBox.innerHTML = adminRestaurants.map(r => `
      <label style="display:inline-flex;align-items:center;gap:6px;margin:0;padding:6px 10px;border:1px solid var(--border);border-radius:9px;background:var(--surface-2);cursor:pointer;font-size:12.5px;color:var(--ink);">
        <input type="checkbox" class="ct-rest-chk" value="${r.id}" checked style="width:auto;" /> ${esc(r.name)}
      </label>`).join('');
  }
  const b = document.getElementById('admRestBadge');
  if (b) b.textContent = `${adminRestaurants.length}/${maxRestaurants}`;
  const top = document.getElementById('statRestCountTop');
  if (top) top.textContent = `${adminRestaurants.length}/${maxRestaurants}`;
}

async function setAdminScopeRestaurant(restId) {
  adminScopeRestId = restId || 'all';
  await loadAdminState();
}

function renderAdminStoreBar() {
  const pulse = document.getElementById('admLivePulse');
  const st = document.getElementById('admStoreStatus');
  const btn = document.getElementById('admToggleOpenBtn');
  if (adminScopeRestId === 'all') {
    const openCnt = adminRestaurants.filter(r => r.isOpen).length;
    const anyOpen = openCnt > 0;
    st.textContent = `${openCnt}/${adminRestaurants.length} ouvert${openCnt > 1 ? 's' : ''}`;
    st.style.color = anyOpen ? 'var(--brand-dark)' : 'var(--danger)';
    pulse?.classList.toggle('closed', !anyOpen);
    btn.textContent = anyOpen ? 'Tout fermer' : 'Tout ouvrir';
    btn.className = anyOpen ? 'btn btn-danger btn-sm' : 'btn btn-brand btn-sm';
  } else {
    const r = adminRestaurants.find(x => x.id === adminScopeRestId);
    if (!r) return;
    st.textContent = r.isOpen ? 'Ouvert' : 'Fermé';
    st.style.color = r.isOpen ? 'var(--brand-dark)' : 'var(--danger)';
    pulse?.classList.toggle('closed', !r.isOpen);
    btn.textContent = r.isOpen ? 'Fermer' : 'Ouvrir';
    btn.className = r.isOpen ? 'btn btn-danger btn-sm' : 'btn btn-brand btn-sm';
  }
}

async function adminToggleScopeOpen() {
  try {
    if (adminScopeRestId === 'all') {
      const target = adminRestaurants.filter(r => r.isOpen).length === 0;
      for (const r of adminRestaurants) await api(`/api/admin/restaurants/${r.id}`, { method: 'PUT', body: JSON.stringify({ isOpen: target, scheduledOpenAt: null }) });
      showToast(target ? 'Tous les restaurants ouverts.' : 'Tous les restaurants fermés.');
    } else {
      const r = adminRestaurants.find(x => x.id === adminScopeRestId);
      if (!r) return;
      await api(`/api/admin/restaurants/${r.id}`, { method: 'PUT', body: JSON.stringify({ isOpen: !r.isOpen, scheduledOpenAt: null }) });
      showToast(!r.isOpen ? `${r.name} ouvert.` : `${r.name} fermé.`);
    }
    await loadAdminState();
  } catch (err) { showToast(err.message); }
}

function renderAdminStats(st) {
  if (!st) return;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('statTodayCount', st.serviceOrdersCount ?? 0);
  setTxt('statTodayRev', euro(st.serviceTotalWithDelivery ?? 0));
  setTxt('statAvg', euro(st.serviceAvgWithDelivery ?? 0));
  setTxt('statServiceNoDeliv', euro(st.serviceTotalWithoutDelivery ?? 0));
  setTxt('statServiceAvgNoDeliv', `Net produits • Panier ${euro(st.serviceAvgWithoutDelivery ?? 0)}`);
  setTxt('statServiceDelivFees', euro(st.serviceDeliveryFees ?? 0));
  setTxt('statServiceDelivSplit', `${st.serviceDeliveryCount ?? 0} livr. • ${st.servicePickupCount ?? 0} sur place`);
  setTxt('statServicePaySplit', `${euro(st.serviceCashRevenue ?? 0)} / ${euro(st.serviceOnlineRevenue ?? 0)}`);
  setTxt('statServiceRibSub', `${euro(st.serviceRibRevenue ?? 0)} virements RIB`);
  if (st.serviceStartedAt) {
    const tStr = new Date(st.serviceStartedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    setTxt('admServiceSince', `Service depuis ${tStr}`);
    setTxt('statServiceSinceSub', `Avec livraison • depuis ${tStr}`);
  }
}

function switchAdminTab(name, btn) {
  ['orders', 'fleet', 'analytics', 'restaurants', 'menu', 'promos', 'users', 'settings'].forEach(t => {
    const el = document.getElementById('admTab-' + t);
    if (el) el.style.display = t === name ? 'block' : 'none';
  });
  document.querySelectorAll('#viewAdmin .tab-btn').forEach(b => b.classList.remove('active'));
  const target = btn || document.getElementById('tabBtn' + name.charAt(0).toUpperCase() + name.slice(1));
  if (target) target.classList.add('active');
  if (name === 'fleet') { refreshAdminFleet(false); setTimeout(initOrRefreshAdminFleetMap, 70); }
  if (name === 'analytics') loadAdminAnalytics();
}

// --- GESTION DES RESTAURANTS (1 À 5 MAX) ---
function renderAdminRestaurants() {
  const btn = document.getElementById('btnOpenNewRest');
  const hint = document.getElementById('admRestLimitHint');
  const full = adminRestaurants.length >= maxRestaurants;
  if (btn) {
    btn.disabled = full;
    btn.textContent = full ? `Limite atteinte (${maxRestaurants}/${maxRestaurants})` : `+ Créer un restaurant (${adminRestaurants.length}/${maxRestaurants})`;
  }
  if (hint) hint.textContent = `${adminRestaurants.length} sur ${maxRestaurants} restaurants actifs — pilotés depuis votre compte admin unique.`;

  const box = document.getElementById('admRestaurantsList');
  if (!box) return;
  box.innerHTML = adminRestaurants.map(r => `
    <div class="rest-card" style="cursor:default;">
      <div class="rest-card-media" style="height:140px;">
        <img src="${esc(r.bannerImg || '/images/ws-banner.jpg')}" alt="${esc(r.name)}" />
        <div class="rest-card-badges">
          <span class="pill ${r.isOpen ? 'pill-open' : 'pill-closed'}">${r.isOpen ? 'Ouvert' : 'Fermé'}</span>
          <span class="pill pill-glass">${r.menuCount ?? 0} plat(s)</span>
        </div>
      </div>
      <div class="rest-card-body">
        <div class="rest-card-cuisine">${esc(r.cuisine)}</div>
        <div class="rest-card-title">${esc(r.name)}</div>
        <div class="rest-card-tag">${esc(r.address)} • ${esc(r.hoursText)} • ${formatRestDeliveryShort(r)}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
          <button type="button" class="btn ${r.isOpen ? 'btn-danger-soft' : 'btn-brand'} btn-sm" onclick="adminQuickToggleRestOpen('${r.id}', ${!r.isOpen})">${r.isOpen ? 'Fermer' : 'Ouvrir'}</button>
          <button type="button" class="btn btn-soft btn-sm" onclick="openRestaurantModal('${r.id}')">${SVG.edit} Modifier</button>
          <button type="button" class="btn btn-ink btn-sm" onclick="document.getElementById('admMenuRestFilter').value='${r.id}'; switchAdminTab('menu'); renderAdminMenu();">Menu →</button>
        </div>
      </div>
    </div>`).join('');
}

function openRestaurantModal(restId = null) {
  editingRestId = restId;
  const r = restId ? adminRestaurants.find(x => x.id === restId) : null;
  document.getElementById('rmTitle').textContent = r ? `Modifier — ${r.name}` : `Créer un restaurant (${adminRestaurants.length + 1}/${maxRestaurants})`;
  document.getElementById('rmName').value = r?.name || '';
  document.getElementById('rmCuisine').value = r?.cuisine || 'Burgers & Street Food';
  document.getElementById('rmTagline').value = r?.tagline || '';
  document.getElementById('rmAddress').value = r?.address || '55 Avenue De Thionville, 57050 Metz';
  document.getElementById('rmLat').value = r?.lat ?? 49.1315;
  document.getElementById('rmLng').value = r?.lng ?? 6.1710;
  document.getElementById('rmGeoHint').textContent = `GPS : ${(r?.lat ?? 49.1315).toFixed(4)}, ${(r?.lng ?? 6.1710).toFixed(4)}`;
  document.getElementById('rmPhone').value = r?.phone || store?.phone || '06 99 65 85 94';
  document.getElementById('rmHours').value = r?.hoursText || '17:00 – 04:30';
  document.getElementById('rmPrep').value = r?.prepMinutes ?? 15;
  document.getElementById('rmPricingMode').value = r?.deliveryPricingMode || 'per_km';
  document.getElementById('rmPerKm').value = r?.deliveryPricePerKm ?? 0.5;
  const maxKm = r?.deliveryZones?.length ? r.deliveryZones[r.deliveryZones.length - 1].maxKm : 12;
  document.getElementById('rmMaxKm').value = maxKm;
  document.getElementById('rmBannerImg').value = r?.bannerImg || '/images/ws-banner.jpg';
  document.getElementById('rmBannerPrev').src = r?.bannerImg || '/images/ws-banner.jpg';
  document.getElementById('rmIsOpen').checked = r ? r.isOpen : true;
  document.getElementById('rmClickCollect').checked = r ? r.clickAndCollectEnabled : true;
  document.getElementById('rmDeleteBtn').style.display = (r && adminRestaurants.length > 1) ? 'inline-flex' : 'none';
  document.getElementById('restaurantModal').classList.add('open');
}

async function locateRestModalAddress() {
  const q = document.getElementById('rmAddress').value.trim();
  if (!q) return;
  try {
    const geo = await api(`/api/geo/search?q=${encodeURIComponent(q)}`);
    document.getElementById('rmLat').value = geo.lat;
    document.getElementById('rmLng').value = geo.lng;
    document.getElementById('rmGeoHint').textContent = `GPS trouvé : ${Number(geo.lat).toFixed(4)}, ${Number(geo.lng).toFixed(4)}`;
  } catch (err) { showToast(err.message); }
}

async function saveRestaurantModal() {
  const maxKm = Math.max(1, Number(document.getElementById('rmMaxKm').value) || 12);
  const payload = {
    name: document.getElementById('rmName').value.trim(),
    cuisine: document.getElementById('rmCuisine').value.trim(),
    tagline: document.getElementById('rmTagline').value.trim(),
    address: document.getElementById('rmAddress').value.trim(),
    lat: Number(document.getElementById('rmLat').value) || 49.1315,
    lng: Number(document.getElementById('rmLng').value) || 6.1710,
    phone: document.getElementById('rmPhone').value.trim(),
    hoursText: document.getElementById('rmHours').value.trim(),
    prepMinutes: Number(document.getElementById('rmPrep').value) || 15,
    deliveryPricingMode: document.getElementById('rmPricingMode').value,
    deliveryPricePerKm: Number(document.getElementById('rmPerKm').value) || 0,
    deliveryZones: [
      { id: 'z1', name: 'Zone proche', maxKm: Math.min(3, maxKm), fee: 2.5 },
      { id: 'z2', name: 'Zone agglo', maxKm: Math.min(7, maxKm), fee: 4.0 },
      { id: 'z3', name: 'Rayon max', maxKm, fee: 6.0 }
    ],
    bannerImg: document.getElementById('rmBannerImg').value,
    isOpen: document.getElementById('rmIsOpen').checked,
    clickAndCollectEnabled: document.getElementById('rmClickCollect').checked
  };
  try {
    if (editingRestId) {
      await api(`/api/admin/restaurants/${editingRestId}`, { method: 'PUT', body: JSON.stringify(payload) });
      showToast('Restaurant mis à jour.');
    } else {
      await api('/api/admin/restaurants', { method: 'POST', body: JSON.stringify(payload) });
      showToast('Nouveau restaurant créé !');
    }
    closeModal('restaurantModal');
    await loadAdminState();
  } catch (err) { showToast(err.message); }
}

async function adminQuickToggleRestOpen(id, isOpen) {
  await api(`/api/admin/restaurants/${id}`, { method: 'PUT', body: JSON.stringify({ isOpen, scheduledOpenAt: null }) });
  await loadAdminState();
  showToast(isOpen ? 'Restaurant ouvert.' : 'Restaurant fermé.');
}

async function deleteEditingRestaurant() {
  if (!editingRestId || !confirm('Supprimer ce restaurant et son menu ? (L’historique comptable est conservé.)')) return;
  try {
    await api(`/api/admin/restaurants/${editingRestId}`, { method: 'DELETE' });
    if (adminScopeRestId === editingRestId) adminScopeRestId = 'all';
    closeModal('restaurantModal');
    await loadAdminState();
    showToast('Restaurant supprimé.');
  } catch (err) { showToast(err.message); }
}

// --- COMMANDES ADMIN ---
function setAdminOrderFilter(f) {
  adminOrderFilter = f || 'all';
  document.querySelectorAll('#admOrdersFilters .filter-pill').forEach(b => b.classList.toggle('active', b.dataset.of === adminOrderFilter));
  renderAdminOrders();
}
function renderAdminOrders() {
  document.getElementById('admOrdBadge').textContent = adminOrders.filter(o => o.status !== 'DELIVERED' && o.status !== 'CANCELLED').length;
  const isPend = o => o.status === 'AWAITING_ACCEPTANCE' || o.status === 'PENDING_PAYMENT' || !['PAID', 'CASH_ON_DELIVERY'].includes(o.paymentStatus);
  const isKit = o => !isPend(o) && ['PREPARING', 'READY_FOR_PICKUP', 'SCHEDULED'].includes(o.status);
  const isDel = o => o.status === 'OUT_FOR_DELIVERY';
  const isDone = o => o.status === 'DELIVERED' || o.status === 'CANCELLED';
  const sc = (id, n) => { const e = document.getElementById(id); if (e) e.textContent = n; };
  sc('ofCntAll', adminOrders.length); sc('ofCntPending', adminOrders.filter(isPend).length);
  sc('ofCntKitchen', adminOrders.filter(isKit).length); sc('ofCntDelivery', adminOrders.filter(isDel).length); sc('ofCntDone', adminOrders.filter(isDone).length);

  const visible = adminOrders.filter(o => adminOrderFilter === 'pending' ? isPend(o) : (adminOrderFilter === 'kitchen' ? isKit(o) : (adminOrderFilter === 'delivery' ? isDel(o) : (adminOrderFilter === 'done' ? isDone(o) : true))));
  const grid = document.getElementById('admOrdersGrid');
  if (!visible.length) {
    grid.innerHTML = `<div class="panel" style="grid-column:1/-1;text-align:center;color:var(--muted);padding:38px;">Aucune commande dans cette vue.</div>`;
    return;
  }
  grid.innerHTML = visible.map(o => {
    const isUnpaid = o.status === 'PENDING_PAYMENT' || !['PAID', 'CASH_ON_DELIVERY'].includes(o.paymentStatus);
    const isWait = !isUnpaid && o.status === 'AWAITING_ACCEPTANCE';
    const cls = o.status === 'DELIVERED' ? 'done' : (o.status === 'OUT_FOR_DELIVERY' ? 'out' : (o.status === 'READY_FOR_PICKUP' ? 'ready' : ((isWait || isUnpaid || o.isLate) ? 'late' : '')));
    const badge = o.status === 'DELIVERED' ? '<span class="pill pill-open">Livrée</span>' : (o.status === 'CANCELLED' ? '<span class="pill pill-closed">Refusée</span>' : (o.status === 'OUT_FOR_DELIVERY' ? '<span class="pill pill-blue">En livraison</span>' : (o.status === 'READY_FOR_PICKUP' ? '<span class="pill pill-open">Prête</span>' : (isUnpaid ? '<span class="pill pill-closed">Virement à vérifier</span>' : (isWait ? '<span class="pill pill-amber">À ACCEPTER</span>' : '<span class="pill pill-amber">En cuisine</span>')))));
    return `
      <div class="ord-card ${cls}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div><strong style="font-size:17px;">${o.orderNumber}</strong> <span class="pill pill-accent" style="font-size:10.5px;padding:2px 7px;">${esc(o.restaurantName)}</span></div>
          ${badge}
        </div>
        ${o.driver?.name && o.fulfillmentType !== 'pickup' && o.status !== 'CANCELLED' ? `<div style="background:var(--blue-soft);color:var(--blue);padding:5px 10px;border-radius:8px;font-size:12px;font-weight:700;display:flex;justify-content:space-between;align-items:center;"><span>Livreur : ${esc(o.driver.name)}${o.routeStopIndex ? ' • Étape #' + o.routeStopIndex : ''}</span><button type="button" class="btn btn-soft btn-sm" style="padding:2px 8px;font-size:11px;" onclick="switchAdminTab('fleet')">GPS</button></div>` : ''}
        <div style="font-size:13px;line-height:1.5;">
          <strong>${esc(o.customerName)}</strong> • <a href="tel:${esc(o.customerPhone)}" style="color:var(--brand-dark);font-weight:600;text-decoration:none;">${esc(o.customerPhone)}</a> • <span style="font-size:11.5px;color:var(--muted);">${new Date(o.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span><br/>
          <span style="color:var(--muted);">${esc(o.address)}</span>
        </div>
        <div style="background:var(--surface-2);border-radius:10px;padding:10px;font-size:13px;">
          ${o.items.map(it => `<div style="margin-bottom:4px;"><strong>${it.qty}x ${esc(it.name)}</strong> (${euro(it.price * it.qty)})${it.instructions ? `<div style="color:var(--amber);font-size:11.5px;">${esc(it.instructions)}</div>` : ''}</div>`).join('')}
          <div style="border-top:1px solid var(--border);margin-top:6px;padding-top:6px;display:flex;justify-content:space-between;align-items:center;font-weight:700;gap:6px;flex-wrap:wrap;">
            <span>${o.paymentStatus === 'CASH_ON_DELIVERY'
              ? `<span style="color:var(--amber);">ESPÈCES${o.cashClientBill > o.total ? ` (billet ${euro(o.cashClientBill)} → monnaie ${euro(o.cashChangeToPrepare)})` : ' (exact)'}</span>${o.cashCertHash ? ` <span class="pill pill-open" style="font-size:10px;padding:1px 6px;">✓ Certifié ${o.cashSettled ? '• Remis' : '• À remettre'}</span>` : ''}`
              : esc(o.paymentMethod)}</span><span>${euro(o.total)}</span>
          </div>
        </div>
        <div style="display:flex;gap:7px;flex-wrap:wrap;">
          ${isUnpaid && o.status !== 'CANCELLED' ? `<button class="btn btn-brand btn-sm" onclick="adminConfirmPayment('${o.id}')">Argent reçu → Accepter</button><button class="btn btn-danger-soft btn-sm" onclick="adminRejectOrder('${o.id}')">Refuser</button>`
            : isWait ? `<button class="btn btn-brand btn-sm" style="flex:1;" onclick="adminAcceptOrder('${o.id}')">✓ Accepter &amp; imprimer</button><button class="btn btn-danger-soft btn-sm" onclick="adminRejectOrder('${o.id}')">✕ Refuser</button>`
            : `${o.status !== 'CANCELLED' ? `<a class="btn btn-ink btn-sm" href="/ticket/${o.id}?token=${encodeURIComponent(token)}" target="_blank">${SVG.printer} Ticket</a>` : ''}
               ${o.status === 'PREPARING' || o.status === 'SCHEDULED' ? `<button class="btn btn-blue btn-sm" onclick="adminSetStatus('${o.id}','READY_FOR_PICKUP')">Prête</button>` : ''}
               ${o.status !== 'DELIVERED' && o.status !== 'CANCELLED' ? `<button class="btn btn-brand btn-sm" onclick="adminSetStatus('${o.id}','DELIVERED')">Clôturer</button>` : ''}`}
        </div>
      </div>`;
  }).join('');
}

async function adminAcceptOrder(id) {
  try {
    const r = await api(`/api/admin/orders/${id}/accept`, { method: 'POST' });
    silenceOrderAlarm(id);
    if (r.order) {
      adminOrders = adminOrders.map(o => o.id === id ? r.order : o);
      renderAdminOrders();
      showToast(`Commande ${r.order.orderNumber} acceptée.`);
      if (r.order.status === 'PREPARING' && adminStore?.printer?.autoPrint) window.open(`/ticket/${r.order.id}?autoprint=1&token=${encodeURIComponent(token)}`, '_blank', 'width=420,height=720');
    }
  } catch (err) { showToast(err.message); }
}
async function adminRejectOrder(id) {
  if (!confirm('Refuser et annuler cette commande ?')) return;
  try {
    const r = await api(`/api/admin/orders/${id}/reject`, { method: 'POST' });
    silenceOrderAlarm(id);
    if (r.order) { adminOrders = adminOrders.map(o => o.id === id ? r.order : o); renderAdminOrders(); showToast(`Commande ${r.order.orderNumber} refusée.`); }
  } catch (err) { showToast(err.message); }
}
async function adminSetStatus(id, status) {
  try {
    const r = await api(`/api/admin/orders/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) });
    if (r.order) { adminOrders = adminOrders.map(o => o.id === id ? r.order : o); renderAdminOrders(); showToast('Statut mis à jour.'); }
  } catch (err) { showToast(err.message); }
}
async function adminConfirmPayment(id) {
  await api(`/api/admin/orders/${id}/confirm-payment`, { method: 'POST' });
  silenceOrderAlarm(id);
  await loadAdminState();
  showToast('Paiement confirmé, commande envoyée en cuisine.');
}

// --- COMPTABILITÉ ULTRA AVANCÉE + TICKET COMMUN + TICKET Z ---
function setAccSubTab(sub) {
  accSubTab = sub;
  ['overview', 'cash', 'clients', 'tickets', 'calc'].forEach(k => {
    const p = document.getElementById('accPane-' + k);
    const b = document.getElementById('accSubBtn-' + k);
    if (p) p.style.display = k === sub ? 'block' : 'none';
    if (b) b.classList.toggle('active', k === sub);
  });
  if (sub === 'cash') refreshCashReconciliation(false);
}

function setAnalyticsPeriod(p) {
  analyticsPeriod = String(p || 'service');
  document.getElementById('analyticsDays').value = analyticsPeriod;
  document.querySelectorAll('#analyticsPeriodPills .period-pill').forEach(b => b.classList.toggle('active', b.dataset.p === analyticsPeriod));
  loadAdminAnalytics();
}
function clearAnalyticsDates() {
  document.getElementById('accFromDate').value = '';
  document.getElementById('accToDate').value = '';
  loadAdminAnalytics();
}

async function loadAdminAnalytics() {
  const days = document.getElementById('analyticsDays')?.value || analyticsPeriod || 'service';
  const from = document.getElementById('accFromDate')?.value || '';
  const to = document.getElementById('accToDate')?.value || '';
  const qs = `days=${encodeURIComponent(days)}&restaurantId=${encodeURIComponent(adminScopeRestId)}${from ? '&fromDate=' + encodeURIComponent(from) : ''}${to ? '&toDate=' + encodeURIComponent(to) : ''}`;
  const csvBtn = document.getElementById('exportCsvBtn');
  if (csvBtn) csvBtn.href = `/api/admin/export/orders.csv?${qs}&token=${encodeURIComponent(token)}`;
  try {
    adminAnalytics = await api(`/api/admin/analytics?${qs}`);
    if (adminAnalytics?.cashReconciliation) adminCashRec = adminAnalytics.cashReconciliation;
    renderAdminAnalytics();
    renderAdminCashReconciliation();
  } catch {}
}

function openTicketZ(overridePeriod = null) {
  const p = overridePeriod || document.getElementById('analyticsDays')?.value || analyticsPeriod || 'service';
  window.open(`/api/admin/service/ticket-z?days=${encodeURIComponent(p)}&restaurantId=${encodeURIComponent(adminScopeRestId)}&token=${encodeURIComponent(token)}`, '_blank', 'width=440,height=780');
}

async function adminStartNewService() {
  if (!confirm('Démarrer un nouveau service maintenant ?\n\nLes compteurs "Ce service" repartiront à 0,00 € tout en conservant 100 % de l’historique comptable.')) return;
  try {
    const r = await api('/api/admin/service/start-new', { method: 'POST', body: JSON.stringify({ restaurantId: adminScopeRestId }) });
    if (r.stats) renderAdminStats(r.stats);
    if (r.analytics) { adminAnalytics = r.analytics; renderAdminAnalytics(); }
    showToast('Nouveau service démarré (historique conservé).');
  } catch (err) { showToast(err.message); }
}

async function adminCreateCommonTicket() {
  const restIds = [...document.querySelectorAll('.ct-rest-chk:checked')].map(c => c.value);
  if (!restIds.length) return showToast('Cochez au moins un restaurant.');
  const extraLabel = document.getElementById('ctExtraLabel')?.value.trim();
  const extraAmt = Number(document.getElementById('ctExtraAmount')?.value || 0);
  const extraLines = (extraLabel && extraAmt !== 0) ? [{ label: extraLabel, amount: extraAmt }] : [];
  try {
    const r = await api('/api/admin/accounting/common-tickets', {
      method: 'POST',
      body: JSON.stringify({
        title: document.getElementById('ctTitle').value.trim(),
        period: document.getElementById('ctPeriod').value,
        restaurantIds: restIds.length === adminRestaurants.length ? ['all'] : restIds,
        vatRate: Number(document.getElementById('ctVatRate').value),
        extraLines,
        notes: document.getElementById('ctNotes').value.trim()
      })
    });
    adminCommonTickets = r.commonTickets || [];
    document.getElementById('ctTitle').value = '';
    document.getElementById('ctExtraLabel').value = '';
    document.getElementById('ctExtraAmount').value = '';
    document.getElementById('ctNotes').value = '';
    renderCommonTickets();
    showToast(`Ticket commun ${r.ticket.ticketNumber} créé et archivé !`);
    openCommonTicketPrint(r.ticket.id);
  } catch (err) { showToast(err.message); }
}

function openCommonTicketPrint(id) {
  window.open(`/api/admin/accounting/common-tickets/${encodeURIComponent(id)}/print?token=${encodeURIComponent(token)}`, '_blank', 'width=450,height=780');
}

async function adminDeleteCommonTicket(id) {
  if (!confirm('Supprimer ce ticket commun de l’historique ?')) return;
  const r = await api(`/api/admin/accounting/common-tickets/${encodeURIComponent(id)}`, { method: 'DELETE' });
  adminCommonTickets = r.commonTickets || [];
  renderCommonTickets();
  showToast('Ticket commun supprimé.');
}

function renderCommonTickets() {
  const cnt = document.getElementById('ctHistoryCount');
  if (cnt) cnt.textContent = `${adminCommonTickets.length} archivé(s)`;
  const box = document.getElementById('ctHistoryList');
  if (!box) return;
  box.innerHTML = adminCommonTickets.length
    ? adminCommonTickets.map(t => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border);flex-wrap:wrap;">
          <div>
            <strong>${esc(t.ticketNumber)}</strong> — ${esc(t.title)}
            <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${new Date(t.createdAt).toLocaleString('fr-FR')} • ${t.ordersCount} cmd • <strong style="color:var(--ink);">${euro(t.totalTtc)}</strong> (dont ${euro(t.netProducts)} produits)</div>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-ink btn-sm" onclick="openCommonTicketPrint('${t.id}')">${SVG.printer} Imprimer</button>
            <button type="button" class="btn btn-danger-soft btn-sm" onclick="adminDeleteCommonTicket('${t.id}')">${SVG.trash}</button>
          </div>
        </div>`).join('')
    : '<p style="color:var(--muted);font-size:13px;">Aucun ticket commun créé pour l’instant.</p>';
}

function renderAdminAnalytics() {
  const a = adminAnalytics;
  if (!a) return;
  const sub = document.getElementById('analyticsPeriodSub');
  if (sub) {
    const scopeName = adminScopeRestId === 'all' ? 'Tous les restaurants' : (adminRestaurants.find(r => r.id === adminScopeRestId)?.name || '');
    sub.textContent = `${scopeName} • ${a.periodLabel} • ${a.ordersCount} commande(s) validée(s)`;
  }

  // 1. KPIs principaux WS
  document.getElementById('analyticsKpis').innerHTML = `
    <div class="fin-metric primary">
      <div class="fin-m-lbl">Total TTC (avec livraison)</div>
      <div class="fin-big-num">${euro(a.totalRevenue)}</div>
      <div class="fin-m-sub">${a.ordersCount} cmd • Panier moy. ${euro(a.avgBasket)} • Acceptation ${a.acceptanceRate}%</div>
    </div>
    <div class="fin-metric gold">
      <div class="fin-m-lbl" style="color:var(--accent-dark);">Net Produits (hors livraison)</div>
      <div class="fin-big-num" style="color:var(--ink);">${euro(a.netProductRevenue)}</div>
      <div class="fin-m-sub">Panier produits ${euro(a.avgBasketWithoutDelivery)} • Remises -${euro(a.totalDiscounts)}</div>
    </div>
    <div class="fin-metric">
      <div class="fin-m-lbl">Frais de livraison</div>
      <div class="fin-big-num" style="color:var(--blue);">${euro(a.totalDeliveryFees)}</div>
      <div class="fin-m-sub">${a.deliveryCount} livr. • ${a.pickupCount} Click &amp; Collect</div>
    </div>
    <div class="fin-metric">
      <div class="fin-m-lbl">TVA (10 %) &amp; 0 % Commission</div>
      <div class="fin-big-num" style="color:var(--brand-dark);">${euro(a.revenueHT10)} <span style="font-size:12px;font-weight:600;">HT</span></div>
      <div class="fin-m-sub">TVA : ${euro(a.vat10Amount)} • Comm. économisée : +${euro(a.commissionSaved30)}</div>
    </div>`;

  // 2. Tableau comparatif par restaurant
  const rTbl = document.getElementById('analyticsRestTable');
  if (rTbl) {
    const rb = a.restaurantBreakdown || [];
    rTbl.innerHTML = rb.length
      ? `<table class="fin-table">
          <thead><tr><th>Restaurant</th><th class="r">Cmd</th><th class="r">Net Produits</th><th class="r">Livraison</th><th class="r">Espèces</th><th class="r">En ligne</th><th class="r">Total TTC</th><th class="r">Part</th></tr></thead>
          <tbody>${rb.map(r => `<tr><td><strong>${esc(r.restaurantName)}</strong></td><td class="r">${r.ordersCount}</td><td class="r">${euro(r.netProductRevenue)}</td><td class="r" style="color:var(--blue);">${euro(r.deliveryFees)}</td><td class="r" style="color:var(--amber);">${euro(r.cashRevenue)}</td><td class="r" style="color:var(--brand-dark);">${euro(r.onlineRevenue + r.ribRevenue)}</td><td class="r"><strong>${euro(r.totalRevenue)}</strong></td><td class="r">${r.sharePct}%</td></tr>`).join('')}</tbody>
        </table>`
      : '<p style="color:var(--muted);font-size:13px;">Aucune vente enregistrée sur cette période.</p>';
  }

  // 3. Ventilation paiements & canaux
  const payEl = document.getElementById('analyticsPaymentsMeters');
  if (payEl) {
    const tot = Math.max(a.totalRevenue, 0.01);
    const pct = v => a.totalRevenue > 0 ? Math.round((v / tot) * 100) : 0;
    const mk = r => `<div class="meter-row"><div class="meter-head"><span>${r.label}</span><strong class="num">${euro(r.val)} (${pct(r.val)}%)</strong></div><div class="meter-track"><div class="meter-fill" style="width:${pct(r.val)}%;background:${r.color};"></div></div></div>`;
    payEl.innerHTML = [
      { label: `CB · Apple Pay · SumUp (${a.onlineCount})`, val: a.onlineRevenue, color: '#15803d' },
      { label: `Espèces (${a.cashCount})`, val: a.cashRevenue, color: '#d97706' },
      { label: `Virements RIB (${a.ribCount})`, val: a.ribRevenue, color: '#2563eb' }
    ].map(mk).join('') + '<div style="border-top:1px solid var(--border);margin:12px 0;padding-top:12px;">' + [
      { label: `Livraison (${a.deliveryCount})`, val: a.deliveryRevenue, color: '#111215' },
      { label: `Click & Collect (${a.pickupCount})`, val: a.pickupRevenue, color: '#b8863b' }
    ].map(mk).join('') + '</div>';
  }

  // 4. Caisse livreurs (avec fond de caisse & argent sur lui)
  const drvList = a.driverBreakdown || [];
  const liveRec = a.cashReconciliation || adminCashRec;
  const dueSum = liveRec?.totals?.unsettledCashAmount ?? drvList.reduce((s, d) => s + (d.cashUnsettledAmount ?? d.cashToHandIn), 0);
  document.getElementById('analyticsDriversTotalCash').textContent = `${euro(dueSum)} à remettre`;
  document.getElementById('analyticsDriversTable').innerHTML = drvList.length
    ? `<table class="fin-table"><thead><tr><th>Livreur</th><th class="r">Courses</th><th class="r">Fond</th><th class="r">Sur lui</th><th class="r">À remettre</th></tr></thead><tbody>${drvList.map(d => `<tr><td><strong>${esc(d.driverName)}</strong></td><td class="r">${d.deliveriesCount}</td><td class="r">${euro(d.cashFloat || 0)}</td><td class="r" style="font-weight:700;">${euro(d.totalCashOnHand ?? d.cashToHandIn)}</td><td class="r" style="color:var(--amber);font-weight:800;">${euro(d.cashUnsettledAmount ?? d.cashToHandIn)}</td></tr>`).join('')}</tbody></table><div style="margin-top:10px;"><button type="button" class="btn btn-ink btn-sm" onclick="setAccSubTab('cash')">Ouvrir Contrôle Anti-Vol Espèces →</button></div>`
    : '<p style="color:var(--muted);font-size:13px;">Aucune course livreur sur cette période.</p>';

  // 5. Graphiques CA & Heures
  const chart = document.getElementById('analyticsChart');
  if (!a.daily?.length) chart.innerHTML = '<div style="width:100%;text-align:center;color:var(--muted);font-size:13px;align-self:center;">Aucune donnée.</div>';
  else {
    const maxRev = Math.max(...a.daily.map(d => d.revenue), 1);
    chart.innerHTML = a.daily.map(d => {
      const h = Math.max(10, Math.round((d.revenue / maxRev) * 125));
      const fH = Math.round(h * (d.revenue > 0 ? Math.min(1, d.deliveryFees / d.revenue) : 0));
      return `<div class="bar-col" title="${d.date} : ${euro(d.revenue)}"><div class="bar-val">${Math.round(d.revenue)}€</div><div class="bar-stack" style="height:${h}px;">${fH > 0 ? `<div class="bar-seg-fee" style="height:${fH}px;"></div>` : ''}<div class="bar-seg-prod" style="height:${Math.max(4, h - fH)}px;"></div></div><div class="bar-lbl">${d.date.slice(5)}</div></div>`;
    }).join('');
  }

  const hChart = document.getElementById('analyticsHourlyChart');
  const peak = document.getElementById('analyticsPeakBadge');
  if (peak) peak.textContent = a.busiestHour ? `Pic : ${a.busiestHour.hour} (${euro(a.busiestHour.revenue)})` : '';
  if (!a.hourly?.length) hChart.innerHTML = '<div style="width:100%;text-align:center;color:var(--muted);font-size:13px;align-self:center;">Aucune donnée horaire.</div>';
  else {
    const maxO = Math.max(...a.hourly.map(h => h.orders), 1);
    hChart.innerHTML = a.hourly.map(h => `<div class="bar-col" title="${h.hour} : ${h.orders} cmd (${euro(h.revenue)})"><div class="bar-val">${h.orders}</div><div class="bar-fill" style="height:${Math.max(10, Math.round((h.orders / maxO) * 120))}px;"></div><div class="bar-lbl">${h.hour}</div></div>`).join('');
  }

  document.getElementById('analyticsTopProducts').innerHTML = a.topProducts?.length
    ? a.topProducts.map((p, i) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--border);font-size:13px;"><div><strong>#${i + 1} ${esc(p.name)}</strong> <span style="font-size:11.5px;color:var(--muted);">• ${esc(p.restaurantName)}</span></div><div class="num"><strong>${p.qty}×</strong> • <strong style="color:var(--brand-dark);">${euro(p.revenue)}</strong> (${p.sharePct}%)</div></div>`).join('')
    : '<p style="color:var(--muted);font-size:13px;">Aucune vente enregistrée.</p>';

  // 6. Sous-vue Clients : Plus gros / Plus petits dépensiers & Records à l'heure près
  const cs = a.customerSpending || {};
  const hi = cs.highestOrder;
  const lo = cs.lowestOrder;
  document.getElementById('analyticsRecordsRow').innerHTML = `
    <div class="fin-metric primary">
      <div class="fin-m-lbl">Plus grosse commande</div>
      <div class="fin-big-num">${hi ? euro(hi.total) : '—'}</div>
      <div class="fin-m-sub">${hi ? `${esc(hi.customerName)} • ${esc(hi.restaurantName)} • le ${hi.dateLabel} à <strong>${hi.timeLabel}</strong>` : 'Aucune commande'}</div>
    </div>
    <div class="fin-metric">
      <div class="fin-m-lbl">Plus petite commande</div>
      <div class="fin-big-num">${lo ? euro(lo.total) : '—'}</div>
      <div class="fin-m-sub">${lo ? `${esc(lo.customerName)} • ${esc(lo.restaurantName)} • le ${lo.dateLabel} à <strong>${lo.timeLabel}</strong>` : 'Aucune commande'}</div>
    </div>
    <div class="fin-metric gold">
      <div class="fin-m-lbl" style="color:var(--accent-dark);">Heure la plus rentable</div>
      <div class="fin-big-num">${a.busiestHour ? a.busiestHour.hour : '—'}</div>
      <div class="fin-m-sub">${a.busiestHour ? `${euro(a.busiestHour.revenue)} sur ${a.busiestHour.orders} commande(s)` : '—'}</div>
    </div>
    <div class="fin-metric">
      <div class="fin-m-lbl">Clients actifs période</div>
      <div class="fin-big-num">${cs.uniqueCustomers || 0}</div>
      <div class="fin-m-sub">${a.quietestHour ? `Heure la plus calme : ${a.quietestHour.hour}` : '—'}</div>
    </div>`;

  const renderSpenders = (list, targetId) => {
    const el = document.getElementById(targetId);
    if (!el) return;
    el.innerHTML = list?.length
      ? `<table class="fin-table"><thead><tr><th>Client</th><th class="r">Cmd</th><th class="r">Heure habit. / Dern.</th><th class="r">Total dépensé</th></tr></thead><tbody>${list.map((c, idx) => `<tr><td><strong>#${idx + 1} ${esc(c.customerName)}</strong><div style="font-size:11px;color:var(--muted);">${esc(c.customerPhone)} • ${esc(c.favoriteRestaurant)}</div></td><td class="r">${c.ordersCount}</td><td class="r"><strong>${c.peakHour}</strong><div style="font-size:10.5px;color:var(--muted);">${c.lastOrderTime}</div></td><td class="r"><strong>${euro(c.totalSpent)}</strong><div style="font-size:10.5px;color:var(--muted);">Moy. ${euro(c.avgSpent)}</div></td></tr>`).join('')}</tbody></table>`
      : '<p style="color:var(--muted);font-size:13px;">Aucune donnée client.</p>';
  };
  renderSpenders(cs.topSpenders, 'analyticsTopSpenders');
  renderSpenders(cs.lowestSpenders, 'analyticsLowSpenders');
  renderDetailedLedger();
  calcSyncFromPeriod(false);
}

function renderDetailedLedger() {
  const box = document.getElementById('analyticsDetailedLedger');
  if (!box || !adminAnalytics) return;
  const sort = document.getElementById('ledgerSortSelect')?.value || 'recent';
  const rows = [...(adminAnalytics.detailedLedger || [])];
  if (sort === 'highest') rows.sort((a, b) => b.total - a.total);
  else if (sort === 'lowest') rows.sort((a, b) => a.total - b.total);
  else if (sort === 'hour') rows.sort((a, b) => a.timeLabel.localeCompare(b.timeLabel));
  box.innerHTML = rows.length
    ? `<table class="fin-table"><thead><tr><th>Date &amp; Heure</th><th>N°</th><th>Restaurant</th><th>Client</th><th>Livreur &amp; Paiement</th><th class="r">Net Prod.</th><th class="r">Livr.</th><th class="r">Total TTC</th></tr></thead><tbody>${rows.map(o => {
        const isCash = o.paymentChannel === 'cash';
        const cashTag = isCash
          ? (o.cashSettled
              ? '<span class="pill pill-open" style="font-size:9.5px;padding:1px 5px;">✓ Remis caisse</span>'
              : (o.cashCertHash
                  ? `<span class="pill pill-amber" style="font-size:9.5px;padding:1px 5px;">✓ QR/PIN • À remettre</span>`
                  : '<span class="pill pill-neutral" style="font-size:9.5px;padding:1px 5px;">Espèces en cours</span>'))
          : '';
        return `<tr>
          <td><strong>${o.timeLabel}</strong><div style="font-size:10.5px;color:var(--muted);">${o.dateLabel}</div></td>
          <td><strong>${o.orderNumber}</strong></td>
          <td>${esc(o.restaurantName)}</td>
          <td>${esc(o.customerName)}<div style="font-size:10.5px;color:var(--muted);">${esc(o.customerPhone)}</div></td>
          <td><strong>${esc(o.driverName || (o.fulfillmentType === 'pickup' ? 'Comptoir' : 'Non attribué'))}</strong><div style="font-size:10.5px;color:var(--muted);">${esc(o.paymentMethod)} ${cashTag}</div>${isCash && o.cashChangeReturned > 0 ? `<div style="font-size:10px;color:#92400e;">Reçu ${euro(o.cashReceivedFromClient)} • Monnaie rendue ${euro(o.cashChangeReturned)}</div>` : ''}</td>
          <td class="r">${euro(o.netProducts)}</td>
          <td class="r" style="color:var(--blue);">${euro(o.deliveryFee)}</td>
          <td class="r"><strong>${euro(o.total)}</strong></td>
        </tr>`;
      }).join('')}</tbody></table>`
    : '<p style="color:var(--muted);font-size:13px;">Aucune écriture comptable sur cette période.</p>';
}

// --- CAISSE ESPÈCES LIVREURS ANTI-VOL (ADMIN) ---
async function refreshCashReconciliation(toast = false) {
  try {
    adminCashRec = await api(`/api/admin/cash-reconciliation?restaurantId=${encodeURIComponent(adminScopeRestId)}`);
    renderAdminCashReconciliation();
    if (toast) showToast('Caisse livreurs actualisée.');
  } catch (err) { if (toast) showToast(err.message); }
}

function renderAdminCashReconciliation() {
  const rec = adminCashRec;
  if (!rec) return;
  const t = rec.totals || {};
  const badge = document.getElementById('accCashPendingBadge');
  if (badge) {
    badge.style.display = (t.unsettledCashAmount > 0 || t.shortagesCount > 0) ? 'inline-block' : 'none';
    badge.textContent = t.shortagesCount > 0 ? `${euro(t.unsettledCashAmount)} • ⚠` : euro(t.unsettledCashAmount || 0);
  }

  const kpiEl = document.getElementById('cashRecKpis');
  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="fin-metric gold">
        <div class="fin-m-lbl" style="color:var(--amber);">Espèces à récupérer (non remises)</div>
        <div class="fin-big-num" style="color:#92400e;">${euro(t.unsettledCashAmount || 0)}</div>
        <div class="fin-m-sub">En tournée : +${euro(t.inProgressCashToCollect || 0)} • Monnaie à prévoir : ${euro(t.inProgressChangeToPrepare || 0)}</div>
      </div>
      <div class="fin-metric primary">
        <div class="fin-m-lbl">Argent total en poche livreurs</div>
        <div class="fin-big-num">${euro(t.totalCashOnHandDrivers || 0)}</div>
        <div class="fin-m-sub">Fonds de caisse (${euro(t.totalFloatDrivers || 0)}) + Espèces dues (${euro(t.unsettledCashAmount || 0)})</div>
      </div>
      <div class="fin-metric">
        <div class="fin-m-lbl">Espèces certifiées en caisse</div>
        <div class="fin-big-num" style="color:var(--brand-dark);">${euro(t.settledCashAmount || 0)}</div>
        <div class="fin-m-sub">${t.exactHandoversCount || 0} remise(s) certifiée(s) à 0,00 € d’écart</div>
      </div>
      <div class="fin-metric">
        <div class="fin-m-lbl">Écarts / Manquants détectés</div>
        <div class="fin-big-num" style="color:${(t.shortageTotal || 0) < 0 ? 'var(--danger)' : 'var(--brand-dark)'};">${(t.shortageTotal || 0) < 0 ? euro(t.shortageTotal) : '0,00 €'}</div>
        <div class="fin-m-sub">${t.shortagesCount > 0 ? `⚠ ${t.shortagesCount} alerte(s) manquant enregistrée(s)` : 'Aucun écart — caisse conforme au centime près'}</div>
      </div>`;
  }

  const drvList = rec.drivers || [];
  const drvBox = document.getElementById('cashRecDriversList');
  if (drvBox) {
    drvBox.innerHTML = drvList.length
      ? drvList.map(d => {
          const isRealDriver = d.driverId !== 'unassigned' && d.driverId !== 'counter';
          const cls = d.shortageTotal < 0 ? 'has-shortage' : (d.amountDueToRestaurant > 0 ? 'has-due' : '');
          const ordRows = (d.unsettledOrders || []).map(o => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 9px;background:var(--surface);border:1px solid var(--border);border-radius:9px;margin-top:6px;font-size:12px;flex-wrap:wrap;">
              <div>
                <strong>${o.orderNumber}</strong> • ${esc(o.restaurantName)} • ${esc(o.customerName)}
                <span style="color:var(--muted);">(${o.timeLabel})</span>
                <div style="font-size:11px;color:var(--muted);">Reçu client : ${euro(o.cashReceivedFromClient)} • Monnaie rendue : ${euro(o.cashChangeReturned)} • <code>${esc(o.cashCertHash || 'AUDIT')}</code></div>
              </div>
              <div style="text-align:right;">
                <strong style="color:#92400e;font-size:13.5px;">${euro(o.total)}</strong>
                <div><span class="pill ${o.certified ? 'pill-open' : 'pill-amber'}" style="font-size:9.5px;padding:1px 6px;">${o.certified ? '✓ Certifié QR/PIN' : 'Non scanné'}</span></div>
              </div>
            </div>`).join('');
          const progRows = (d.inProgressOrders || []).map(o => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 9px;background:var(--surface);border:1px dashed var(--border);border-radius:9px;margin-top:5px;font-size:11.5px;">
              <span><strong>${o.orderNumber}</strong> (En cours) • ${esc(o.customerName)} ${o.cashClientBill > o.total ? `• Billet ${euro(o.cashClientBill)} → <strong>Monnaie ${euro(o.cashChangeToPrepare)}</strong>` : '• Compte exact'}</span>
              <strong>${euro(o.total)}</strong>
            </div>`).join('');
          return `
            <div class="cash-drv-card ${cls}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                <div>
                  <strong style="font-size:15px;">${esc(d.driverName)}</strong>
                  ${isRealDriver ? `<span class="pill ${d.driverOnline ? 'pill-open' : 'pill-neutral'}" style="font-size:10px;margin-left:6px;">${d.driverOnline ? 'En ligne' : 'Hors ligne'}</span>` : ''}
                  ${d.shortageTotal < 0 ? `<span class="pill pill-closed" style="font-size:10px;margin-left:6px;">⚠ MANQUANT ${euro(d.shortageTotal)}</span>` : ''}
                  ${d.floatWarning ? `<span class="pill pill-amber" style="font-size:10px;margin-left:6px;">⚠ Manque de monnaie pour la tournée</span>` : ''}
                </div>
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                  ${isRealDriver ? `
                    <input id="drvFloat-${d.driverId}" type="number" step="0.5" min="0" value="${Number(d.cashFloat || 0).toFixed(2)}" style="width:86px;padding:5px 8px;font-size:12px;" title="Fond de caisse (monnaie de départ)" />
                    <button type="button" class="btn btn-soft btn-sm" onclick="adminUpdateDriverFloat('${d.driverId}')">Fond de caisse</button>
                  ` : ''}
                  <button type="button" class="btn ${d.amountDueToRestaurant > 0 ? 'btn-ink' : 'btn-soft'} btn-sm" ${d.amountDueToRestaurant <= 0 ? 'disabled' : ''} onclick="openCashHandoverModal('${d.driverId}')">Certifier remise (${euro(d.amountDueToRestaurant)})</button>
                </div>
              </div>
              <div class="cash-drv-metrics">
                <div class="cash-mini-card">
                  <div class="cash-mini-lbl">Fond départ (monnaie)</div>
                  <div class="cash-mini-val">${euro(d.cashFloat)}</div>
                </div>
                <div class="cash-mini-card ${d.amountDueToRestaurant > 0 ? 'highlight' : ''}">
                  <div class="cash-mini-lbl">À remettre au resto</div>
                  <div class="cash-mini-val" style="color:${d.amountDueToRestaurant > 0 ? '#92400e' : 'var(--brand-dark)'};">${euro(d.amountDueToRestaurant)}</div>
                </div>
                <div class="cash-mini-card">
                  <div class="cash-mini-lbl">Doit avoir sur lui</div>
                  <div class="cash-mini-val" style="color:var(--ink);">${euro(d.totalCashOnHand)}</div>
                </div>
                <div class="cash-mini-card">
                  <div class="cash-mini-lbl">En cours / Monnaie</div>
                  <div class="cash-mini-val" style="font-size:14.5px;padding-top:3px;">${euro(d.inProgressCashToCollect)} <span style="font-size:11px;color:var(--muted);">(rendu ${euro(d.inProgressChangeToPrepare)})</span></div>
                </div>
              </div>
              ${ordRows ? `<div style="margin-top:8px;"><div style="font-size:11px;font-weight:700;color:var(--muted);text-transform:uppercase;">Commandes espèces encaissées non remises (${d.unsettledCashCount})</div>${ordRows}</div>` : ''}
              ${progRows ? `<div style="margin-top:8px;"><div style="font-size:11px;font-weight:700;color:var(--muted);text-transform:uppercase;">Commandes espèces en tournée (${d.inProgressCashCount})</div>${progRows}</div>` : ''}
            </div>`;
        }).join('')
      : '<p style="color:var(--muted);font-size:13px;">Aucun livreur ou encaissement espèces pour le moment.</p>';
  }

  const hList = rec.handovers || [];
  const hc = document.getElementById('cashRecHandoversCount');
  if (hc) hc.textContent = `${hList.length} remise(s)`;
  const hBox = document.getElementById('cashRecHandoversList');
  if (hBox) {
    hBox.innerHTML = hList.length
      ? `<table class="fin-table"><thead><tr><th>Reçu &amp; Heure</th><th>Livreur</th><th>Commandes</th><th class="r">Attendu</th><th class="r">Compté</th><th class="r">Écart</th><th>Statut</th></tr></thead><tbody>${hList.map(h => {
          const stBadge = h.status === 'CERTIFIED_EXACT'
            ? '<span class="pill pill-open">✓ CERTIFIÉ 0,00 €</span>'
            : (h.status === 'SHORTAGE_ALERT'
                ? `<span class="pill pill-closed">⚠ MANQUANT ${euro(h.discrepancy)}</span>`
                : `<span class="pill pill-amber">Surplus +${euro(h.discrepancy)}</span>`);
          return `<tr>
            <td><strong>${esc(h.receiptNumber)}</strong><div style="font-size:10.5px;color:var(--muted);">${h.dateLabel} • ${h.timeLabel}</div></td>
            <td><strong>${esc(h.driverName)}</strong><div style="font-size:10px;color:var(--muted);"><code>${esc(h.certHash)}</code></div></td>
            <td style="font-size:11.5px;">${esc((h.orderNumbers || []).join(', '))}</td>
            <td class="r">${euro(h.expectedAmount)}</td>
            <td class="r"><strong>${euro(h.handedAmount)}</strong></td>
            <td class="r" style="font-weight:800;color:${h.discrepancy < 0 ? 'var(--danger)' : 'var(--brand-dark)'};">${h.discrepancy > 0 ? '+' : ''}${euro(h.discrepancy)}</td>
            <td>${stBadge}</td>
          </tr>`;
        }).join('')}</tbody></table>`
      : '<p style="color:var(--muted);font-size:13px;">Aucune remise de caisse archivée pour le moment.</p>';
  }
}

async function adminUpdateDriverFloat(driverId) {
  const inp = document.getElementById(`drvFloat-${driverId}`);
  const amount = Number(inp?.value ?? 0);
  try {
    const r = await api(`/api/admin/drivers/${encodeURIComponent(driverId)}/cash-float`, {
      method: 'POST',
      body: JSON.stringify({ amount })
    });
    if (r.cashReconciliation) { adminCashRec = r.cashReconciliation; renderAdminCashReconciliation(); }
    showToast(`Fond de caisse mis à jour : ${euro(amount)}.`);
  } catch (err) { showToast(err.message); }
}

function openCashHandoverModal(driverId) {
  const d = (adminCashRec?.drivers || []).find(x => x.driverId === driverId);
  if (!d || d.amountDueToRestaurant <= 0) return showToast('Aucune espèce en attente pour ce livreur.');
  cashHandoverTargetDriver = d;
  document.getElementById('chErr').textContent = '';
  document.getElementById('chDriverSummary').innerHTML = `
    <strong>Livreur :</strong> ${esc(d.driverName)}<br/>
    <strong>Commandes (${d.unsettledCashCount}) :</strong> ${esc((d.unsettledOrders || []).map(o => `${o.orderNumber} (${euro(o.total)})`).join(', '))}<br/>
    <strong>Montant exact attendu en caisse :</strong> <span style="font-size:16px;font-weight:800;color:#92400e;">${euro(d.amountDueToRestaurant)}</span><br/>
    <span style="font-size:11.5px;color:var(--muted);">Fond de caisse actuel : ${euro(d.cashFloat)} • Total qu’il doit avoir sur lui : <strong>${euro(d.totalCashOnHand)}</strong></span>`;
  document.getElementById('chHandedInput').value = Number(d.amountDueToRestaurant).toFixed(2);
  document.getElementById('chNewFloatInput').value = Number(d.cashFloat || 0).toFixed(2);
  document.getElementById('chNotesInput').value = '';
  updateCashHandoverDiff();
  document.getElementById('cashHandoverModal').classList.add('open');
}

function updateCashHandoverDiff() {
  const d = cashHandoverTargetDriver;
  if (!d) return;
  const expCents = Math.round(Number(d.amountDueToRestaurant || 0) * 100);
  const handVal = Number(document.getElementById('chHandedInput')?.value || 0);
  const handCents = Number.isFinite(handVal) ? Math.round(handVal * 100) : 0;
  const diffCents = handCents - expCents;
  const banner = document.getElementById('chDiffBanner');
  if (!banner) return;
  if (diffCents === 0) {
    banner.style.background = '#f0fdf4';
    banner.style.color = '#14532d';
    banner.style.border = '1px solid #16a34a';
    banner.textContent = '✓ CERTIFIÉ AU CENTIME PRÈS — Écart : 0,00 € (Aucun vol / manque)';
  } else if (diffCents < 0) {
    banner.style.background = '#fef2f2';
    banner.style.color = '#b91c1c';
    banner.style.border = '1px solid #ef4444';
    banner.textContent = `⚠ ALERTE MANQUANT DÉTECTÉ : −${euro(Math.abs(diffCents) / 100)} (sera enregistré dans la compta + Anti-Cheat)`;
  } else {
    banner.style.background = '#fffbeb';
    banner.style.color = '#92400e';
    banner.style.border = '1px solid #f59e0b';
    banner.textContent = `Surplus constaté : +${euro(diffCents / 100)}`;
  }
}

async function submitAdminCashHandover() {
  if (!cashHandoverTargetDriver) return;
  const errEl = document.getElementById('chErr');
  errEl.textContent = '';
  try {
    const r = await api('/api/admin/cash-handovers', {
      method: 'POST',
      body: JSON.stringify({
        driverId: cashHandoverTargetDriver.driverId,
        handedAmount: Number(document.getElementById('chHandedInput').value),
        newFloat: document.getElementById('chNewFloatInput').value !== '' ? Number(document.getElementById('chNewFloatInput').value) : null,
        notes: document.getElementById('chNotesInput').value.trim()
      })
    });
    if (r.reconciliation) { adminCashRec = r.reconciliation; renderAdminCashReconciliation(); }
    if (r.security) renderAdminSecurity(r.security);
    closeModal('cashHandoverModal');
    const h = r.handover;
    showToast(h.status === 'SHORTAGE_ALERT'
      ? `⚠ Alerte manquant (${euro(h.discrepancy)}) enregistrée sur ${h.receiptNumber} !`
      : `✓ Remise ${h.receiptNumber} certifiée conforme (0,00 € d’écart) !`);
    loadAdminAnalytics();
  } catch (err) { errEl.textContent = err.message; }
}

function calcSyncFromPeriod(toast = false) {
  if (!adminAnalytics) return;
  document.getElementById('calcProdRev').value = Number(adminAnalytics.netProductRevenue || 0).toFixed(2);
  document.getElementById('calcDelivFees').value = Number(adminAnalytics.totalDeliveryFees || 0).toFixed(2);
  recalcFinanceSimulator();
  if (toast) showToast('Montants chargés depuis la période.');
}
function recalcFinanceSimulator() {
  const prodRev = Math.max(0, Number(document.getElementById('calcProdRev')?.value) || 0);
  const delivFees = Math.max(0, Number(document.getElementById('calcDelivFees')?.value) || 0);
  const vatRate = Math.max(0, Number(document.getElementById('calcVatRate')?.value) || 0);
  const foodPct = Math.max(0, Math.min(95, Number(document.getElementById('calcFoodCostPct')?.value) || 0));
  const cardPct = Math.max(0, Math.min(15, Number(document.getElementById('calcCardFeePct')?.value) || 0));
  const drvMode = document.getElementById('calcDriverMode')?.value || 'fees';
  document.getElementById('calcDriverFixedWrap').style.display = drvMode === 'fixed' ? 'block' : 'none';
  const drvCost = drvMode === 'fees' ? delivFees : (drvMode === 'fixed' ? Math.max(0, Number(document.getElementById('calcDriverFixed')?.value) || 0) : 0);
  const other = Math.max(0, Number(document.getElementById('calcOtherCosts')?.value) || 0);

  const ttc = prodRev + delivFees;
  const ht = vatRate > 0 ? ttc / (1 + vatRate / 100) : ttc;
  const vatDue = ttc - ht;
  const foodCost = prodRev * (foodPct / 100);
  const cardFees = ttc * (cardPct / 100);
  const charges = foodCost + cardFees + drvCost + other;
  const net = ht - charges;
  const mPct = ht > 0 ? Math.round((net / ht) * 100) : 0;

  document.getElementById('calcResultsGrid').innerHTML = `
    <div class="calc-box"><div class="calc-lbl">CA TTC / HT</div><div class="calc-big-val">${euro(ttc)}</div><div style="font-size:11.5px;color:var(--muted);">HT ${euro(ht)} • TVA ${euro(vatDue)}</div></div>
    <div class="calc-box"><div class="calc-lbl">Total charges</div><div class="calc-big-val" style="color:var(--amber);">-${euro(charges)}</div><div style="font-size:11px;color:var(--muted);">Matières ${euro(foodCost)} • Livr. ${euro(drvCost)}</div></div>
    <div class="calc-box highlight"><div class="calc-lbl">Bénéfice Net Estimé</div><div class="calc-big-val" style="color:${net >= 0 ? 'var(--brand-dark)' : 'var(--danger)'};">${euro(net)}</div><div style="font-size:11.5px;font-weight:700;color:var(--brand-dark);">Marge nette : ${mPct}%</div></div>
    <div class="calc-box dark"><div class="calc-lbl">Commission directe WS</div><div class="calc-big-val" style="color:#e7c280;">0,00 €</div><div style="font-size:11px;color:rgba(246,244,239,0.75);">100 % des ventes encaissées en direct</div></div>`;
}
function recalcCashChange(quickBill = null) {
  const due = Number(document.getElementById('chgDue')?.value);
  const givEl = document.getElementById('chgGiven');
  if (quickBill !== null && givEl) givEl.value = quickBill;
  const given = Number(givEl?.value);
  const valEl = document.getElementById('chgReturnVal');
  const subEl = document.getElementById('chgReturnSub');
  if (!due || !given) { valEl.textContent = '0,00 €'; subEl.textContent = 'Saisissez le montant et le billet remis.'; return; }
  const diff = Number((given - due).toFixed(2));
  valEl.textContent = diff < 0 ? `Manque ${euro(Math.abs(diff))}` : (diff === 0 ? 'Compte exact' : euro(diff));
  valEl.style.color = diff < 0 ? 'var(--danger)' : 'var(--brand-dark)';
  subEl.textContent = `${euro(given)} − ${euro(due)}`;
}

// --- FLOTTE ADMIN ---
async function refreshAdminFleet(toast = false) {
  const r = await api('/api/admin/fleet');
  adminFleet = r.fleet;
  renderAdminFleet();
  if (toast) showToast('Flotte actualisée.');
}
function renderAdminFleet() {
  const f = adminFleet; if (!f) return;
  document.getElementById('admFleetBadge').textContent = f.drivers?.length || 0;
  document.getElementById('admFleetOnlineCount').textContent = `${(f.drivers || []).filter(d => d.isOnline).length}/${(f.drivers || []).length} en ligne`;
  document.getElementById('admFleetUnassignedCount').textContent = `${(f.unassignedOrders || []).length} à attribuer`;
  const drivers = f.drivers || [], unassigned = f.unassignedOrders || [], rec = drivers[0];

  document.getElementById('admFleetDriversList').innerHTML = drivers.length
    ? drivers.map((d, i) => `
      <div style="border:1px solid ${d.isRecommended ? 'var(--accent)' : 'var(--border)'};border-left:4px solid ${FLEET_COLORS[i % FLEET_COLORS.length]};background:var(--surface-2);border-radius:12px;padding:12px;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
          <div><strong>${esc(d.fullName)}</strong> <span class="pill ${d.isOnline ? 'pill-open' : 'pill-neutral'}" style="font-size:10.5px;">${d.isOnline ? 'En ligne' : 'Hors ligne'}</span>${d.isRecommended ? ' <span class="pill pill-accent" style="font-size:10.5px;">★ Le plus proche</span>' : ''}</div>
          <span class="pill pill-neutral" style="font-size:11px;">${d.distanceToRestoKm != null ? `${d.distanceToRestoKm.toFixed(1)} km (~${d.etaToRestoMin} min)` : 'GPS inactif'}</span>
        </div>
        <div style="font-size:12px;color:var(--muted);margin-top:4px;"><strong>${d.carriedCount}</strong> commande(s) sur lui</div>
        ${(d.route?.stops || []).map(s => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;background:var(--surface);border-radius:8px;margin-top:5px;font-size:12px;border:1px solid var(--border);"><span><strong>#${s.stopIndex}</strong> ${s.orderNumber} (${esc(s.customerName)})</span><button class="btn btn-soft btn-sm" style="padding:2px 7px;" onclick="adminUnassignOrder('${s.orderId}')">Retirer</button></div>`).join('')}
        ${unassigned.length ? `<div style="display:flex;gap:6px;margin-top:8px;"><select id="assignSel-${d.id}" style="flex:1;padding:6px;font-size:12px;">${unassigned.map(o => `<option value="${o.id}">${o.orderNumber} — ${esc(o.customerName)} (${esc(o.restaurantName)})</option>`).join('')}</select><button class="btn btn-ink btn-sm" onclick="adminAssignOrders('${d.id}',[document.getElementById('assignSel-${d.id}').value])">Attribuer</button></div>` : ''}
      </div>`).join('')
    : '<p style="color:var(--muted);font-size:13px;">Aucun livreur.</p>';

  document.getElementById('admFleetBatchesList').innerHTML = (f.suggestedBatches || []).map((b, i) => `
    <div style="background:var(--accent-soft);border:1px solid rgba(184,134,59,0.3);border-radius:12px;padding:11px;margin-bottom:9px;">
      <div style="display:flex;justify-content:space-between;font-size:13px;"><strong>Lot optimal #${i + 1} (${b.count} cmd)</strong><span>${b.totalKm.toFixed(1)} km • ~${b.totalEtaMin} min</span></div>
      <div style="font-size:12px;margin-top:4px;">${b.orderNumbers.join(' → ')}</div>
      ${drivers.length ? `<div style="display:flex;gap:6px;margin-top:8px;"><select id="batchDrvSel-${i}" style="flex:1;padding:6px;font-size:12px;">${drivers.map(d => `<option value="${d.id}">${esc(d.fullName)}</option>`).join('')}</select><button class="btn btn-ink btn-sm" onclick="adminAssignBatch(${i})">Attribuer ce lot</button></div>` : ''}
    </div>`).join('') || '<p style="font-size:12.5px;color:var(--muted);">Aucun lot en attente.</p>';

  document.getElementById('admFleetUnassignedList').innerHTML = unassigned.map(o => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);font-size:12.5px;gap:8px;">
      <div><strong>${o.orderNumber}</strong> (${esc(o.restaurantName)}) • ${esc(o.customerName)}</div>
      ${rec ? `<button class="btn btn-ink btn-sm" onclick="adminAssignOrders('${rec.id}',['${o.id}'])">→ ${esc(rec.fullName)}</button>` : ''}
    </div>`).join('') || '<p style="font-size:12px;color:var(--muted);">Aucune commande libre.</p>';

  initOrRefreshAdminFleetMap();
}
function initOrRefreshAdminFleetMap() {
  const el = document.getElementById('adminFleetMap');
  if (!el || el.offsetParent === null || !adminFleet) return;
  const r = adminFleet.restaurant || { lat: 49.1315, lng: 6.1710 };
  if (!adminFleetMap) {
    adminFleetMap = L.map('adminFleetMap').setView([r.lat, r.lng], 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(adminFleetMap);
    adminFleetLayer = L.layerGroup().addTo(adminFleetMap);
  }
  adminFleetMap.invalidateSize();
  adminFleetLayer.clearLayers();
  const bounds = [];
  adminRestaurants.forEach(rt => {
    bounds.push([rt.lat, rt.lng]);
    L.marker([rt.lat, rt.lng], { icon: makePinIcon(rt.name.slice(0, 10), '#111215'), zIndexOffset: 900 }).bindPopup(`<b>${esc(rt.name)}</b><br/>${esc(rt.address)}`).addTo(adminFleetLayer);
  });
  (adminFleet.drivers || []).forEach((d, i) => {
    const col = FLEET_COLORS[i % FLEET_COLORS.length];
    const pts = [];
    if (d.hasGps && d.location) {
      pts.push([d.location.lat, d.location.lng]); bounds.push([d.location.lat, d.location.lng]);
      L.marker([d.location.lat, d.location.lng], { icon: makePinIcon(d.fullName.split(' ')[0], col), zIndexOffset: 800 }).addTo(adminFleetLayer);
    }
    (d.route?.stops || []).forEach(s => {
      if (Number.isFinite(s.lat) && Number.isFinite(s.lng)) {
        pts.push([s.lat, s.lng]); bounds.push([s.lat, s.lng]);
        L.marker([s.lat, s.lng], { icon: makePinIcon(`#${s.stopIndex} ${s.orderNumber}`, '#2563eb') }).addTo(adminFleetLayer);
      }
    });
    if (pts.length >= 2) L.polyline(pts, { color: col, weight: 4, dashArray: '7,7' }).addTo(adminFleetLayer);
  });
  if (bounds.length >= 2 && !adminFleetMap._fit) { adminFleetMap._fit = true; try { adminFleetMap.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 }); } catch {} }
}
function fitAdminFleetMap() { if (adminFleetMap) { adminFleetMap._fit = false; initOrRefreshAdminFleetMap(); } }
async function adminAssignOrders(driverId, orderIds) {
  try {
    const r = await api('/api/admin/fleet/assign', { method: 'POST', body: JSON.stringify({ driverId, orderIds }) });
    if (r.fleet) { adminFleet = r.fleet; renderAdminFleet(); }
    showToast('Commande(s) attribuée(s) avec itinéraire optimisé.');
  } catch (err) { showToast(err.message); }
}
function adminAssignBatch(idx) {
  const b = adminFleet?.suggestedBatches?.[idx];
  const drv = document.getElementById(`batchDrvSel-${idx}`)?.value;
  if (b && drv) adminAssignOrders(drv, b.orderIds);
}
async function adminUnassignOrder(orderId) {
  const r = await api('/api/admin/fleet/unassign', { method: 'POST', body: JSON.stringify({ orderId }) });
  if (r.fleet) { adminFleet = r.fleet; renderAdminFleet(); }
  showToast('Commande retirée du livreur.');
}
async function adminCreateDriver() {
  try {
    const r = await api('/api/admin/fleet/create-driver', {
      method: 'POST',
      body: JSON.stringify({ fullName: document.getElementById('ndName').value.trim(), phone: document.getElementById('ndPhone').value.trim(), username: document.getElementById('ndUser').value.trim(), password: document.getElementById('ndPass').value })
    });
    ['ndName', 'ndPhone', 'ndUser', 'ndPass'].forEach(id => { document.getElementById(id).value = ''; });
    if (r.fleet) { adminFleet = r.fleet; renderAdminFleet(); }
    if (r.users) { adminUsers = r.users; renderAdminUsers(); }
    showToast(`Livreur ${r.driver?.fullName} créé.`);
  } catch (err) { showToast(err.message); }
}

// --- MENU, PHOTOS, PROMOS, AVIS, UTILISATEURS & RÉGLAGES ADMIN ---
function renderAdminMenu() {
  const q = (document.getElementById('admMenuSearch')?.value || '').toLowerCase();
  const rf = document.getElementById('admMenuRestFilter')?.value || 'all';
  const restNames = new Map(adminRestaurants.map(r => [r.id, r.name]));
  const list = menu.filter(m => (rf === 'all' || m.restaurantId === rf) && (!q || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)));
  document.getElementById('admMenuList').innerHTML = list.length
    ? list.map(m => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);gap:10px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:11px;flex:1;min-width:210px;">
          <img src="${esc(m.img)}" style="width:48px;height:48px;border-radius:10px;object-fit:cover;border:1px solid var(--border);" alt="" />
          <div><strong>${esc(m.name)}</strong> • ${euro(m.price)}<div style="font-size:11.5px;color:var(--muted);">${esc(restNames.get(m.restaurantId) || 'WS')} • ${esc(m.category)}</div></div>
        </div>
        <div style="display:flex;gap:7px;">
          <button class="btn btn-soft btn-sm" onclick="openEditProductModal('${m.id}')">${SVG.edit} Modifier</button>
          <button class="btn btn-sm ${m.available ? 'btn-brand' : 'btn-danger'}" onclick="adminToggleItem('${m.id}',${!m.available})">${m.available ? 'En stock' : 'Rupture'}</button>
        </div>
      </div>`).join('')
    : '<p style="color:var(--muted);font-size:13px;padding:14px 0;">Aucun produit trouvé.</p>';
}
async function adminToggleItem(id, available) {
  const r = await api(`/api/admin/menu/${id}/availability`, { method: 'PATCH', body: JSON.stringify({ available }) });
  menu = r.menu || menu;
  renderAdminMenu();
  showToast(available ? 'Remis en stock.' : 'Mis en rupture.');
}
async function handleProductPhotoSelect(inputEl, targetUrlId, previewImgId) {
  const file = inputEl.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const r = await api('/api/admin/upload-image', { method: 'POST', body: JSON.stringify({ dataUrl: reader.result }) });
      document.getElementById(targetUrlId).value = r.url;
      const pv = document.getElementById(previewImgId);
      if (pv) { pv.src = r.url; pv.style.display = 'block'; }
      showToast('Photo enregistrée.');
    } catch (err) { showToast(err.message); }
  };
  reader.readAsDataURL(file);
}
async function adminAddMenu() {
  try {
    const r = await api('/api/admin/menu', {
      method: 'POST',
      body: JSON.stringify({
        restaurantId: document.getElementById('nmRest').value,
        name: document.getElementById('nmName').value,
        price: Number(document.getElementById('nmPrice').value),
        category: document.getElementById('nmCat').value,
        desc: document.getElementById('nmDesc').value,
        img: document.getElementById('nmImg').value
      })
    });
    menu = r.menu || menu;
    ['nmName', 'nmPrice', 'nmDesc', 'nmImg'].forEach(id => { document.getElementById(id).value = ''; });
    renderAdminMenu();
    showToast('Produit ajouté au menu.');
  } catch (err) { showToast(err.message); }
}
function openEditProductModal(id) {
  const m = menu.find(x => x.id === id); if (!m) return;
  editingProductId = m.id;
  document.getElementById('epRest').value = m.restaurantId;
  document.getElementById('epImgPrev').src = m.img || '';
  document.getElementById('epImg').value = m.img || '';
  document.getElementById('epName').value = m.name || '';
  document.getElementById('epPrice').value = m.price;
  document.getElementById('epCat').value = m.category || '';
  document.getElementById('epDesc').value = m.desc || '';
  document.getElementById('epPopular').checked = Boolean(m.popular);
  document.getElementById('epAvailable').checked = Boolean(m.available);
  document.getElementById('editProductModal').classList.add('open');
}
async function saveEditedProduct() {
  const r = await api(`/api/admin/menu/${editingProductId}`, {
    method: 'PUT',
    body: JSON.stringify({
      restaurantId: document.getElementById('epRest').value,
      name: document.getElementById('epName').value,
      price: Number(document.getElementById('epPrice').value),
      category: document.getElementById('epCat').value,
      desc: document.getElementById('epDesc').value,
      img: document.getElementById('epImg').value,
      popular: document.getElementById('epPopular').checked,
      available: document.getElementById('epAvailable').checked
    })
  });
  menu = r.menu || menu;
  renderAdminMenu();
  closeModal('editProductModal');
  showToast('Produit mis à jour.');
}
async function deleteEditedProduct() {
  if (!confirm('Supprimer ce produit ?')) return;
  const r = await api(`/api/admin/menu/${editingProductId}`, { method: 'DELETE' });
  menu = r.menu || menu;
  renderAdminMenu();
  closeModal('editProductModal');
  showToast('Produit supprimé.');
}

function renderAdminPromosAndReviews() {
  document.getElementById('admPromoBadge').textContent = adminPromos.filter(p => p.active).length;
  const restMap = new Map(adminRestaurants.map(r => [r.id, r.name]));
  document.getElementById('admPromosList').innerHTML = adminPromos.length
    ? adminPromos.map(p => `<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--border);gap:8px;flex-wrap:wrap;"><div><strong>${esc(p.code)}</strong> <span class="pill ${p.active ? 'pill-open' : 'pill-neutral'}">${p.type === 'percent' ? `-${p.value}%` : (p.type === 'fixed' ? `-${euro(p.value)}` : 'Livr. 0 €')}</span><div style="font-size:11.5px;color:var(--muted);">${p.restaurantId === 'all' ? 'Tous les restos' : esc(restMap.get(p.restaurantId) || '')} • Utilisé ${p.usesCount}×</div></div><div style="display:flex;gap:6px;"><button class="btn btn-soft btn-sm" onclick="adminTogglePromo('${esc(p.code)}',${!p.active})">${p.active ? 'Pause' : 'Activer'}</button><button class="btn btn-danger-soft btn-sm" onclick="adminDeletePromo('${esc(p.code)}')">${SVG.trash}</button></div></div>`).join('')
    : '<p style="color:var(--muted);font-size:13px;">Aucun code promo.</p>';

  const avg = reviews.length ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : '—';
  document.getElementById('admReviewsAvg').textContent = `${avg}/5 (${reviews.length})`;
  document.getElementById('admReviewsList').innerHTML = reviews.length
    ? reviews.map(r => `<div class="review-card"><div style="display:flex;justify-content:space-between;"><strong>${esc(r.authorName)}</strong><span style="color:#d97706;">${'★'.repeat(r.rating)}</span></div><div style="font-size:11.5px;color:var(--muted);">${esc(r.restaurantName)}${r.itemName ? ' • ' + esc(r.itemName) : ''}</div><div style="margin-top:4px;">${esc(r.comment)}</div></div>`).join('')
    : '<p style="color:var(--muted);font-size:13px;">Aucun avis reçu.</p>';

  document.getElementById('admPollsList').innerHTML = adminPolls.map(p => `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);font-size:12.5px;"><span><strong>${esc(p.question)}</strong> (${p.totalVotes} vote(s))</span><button class="btn btn-danger-soft btn-sm" onclick="adminDeletePoll('${p.id}')">${SVG.trash}</button></div>`).join('') || '';
}
async function adminSavePromo() {
  try {
    const r = await api('/api/admin/promos', {
      method: 'POST',
      body: JSON.stringify({ code: document.getElementById('prCode').value, restaurantId: document.getElementById('prRest').value, type: document.getElementById('prType').value, value: Number(document.getElementById('prVal').value), minOrder: Number(document.getElementById('prMin').value), maxUses: Number(document.getElementById('prMax').value) })
    });
    adminPromos = r.promos || [];
    document.getElementById('prCode').value = '';
    renderAdminPromosAndReviews();
    showToast('Code promo créé.');
  } catch (err) { showToast(err.message); }
}
async function adminTogglePromo(code, active) { const r = await api(`/api/admin/promos/${encodeURIComponent(code)}`, { method: 'PATCH', body: JSON.stringify({ active }) }); adminPromos = r.promos || []; renderAdminPromosAndReviews(); }
async function adminDeletePromo(code) { const r = await api(`/api/admin/promos/${encodeURIComponent(code)}`, { method: 'DELETE' }); adminPromos = r.promos || []; renderAdminPromosAndReviews(); }
async function adminCreatePoll() {
  try {
    const opts = document.getElementById('npOptions').value.split('\n').map(s => s.trim()).filter(Boolean);
    await api('/api/admin/polls', { method: 'POST', body: JSON.stringify({ question: document.getElementById('npQuestion').value, options: opts }) });
    document.getElementById('npQuestion').value = ''; document.getElementById('npOptions').value = '';
    await loadAdminState(); showToast('Sondage publié.');
  } catch (err) { showToast(err.message); }
}
async function adminDeletePoll(id) { await api(`/api/admin/polls/${id}`, { method: 'DELETE' }); await loadAdminState(); }

function renderAdminUsers() {
  const clientsOnly = adminUsers.filter(u => u.role === 'client');
  document.getElementById('admUsersBadge').textContent = adminUsers.length;
  document.getElementById('statUsersCount').textContent = clientsOnly.length;
  const q = (document.getElementById('admUsersSearch')?.value || '').toLowerCase().trim();
  const rf = document.getElementById('admUsersRoleFilter')?.value || 'all';
  const filtered = adminUsers.filter(u => (rf === 'all' || (rf === 'client' ? u.role === 'client' : u.role !== 'client')) && (!q || [u.fullName, u.email, u.phone, u.username].some(f => String(f || '').toLowerCase().includes(q))));
  document.getElementById('admUsersSummary').innerHTML = `<span class="pill pill-blue">${clientsOnly.length} client(s)</span><span class="pill pill-open">${clientsOnly.filter(u => u.emailVerified).length} email vérifié(s)</span>`;
  document.getElementById('admUsersList').innerHTML = filtered.map(u => `
    <div class="user-row">
      <div style="display:flex;gap:12px;align-items:flex-start;flex:1;min-width:230px;">
        <div class="user-avatar">${esc((u.fullName || '?')[0].toUpperCase())}</div>
        <div style="font-size:13px;line-height:1.5;">
          <strong>${esc(u.fullName)}</strong> <span class="pill pill-neutral" style="font-size:10.5px;">${u.role}</span>
          ${u.role === 'client' ? `<span class="pill ${u.emailVerified ? 'pill-open' : 'pill-amber'}" style="font-size:10.5px;">${u.emailVerified ? 'Email vérifié' : 'Code en attente'}</span>` : ''}
          <div style="font-size:12px;color:var(--muted);">${esc(u.email || '—')} • ${esc(u.phone || '—')}</div>
        </div>
      </div>
      <div style="text-align:right;font-size:12px;">
        <div><strong>${u.ordersCount}</strong> cmd • <strong>${euro(u.totalSpent)}</strong> • ${u.loyaltyPoints || 0} pts</div>
        <div style="display:flex;gap:6px;margin-top:6px;justify-content:flex-end;">
          ${u.id !== 'sys-admin' ? `<button class="btn btn-ink btn-sm" onclick="openUserPermModal('${u.id}')">Permissions</button>` : ''}
          ${u.id !== 'sys-admin' && u.id !== 'sys-driver' ? `<button class="btn btn-danger-soft btn-sm" onclick="adminDeleteUser('${u.id}')">${SVG.trash}</button>` : ''}
        </div>
      </div>
    </div>`).join('') || '<p style="color:var(--muted);text-align:center;padding:24px;">Aucun utilisateur.</p>';
}
function openUserPermModal(id) {
  const u = adminUsers.find(x => x.id === id); if (!u) return;
  permTargetUserId = id;
  document.getElementById('permUserTitle').textContent = u.fullName;
  document.getElementById('permUserSub').textContent = `${u.email || ''} • ${u.phone || ''}`;
  document.getElementById('permRoleSelect').value = u.role;
  const p = u.permissions || {};
  const set = (elId, v) => { document.getElementById(elId).checked = Boolean(v); };
  set('pCanOrder', p.canOrder !== false); set('pCanReview', p.canReview !== false); set('pCanChat', p.canChat !== false);
  set('pCanDeliver', p.canDeliver); set('pCanManageOrders', p.canManageOrders); set('pCanManageMenu', p.canManageMenu);
  set('pCanManageStore', p.canManageStore); set('pCanManageUsers', p.canManageUsers); set('pIsBlocked', p.isBlocked);
  document.getElementById('userPermModal').classList.add('open');
}
function applyRolePresetToPerms() {
  const r = document.getElementById('permRoleSelect').value;
  document.getElementById('pCanDeliver').checked = (r === 'driver' || r === 'admin');
  ['pCanManageOrders', 'pCanManageMenu', 'pCanManageStore', 'pCanManageUsers'].forEach(id => { document.getElementById(id).checked = (r === 'admin'); });
}
async function saveUserPermissions() {
  const r = await api(`/api/admin/users/${permTargetUserId}/permissions`, {
    method: 'PUT',
    body: JSON.stringify({
      role: document.getElementById('permRoleSelect').value,
      permissions: {
        canOrder: document.getElementById('pCanOrder').checked, canReview: document.getElementById('pCanReview').checked,
        canChat: document.getElementById('pCanChat').checked, canDeliver: document.getElementById('pCanDeliver').checked,
        canManageOrders: document.getElementById('pCanManageOrders').checked, canManageMenu: document.getElementById('pCanManageMenu').checked,
        canManageStore: document.getElementById('pCanManageStore').checked, canManageUsers: document.getElementById('pCanManageUsers').checked,
        isBlocked: document.getElementById('pIsBlocked').checked
      }
    })
  });
  adminUsers = r.users || adminUsers; renderAdminUsers(); closeModal('userPermModal'); showToast('Permissions enregistrées.');
}
async function adminDeleteUser(id) { if (!confirm('Supprimer ce compte ?')) return; const r = await api(`/api/admin/users/${id}`, { method: 'DELETE' }); adminUsers = r.users || []; renderAdminUsers(); }

function togglePayProviderFields() {
  const p = document.getElementById('asPayProvider')?.value;
  const allowRib = document.getElementById('asAllowBankTransfer')?.checked;
  document.getElementById('payBox-bank_rib').style.display = (p === 'bank_rib' || allowRib) ? 'block' : 'none';
  document.getElementById('payBox-sumup').style.display = p === 'sumup' ? 'block' : 'none';
  document.getElementById('payBox-stripe').style.display = p === 'stripe' ? 'block' : 'none';
}
function fillAdminSettings() {
  if (!adminStore) return;
  document.getElementById('asPhone').value = adminStore.phone || '';
  document.getElementById('asLate').value = adminStore.prepMinutesBeforeLate ?? 15;
  document.getElementById('asManualAccept').checked = !adminStore.autoAcceptOrders;
  document.getElementById('asRequireEmailVerif').checked = adminStore.requireEmailVerification !== false;
  document.getElementById('asLoyalty').checked = adminStore.loyaltyEnabled !== false;
  const ec = adminStore.emailConfig || {};
  document.getElementById('asSmtpHost').value = ec.smtpHost || '';
  document.getElementById('asSmtpPort').value = ec.smtpPort || 587;
  document.getElementById('asSmtpUser').value = ec.smtpUser || '';
  document.getElementById('asSmtpPass').value = '';
  document.getElementById('asResendKey').value = '';
  document.getElementById('asFromEmail').value = ec.fromEmail || '';
  document.getElementById('emailCfgStatus').textContent = ec.resendConfigured ? `Resend actif (${ec.resendMasked})` : (ec.smtpConfigured ? `SMTP configuré (${ec.smtpHost})` : 'Mode aperçu actif — configurez SMTP ou Resend pour l’envoi réel des emails.');

  document.getElementById('asPayProvider').value = adminStore.paymentProvider || 'test';
  document.getElementById('asAllowCash').checked = adminStore.allowCashPayment !== false;
  document.getElementById('asAllowBankTransfer').checked = Boolean(adminStore.allowBankTransfer);
  document.getElementById('asSumupMerchant').value = adminStore.sumupMerchantCode || '';
  document.getElementById('asSumupKey').value = '';
  document.getElementById('asBankHolder').value = adminStore.bankHolderName || '';
  document.getElementById('asBankName').value = adminStore.bankName || '';
  document.getElementById('asBankIban').value = '';
  document.getElementById('bankIbanStatus').textContent = adminStore.bankRibConfigured ? `IBAN chiffré : ${adminStore.bankIbanMasked}` : '';
  document.getElementById('asBankBic').value = adminStore.bankBic || '';
  document.getElementById('asStripe').value = '';
  document.getElementById('asBankVisaNote').value = adminStore.bankVisaPayoutNote || '';
  togglePayProviderFields();

  const n = adminStore.notifications || {};
  document.getElementById('asRingtone').value = n.ringtone || 'ws_pro';
  document.getElementById('asVolume').value = n.soundVolume ?? 1;
  document.getElementById('asVolLabel').textContent = Math.round((n.soundVolume ?? 1) * 100) + '%';
  document.getElementById('asRepeatRing').checked = n.repeatUntilAck !== false;
  document.getElementById('asNtfyTopic').value = n.ntfyTopic || '';
  document.getElementById('asPrintMode').value = adminStore.printer?.mode || 'browser_auto';
}
async function adminSaveSettings() {
  try {
    const r = await api('/api/admin/store', {
      method: 'PUT',
      body: JSON.stringify({
        phone: document.getElementById('asPhone').value.trim(),
        prepMinutesBeforeLate: Number(document.getElementById('asLate').value) || 15,
        autoAcceptOrders: !document.getElementById('asManualAccept').checked,
        requireEmailVerification: document.getElementById('asRequireEmailVerif').checked,
        loyaltyEnabled: document.getElementById('asLoyalty').checked,
        emailConfig: {
          smtpHost: document.getElementById('asSmtpHost').value.trim(),
          smtpPort: Number(document.getElementById('asSmtpPort').value) || 587,
          smtpUser: document.getElementById('asSmtpUser').value.trim(),
          smtpPass: document.getElementById('asSmtpPass').value.trim(),
          resendApiKey: document.getElementById('asResendKey').value.trim(),
          fromEmail: document.getElementById('asFromEmail').value.trim()
        },
        paymentProvider: document.getElementById('asPayProvider').value,
        allowCashPayment: document.getElementById('asAllowCash').checked,
        allowBankTransfer: document.getElementById('asAllowBankTransfer').checked,
        sumupMerchantCode: document.getElementById('asSumupMerchant').value.trim(),
        sumupApiKey: document.getElementById('asSumupKey').value.trim(),
        bankHolderName: document.getElementById('asBankHolder').value.trim(),
        bankName: document.getElementById('asBankName').value.trim(),
        bankIban: document.getElementById('asBankIban').value.trim(),
        bankBic: document.getElementById('asBankBic').value.trim(),
        bankVisaPayoutNote: document.getElementById('asBankVisaNote').value.trim(),
        stripeSecretKey: document.getElementById('asStripe').value.trim(),
        notifications: {
          ringtone: document.getElementById('asRingtone').value,
          soundVolume: Number(document.getElementById('asVolume').value),
          repeatUntilAck: document.getElementById('asRepeatRing').checked,
          ntfyTopic: document.getElementById('asNtfyTopic').value.trim()
        },
        printer: { mode: document.getElementById('asPrintMode').value }
      })
    });
    adminStore = r.store;
    fillAdminSettings();
    showToast('Configuration WS enregistrée (chiffrée AES-256).');
  } catch (err) { showToast(err.message); }
}
async function adminTestEmail() {
  try {
    const r = await api('/api/admin/email/test', { method: 'POST', body: JSON.stringify({ to: document.getElementById('asTestEmailTo').value.trim() }) });
    showToast(r.message);
  } catch (err) { showToast(err.message); }
}
async function adminTestSumUp() {
  try { const r = await api('/api/admin/payments/test-sumup', { method: 'POST' }); document.getElementById('sumupTestResult').textContent = '✓ ' + r.message; }
  catch (err) { document.getElementById('sumupTestResult').textContent = '✕ ' + err.message; }
}
async function adminSendTestNotification() {
  await api('/api/admin/notifications/test', { method: 'POST' });
  showToast('Notification de test envoyée.');
}
function openAdminNotifModal() { renderAdminNotifications(); document.getElementById('adminNotifModal').classList.add('open'); }
function renderAdminNotifications() {
  const b = document.getElementById('admNotifBadge');
  if (b) { b.textContent = unreadNotifications; b.style.display = unreadNotifications > 0 ? 'inline-block' : 'none'; }
  const box = document.getElementById('adminNotifList');
  if (box) box.innerHTML = adminNotifications.map(n => `<div class="notif-item ${n.isRead ? '' : 'unread'}"><strong>${esc(n.title)}</strong><div style="font-size:12px;color:var(--muted);margin-top:2px;">${esc(n.body)}</div></div>`).join('') || '<p style="color:var(--muted);">Aucune notification.</p>';
}
async function markAllAdminNotifsRead() {
  const r = await api('/api/admin/notifications/read', { method: 'POST', body: JSON.stringify({}) });
  unreadNotifications = r.unreadNotifications || 0; adminNotifications = r.notifications || []; renderAdminNotifications();
}
function renderAdminSecurity(sec) {
  if (!sec) return;
  const bans = sec.activeBans || sec.banned || [];
  const logs = sec.recentLogs || sec.logs || [];
  document.getElementById('admSecBadge').textContent = bans.length;
  document.getElementById('admBansList').innerHTML = bans.length ? bans.map(b => `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);"><span>${esc(b.ip)} (${esc(b.reason)})</span><button class="btn btn-soft btn-sm" onclick="adminUnbanIp('${esc(b.ip)}')">Débloquer</button></div>`).join('') : '<p style="color:var(--muted);">Aucune IP bloquée.</p>';
  document.getElementById('admSecLogs').innerHTML = logs.slice(0, 30).map(l => `<div style="padding:5px 0;border-bottom:1px solid var(--border);${l.severity === 'critical' ? 'color:var(--danger);font-weight:600;' : ''}"><strong>${esc(l.type || l.ip)}</strong> — ${esc(l.detail || l.reason)}</div>`).join('') || '<p style="color:var(--muted);">Aucun incident.</p>';
}
async function adminUnbanIp(ip) { const r = await api('/api/admin/security/unban', { method: 'POST', body: JSON.stringify({ ip }) }); renderAdminSecurity(r.security); }

// ==================== WS LIVREUR (SCAN QR + ITINÉRAIRE ALGO + CONTACTS) ====================
async function loadDriverOrders() {
  document.getElementById('drvListSection').style.display = 'block';
  document.getElementById('drvActiveSection').style.display = 'none';
  try {
    driverFleetState = await api('/api/driver/fleet-state');
    driverOrders = [...(driverFleetState.carriedOrders || []), ...(driverFleetState.availableOrders || [])];
    renderDriverDashboard();
  } catch {}
}
function renderDriverDashboard() {
  const st = driverFleetState; if (!st) return;
  const restoTel = 'tel:' + String(store?.phone || '0699658594').replace(/\s+/g, '');
  document.getElementById('drvTopCallRestoBtn').href = restoTel;
  document.getElementById('drvTourCallRestoBtn').href = restoTel;
  const pTxt = document.getElementById('drvFleetPresenceText');
  const pPulse = document.getElementById('drvLivePulse');
  if (st.driver?.driverLat != null) {
    pTxt.textContent = `GPS actif • à ${(st.driver.distanceToRestoKm ?? 0).toFixed(1).replace('.', ',')} km du restaurant`;
    pTxt.style.color = 'var(--brand-dark)'; pPulse?.classList.remove('closed');
  } else {
    pTxt.textContent = 'Partage GPS inactif — activez-le pour optimiser votre tournée';
    pTxt.style.color = 'inherit'; pPulse?.classList.add('closed');
  }
  document.getElementById('drvFleetGpsBtn').textContent = fleetGpsWatchId !== null ? 'GPS actif (Arrêter)' : 'Activer mon GPS';

  // Caisse Espèces Livreur en direct (Fond + Monnaie à prévoir + Encaissé + Total sur soi)
  const cb = st.cashBox || { cashFloat: 0, inProgressCashToCollect: 0, inProgressChangeToPrepare: 0, amountDueToRestaurant: 0, totalCashOnHand: 0, floatWarning: false };
  const cashPill = document.getElementById('drvCashOnHandPill');
  if (cashPill) cashPill.textContent = `${euro(cb.totalCashOnHand)} sur moi`;
  const cbGrid = document.getElementById('drvCashBoxGrid');
  if (cbGrid) {
    cbGrid.innerHTML = `
      <div class="cash-mini-card">
        <div class="cash-mini-lbl">Fond de caisse (départ)</div>
        <div class="cash-mini-val">${euro(cb.cashFloat)}</div>
      </div>
      <div class="cash-mini-card">
        <div class="cash-mini-lbl">Monnaie tournée</div>
        <div class="cash-mini-val" style="color:var(--blue);">${euro(cb.inProgressChangeToPrepare)}</div>
      </div>
      <div class="cash-mini-card ${cb.amountDueToRestaurant > 0 ? 'highlight' : ''}">
        <div class="cash-mini-lbl">À remettre au resto</div>
        <div class="cash-mini-val" style="color:#92400e;">${euro(cb.amountDueToRestaurant)}</div>
      </div>
      <div class="cash-mini-card highlight">
        <div class="cash-mini-lbl">Cash total sur moi</div>
        <div class="cash-mini-val" style="color:var(--ink);">${euro(cb.totalCashOnHand)}</div>
      </div>`;
  }
  const fWarn = document.getElementById('drvCashFloatWarn');
  if (fWarn) {
    if (cb.floatWarning) {
      fWarn.style.display = 'block';
      fWarn.textContent = `⚠ Attention : vous devez prévoir ${euro(cb.inProgressChangeToPrepare)} de monnaie pour vos livraisons espèces en cours, alors que vous avez ${euro(cb.totalCashOnHand)} sur vous. Demandez de la monnaie au restaurant avant de partir.`;
    } else fWarn.style.display = 'none';
  }

  const stops = st.route?.stops || [];
  const tp = document.getElementById('drvTourPanel');
  if (stops.length) {
    tp.style.display = 'block';
    document.getElementById('drvTourTitle').textContent = `Ma tournée optimisée (${stops.length} course${stops.length > 1 ? 's' : ''})`;
    document.getElementById('drvTourSummaryPill').textContent = `${st.route.totalKm.toFixed(1).replace('.', ',')} km • ~${st.route.totalEtaMin} min`;
    document.getElementById('drvTourSavedHint').textContent = st.route.savedKm > 0 ? `Itinéraire optimisé : −${st.route.savedKm.toFixed(1)} km économisés` : 'Ordre calculé du plus proche au plus optimisé.';
    document.getElementById('drvMultiGmapsBtn').href = st.route.googleMapsMultiUrl || '#';
    document.getElementById('drvNextWazeBtn').href = st.route.nextWazeUrl || '#';
    document.getElementById('drvStartTourBtn').style.display = stops.some(s => s.status !== 'OUT_FOR_DELIVERY') ? 'inline-flex' : 'none';
    document.getElementById('drvTourStopsList').innerHTML = stops.map(s => {
      const isCash = s.paymentStatus === 'CASH_ON_DELIVERY' || s.paymentChannel === 'cash';
      return `
      <div style="border:1px solid var(--border);border-left:4px solid ${isCash ? '#d97706' : (s.stopIndex === 1 ? '#15803d' : '#2563eb')};border-radius:12px;padding:12px;margin-bottom:9px;background:var(--surface-2);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div>
            <span class="pill ${s.stopIndex === 1 ? 'pill-open' : 'pill-blue'}">Étape #${s.stopIndex}</span>
            <span class="pill ${isCash ? 'pill-amber' : 'pill-open'}" style="margin-left:4px;font-size:10.5px;">${isCash ? `ESPÈCES • ${euro(s.total)}` : 'PAYÉ EN LIGNE (0 €)'}</span>
            <strong style="margin-left:6px;">${s.orderNumber} — ${esc(s.customerName)}</strong>
          </div>
          <span style="font-size:12px;font-weight:700;color:var(--brand-dark);">+${s.legKm.toFixed(1)} km • ~${s.etaMinutes} min</span>
        </div>
        <div style="font-size:12.5px;color:var(--muted);margin-top:4px;">${esc(s.address)}</div>
        <div style="font-size:12px;margin-top:4px;">${s.items.map(i => `${i.qty}x ${esc(i.name)}`).join(', ')}</div>
        ${isCash ? `<div style="margin-top:6px;padding:6px 9px;border-radius:8px;background:#fffbeb;border:1px solid #f59e0b;font-size:11.5px;color:#92400e;font-weight:700;">À encaisser : ${euro(s.total)} ${s.cashClientBill > s.total ? `• Billet client ${euro(s.cashClientBill)} → Prévoir ${euro(s.cashChangeToPrepare)} de monnaie` : '• Compte exact'} • PIN/QR Client requis</div>` : ''}
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px;">
          <a href="${s.wazeUrl}" target="_blank" class="btn btn-blue btn-sm">Waze</a>
          <a href="tel:${esc(String(s.customerPhone || '').replace(/\s+/g, ''))}" class="btn btn-soft btn-sm">Appeler client</a>
          <button type="button" class="btn btn-ink btn-sm" onclick="loadDriverOrderByTicket('${s.ticketQrToken}')">Message client</button>
          <a href="${restoTel}" class="btn btn-ghost btn-sm">Appeler resto</a>
          <button type="button" class="btn ${isCash ? 'btn-amber' : 'btn-brand'} btn-sm" onclick="driverCompleteStopQuick('${s.clientQrToken}','${s.orderNumber}',${isCash ? 'true' : 'false'},${Number(s.total || 0)},${Number(s.cashClientBill || 0)},'${esc(s.customerName).replace(/'/g, "\\'")}')">${isCash ? '✓ Encaisser & Clôturer' : '✓ Livrée'}</button>
        </div>
      </div>`;
    }).join('');
    setTimeout(renderDriverTourMap, 60);
  } else tp.style.display = 'none';

  const best = st.suggestedBatches?.[0];
  document.getElementById('drvSuggestedBatchBox').innerHTML = (best && best.count > 0)
    ? `<div style="background:var(--accent-soft);border:1px solid rgba(184,134,59,0.3);border-radius:12px;padding:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;"><div style="font-size:12.5px;"><strong>Algo proximité : ${best.count} commande(s) (${best.orderNumbers.join(' → ')})</strong><div style="color:var(--muted);">${best.totalKm.toFixed(1)} km (~${best.totalEtaMin} min)</div></div><button type="button" class="btn btn-ink btn-sm" onclick="driverTakeAutoBatch()">Prendre ce lot optimal</button></div>` : '';

  const avail = st.availableOrders || [];
  document.getElementById('drvOrdersList').innerHTML = avail.length
    ? avail.map(o => `<div style="border:1px solid var(--border);border-radius:12px;padding:12px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;"><label style="display:flex;align-items:flex-start;gap:10px;cursor:pointer;margin:0;flex:1;"><input type="checkbox" style="width:18px;height:18px;margin-top:2px;" ${driverSelectedBatchIds.has(o.id) ? 'checked' : ''} onchange="driverToggleOrderPick('${o.id}',this.checked)" /><div><strong>${o.orderNumber}</strong> <span class="pill pill-accent" style="font-size:10.5px;">${esc(o.restaurantName)}</span> — ${esc(o.customerName)}<div style="font-size:12px;color:var(--muted);">${esc(o.address)} • ${euro(o.total)}</div></div></label><button class="btn btn-soft btn-sm" onclick="loadDriverOrderByTicket('${o.ticketQrToken}')">Ouvrir →</button></div>`).join('')
    : '<p style="text-align:center;color:var(--muted);padding:18px;">Aucune commande libre en attente.</p>';
  document.getElementById('drvBatchActionBar').style.display = driverSelectedBatchIds.size ? 'flex' : 'none';
  document.getElementById('drvSelectedCountLabel').textContent = `${driverSelectedBatchIds.size} commande(s) sélectionnée(s)`;
}
function driverToggleOrderPick(id, chk) { if (chk) driverSelectedBatchIds.add(id); else driverSelectedBatchIds.delete(id); renderDriverDashboard(); }
async function driverTakeAutoBatch() { driverFleetState = await api('/api/driver/take-batch', { method: 'POST', body: JSON.stringify({ autoClosest: true }) }); driverSelectedBatchIds.clear(); renderDriverDashboard(); showToast('Lot optimal ajouté à votre tournée !'); }
async function driverTakeSelectedBatch() { driverFleetState = await api('/api/driver/take-batch', { method: 'POST', body: JSON.stringify({ orderIds: [...driverSelectedBatchIds] }) }); driverSelectedBatchIds.clear(); renderDriverDashboard(); showToast('Commandes ajoutées.'); }
async function driverStartFullTour() { driverFleetState = await api('/api/driver/start-tour', { method: 'POST' }); renderDriverDashboard(); showToast('Tournée démarrée — clients notifiés !'); if (fleetGpsWatchId === null && navigator.geolocation) driverToggleFleetGps(); }
async function driverCompleteStopQuick(clientTok, num, isCash = false, total = 0, clientBill = 0, customerName = '') {
  if (isCash) {
    openDriverCashCompleteModal({ clientQrToken: clientTok, orderNumber: num, total, cashClientBill: clientBill, customerName });
    return;
  }
  if (!confirm(`Clôturer ${num} (déjà payée en ligne) ?`)) return;
  try {
    await api(`/api/driver/complete/${clientTok}`, { method: 'POST', body: JSON.stringify({}) });
    showToast(`${num} livrée.`);
    await loadDriverOrders();
  } catch (err) { showToast(err.message); }
}
function renderDriverTourMap() {
  const el = document.getElementById('driverTourMap');
  const st = driverFleetState;
  if (!el || el.offsetParent === null || !st?.route?.stops?.length) return;
  const r = st.restaurant || { lat: 49.1315, lng: 6.1710 };
  if (!driverTourMap) {
    driverTourMap = L.map('driverTourMap').setView([r.lat, r.lng], 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(driverTourMap);
    driverTourLayer = L.layerGroup().addTo(driverTourMap);
  }
  driverTourMap.invalidateSize();
  driverTourLayer.clearLayers();
  const pts = [[st.route.origin.lat, st.route.origin.lng]];
  L.marker([r.lat, r.lng], { icon: makePinIcon('Resto', '#111215') }).addTo(driverTourLayer);
  if (st.driver?.driverLat != null) L.marker([st.driver.driverLat, st.driver.driverLng], { icon: makePinIcon('Moi', '#15803d'), zIndexOffset: 900 }).addTo(driverTourLayer);
  st.route.stops.forEach(s => {
    if (Number.isFinite(s.lat) && Number.isFinite(s.lng)) {
      pts.push([s.lat, s.lng]);
      L.marker([s.lat, s.lng], { icon: makePinIcon(`#${s.stopIndex} ${s.orderNumber}`, s.stopIndex === 1 ? '#15803d' : '#2563eb') }).addTo(driverTourLayer);
    }
  });
  if (pts.length >= 2) { L.polyline(pts, { color: '#15803d', weight: 4, dashArray: '8,7' }).addTo(driverTourLayer); try { driverTourMap.fitBounds(pts, { padding: [32, 32], maxZoom: 15 }); } catch {} }
}
function driverToggleFleetGps() {
  if (fleetGpsWatchId !== null) { navigator.geolocation.clearWatch(fleetGpsWatchId); fleetGpsWatchId = null; api('/api/driver/presence', { method: 'POST', body: JSON.stringify({ online: false }) }).catch(() => {}); renderDriverDashboard(); return; }
  if (!navigator.geolocation) return showToast('GPS indisponible.');
  fleetGpsWatchId = navigator.geolocation.watchPosition(async pos => {
    try { driverFleetState = await api('/api/driver/presence', { method: 'POST', body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude, online: true }) }); renderDriverDashboard(); } catch {}
  }, err => showToast('GPS : ' + err.message), { enableHighAccuracy: true, maximumAge: 4000 });
}
function driverToggleFleetSimGps() {
  const btn = document.getElementById('drvFleetSimBtn');
  if (fleetSimTimer) { clearInterval(fleetSimTimer); fleetSimTimer = null; btn.textContent = 'Simuler GPS'; return; }
  btn.textContent = 'Arrêter simu';
  let lat = 49.1355, lng = 6.1745;
  const tick = async () => {
    const f = driverFleetState?.route?.stops?.[0];
    lat += ((f?.lat || 49.1315) - lat) * 0.2; lng += ((f?.lng || 6.1710) - lng) * 0.2;
    try { driverFleetState = await api('/api/driver/presence', { method: 'POST', body: JSON.stringify({ lat, lng, online: true }) }); renderDriverDashboard(); } catch {}
  };
  tick(); fleetSimTimer = setInterval(tick, 3000);
}
async function driverScanAndAddTicket(ticketToken, qrMeta = {}) {
  try {
    const res = await api(`/api/driver/scan-ticket/${encodeURIComponent(ticketToken)}`, {
      method: 'POST',
      body: JSON.stringify({
        driverName: user?.fullName,
        driverPhone: user?.phone,
        pm: qrMeta.pm || '',
        amt: qrMeta.amt || '',
        seal: qrMeta.seal || ''
      })
    });
    if (res.fleetState) { driverFleetState = res.fleetState; document.getElementById('drvListSection').style.display = 'block'; document.getElementById('drvActiveSection').style.display = 'none'; renderDriverDashboard(); }
    else await loadDriverOrders();
    const o = res.order;
    if (o && (o.paymentChannel === 'cash' || o.paymentStatus === 'CASH_ON_DELIVERY')) {
      const chMsg = o.cashChangeToPrepare > 0 ? ` — Prévoir ${euro(o.cashChangeToPrepare)} de monnaie` : ' — Compte exact';
      showToast(`QR ESPÈCES ${o.orderNumber} : ${euro(o.total)} à encaisser${chMsg} !`);
    } else {
      showToast(`QR PAYÉ EN LIGNE ${o?.orderNumber || ''} scanné (0,00 € à encaisser) • Itinéraire optimisé !`);
    }
  } catch (err) { showToast(err.message); }
}
async function driverToggleCamera(mode) {
  const targetId = mode === 'ticket' ? 'drvQrTicket' : 'drvQrClient';
  const mainBtn = document.getElementById('drvScanMainBtn');
  if (html5Qr) { await html5Qr.stop().catch(() => {}); html5Qr = null; document.getElementById(targetId).innerHTML = ''; if (mode === 'ticket' && mainBtn) mainBtn.textContent = 'Scanner un QR Code'; return; }
  try {
    if (mode === 'ticket' && mainBtn) mainBtn.textContent = 'Fermer la caméra';
    html5Qr = new Html5Qrcode(targetId);
    await html5Qr.start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 }, async decoded => {
      await html5Qr.stop().catch(() => {}); html5Qr = null; document.getElementById(targetId).innerHTML = '';
      if (mode === 'ticket' && mainBtn) mainBtn.textContent = 'Scanner un QR Code';
      try {
        const u = new URL(decoded);
        const pm = u.searchParams.get('pm') || '';
        const amt = u.searchParams.get('amt') || '';
        const pin = u.searchParams.get('pin') || '';
        const seal = u.searchParams.get('seal') || '';
        if (u.searchParams.get('ticket')) {
          await driverScanAndAddTicket(u.searchParams.get('ticket'), { pm, amt, seal });
        } else if (u.searchParams.get('complete')) {
          const cTok = u.searchParams.get('complete');
          if (pm.toUpperCase() === 'CASH') {
            const found = (driverFleetState?.carriedOrders || []).find(x => x.clientQrToken === cTok) || activeDriverOrder;
            openDriverCashCompleteModal({
              clientQrToken: cTok,
              orderNumber: found?.orderNumber || 'Commande Espèces',
              total: found?.total || (Number(amt) / 100) || 0,
              cashClientBill: found?.cashClientBill || 0,
              customerName: found?.customerName || '',
              prefillPin: pin,
              prefillSeal: seal
            });
          } else {
            await completeOrderByClientToken(cTok, { pm, pin, seal });
            await loadDriverOrders();
          }
        }
      } catch { showToast('QR lu : ' + decoded); }
    });
  } catch (err) { if (mode === 'ticket' && mainBtn) mainBtn.textContent = 'Scanner un QR Code'; showToast('Caméra indisponible : ' + err); }
}
async function loadDriverOrderByTicket(ticketToken) {
  const res = await api(`/api/driver/by-ticket/${ticketToken}`);
  activeDriverOrder = res.order;
  document.getElementById('drvListSection').style.display = 'none';
  document.getElementById('drvActiveSection').style.display = 'block';
  switchDriverMapMode('waze');
  renderDriverActiveOrder();
  connectOrderSSE(activeDriverOrder.id);
}
function driverBackToList() {
  if (simGpsTimer) { clearInterval(simGpsTimer); simGpsTimer = null; }
  if (gpsWatchId !== null) { navigator.geolocation.clearWatch(gpsWatchId); gpsWatchId = null; }
  activeDriverOrder = null;
  loadDriverOrders();
}
function switchDriverMapMode(mode) {
  driverMapMode = mode;
  document.getElementById('dMapTabWaze').classList.toggle('active', mode === 'waze');
  document.getElementById('dMapTabLive').classList.toggle('active', mode === 'osm');
  document.getElementById('driverWazeWrap').style.display = mode === 'waze' ? 'block' : 'none';
  document.getElementById('driverMap').style.display = mode === 'osm' ? 'block' : 'none';
  if (mode === 'waze') document.getElementById('driverWazeFrame').src = buildWazeEmbedUrl(activeDriverOrder?.clientLat || 49.1315, activeDriverOrder?.clientLng || 6.1710, 15);
  else {
    if (driverMap) { driverMap.remove(); driverMap = null; }
    driverMap = L.map('driverMap').setView([activeDriverOrder?.clientLat || 49.1315, activeDriverOrder?.clientLng || 6.1710], 14);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(driverMap);
    if (activeDriverOrder?.clientLat) L.marker([activeDriverOrder.clientLat, activeDriverOrder.clientLng], { icon: makePinIcon('Client', '#2563eb') }).addTo(driverMap);
    setTimeout(() => driverMap?.invalidateSize(), 100);
  }
}
function renderDriverActiveOrder() {
  const o = activeDriverOrder; if (!o) return;
  const isCash = o.paymentChannel === 'cash' || o.paymentStatus === 'CASH_ON_DELIVERY';
  document.getElementById('drvOrdTitle').textContent = `${o.orderNumber} — ${o.restaurantName}`;
  document.getElementById('drvOrdInfo').innerHTML = `
    <strong>${esc(o.customerName)}</strong> (${esc(o.customerPhone)})<br/>
    ${esc(o.address)}<br/>
    <strong style="color:${isCash ? '#92400e' : 'var(--brand-dark)'};">${euro(o.total)} ${isCash ? '— ESPÈCES À ENCAISSER' : '(DÉJÀ PAYÉ EN LIGNE — 0,00 €)'}</strong>
    ${isCash && o.cashClientBill > o.total ? `<br/><span style="color:#92400e;font-weight:700;">Billet client : ${euro(o.cashClientBill)} → Prévoir ${euro(o.cashChangeToPrepare)} de monnaie</span>` : ''}
    ${isCash && o.cashCertHash ? `<br/><span style="color:var(--brand-dark);font-weight:700;">✓ Encaissement certifié (${esc(o.cashCertHash)})</span>` : ''}`;
  document.getElementById('drvWazeBtn').href = o.clientLat ? `https://waze.com/ul?ll=${o.clientLat},${o.clientLng}&navigate=yes` : `https://waze.com/ul?q=${encodeURIComponent(o.address)}&navigate=yes`;
  document.getElementById('drvCallClientBtn').href = 'tel:' + String(o.customerPhone || '').replace(/\s+/g, '');
  document.getElementById('drvCallRestoBtn').href = 'tel:' + String(o.restaurantPhone || store?.phone || '').replace(/\s+/g, '');
  renderChatFeed('drvChatFeed', o.messages || [], 'driver');
}
async function driverStartWithGps() { if (activeDriverOrder) await driverScanAndAddTicket(activeDriverOrder.ticketQrToken); }
function driverToggleSimGps() { driverToggleFleetSimGps(); }
async function driverQuickMsg(txt) { document.getElementById('drvChatInput').value = txt; await sendDriverChat(); }
async function sendDriverChat() {
  const inp = document.getElementById('drvChatInput');
  const text = inp.value.trim(); if (!text || !activeDriverOrder) return;
  inp.value = '';
  const r = await api(`/api/orders/${activeDriverOrder.id}/messages`, { method: 'POST', body: JSON.stringify({ text }) });
  if (r.message) { activeDriverOrder.messages.push(r.message); renderChatFeed('drvChatFeed', activeDriverOrder.messages, 'driver'); }
}
async function driverCompleteOrder() {
  if (!activeDriverOrder) return;
  const isCash = activeDriverOrder.paymentChannel === 'cash' || activeDriverOrder.paymentStatus === 'CASH_ON_DELIVERY';
  if (isCash && !activeDriverOrder.cashCertHash) {
    openDriverCashCompleteModal(activeDriverOrder);
    return;
  }
  await completeOrderByClientToken(activeDriverOrder.clientQrToken);
}

function openDriverCashCompleteModal(ctx) {
  cashCompleteOrderCtx = {
    clientQrToken: ctx.clientQrToken,
    orderNumber: ctx.orderNumber || 'Commande Espèces',
    total: Number(ctx.total || 0),
    cashClientBill: Number(ctx.cashClientBill || 0),
    customerName: ctx.customerName || '',
    scannedSeal: ctx.prefillSeal || ''
  };
  document.getElementById('dccErr').textContent = '';
  document.getElementById('dccQrScanWrap').innerHTML = '';
  document.getElementById('dccOrderHeader').innerHTML = `
    <div style="font-size:12px;font-weight:700;text-transform:uppercase;">${esc(cashCompleteOrderCtx.orderNumber)} • ${esc(cashCompleteOrderCtx.customerName)}</div>
    <div style="font-size:21px;font-weight:900;margin-top:3px;">À encaisser : ${euro(cashCompleteOrderCtx.total)}</div>
    <div style="font-size:11.5px;margin-top:2px;">Montant verrouillé par le serveur • Déclaré instantanément dans la comptabilité à votre nom.</div>`;

  const initRec = cashCompleteOrderCtx.cashClientBill >= cashCompleteOrderCtx.total ? cashCompleteOrderCtx.cashClientBill : cashCompleteOrderCtx.total;
  document.getElementById('dccCashReceived').value = Number(initRec).toFixed(2);
  document.getElementById('dccClientPin').value = ctx.prefillPin || '';
  document.getElementById('dccSealInfo').textContent = cashCompleteOrderCtx.scannedSeal ? `✓ QR Espèces scellé détecté (${cashCompleteOrderCtx.scannedSeal})` : '';

  const bills = [cashCompleteOrderCtx.total, 10, 20, 50].filter((v, idx, arr) => v >= cashCompleteOrderCtx.total && arr.indexOf(v) === idx);
  document.getElementById('dccQuickBills').innerHTML = bills.map(b =>
    `<span class="chip" onclick="document.getElementById('dccCashReceived').value='${Number(b).toFixed(2)}'; recalcDriverCashModal();">${b === cashCompleteOrderCtx.total ? 'Exact ' + euro(b) : 'Billet ' + euro(b)}</span>`
  ).join('');
  recalcDriverCashModal();
  document.getElementById('driverCashCompleteModal').classList.add('open');
}

function recalcDriverCashModal() {
  if (!cashCompleteOrderCtx) return;
  const dueCents = Math.round(cashCompleteOrderCtx.total * 100);
  const recVal = Number(document.getElementById('dccCashReceived')?.value || 0);
  const recCents = Number.isFinite(recVal) ? Math.round(recVal * 100) : 0;
  const diffCents = recCents - dueCents;
  const box = document.getElementById('dccChangeBox');
  if (!box) return;
  if (diffCents < 0) {
    box.innerHTML = `<span style="color:var(--danger);font-weight:700;">Somme insuffisante : il manque ${euro(Math.abs(diffCents) / 100)}</span>`;
  } else {
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;"><span>Monnaie à rendre au client :</span><strong style="color:var(--blue);font-size:15px;">${euro(diffCents / 100)}</strong></div>
      <div style="display:flex;justify-content:space-between;margin-top:4px;"><span>Somme déclarée en compta à votre nom :</span><strong style="color:#92400e;">${euro(dueCents / 100)}</strong></div>`;
  }
}

async function driverScanClientQrInsideCashModal() {
  const wrap = document.getElementById('dccQrScanWrap');
  if (cashModalQrScanner) {
    await cashModalQrScanner.stop().catch(() => {});
    cashModalQrScanner = null;
    wrap.innerHTML = '';
    return;
  }
  try {
    cashModalQrScanner = new Html5Qrcode('dccQrScanWrap');
    await cashModalQrScanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: 190 }, async decoded => {
      await cashModalQrScanner.stop().catch(() => {});
      cashModalQrScanner = null;
      wrap.innerHTML = '';
      try {
        const u = new URL(decoded);
        const pin = u.searchParams.get('pin') || '';
        const seal = u.searchParams.get('seal') || '';
        if (pin) document.getElementById('dccClientPin').value = pin;
        if (seal && cashCompleteOrderCtx) {
          cashCompleteOrderCtx.scannedSeal = seal;
          document.getElementById('dccSealInfo').textContent = `✓ QR Espèces scellé validé (${seal})`;
        }
        showToast('QR Espèces client scanné !');
      } catch { showToast('QR non reconnu.'); }
    });
  } catch (err) { showToast('Caméra indisponible : ' + err); }
}

async function submitDriverCashCompletion() {
  if (!cashCompleteOrderCtx) return;
  const errEl = document.getElementById('dccErr');
  errEl.textContent = '';
  try {
    const res = await api(`/api/driver/complete/${encodeURIComponent(cashCompleteOrderCtx.clientQrToken)}`, {
      method: 'POST',
      body: JSON.stringify({
        cashReceived: Number(document.getElementById('dccCashReceived').value),
        cashPin: document.getElementById('dccClientPin').value.trim(),
        seal: cashCompleteOrderCtx.scannedSeal || ''
      })
    });
    if (cashModalQrScanner) { await cashModalQrScanner.stop().catch(() => {}); cashModalQrScanner = null; }
    closeModal('driverCashCompleteModal');
    if (res.fleetState) driverFleetState = res.fleetState;
    if (activeDriverOrder && res.order && activeDriverOrder.id === res.order.id) {
      activeDriverOrder = res.order;
      renderDriverActiveOrder();
    } else {
      await loadDriverOrders();
    }
    showToast(`✓ Encaissement espèces certifié (${euro(res.order?.cashCollected || 0)}) • ${res.order?.cashCertHash || ''}`);
  } catch (err) { errEl.textContent = err.message; }
}

async function completeOrderByClientToken(clientTok, opts = {}) {
  try {
    const res = await api(`/api/driver/complete/${encodeURIComponent(clientTok)}`, {
      method: 'POST',
      body: JSON.stringify({
        cashReceived: opts.cashReceived,
        cashPin: opts.pin || '',
        seal: opts.seal || ''
      })
    });
    activeDriverOrder = res.order;
    if (res.fleetState) driverFleetState = res.fleetState;
    renderDriverActiveOrder();
    showToast(res.order?.cashCertHash ? `Espèces certifiées (${euro(res.order.cashCollected)}) !` : 'Commande livrée et clôturée.');
  } catch (err) {
    if (err.data?.requireCashCert && activeDriverOrder) {
      openDriverCashCompleteModal(activeDriverOrder);
    } else showToast(err.message);
  }
}

// ==================== TEMPS RÉEL (SSE) ====================
function connectPublicSSE() {
  if (publicSSE) publicSSE.close();
  publicSSE = new EventSource('/api/events?channels=public');
  publicSSE.addEventListener('restaurants_updated', e => {
    restaurants = JSON.parse(e.data).restaurants || restaurants;
    renderNavbar();
    if (document.getElementById('viewClientHub').style.display === 'block') renderClientHub();
    if (document.getElementById('viewClientMenu').style.display === 'block') openRestaurantMenu(selectedRestaurantId);
  });
  publicSSE.addEventListener('menu_updated', e => { menu = JSON.parse(e.data).menu || menu; if (document.getElementById('viewClientMenu').style.display === 'block') renderMenu(); });
  publicSSE.addEventListener('polls_updated', e => { polls = JSON.parse(e.data).polls || polls; renderPolls(); });
}
function connectRoleSSE(ch) {
  if (roleSSE) roleSSE.close();
  roleSSE = new EventSource(`/api/events?channels=${ch}&token=${encodeURIComponent(token)}`);
  if (ch === 'admin') {
    roleSSE.addEventListener('order_new', e => {
      const { order, stats, notification, unreadNotifications: uc, users: u, cashReconciliation: cr } = JSON.parse(e.data);
      if (adminScopeRestId === 'all' || order.restaurantId === adminScopeRestId) adminOrders = [order, ...adminOrders.filter(o => o.id !== order.id)];
      if (stats) renderAdminStats(stats);
      if (cr) { adminCashRec = cr; renderAdminCashReconciliation(); }
      if (u) { adminUsers = u; renderAdminUsers(); }
      if (notification) { adminNotifications = [notification, ...adminNotifications]; unreadNotifications = uc ?? (unreadNotifications + 1); renderAdminNotifications(); }
      renderAdminOrders();
      triggerNewOrderAlert(order);
    });
    roleSSE.addEventListener('order_updated', e => {
      const { order, stats, cashReconciliation: cr } = JSON.parse(e.data);
      adminOrders = adminOrders.map(o => o.id === order.id ? order : o);
      if (stats) renderAdminStats(stats);
      if (cr) { adminCashRec = cr; renderAdminCashReconciliation(); }
      renderAdminOrders();
    });
    roleSSE.addEventListener('cash_certified', e => {
      const { cashReconciliation: cr, notification, unreadNotifications: uc, security: sec } = JSON.parse(e.data);
      if (cr) { adminCashRec = cr; renderAdminCashReconciliation(); }
      if (sec) renderAdminSecurity(sec);
      if (notification) {
        adminNotifications = [notification, ...adminNotifications];
        unreadNotifications = uc ?? (unreadNotifications + 1);
        renderAdminNotifications();
        showToast(notification.title);
      }
    });
    roleSSE.addEventListener('fleet_updated', e => { adminFleet = JSON.parse(e.data).fleet; renderAdminFleet(); });
    roleSSE.addEventListener('restaurants_updated', e => { adminRestaurants = JSON.parse(e.data).restaurants || adminRestaurants; populateRestaurantDropdowns(); renderAdminRestaurants(); renderAdminStoreBar(); });
    roleSSE.addEventListener('orders_late_batch', () => playLateSiren());
  } else if (ch === 'driver') {
    roleSSE.addEventListener('order_new', () => { playChime(); if (!activeDriverOrder) loadDriverOrders(); });
    roleSSE.addEventListener('driver_assigned', e => { const d = JSON.parse(e.data); if (user && d.driverId === user.id) { playChime(); showToast(`${d.orderCount} commande(s) attribuée(s) !`); } if (!activeDriverOrder) loadDriverOrders(); });
    roleSSE.addEventListener('fleet_updated', () => { if (!activeDriverOrder) loadDriverOrders(); });
  }
}
function connectOrderSSE(orderId) {
  if (orderSSE) orderSSE.close();
  orderSSE = new EventSource(`/api/events?channels=order:${orderId}&token=${encodeURIComponent(token)}`);
  orderSSE.addEventListener('driver_on_the_way', e => { const o = JSON.parse(e.data).order; if (trackedOrder?.id === o.id) { trackedOrder = o; renderTrackedOrder(); playChime(); showToast('Votre livreur est en route !'); } });
  orderSSE.addEventListener('driver_location', e => { const d = JSON.parse(e.data); if (trackedOrder?.id === d.orderId) updateClientMapDriver(d.location); });
  orderSSE.addEventListener('chat_message', e => {
    const { orderId: oid, message } = JSON.parse(e.data);
    if (trackedOrder?.id === oid && !trackedOrder.messages.some(m => m.id === message.id)) { trackedOrder.messages.push(message); renderChatFeed('trChatFeed', trackedOrder.messages, 'client'); }
    if (activeDriverOrder?.id === oid && !activeDriverOrder.messages.some(m => m.id === message.id)) { activeDriverOrder.messages.push(message); renderChatFeed('drvChatFeed', activeDriverOrder.messages, 'driver'); }
  });
  orderSSE.addEventListener('order_updated', e => {
    const o = JSON.parse(e.data).order;
    if (trackedOrder?.id === o.id) { trackedOrder = o; renderTrackedOrder(); }
    if (activeDriverOrder?.id === o.id) { activeDriverOrder = o; renderDriverActiveOrder(); }
  });
}

bootstrap();
