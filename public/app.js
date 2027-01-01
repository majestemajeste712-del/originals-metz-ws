/* === WS ORIGINAL'S — APPLICATION UNIFIÉE (Client • Gestion • Livreur) === */
const QUICK_ING = ['Sans tomate', 'Sans oignon', 'Sans salade', 'Sans cornichon', 'Sans fromage', 'Bien cuit', 'Sauce à part'];
const QUICK_SAUCES = ['Algérienne', 'Samouraï', 'Biggy', 'Blanche', 'Ketchup', 'Mayo', 'Barbecue', 'Curry', 'Harissa'];

// Icônes SVG minimalistes (aspect naturel, sans surcharge d'emojis)
const SVG = {
  user: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  bag: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
  phone: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  edit: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
  shield: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  logout: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
  download: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  printer: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
  sliders: '<svg class="ico ico-sm" viewBox="0 0 24 24"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/></svg>',
  truck: '<svg class="ico ico-sm" viewBox="0 0 24 24"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>',
  trash: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>'
};

// Stockage sécurisé (compatible WebView Snapchat / Instagram / Navigation privée)
const memStore = {};
const safeStorage = {
  get(k) { try { return localStorage.getItem(k); } catch { return memStore[k] ?? null; } },
  set(k, v) { memStore[k] = String(v); try { localStorage.setItem(k, String(v)); } catch {} },
  remove(k) { delete memStore[k]; try { localStorage.removeItem(k); } catch {} }
};

// Préférences d'accessibilité utilisateur
let a11y = { theme: 'light', textSize: 'normal', readableFont: false, reduceMotion: false, soundsEnabled: true };
try {
  const saved = JSON.parse(safeStorage.get('ws_a11y_v1') || 'null');
  if (saved) a11y = { ...a11y, ...saved };
} catch {}

const WS_APP_MODE = document.body?.dataset?.wsApp || 'client'; // 'client' | 'manager' | 'driver'
const WS_TOKEN_KEY = 'ws_auth_token_' + WS_APP_MODE;
let token = safeStorage.get(WS_TOKEN_KEY) || '';
let user = null;
let store = null;
let menu = [];
let polls = [];
let reviews = [];
let myOrders = [];
let loyalty = null;
let v2Catalog = { menuUpgradePrice: 3.5, menuSides: [], menuDrinks: [], paidExtras: [], loyaltyPointsPerEuro: 10, loyaltyRewards: [] };
let fulfillmentType = 'delivery'; // 'delivery' | 'pickup'
let selectedLoyaltyRewardId = '';
let currentQuote = null;
let cart = [];
try { cart = JSON.parse(safeStorage.get('ws_cart_v2_2') || '[]'); } catch { cart = []; }
let activeCat = 'Tout';
let activeWorkspace = 'auto'; // 'auto' | 'client' | 'admin' | 'driver'

// Admin state
let adminStore = null;
let adminOrders = [];
let adminUsers = [];
let adminPolls = [];
let adminPromos = [];
let adminAnalytics = null;
let adminNotifications = [];
let unreadNotifications = 0;
let editingProductId = null;
let permTargetUserId = null;
let audioCtx = null;
let lateMutedUntil = 0;
let unackedOrderIds = new Set();
let continuousRingTimer = null;
let titleFlashTimer = null;
const DEFAULT_DOC_TITLE = 'Original’s — Commande directe WS';

// Order tracking state (Client)
let trackedOrder = null;
let clientMap = null;
let clientMapMode = 'waze';
let cRestoMarker = null;
let cHomeMarker = null;
let cDriverMarker = null;
let cRouteLine = null;
let orderSSE = null;

// Driver state
let driverOrders = [];
let activeDriverOrder = null;
let driverMap = null;
let driverMapMode = 'waze';
let dHomeMarker = null;
let dDriverMarker = null;
let dRouteLine = null;
let gpsWatchId = null;
let simGpsTimer = null;
let html5Qr = null;

// Modals state
let pmItem = null;
let pmQty = 1;
let pmIsMenu = false;
let pmExtras = new Set();
let pmIngs = new Set();
let pmSauces = new Set();
let itemRatingVal = 5;
let storeRatingVal = 5;
let geoCoords = { lat: null, lng: null };
let schedMode = 'now';
let payMethod = 'apple_pay';
let pendingAfterAuth = null;
let publicSSE = null;
let roleSSE = null;
let deferredInstallPrompt = null;

// --- UTILS & PERMISSIONS ---
function euro(v) { return Number(v || 0).toFixed(2).replace('.', ',') + ' €'; }
function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function hasAdminAccess(u) {
  if (!u) return false;
  const p = u.permissions || {};
  return u.role === 'admin' || p.canManageOrders || p.canManageMenu || p.canManageStore || p.canManageUsers;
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
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 4200);
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function makePinIcon(label, bg) {
  return L.divIcon({
    className: '',
    html: `<div style="min-width:34px;height:34px;padding:0 8px;border-radius:999px;background:${bg};color:#fff;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;white-space:nowrap;">${label}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17]
  });
}

async function api(url, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(url, { ...opts, headers });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Erreur serveur');
  return d;
}

// --- ACCESSIBILITÉ & MENU LATÉRAL ---
function applyA11y() {
  document.body.classList.remove('theme-dark', 'theme-contrast', 'readable-font', 'reduce-motion');
  document.documentElement.classList.remove('text-lg', 'text-xl');
  if (a11y.theme === 'dark') document.body.classList.add('theme-dark');
  if (a11y.theme === 'contrast') document.body.classList.add('theme-contrast');
  if (a11y.textSize === 'lg') document.documentElement.classList.add('text-lg');
  if (a11y.textSize === 'xl') document.documentElement.classList.add('text-xl');
  if (a11y.readableFont) document.body.classList.add('readable-font');
  if (a11y.reduceMotion) document.body.classList.add('reduce-motion');

  const syncBtn = (id, active) => { const el = document.getElementById(id); if (el) el.classList.toggle('active', active); };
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

function setA11y(key, val) {
  a11y[key] = val;
  safeStorage.set('ws_a11y_v1', JSON.stringify(a11y));
  applyA11y();
}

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

  if (sn) sn.textContent = isAdmin ? 'Original’s Manager' : (isDriver ? 'Original’s Livreur' : (store?.restaurantName || 'Original’s'));
  if (callLink) {
    if (store?.phone) callLink.href = 'tel:' + String(store.phone).replace(/\s+/g, '');
    callLink.style.display = isAdmin ? 'none' : 'flex';
  }
  if (revBtn) revBtn.style.display = (isAdmin || isDriver) ? 'none' : 'flex';

  if (!user) {
    if (us) us.textContent = 'Non connecté';
    box.innerHTML = `
      <button class="drawer-link" onclick="closeSideDrawer(); openAuthModal('login')">
        <span class="drawer-link-left">${SVG.user} Se connecter</span>
      </button>
      <button class="drawer-link" onclick="closeSideDrawer(); openAuthModal('register')">
        <span class="drawer-link-left">${SVG.edit} Créer un compte client</span>
      </button>`;
    return;
  }

  const roleTxt = isAdmin ? 'Administrateur' : (isDriver ? 'Livreur' : 'Client');
  if (us) us.textContent = `${user.fullName} • ${roleTxt}`;

  if (isAdmin) {
    box.innerHTML = `
      <button class="drawer-link" onclick="closeSideDrawer(); openAuthModal()">
        <span class="drawer-link-left">${SVG.user} Mon profil gérant</span>
      </button>
      <button class="drawer-link" onclick="closeSideDrawer(); switchAdminTab('orders')">
        <span class="drawer-link-left">${SVG.sliders} Original’s Manager</span>
      </button>
      <button class="drawer-link" style="color:var(--danger);" onclick="closeSideDrawer(); doLogout()">
        <span class="drawer-link-left">${SVG.logout} Déconnexion</span>
      </button>`;
    return;
  }

  if (isDriver) {
    box.innerHTML = `
      <button class="drawer-link" onclick="closeSideDrawer(); openAuthModal()">
        <span class="drawer-link-left">${SVG.user} Mon profil livreur</span>
      </button>
      <button class="drawer-link" onclick="closeSideDrawer(); driverBackToList()">
        <span class="drawer-link-left">${SVG.truck} Ma tournée &amp; Scanner QR</span>
      </button>
      <button class="drawer-link" style="color:var(--danger);" onclick="closeSideDrawer(); doLogout()">
        <span class="drawer-link-left">${SVG.logout} Déconnexion</span>
      </button>`;
    return;
  }

  box.innerHTML = `
    <button class="drawer-link" onclick="closeSideDrawer(); openAuthModal()">
      <span class="drawer-link-left">${SVG.user} Gérer mon compte &amp; adresse</span>
    </button>
    <button class="drawer-link" onclick="closeSideDrawer(); openMyOrders()">
      <span class="drawer-link-left">${SVG.bag} Mes commandes (${myOrders.length})</span>
    </button>
    <button class="drawer-link" style="color:var(--danger);" onclick="closeSideDrawer(); doLogout()">
      <span class="drawer-link-left">${SVG.logout} Déconnexion</span>
    </button>`;
}

function switchWorkspace(mode) {
  if (hasAdminAccess(user)) { activeWorkspace = 'admin'; renderNavbar(); routeByRoleAndUrl(); return; }
  if (hasDriverAccess(user)) { activeWorkspace = 'driver'; renderNavbar(); routeByRoleAndUrl(); return; }
  activeWorkspace = 'client';
  renderNavbar();
  routeByRoleAndUrl();
}

// --- MOTEUR SONORE PRO (3 sonneries, compresseur audio, répétition) ---
let lastLateSirenAt = 0;
let wakeLock = null;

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
  if (btn) {
    btn.textContent = audioOk ? 'Son actif (Tester)' : 'Activer le son';
  }
  updateBrowserNotifState();
}

function updateBrowserNotifState() {
  const el = document.getElementById('admBrowserNotifState');
  if (!el) return;
  if (!('Notification' in window)) {
    el.textContent = 'Notifications navigateur non supportées ici — utilisez ntfy.sh ci-dessous.';
    return;
  }
  if (Notification.permission === 'granted') {
    el.innerHTML = '<strong style="color:var(--brand-dark);">Notifications système activées</strong> — alertes automatiques sur chaque nouvelle commande.';
  } else if (Notification.permission === 'denied') {
    el.textContent = 'Notifications bloquées par le navigateur (autorisez-les dans les réglages du site).';
  } else {
    el.textContent = 'Notifications système non activées — cliquez sur « Activer notifs PC / Samsung ».';
  }
}

async function requestAdminBrowserNotif(showFeedback = false) {
  if (!('Notification' in window)) {
    if (showFeedback) showToast('Utilisez ntfy.sh ci-dessous pour les notifications sur cet appareil.');
    return false;
  }
  if (Notification.permission === 'granted') {
    updateAudioBanner();
    if (showFeedback) {
      await sendBrowserNotification('Original’s — Notifications actives', 'Vous recevrez une alerte sur chaque nouvelle commande.');
      showToast('Notifications système actives.');
    }
    return true;
  }
  try {
    const perm = await Notification.requestPermission();
    updateAudioBanner();
    if (perm === 'granted') {
      await sendBrowserNotification('Original’s — Notifications activées', 'Chaque nouvelle commande apparaîtra instantanément.');
      if (showFeedback) showToast('Notifications système activées.');
      return true;
    } else if (showFeedback) {
      showToast('Permission refusée dans le navigateur.');
    }
  } catch {}
  return false;
}

async function sendBrowserNotification(title, body, tag = 'ws-order') {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opts = {
    body, icon: '/images/icon-192.png', badge: '/images/icon-192.png',
    vibrate: [300, 100, 300, 100, 500], requireInteraction: true, renotify: true, tag, data: { url: '/' }
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) { await reg.showNotification(title, opts); return; }
    }
    const n = new Notification(title, opts);
    n.onclick = () => { window.focus(); n.close(); };
  } catch {}
}

async function enableAdminAlertsAndAudio(playTest = false) {
  const ok = await ensureAudio();
  if ('Notification' in window && Notification.permission === 'default') await requestAdminBrowserNotif(false);
  if (ok && playTest) {
    await playOrderRingtone();
    showToast('Sonnerie cuisine et notifications activées.');
  }
  if ('wakeLock' in navigator && !wakeLock) {
    navigator.wakeLock.request('screen').then(wl => { wakeLock = wl; }).catch(() => {});
  }
  updateAudioBanner();
}

['pointerdown', 'keydown'].forEach(ev => {
  window.addEventListener(ev, () => {
    if (!audioCtx || audioCtx.state !== 'running') ensureAudio();
  }, { passive: true });
});

function createMasterBus(vol = 1.0) {
  // Bus studio chaleureux avec léger filtre doux + écho acoustique subtil (zéro son robotique)
  const master = audioCtx.createGain();
  master.gain.value = Math.max(0.25, Math.min(1.0, Number(vol) || 1.0));

  const limiter = audioCtx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 16;
  limiter.ratio.value = 4;
  limiter.attack.value = 0.005;
  limiter.release.value = 0.18;

  const dry = audioCtx.createGain();
  dry.gain.value = 0.92;

  // Petit écho cristallin type tablette Uber Eats / iOS
  const delay = audioCtx.createDelay(0.5);
  delay.delayTime.value = 0.145;
  const delayFilter = audioCtx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 2800;
  const delayGain = audioCtx.createGain();
  delayGain.gain.value = 0.24;
  const feedback = audioCtx.createGain();
  feedback.gain.value = 0.22;

  const input = audioCtx.createGain();
  input.connect(dry);
  dry.connect(limiter);

  input.connect(delay);
  delay.connect(delayFilter);
  delayFilter.connect(delayGain);
  delayGain.connect(limiter);
  delayFilter.connect(feedback);
  feedback.connect(delay);

  limiter.connect(master);
  master.connect(audioCtx.destination);
  return input;
}

// Synthèse acoustique marimba / cloche cristalline (attaque douce + harmoniques naturels)
function playMarimbaNote(bus, freq, startTime, duration = 0.55, peak = 0.42) {
  // Fondamentale ronde (sine)
  const osc1 = audioCtx.createOscillator();
  const g1 = audioCtx.createGain();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, startTime);
  g1.gain.setValueAtTime(0.0001, startTime);
  g1.gain.linearRampToValueAtTime(peak, startTime + 0.008);
  g1.gain.exponentialRampToValueAtTime(peak * 0.45, startTime + duration * 0.32);
  g1.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  osc1.connect(g1); g1.connect(bus);
  osc1.start(startTime); osc1.stop(startTime + duration + 0.04);

  // 2e harmonique doux (chaleur cristalline)
  const osc2 = audioCtx.createOscillator();
  const g2 = audioCtx.createGain();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, startTime);
  g2.gain.setValueAtTime(0.0001, startTime);
  g2.gain.linearRampToValueAtTime(peak * 0.22, startTime + 0.006);
  g2.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.48);
  osc2.connect(g2); g2.connect(bus);
  osc2.start(startTime); osc2.stop(startTime + duration * 0.52);

  // Petit "clic" boisé / tintement d'attaque très bref (comme un vrai vibraphone / tablette Uber Eats)
  const osc3 = audioCtx.createOscillator();
  const g3 = audioCtx.createGain();
  osc3.type = 'sine';
  osc3.frequency.setValueAtTime(freq * 3, startTime);
  g3.gain.setValueAtTime(0.0001, startTime);
  g3.gain.linearRampToValueAtTime(peak * 0.09, startTime + 0.004);
  g3.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.075);
  osc3.connect(g3); g3.connect(bus);
  osc3.start(startTime); osc3.stop(startTime + 0.09);
}

async function playOrderRingtone(styleOverride = null, volOverride = null) {
  if (!a11y.soundsEnabled && !hasAdminAccess(user)) return;
  try {
    const ok = await ensureAudio();
    if (!ok) return;
    const nCfg = adminStore?.notifications || {};
    const style = styleOverride || nCfg.ringtone || 'uber_pro';
    const volume = volOverride != null ? volOverride : (nCfg.soundVolume ?? 1.0);
    const bus = createMasterBus(volume);
    const now = audioCtx.currentTime + 0.02;

    if (style === 'bell_service') {
      // Cloche comptoir douce et cristalline (accord Mi majeur lumineux, 2 coups)
      for (let hit = 0; hit < 2; hit++) {
        const t = now + hit * 0.56;
        playMarimbaNote(bus, 1046.50, t, 0.72, 0.44);       // C6
        playMarimbaNote(bus, 1318.51, t + 0.01, 0.65, 0.24); // E6
        playMarimbaNote(bus, 1567.98, t + 0.02, 0.55, 0.18); // G6
      }
    } else if (style === 'rush_alert') {
      // Mélodie dynamique haute clarté (perce en cuisine tout en restant agréable)
      const seq = [
        { f: 659.25, t: 0.00, d: 0.34, p: 0.44 }, // E5
        { f: 830.61, t: 0.11, d: 0.34, p: 0.46 }, // G#5
        { f: 987.77, t: 0.22, d: 0.36, p: 0.48 }, // B5
        { f: 1318.51, t: 0.34, d: 0.60, p: 0.52 } // E6
      ];
      for (let rep = 0; rep < 2; rep++) {
        const base = now + rep * 0.72;
        seq.forEach(n => playMarimbaNote(bus, n.f, base + n.t, n.d, n.p));
      }
    } else {
      // 'uber_pro' : Mélodie agréable & emblématique style tablette Uber Eats (marimba/cloche douce et joyeuse)
      // Phrase 1 : montée lumineuse C5 -> E5 -> G5 -> C6 + accord final doux
      playMarimbaNote(bus, 523.25, now + 0.00, 0.42, 0.40);  // C5
      playMarimbaNote(bus, 659.25, now + 0.115, 0.44, 0.42); // E5
      playMarimbaNote(bus, 783.99, now + 0.23, 0.48, 0.45);  // G5
      playMarimbaNote(bus, 1046.50, now + 0.36, 0.78, 0.50); // C6 (brillante)
      playMarimbaNote(bus, 659.25, now + 0.36, 0.68, 0.18);  // Harmonie E5 douce

      // Phrase 2 : réponse pétillante G5 -> C6 (très reconnaissable et jamais agressif)
      playMarimbaNote(bus, 783.99, now + 0.84, 0.42, 0.40);  // G5
      playMarimbaNote(bus, 1046.50, now + 0.97, 0.88, 0.52); // C6
      playMarimbaNote(bus, 1318.51, now + 0.98, 0.75, 0.20); // Shimmer E6 doux
    }
    if (navigator.vibrate) navigator.vibrate([180, 80, 220]);
  } catch {}
}

// Chime doux pour le côté Client / Livreur (messages & suivi)
async function playChime() {
  if (!a11y.soundsEnabled) return;
  try {
    const ok = await ensureAudio();
    if (!ok) return;
    const bus = createMasterBus(0.75);
    const now = audioCtx.currentTime + 0.02;
    playMarimbaNote(bus, 659.25, now, 0.40, 0.38);        // E5
    playMarimbaNote(bus, 987.77, now + 0.12, 0.62, 0.44); // B5
  } catch {}
}

function previewSelectedRingtone() {
  const style = document.getElementById('asRingtone')?.value || 'uber_pro';
  const vol = Number(document.getElementById('asVolume')?.value || 1);
  playOrderRingtone(style, vol);
}

function triggerNewOrderAlert(order) {
  unackedOrderIds.add(order.id);
  const bar = document.getElementById('newOrderAlert');
  const txt = document.getElementById('newOrderAlertText');
  if (bar && txt) {
    const count = unackedOrderIds.size;
    txt.textContent = count > 1
      ? `${count} nouvelles commandes en attente (dernière : ${order.orderNumber} — ${order.customerName}, ${euro(order.total)})`
      : `Nouvelle commande ${order.orderNumber} — ${order.customerName} (${euro(order.total)})`;
    bar.classList.add('show');
  }
  playOrderRingtone();

  const itemsPreview = (order.items || []).map(i => `${i.qty}x ${i.name}`).join(', ');
  sendBrowserNotification(
    `Nouvelle commande ${order.orderNumber} (${euro(order.total)})`,
    `${order.customerName} • ${itemsPreview}`,
    `ws-order-${order.id}`
  );

  if (!titleFlashTimer) {
    let flip = false;
    titleFlashTimer = setInterval(() => {
      flip = !flip;
      document.title = flip ? `(${unackedOrderIds.size}) Nouvelle commande — Original’s` : DEFAULT_DOC_TITLE;
    }, 1100);
  }

  const repeat = adminStore?.notifications?.repeatUntilAck !== false;
  if (repeat && !continuousRingTimer) {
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

async function playLateSiren() {
  const now = Date.now();
  if (now < lateMutedUntil || now - lastLateSirenAt < 14000) return;
  lastLateSirenAt = now;
  try {
    const ok = await ensureAudio();
    if (!ok) return;
    const bus = createMasterBus(adminStore?.notifications?.soundVolume ?? 1.0);
    const t0 = audioCtx.currentTime + 0.02;
    // Double rappel clair mais propre (sans grésillement agressif)
    playMarimbaNote(bus, 880, t0, 0.28, 0.48);
    playMarimbaNote(bus, 698.46, t0 + 0.22, 0.32, 0.45);
    playMarimbaNote(bus, 880, t0 + 0.52, 0.28, 0.48);
    playMarimbaNote(bus, 698.46, t0 + 0.74, 0.36, 0.45);
    if (navigator.vibrate) navigator.vibrate([300, 100, 300]);
  } catch {}
}

function muteLateAlarm() { lateMutedUntil = Date.now() + 120000; document.getElementById('lateAlert').classList.remove('show'); }

// --- PWA INSTALL ---
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (!safeStorage.get('ws_pwa_dismissed')) {
    document.getElementById('pwaBar').classList.add('show');
    document.getElementById('pwaInstallBtn').style.display = 'inline-flex';
  }
});
(function checkMobileBrowserHints() {
  const ua = navigator.userAgent || '';
  const isInApp = /Snapchat|Instagram|FBAN|FBAV|TikTok/i.test(ua);
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone;
  if (isInApp) {
    document.getElementById('pwaText').innerHTML = 'Pour le GPS et l’installation sur l’écran d’accueil, ouvrez ce lien dans <strong>Safari ou Chrome</strong>.';
    document.getElementById('pwaBar').classList.add('show');
  } else if (isIos && !standalone && !safeStorage.get('ws_pwa_dismissed')) {
    document.getElementById('pwaText').innerHTML = 'Sur iPhone : touchez <strong>Partager</strong> puis <strong>Sur l’écran d’accueil</strong> pour installer Original’s.';
    document.getElementById('pwaBar').classList.add('show');
  }
})();
async function installPWA() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  document.getElementById('pwaBar').classList.remove('show');
  closeModal('installAppModal');
}
function dismissPWA() {
  safeStorage.set('ws_pwa_dismissed', '1');
  document.getElementById('pwaBar').classList.remove('show');
}
function openInstallModal() {
  if (deferredInstallPrompt) { installPWA(); return; }
  const btn = document.getElementById('modalNativeInstallBtn');
  if (btn) btn.style.display = deferredInstallPrompt ? 'inline-flex' : 'none';
  document.getElementById('installAppModal').classList.add('open');
}

// --- BOOTSTRAP & ROUTAGE ---
async function bootstrap() {
  applyA11y();
  const data = await api('/api/bootstrap');
  store = data.store;
  menu = data.menu;
  polls = data.polls;
  reviews = data.reviews || [];
  user = data.user;
  // Isolation stricte des 3 applications : un compte admin/livreur ne peut jamais rester connecté sur WS Commande (/)
  if (user) {
    const isAdm = hasAdminAccess(user);
    const isDrv = !isAdm && hasDriverAccess(user);
    const mismatch = (WS_APP_MODE === 'client' && (isAdm || isDrv))
      || (WS_APP_MODE === 'manager' && !isAdm)
      || (WS_APP_MODE === 'driver' && !isDrv);
    if (mismatch) {
      user = null;
      token = '';
      safeStorage.remove(WS_TOKEN_KEY);
    }
  }
  myOrders = data.myOrders || [];
  loyalty = data.loyalty || null;
  if (data.v2Catalog) v2Catalog = data.v2Catalog;
  updateLoyaltyBadges();
  renderNavbar();
  connectPublicSSE();
  await routeByRoleAndUrl();
}

function updateLoyaltyBadges() {
  const pts = loyalty?.points ?? user?.loyaltyPoints ?? 0;
  const b = document.getElementById('bnavPtsBadge');
  if (b) {
    b.textContent = pts;
    b.style.display = (user && pts > 0) ? 'inline-block' : 'none';
  }
}

function getEffectiveWorkspace() {
  if (WS_APP_MODE === 'manager') return 'admin';
  if (WS_APP_MODE === 'driver') return 'driver';
  return 'client';
}

function renderNavbar() {
  const titleEl = document.getElementById('navStoreName');
  const tagEl = document.getElementById('navRoleTag');
  const sub = document.getElementById('navSubtitle');
  const nav = document.getElementById('navActions');
  const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone;
  const restoTel = 'tel:' + String(store?.phone || '0699658594').replace(/\s+/g, '');

  if (hasAdminAccess(user)) {
    if (titleEl) titleEl.textContent = 'Original’s Manager';
    if (tagEl) tagEl.textContent = 'PRO';
    sub.textContent = 'Gestion restaurant • ADMINSHOP';
    nav.innerHTML = `
      <button class="btn btn-danger-soft btn-sm" onclick="doLogout()">${SVG.logout} Déconnexion</button>
    `;
  } else if (hasDriverAccess(user)) {
    if (titleEl) titleEl.textContent = 'Original’s Livreur';
    if (tagEl) tagEl.textContent = 'GPS';
    sub.textContent = 'Scan QR • Tournée optimisée';
    nav.innerHTML = `
      <a href="${restoTel}" class="btn btn-soft btn-sm">${SVG.phone} Restaurant</a>
      <button class="btn btn-danger-soft btn-sm" onclick="doLogout()">${SVG.logout} Déconnexion</button>
    `;
  } else {
    if (titleEl) titleEl.textContent = store?.restaurantName || 'Original’s';
    if (tagEl) tagEl.textContent = 'V2';
    const feeTxt = store?.deliveryPricingMode === 'per_km'
      ? (Number(store.deliveryPricePerKm || 0) === 0 && Number(store.deliveryBaseFee || 0) === 0
          ? 'Livraison offerte'
          : `Livraison ${euro(store.deliveryPricePerKm || 0)}/km`)
      : (Number(store?.deliveryFee ?? 0) === 0 ? 'Livraison offerte' : `Livraison ${euro(store.deliveryFee)}`);
    sub.textContent = `${feeTxt} • Aucun minimum`;
    nav.innerHTML = `
      ${!standalone ? `<button class="btn btn-soft btn-sm" onclick="openInstallModal()">${SVG.download} App</button>` : ''}
      ${user ? `<button class="btn btn-soft btn-sm" onclick="openMyOrders()">${SVG.bag} Commandes (${myOrders.length})</button>` : ''}
      <button class="btn btn-ink btn-sm" onclick="openAuthModal()">${SVG.user} ${user ? esc(user.fullName) : 'Connexion'}</button>
    `;
  }
}

function hideAllViews() {
  ['viewClient', 'viewLoyalty', 'viewMyOrders', 'viewOrderTrack', 'viewAdmin', 'viewDriver'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
  document.getElementById('cartFloat').classList.remove('show');
  const bn = document.getElementById('bottomNav');
  if (bn) bn.style.display = 'none';
}

function showBottomNav(activeKey = 'menu') {
  const bn = document.getElementById('bottomNav');
  if (bn) bn.style.display = 'flex';
  ['menu', 'loyalty', 'orders', 'account'].forEach(k => {
    document.getElementById('bnav-' + k)?.classList.toggle('active', k === activeKey);
  });
}

function openClientSubTab(tab) {
  if (hasAdminAccess(user) || hasDriverAccess(user)) {
    routeByRoleAndUrl();
    return;
  }
  if (tab === 'menu') {
    showClientStorefront();
    return;
  }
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

function setFulfillmentType(type) {
  if (type === 'pickup' && store?.clickAndCollectEnabled === false) {
    showToast('Le Click & Collect est temporairement désactivé.');
    return;
  }
  fulfillmentType = type === 'pickup' ? 'pickup' : 'delivery';
  ['ffDeliveryBtn', 'coDelivBtn'].forEach(id => document.getElementById(id)?.classList.toggle('active', fulfillmentType === 'delivery'));
  ['ffPickupBtn', 'coPickupBtn'].forEach(id => document.getElementById(id)?.classList.toggle('active', fulfillmentType === 'pickup'));
  renderFulfillmentInfo();
  renderCartFloat();
  if (document.getElementById('checkoutModal')?.classList.contains('open')) {
    refreshCheckoutQuote();
  }
}

function renderFulfillmentInfo() {
  const el = document.getElementById('fulfillInfoText');
  const pickBtn = document.getElementById('ffPickupBtn');
  if (pickBtn) pickBtn.style.display = store?.clickAndCollectEnabled === false ? 'none' : 'inline-block';
  if (!el) return;
  if (fulfillmentType === 'pickup') {
    el.innerHTML = '<strong style="color:var(--brand-dark);">Click &amp; Collect : 0,00 € livraison</strong> • Retrait au 55 Av. de Thionville, Metz (~15 min)';
  } else {
    const zones = store?.deliveryZones || [];
    const maxKm = zones.length ? zones[zones.length - 1].maxKm : 12;
    if (store?.deliveryPricingMode === 'per_km') {
      const base = Number(store.deliveryBaseFee || 0);
      const pkm = Number(store.deliveryPricePerKm || 0);
      const minF = Number(store.deliveryMinFee || 0);
      if (base === 0 && pkm === 0 && minF === 0) {
        el.innerHTML = `<strong style="color:var(--brand-dark);">Livraison offerte (0,00 €)</strong> jusqu’à ${maxKm} km • Aucun minimum`;
      } else {
        el.textContent = `Livraison ajustée au km : ${base > 0 ? euro(base) + ' + ' : ''}${euro(pkm)}/km (jusqu’à ${maxKm} km)`;
      }
    } else {
      const allFree = zones.length ? zones.every(z => Number(z.fee) === 0) : Number(store?.deliveryFee ?? 0) === 0;
      if (allFree) {
        el.innerHTML = '<strong style="color:var(--brand-dark);">Livraison offerte (0,00 €)</strong> sur Metz &amp; Agglomération • Aucun minimum';
      } else if (zones.length) {
        el.textContent = 'Zones Metz : ' + zones.map(z => `${euro(z.fee)} (≤${z.maxKm} km)`).join(' • ');
      } else {
        el.textContent = `Livraison Metz : ${euro(store?.deliveryFee ?? 0)} • Aucun minimum`;
      }
    }
  }
}

function renderLoyaltyView() {
  const pts = loyalty?.points ?? user?.loyaltyPoints ?? 0;
  document.getElementById('loyPointsBig').textContent = pts;
  const rewards = loyalty?.rewards || v2Catalog.loyaltyRewards || [];
  const nextRew = rewards.find(r => pts < r.pointsCost) || rewards[rewards.length - 1];
  const pct = nextRew ? Math.min(100, Math.round((pts / nextRew.pointsCost) * 100)) : 100;
  document.getElementById('loyProgressFill').style.width = pct + '%';
  document.getElementById('loyNextHint').textContent = !user
    ? 'Connectez-vous ou créez un compte pour gagner 10 points par euro commandé.'
    : (pts < (nextRew?.pointsCost || 1000)
        ? `Plus que ${(nextRew.pointsCost - pts)} points pour débloquer : ${nextRew.name}`
        : 'Toutes les récompenses sont débloquées — utilisez-les dans votre panier !');

  document.getElementById('loyRewardsGrid').innerHTML = rewards.map(r => {
    const ok = Boolean(user && pts >= r.pointsCost);
    const chosen = selectedLoyaltyRewardId === r.id;
    return `
      <div class="reward-card ${ok ? 'unlocked' : ''}">
        <div>
          <span class="pill ${ok ? 'pill-open' : 'pill-neutral'}" style="font-size:11px;">${r.pointsCost} pts</span>
          <div style="font-weight:700;font-size:14.5px;margin-top:8px;">${esc(r.name)}</div>
        </div>
        <button class="btn ${chosen ? 'btn-ink' : (ok ? 'btn-brand' : 'btn-soft')} btn-sm" ${ok ? '' : 'disabled'} onclick="pickLoyaltyRewardFromTab('${r.id}')">
          ${chosen ? 'Sélectionnée au panier' : (ok ? 'Utiliser au panier' : `Manque ${Math.max(0, r.pointsCost - pts)} pts`)}
        </button>
      </div>`;
  }).join('');

  const hist = loyalty?.history || [];
  document.getElementById('loyHistoryList').innerHTML = hist.length
    ? hist.map(h => `
        <div style="display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--border);font-size:13px;">
          <div><strong>${esc(h.reason)}</strong><div style="font-size:11px;color:var(--muted);">${new Date(h.createdAt).toLocaleString('fr-FR')}</div></div>
          <strong style="color:${h.delta >= 0 ? 'var(--brand-dark)' : 'var(--amber)'};">${h.delta >= 0 ? '+' : ''}${h.delta} pts</strong>
        </div>`).join('')
    : '<p style="color:var(--muted);font-size:13px;padding:12px 0;">Passez votre première commande pour cumuler vos points fidélité.</p>';
}

function pickLoyaltyRewardFromTab(rewId) {
  selectedLoyaltyRewardId = selectedLoyaltyRewardId === rewId ? '' : rewId;
  renderLoyaltyView();
  if (selectedLoyaltyRewardId) {
    showToast('Récompense sélectionnée — elle s’appliquera automatiquement dans votre panier.');
    if (cart.length) openCheckoutModal();
    else openClientSubTab('menu');
  }
}

function renderMyOrdersPage() {
  const labels = {
    PENDING_PAYMENT: 'Paiement en attente', AWAITING_ACCEPTANCE: 'En attente de validation',
    SCHEDULED: 'Planifiée', PREPARING: 'En préparation', READY_FOR_PICKUP: 'Prête au comptoir',
    OUT_FOR_DELIVERY: 'En livraison', DELIVERED: 'Livrée', CANCELLED: 'Refusée / Annulée'
  };
  document.getElementById('myOrdersPageList').innerHTML = myOrders.length
    ? myOrders.map(o => `
        <div style="border:1px solid var(--border);border-radius:12px;padding:13px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <strong>${o.orderNumber}</strong> • ${euro(o.total)} <span class="pill pill-neutral" style="font-size:11px;padding:2px 8px;">${o.fulfillmentType === 'pickup' ? 'Click & Collect' : 'Livraison'}</span>
            <div style="font-size:12px;color:var(--muted);margin-top:3px;">${new Date(o.createdAt).toLocaleString('fr-FR')} • ${labels[o.status] || o.status}</div>
          </div>
          <button class="btn btn-ink btn-sm" onclick="openOrderTracking('${o.id}')">Suivre →</button>
        </div>`).join('')
    : '<p style="text-align:center;color:var(--muted);padding:26px;">Aucune commande pour le moment.</p>';
}

async function routeByRoleAndUrl() {
  const params = new URLSearchParams(window.location.search);
  const qOrder = params.get('order');
  const qTicket = params.get('ticket');
  const qComplete = params.get('complete');
  const ws = getEffectiveWorkspace();

  if ((qTicket || qComplete) && !user) {
    showClientStorefront();
    openAuthModal('login');
    showToast('Connectez-vous avec votre compte Livreur pour ouvrir cette course.');
    return;
  }

  if (qTicket && hasDriverAccess(user) && !hasAdminAccess(user)) {
    hideAllViews();
    document.getElementById('viewDriver').style.display = 'block';
    connectRoleSSE('driver');
    await driverScanAndAddTicket(qTicket);
    history.replaceState({}, '', '/');
    return;
  }

  if (qComplete && hasDriverAccess(user) && !hasAdminAccess(user)) {
    hideAllViews();
    document.getElementById('viewDriver').style.display = 'block';
    await completeOrderByClientToken(qComplete);
    history.replaceState({}, '', '/');
    await loadDriverOrders();
    return;
  }

  if (params.get('payment') === 'unpaid' || params.get('payment') === 'cancelled') {
    history.replaceState({}, '', '/');
    showToast('Paiement non finalisé : la commande n’est pas acceptée tant que l’argent n’a pas été versé.');
  }

  if (qOrder && user) {
    if (params.get('paid') === '1') { cart = []; saveCart(); }
    await openOrderTracking(qOrder);
    return;
  }

  if (ws === 'admin') {
    if (!hasAdminAccess(user)) {
      hideAllViews();
      if (typeof window.syncAppGate === 'function') window.syncAppGate();
      return;
    }
    hideAllViews();
    document.getElementById('viewAdmin').style.display = 'block';
    await loadAdminState();
    connectRoleSSE('admin');
    return;
  }

  if (ws === 'driver') {
    if (!(user && !hasAdminAccess(user) && hasDriverAccess(user))) {
      hideAllViews();
      if (typeof window.syncAppGate === 'function') window.syncAppGate();
      return;
    }
    hideAllViews();
    document.getElementById('viewDriver').style.display = 'block';
    connectRoleSSE('driver');
    await loadDriverOrders();
    return;
  }

  showClientStorefront();
}

function goHome() {
  const homePath = WS_APP_MODE === 'manager' ? '/manager' : (WS_APP_MODE === 'driver' ? '/driver' : '/');
  history.replaceState({}, '', homePath);
  if (orderSSE) { orderSSE.close(); orderSSE = null; }
  const ws = getEffectiveWorkspace();
  if (ws === 'admin') { renderNavbar(); routeByRoleAndUrl(); return; }
  if (ws === 'driver') { driverBackToList(); return; }
  showClientStorefront();
}

// ==================== ESPACE CLIENT ====================
function showClientStorefront() {
  if (hasAdminAccess(user) || hasDriverAccess(user)) {
    routeByRoleAndUrl();
    return;
  }
  hideAllViews();
  document.getElementById('viewClient').style.display = 'block';
  showBottomNav('menu');
  renderFulfillmentInfo();
  renderStoreHero();
  renderCats();
  renderMenu();
  renderPolls();
  renderCommunityReviews();
  renderCartFloat();
}

function renderStoreHero() {
  if (!store) return;
  document.getElementById('heroTitle').textContent = store.restaurantName;
  const feeText = store.deliveryPricingMode === 'per_km'
    ? `Livraison au km (${Number(store.deliveryBaseFee || 0) > 0 ? euro(store.deliveryBaseFee) + ' + ' : ''}${euro(store.deliveryPricePerKm || 0)}/km)`
    : (Number(store.deliveryFee) === 0 ? 'Livraison offerte (0,00 €)' : `Livraison ${euro(store.deliveryFee)}`);
  document.getElementById('heroMeta').textContent =
    `${store.address} • ${store.hoursText} • ${feeText} • Aucun minimum`;
  document.getElementById('heroCallResto').href = 'tel:' + String(store.phone || '').replace(/\s+/g, '');

  const pill = document.getElementById('heroStatusPill');
  const notice = document.getElementById('closedNotice');
  if (store.isOpen) {
    pill.className = 'pill pill-open';
    pill.innerHTML = '<span class="status-dot" style="background:#16a34a;"></span> Ouvert aux commandes';
    notice.classList.remove('show');
  } else {
    pill.className = 'pill pill-closed';
    pill.innerHTML = '<span class="status-dot" style="background:#dc2626;"></span> Boutique fermée';
    notice.classList.add('show');
    document.getElementById('closedNoticeText').innerHTML =
      `Boutique fermée pour les commandes immédiates.${store.scheduledOpenAt ? ` Réouverture prévue le <strong>${new Date(store.scheduledOpenAt).toLocaleString('fr-FR')}</strong>.` : ''} Vous pouvez préparer votre panier et planifier votre commande en avance.`;
  }
}

function renderCats() {
  const cats = ['Tout', ...new Set(menu.map(m => m.category))];
  document.getElementById('catsBar').innerHTML = cats.map(c =>
    `<button class="cat-pill ${activeCat === c ? 'active' : ''}" onclick="setCat('${c.replace(/'/g, "\\'")}')">${esc(c)}</button>`
  ).join('');
}
function setCat(c) { activeCat = c; renderCats(); renderMenu(); }

function isMenuEligible(cat) {
  const c = String(cat || '').toLowerCase();
  return c.includes('original') || c.includes('burger') || c.includes('toasty') || c.includes('bowl') || c.includes('wrap');
}

function renderMenu() {
  const q = (document.getElementById('searchInput').value || '').toLowerCase().trim();
  const cats = activeCat === 'Tout' ? [...new Set(menu.map(m => m.category))] : [activeCat];
  const html = cats.map(c => {
    const items = menu.filter(m => m.category === c && (!q || m.name.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q)));
    if (!items.length) return '';
    return `<div class="section-head"><h2>${esc(c)}</h2><span style="font-size:12px;color:var(--muted);">${items.length} produit(s)</span></div>
      <div class="menu-grid">` + items.map(m => `
        <div class="food-card ${m.available ? '' : 'out'}" onclick="${m.available ? `openProductModal('${m.id}')` : ''}">
          <div class="food-body">
            <div class="food-title">${esc(m.name)}</div>
            <div class="food-badges">
              ${m.popular && m.available ? '<span class="badge-pop">Populaire</span>' : ''}
              ${isMenuEligible(m.category) && m.available ? '<span class="badge-menu">Formule Menu dispo</span>' : ''}
              ${!m.available ? '<span class="badge-out">Indisponible</span>' : ''}
            </div>
            <div class="food-price">${euro(m.price)}</div>
            <div class="food-desc">${esc(m.desc)}</div>
          </div>
          <div class="food-media">
            <img src="${m.img}" alt="${esc(m.name)}" loading="lazy" />
            ${m.available ? '<div class="fab-add">+</div>' : ''}
          </div>
        </div>
      `).join('') + `</div>`;
  }).join('');
  document.getElementById('menuContainer').innerHTML = html || '<p style="text-align:center;color:var(--muted);padding:40px;">Aucun article trouvé.</p>';
}

// --- SONDAGES & AVIS PRIVÉS ---
function renderPolls() {
  const box = document.getElementById('pollsContainer');
  if (!polls.length) { box.innerHTML = '<p style="color:var(--muted);font-size:13px;">Aucun sondage en cours.</p>'; return; }
  box.innerHTML = polls.map(p => `
    <div style="margin-bottom:16px;">
      <div style="font-weight:700;font-size:14px;margin-bottom:8px;">${esc(p.question)}</div>
      ${p.options.map(opt => `
        <div class="poll-opt ${p.userVote === opt.index ? 'voted' : ''}" onclick="votePoll('${p.id}', ${opt.index})">
          <div class="poll-fill" style="width:${opt.percent}%"></div>
          <div class="poll-text">
            <span>${p.userVote === opt.index ? '✓ ' : ''}${esc(opt.label)}</span>
            <span>${opt.percent}% (${opt.votes})</span>
          </div>
        </div>
      `).join('')}
      <div style="font-size:11px;color:var(--muted);text-align:right;">${p.totalVotes} vote(s)</div>
    </div>
  `).join('');
}

async function votePoll(pollId, optionIndex) {
  if (!user) { openAuthModal('register'); showToast('Connectez-vous pour voter au sondage.'); return; }
  try {
    const res = await api(`/api/polls/${pollId}/vote`, { method: 'POST', body: JSON.stringify({ optionIndex }) });
    polls = polls.map(p => p.id === pollId ? res.poll : p);
    renderPolls();
    showToast('Vote enregistré.');
  } catch (err) { showToast(err.message); }
}

function renderCommunityReviews() {
  const box = document.getElementById('reviewsContainer');
  if (!box) return;
  box.innerHTML = `
    <p style="font-size:13px;color:var(--muted);line-height:1.55;margin-bottom:14px;">
      Partagez votre retour sur nos burgers, nos sauces ou la livraison. Votre message est transmis <strong>en privé</strong> au gérant d’Original’s uniquement.
    </p>
    <button class="btn btn-brand" style="width:100%;padding:11px;" onclick="openStoreReviewModal()">Envoyer un avis privé</button>
  `;
}

function openStoreReviewModal() {
  if (!user) { openAuthModal('register'); showToast('Connectez-vous pour envoyer un avis.'); return; }
  storeRatingVal = 5;
  document.getElementById('storeRevText').value = '';
  renderStoreStars(5);
  document.getElementById('storeRevModal').classList.add('open');
}
function renderStoreStars(n) {
  storeRatingVal = n;
  document.getElementById('storeStarPicker').innerHTML = [1, 2, 3, 4, 5].map(i =>
    `<span class="${i <= n ? 'lit' : ''}" onclick="renderStoreStars(${i})">★</span>`
  ).join('');
}
async function submitStoreReview() {
  try {
    await api('/api/reviews', { method: 'POST', body: JSON.stringify({ rating: storeRatingVal, comment: document.getElementById('storeRevText').value }) });
    closeModal('storeRevModal');
    showToast('Merci, votre avis a été transmis en privé à la direction.');
  } catch (err) { showToast(err.message); }
}

// --- MODAL PRODUIT V2 (FORMULES MENU + SUPPLÉMENTS PAYANTS) ---
function openProductModal(id) {
  pmItem = menu.find(m => m.id === id);
  if (!pmItem || !pmItem.available) return;
  pmQty = 1; pmIsMenu = false; pmExtras = new Set(); pmIngs = new Set(); pmSauces = new Set();
  document.getElementById('pmTitle').textContent = pmItem.name;
  document.getElementById('pmImg').src = pmItem.img;
  document.getElementById('pmDesc').textContent = pmItem.desc;
  document.getElementById('pmPrice').textContent = euro(pmItem.price);
  document.getElementById('pmFreeNote').value = '';

  const eligible = isMenuEligible(pmItem.category);
  const upWrap = document.getElementById('pmMenuUpgradeWrap');
  upWrap.style.display = eligible ? 'block' : 'none';
  upWrap.classList.remove('active');
  document.getElementById('pmIsMenuToggle').checked = false;
  document.getElementById('pmMenuChoices').style.display = 'none';
  if (eligible) {
    document.getElementById('pmMenuSide').innerHTML = (v2Catalog.menuSides || []).map(s =>
      `<option value="${s.id}">${esc(s.name)}${s.extraPrice > 0 ? ` (+${euro(s.extraPrice)})` : ' (inclus)'}</option>`
    ).join('');
    document.getElementById('pmMenuDrink').innerHTML = (v2Catalog.menuDrinks || []).map(d =>
      `<option value="${d.id}">${esc(d.name)}</option>`
    ).join('');
  }

  document.getElementById('pmCustomWrap').style.display = pmItem.customizable ? 'block' : 'none';
  document.getElementById('pmExtrasList').innerHTML = (v2Catalog.paidExtras || []).map(ex => `
    <div class="extra-row" id="exRow-${ex.id}" onclick="togglePmExtra('${ex.id}')">
      <span>${esc(ex.name)}</span>
      <span style="color:var(--brand-dark);font-weight:700;">+${euro(ex.price)}</span>
    </div>`).join('');
  document.getElementById('pmIngChips').innerHTML = QUICK_ING.map(t => `<span class="chip" onclick="togglePmChip(this,'ing','${t}')">${t}</span>`).join('');
  document.getElementById('pmSauceChips').innerHTML = QUICK_SAUCES.map(t => `<span class="chip" onclick="togglePmChip(this,'sauce','${t}')">Sauce ${t}</span>`).join('');
  updatePmTotal();
  switchProductTab('order');
  renderItemStars(5);
  document.getElementById('itemRevComment').value = '';
  document.getElementById('itemModal').classList.add('open');
}

function togglePmMenuUpgrade(checked) {
  pmIsMenu = Boolean(checked);
  document.getElementById('pmMenuUpgradeWrap').classList.toggle('active', pmIsMenu);
  document.getElementById('pmMenuChoices').style.display = pmIsMenu ? 'block' : 'none';
  updatePmTotal();
}

function togglePmExtra(extraId) {
  const row = document.getElementById('exRow-' + extraId);
  if (pmExtras.has(extraId)) { pmExtras.delete(extraId); row?.classList.remove('selected'); }
  else { pmExtras.add(extraId); row?.classList.add('selected'); }
  updatePmTotal();
}

function switchProductTab(tab) {
  document.getElementById('pmTabOrder').classList.toggle('active', tab === 'order');
  document.getElementById('pmTabReviews').classList.toggle('active', tab === 'reviews');
  document.getElementById('pmPaneOrder').style.display = tab === 'order' ? 'block' : 'none';
  document.getElementById('pmPaneReviews').style.display = tab === 'reviews' ? 'block' : 'none';
}

function togglePmChip(el, kind, val) {
  const s = kind === 'ing' ? pmIngs : pmSauces;
  if (s.has(val)) { s.delete(val); el.classList.remove('selected'); }
  else { s.add(val); el.classList.add('selected'); }
}
function changePmQty(d) { pmQty = Math.max(1, pmQty + d); updatePmTotal(); }

function computePmUnitPrice() {
  let unit = Number(pmItem?.price || 0);
  if (pmIsMenu) {
    unit += Number(v2Catalog.menuUpgradePrice || 3.5);
    const sideId = document.getElementById('pmMenuSide')?.value;
    const side = (v2Catalog.menuSides || []).find(s => s.id === sideId);
    if (side) unit += Number(side.extraPrice || 0);
  }
  for (const eid of pmExtras) {
    const ex = (v2Catalog.paidExtras || []).find(x => x.id === eid);
    if (ex) unit += Number(ex.price || 0);
  }
  return Number(unit.toFixed(2));
}

function updatePmTotal() {
  document.getElementById('pmQty').textContent = pmQty;
  document.getElementById('pmBtnTotal').textContent = euro(computePmUnitPrice() * pmQty);
}

function addCurrentItemToCart() {
  const parts = [];
  if (pmIngs.size) parts.push([...pmIngs].join(', '));
  if (pmSauces.size) parts.push('Sauce : ' + [...pmSauces].join(', '));
  const free = document.getElementById('pmFreeNote').value.trim();
  if (free) parts.push(free);
  const instructions = parts.join(' • ');
  const extrasArr = [...pmExtras].sort();
  const menuSide = pmIsMenu ? (document.getElementById('pmMenuSide')?.value || 'frite') : null;
  const menuDrink = pmIsMenu ? (document.getElementById('pmMenuDrink')?.value || 'coca') : null;
  const unitPrice = computePmUnitPrice();

  const labelBits = [];
  if (pmIsMenu) {
    const sObj = (v2Catalog.menuSides || []).find(s => s.id === menuSide);
    const dObj = (v2Catalog.menuDrinks || []).find(d => d.id === menuDrink);
    labelBits.push(`Menu (${sObj?.name || 'Frites'} + ${dObj?.name || 'Boisson'})`);
  }
  if (extrasArr.length) {
    labelBits.push('+ ' + extrasArr.map(id => (v2Catalog.paidExtras || []).find(x => x.id === id)?.name || id).join(', '));
  }
  if (instructions) labelBits.push(instructions);
  const displayDetails = labelBits.join(' • ');

  const key = JSON.stringify([pmItem.id, pmIsMenu, menuSide, menuDrink, extrasArr, instructions]);
  const ex = cart.find(c => c._key === key);
  if (ex) ex.qty += pmQty;
  else cart.push({
    _key: key, id: pmItem.id, name: pmItem.name, price: unitPrice, qty: pmQty,
    isMenu: pmIsMenu, menuSide, menuDrink, extras: extrasArr, instructions, displayDetails
  });
  saveCart();
  closeModal('itemModal');
  showToast(`${pmItem.name}${pmIsMenu ? ' (Menu)' : ''} ajouté au panier.`);
}

function renderItemStars(n) {
  itemRatingVal = n;
  document.getElementById('itemStarPicker').innerHTML = [1, 2, 3, 4, 5].map(i =>
    `<span class="${i <= n ? 'lit' : ''}" onclick="renderItemStars(${i})">★</span>`
  ).join('');
}

async function submitItemReview() {
  if (!user) { closeModal('itemModal'); openAuthModal('register'); showToast('Connectez-vous pour envoyer un avis.'); return; }
  try {
    await api('/api/reviews', {
      method: 'POST',
      body: JSON.stringify({ menuItemId: pmItem.id, rating: itemRatingVal, comment: document.getElementById('itemRevComment').value })
    });
    document.getElementById('itemRevComment').value = '';
    closeModal('itemModal');
    showToast('Merci, votre avis a été envoyé en privé.');
  } catch (err) { showToast(err.message); }
}

// --- PANIER & CHECKOUT V2 (DEVIS SERVEUR EN TEMPS RÉEL) ---
function saveCart() { safeStorage.set('ws_cart_v2_2', JSON.stringify(cart)); renderCartFloat(); }
function renderCartFloat() {
  const bar = document.getElementById('cartFloat');
  const count = cart.reduce((s, i) => s + i.qty, 0);
  const onClientView = document.getElementById('viewClient').style.display !== 'none' || document.getElementById('viewLoyalty').style.display !== 'none';
  if (count > 0 && onClientView) {
    const sub = cart.reduce((s, i) => s + i.price * i.qty, 0);
    document.getElementById('cfCount').textContent = count;
    document.getElementById('cfModeLabel').textContent = fulfillmentType === 'pickup' ? 'Click & Collect (0 €)' : 'Livraison Metz';
    document.getElementById('cfTotal').textContent = euro(sub);
    bar.classList.add('show');
  } else bar.classList.remove('show');
}

function openCheckoutModal() {
  if (!user) { pendingAfterAuth = 'checkout'; openAuthModal('register'); return; }
  document.getElementById('coErr').textContent = '';
  document.getElementById('coDelivBtn').classList.toggle('active', fulfillmentType === 'delivery');
  document.getElementById('coPickupBtn').classList.toggle('active', fulfillmentType === 'pickup');
  document.getElementById('coPickupBtn').style.display = store?.clickAndCollectEnabled === false ? 'none' : 'block';

  document.getElementById('coUserBox').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
      <div><strong>${esc(user.fullName)}</strong> (${esc(user.phone)})<br/>${esc(user.address)} ${user.addressDetails ? '• ' + esc(user.addressDetails) : ''}</div>
      <button class="btn btn-soft btn-sm" onclick="closeModal('checkoutModal');openAuthModal();">Modifier</button>
    </div>`;
  setSchedMode(store && !store.isOpen ? 'later' : 'now');
  const cashOpt = document.getElementById('payOptCash');
  if (cashOpt) cashOpt.style.display = store?.allowCashPayment === false ? 'none' : 'block';
  const ribOpt = document.getElementById('payOptBankRib');
  const ribEnabled = Boolean((store?.paymentProvider === 'bank_rib' || store?.allowBankTransfer) && store?.bankRibConfigured);
  if (ribOpt) ribOpt.style.display = ribEnabled ? 'block' : 'none';
  if (store?.paymentProvider === 'bank_rib' && ribEnabled && payMethod !== 'cash') {
    payMethod = 'bank_rib';
  } else if (payMethod === 'bank_rib' && !ribEnabled) {
    payMethod = 'apple_pay';
  } else if (payMethod === 'cash' && store?.allowCashPayment === false) {
    payMethod = 'apple_pay';
  }
  document.querySelectorAll('.pay-opt').forEach(el => el.classList.toggle('active', el.dataset.pm === payMethod));

  // Fidélité dans le panier
  const pts = loyalty?.points ?? user?.loyaltyPoints ?? 0;
  const loyBox = document.getElementById('coLoyaltyBox');
  const eligibleRewards = (v2Catalog.loyaltyRewards || []).filter(r => pts >= r.pointsCost);
  if (store?.loyaltyEnabled !== false && eligibleRewards.length > 0) {
    loyBox.style.display = 'block';
    document.getElementById('coLoyAvailPts').textContent = pts;
    document.getElementById('coLoyaltySelect').innerHTML =
      `<option value="">Ne pas utiliser mes points (${pts} pts)</option>` +
      eligibleRewards.map(r => `<option value="${r.id}" ${selectedLoyaltyRewardId === r.id ? 'selected' : ''}>${esc(r.name)} (-${r.pointsCost} pts)</option>`).join('');
  } else {
    loyBox.style.display = 'none';
    selectedLoyaltyRewardId = '';
  }

  updatePayHintUI();
  renderCheckoutList();
  document.getElementById('checkoutModal').classList.add('open');
  refreshCheckoutQuote();
}

function updatePayHintUI() {
  const cw = document.getElementById('cashChangeWrap');
  if (cw) cw.style.display = payMethod === 'cash' ? 'block' : 'none';
  const prov = store?.paymentProvider || 'test';
  const isBankRib = payMethod === 'bank_rib' || (payMethod !== 'cash' && prov === 'bank_rib');
  const btn = document.getElementById('coPayBtn');
  if (btn) btn.textContent = payMethod === 'cash'
    ? (fulfillmentType === 'pickup' ? 'Commander (espèces au comptoir)' : 'Commander (espèces à la livraison)')
    : (isBankRib ? 'Commander et afficher le RIB / IBAN' : 'Payer et commander');
  document.getElementById('coPayHint').textContent =
    payMethod === 'cash'
      ? (fulfillmentType === 'pickup' ? 'Vous réglerez en espèces directement au comptoir d’Original’s.' : 'Vous réglerez directement en espèces au livreur à la remise.')
    : isBankRib ? 'Virement bancaire instantané sécurisé vers le RIB du restaurant (acceptée dès réception).'
    : prov === 'sumup' ? 'Paiement sécurisé SumUp 3D Secure PCI-DSS (Visa, Mastercard, Apple Pay, Google Pay).'
    : prov === 'stripe' ? 'Paiement sécurisé Stripe 3D Secure PCI-DSS (Apple Pay, Visa, Mastercard).'
    : 'Mode Test actif (0 € débité) — configurez SumUp, RIB ou Stripe dans les réglages pour encaisser.';
}

function renderCheckoutList() {
  if (!cart.length) { closeModal('checkoutModal'); return; }
  document.getElementById('coItemsList').innerHTML = cart.map((c, idx) => `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;padding:9px 0;border-bottom:1px solid var(--border);gap:8px;">
      <div>
        <strong>${esc(c.name)}</strong>
        ${(c.displayDetails || c.instructions) ? `<div style="font-size:11.5px;color:var(--amber);font-weight:600;">${esc(c.displayDetails || c.instructions)}</div>` : ''}
        <div style="font-size:12px;color:var(--muted);">${euro(c.price * c.qty)}</div>
      </div>
      <div style="display:flex;align-items:center;gap:6px;">
        <button class="btn btn-soft btn-sm" onclick="updCart(${idx},-1)">−</button>
        <strong>${c.qty}</strong>
        <button class="btn btn-soft btn-sm" onclick="updCart(${idx},1)">+</button>
      </div>
    </div>`).join('');
}

async function refreshCheckoutQuote() {
  if (!cart.length) return;
  try {
    const promoCode = (document.getElementById('coPromoInput')?.value || '').trim();
    const loyaltyRewardId = document.getElementById('coLoyaltySelect')?.value || selectedLoyaltyRewardId || '';
    selectedLoyaltyRewardId = loyaltyRewardId;
    const q = await api('/api/quote', {
      method: 'POST',
      body: JSON.stringify({
        items: cart.map(c => ({ id: c.id, qty: c.qty, isMenu: c.isMenu, menuSide: c.menuSide, menuDrink: c.menuDrink, extras: c.extras, instructions: c.instructions })),
        fulfillmentType,
        promoCode,
        loyaltyRewardId
      })
    });
    currentQuote = q;
    const zEl = document.getElementById('coZoneInfo');
    if (zEl) {
      zEl.textContent = q.deliveryZoneName || '';
      zEl.style.color = q.outOfZone ? 'var(--danger)' : 'var(--brand-dark)';
    }
    const pMsg = document.getElementById('coPromoMsg');
    if (pMsg) {
      pMsg.textContent = q.promoMessage || '';
      pMsg.style.color = q.promoValid ? 'var(--brand-dark)' : 'var(--danger)';
    }
    document.getElementById('coSub').textContent = euro(q.subtotal);
    const pRow = document.getElementById('coPromoRow');
    pRow.style.display = q.promoDiscount > 0 ? 'flex' : 'none';
    document.getElementById('coPromoDisc').textContent = '−' + euro(q.promoDiscount);
    const lRow = document.getElementById('coLoyRow');
    lRow.style.display = q.loyaltyDiscount > 0 ? 'flex' : 'none';
    document.getElementById('coLoyDisc').textContent = '−' + euro(q.loyaltyDiscount);
    document.getElementById('coFeeLabel').textContent = q.fulfillmentType === 'pickup' ? 'Click & Collect (Sur place)' : 'Livraison';
    document.getElementById('coFee').textContent = q.deliveryFee === 0 ? 'Offert (0,00 €)' : euro(q.deliveryFee);
    document.getElementById('coTotal').textContent = euro(q.total);
    document.getElementById('coPtsEarn').textContent = q.pointsToEarn > 0 ? `+${q.pointsToEarn} points fidélité gagnés sur cette commande` : '';
    document.getElementById('coErr').textContent = q.outOfZone ? 'Adresse hors zone de livraison — passez en Click & Collect (0 €) !' : '';
    document.getElementById('coPayBtn').disabled = Boolean(q.outOfZone);
    updatePayHintUI();
  } catch {}
}

function updCart(idx, d) { cart[idx].qty += d; if (cart[idx].qty <= 0) cart.splice(idx, 1); saveCart(); renderCheckoutList(); refreshCheckoutQuote(); }
function setSchedMode(m) {
  schedMode = m;
  document.getElementById('coNowBtn').classList.toggle('active', m === 'now');
  document.getElementById('coLaterBtn').classList.toggle('active', m === 'later');
  document.getElementById('coSchedWrap').style.display = m === 'later' ? 'block' : 'none';
  if (m === 'later' && !document.getElementById('coSchedInput').value) {
    const d = new Date(Date.now() + 60 * 60000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    document.getElementById('coSchedInput').value = d.toISOString().slice(0, 16);
  }
}
function pickPay(el) {
  document.querySelectorAll('.pay-opt').forEach(e => e.classList.remove('active'));
  el.classList.add('active');
  payMethod = el.dataset.pm;
  updatePayHintUI();
}

async function submitCheckout() {
  const btn = document.getElementById('coPayBtn');
  document.getElementById('coErr').textContent = '';
  btn.disabled = true; btn.textContent = 'Validation en cours...';
  try {
    const scheduledFor = schedMode === 'later' ? new Date(document.getElementById('coSchedInput').value).toISOString() : null;
    const promoCode = (document.getElementById('coPromoInput')?.value || '').trim();
    const loyaltyRewardId = document.getElementById('coLoyaltySelect')?.value || selectedLoyaltyRewardId || '';
    const res = await api('/api/orders/checkout', {
      method: 'POST',
      body: JSON.stringify({
        items: cart.map(c => ({ id: c.id, qty: c.qty, isMenu: c.isMenu, menuSide: c.menuSide, menuDrink: c.menuDrink, extras: c.extras, instructions: c.instructions })),
        generalNotes: document.getElementById('coNotes').value.trim(),
        scheduledFor,
        fulfillmentType,
        promoCode,
        loyaltyRewardId,
        paymentMethod: payMethod,
        cashChangeFor: payMethod === 'cash' ? (document.getElementById('coCashChange')?.value || '') : ''
      })
    });
    if (res.loyalty) { loyalty = res.loyalty; updateLoyaltyBadges(); }
    if (res.checkoutUrl) {
      window.location.href = res.checkoutUrl;
    } else if (res.bankTransfer && res.order) {
      cart = []; selectedLoyaltyRewardId = ''; saveCart();
      closeModal('checkoutModal');
      myOrders.unshift(res.order);
      renderNavbar();
      await openOrderTracking(res.order.id);
      openBankTransferModal(res.bankTransfer);
    } else if (res.order) {
      cart = []; selectedLoyaltyRewardId = ''; saveCart();
      closeModal('checkoutModal');
      myOrders.unshift(res.order);
      renderNavbar();
      await openOrderTracking(res.order.id);
    }
  } catch (err) {
    document.getElementById('coErr').textContent = err.message;
  } finally {
    btn.disabled = false; updatePayHintUI();
  }
}

// --- AUTHENTIFICATION & PROFIL ---
function openAuthModal(defaultPane = 'login') {
  document.getElementById('lErr').textContent = '';
  document.getElementById('rErr').textContent = '';
  geoCoords = { lat: null, lng: null };
  if (user) {
    document.getElementById('authModalTitle').textContent = 'Mon compte';
    document.getElementById('authGuestPane').style.display = 'none';
    document.getElementById('authUserPane').style.display = 'block';
    document.getElementById('upRoleLabel').textContent = user.role === 'admin' ? 'Administrateur' : (user.role === 'driver' ? 'Livreur' : 'Client');
    document.getElementById('upPhone').textContent = user.phone || user.username;
    document.getElementById('upName').value = user.fullName || '';
    document.getElementById('upPhoneInput').value = user.phone || '';
    document.getElementById('upAddr').value = user.address || '';
    document.getElementById('upDetails').value = user.addressDetails || '';
  } else {
    document.getElementById('authModalTitle').textContent = 'Connexion';
    document.getElementById('authGuestPane').style.display = 'block';
    document.getElementById('authUserPane').style.display = 'none';
    switchAuthPane(defaultPane);
  }
  document.getElementById('authModal').classList.add('open');
}

function switchAuthPane(p) {
  document.getElementById('atLogin').classList.toggle('active', p === 'login');
  document.getElementById('atReg').classList.toggle('active', p === 'register');
  document.getElementById('loginBox').style.display = p === 'login' ? 'block' : 'none';
  document.getElementById('regBox').style.display = p === 'register' ? 'block' : 'none';
}

function geolocateAddress(inputId, statusId) {
  const st = document.getElementById(statusId);
  if (!navigator.geolocation) { st.textContent = 'GPS non supporté sur cet appareil.'; return; }
  st.textContent = 'Localisation en cours...';
  navigator.geolocation.getCurrentPosition(
    async pos => {
      geoCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      try {
        const res = await api(`/api/geo/reverse?lat=${geoCoords.lat}&lng=${geoCoords.lng}`);
        document.getElementById(inputId).value = res.address;
        st.textContent = 'Adresse détectée par GPS.';
      } catch {
        st.textContent = 'Position GPS enregistrée.';
      }
    },
    () => { st.textContent = 'Autorisez la localisation dans votre navigateur.'; },
    { enableHighAccuracy: true }
  );
}

async function doLogin() {
  document.getElementById('lErr').textContent = '';
  try {
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: document.getElementById('lIdent').value,
        password: document.getElementById('lPass').value,
        appContext: WS_APP_MODE
      })
    });
    token = res.token;
    safeStorage.set(WS_TOKEN_KEY, token);
    user = res.user;
    activeWorkspace = 'auto';
    closeModal('authModal');
    await bootstrap();
    if (pendingAfterAuth === 'checkout' && user.role === 'client') {
      pendingAfterAuth = null;
      openCheckoutModal();
    }
  } catch (err) { document.getElementById('lErr').textContent = err.message; }
}

async function doRegister() {
  document.getElementById('rErr').textContent = '';
  try {
    const res = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: document.getElementById('rName').value,
        phone: document.getElementById('rPhone').value,
        address: document.getElementById('rAddr').value,
        addressDetails: document.getElementById('rDetails').value,
        lat: geoCoords.lat, lng: geoCoords.lng,
        password: document.getElementById('rPass').value
      })
    });
    token = res.token;
    safeStorage.set(WS_TOKEN_KEY, token);
    user = res.user;
    activeWorkspace = 'auto';
    closeModal('authModal');
    await bootstrap();
    if (pendingAfterAuth === 'checkout') { pendingAfterAuth = null; openCheckoutModal(); }
  } catch (err) { document.getElementById('rErr').textContent = err.message; }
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
    user = res.user;
    renderNavbar();
    closeModal('authModal');
    showToast('Profil mis à jour.');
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
  token = ''; safeStorage.remove(WS_TOKEN_KEY); safeStorage.remove('ws_auth_token');
  user = null; activeWorkspace = 'auto';
  if (roleSSE) { roleSSE.close(); roleSSE = null; }
  if (orderSSE) { orderSSE.close(); orderSSE = null; }
  closeModal('authModal');
  history.replaceState({}, '', '/');
  await bootstrap();
}

function openMyOrders() { openClientSubTab('orders'); }

let currentBankTransfer = null;

function openBankTransferModal(info = null) {
  const data = info || currentBankTransfer;
  if (!data) { showToast('Coordonnées RIB indisponibles.'); return; }
  currentBankTransfer = data;
  document.getElementById('btHolder').textContent = data.holderName || 'Original’s Metz';
  const bankRow = document.getElementById('btBankRow');
  if (data.bankName) { bankRow.style.display = 'block'; document.getElementById('btBankName').textContent = data.bankName; }
  else { bankRow.style.display = 'none'; }
  document.getElementById('btAmount').textContent = euro(data.amount);
  document.getElementById('btIban').textContent = data.iban || '';
  const bicRow = document.getElementById('btBicRow');
  if (data.bic) { bicRow.style.display = 'block'; document.getElementById('btBic').textContent = data.bic; }
  else { bicRow.style.display = 'none'; }
  document.getElementById('btRef').textContent = data.reference || '';
  document.getElementById('bankTransferModal').classList.add('open');
}

async function copyBankField(elId, label) {
  const txt = document.getElementById(elId)?.textContent?.trim();
  if (!txt) return;
  try { await navigator.clipboard.writeText(txt); showToast(`${label} copié.`); }
  catch { showToast(`${label} : ${txt}`); }
}

// ==================== SUIVI COMMANDE CLIENT (WAZE METZ + OSM GPS + TICKET QR INTÉGRÉ) ====================
async function openOrderTracking(orderId) {
  hideAllViews();
  document.getElementById('viewOrderTrack').style.display = 'block';
  history.replaceState({}, '', `/?order=${orderId}`);
  const res = await api(`/api/orders/${orderId}`);
  trackedOrder = res.order;
  currentBankTransfer = res.bankTransfer || null;
  clientMapMode = 'waze';
  switchClientMapMode('waze');
  renderTrackedOrder();
  connectOrderSSE(orderId);
}

function buildWazeEmbedUrl(lat, lng, zoom = 15) {
  const safeLat = Number(lat) || 49.1315;
  const safeLng = Number(lng) || 6.1710;
  return `https://embed.waze.com/iframe?zoom=${zoom}&lat=${safeLat}&lon=${safeLng}&pin=1&desc=1`;
}

function switchClientMapMode(mode) {
  clientMapMode = mode;
  document.getElementById('cMapTabWaze').classList.toggle('active', mode === 'waze');
  document.getElementById('cMapTabLive').classList.toggle('active', mode === 'osm');
  document.getElementById('clientWazeWrap').style.display = mode === 'waze' ? 'block' : 'none';
  document.getElementById('clientMap').style.display = mode === 'osm' ? 'block' : 'none';
  if (mode === 'waze') {
    updateClientWazeMap();
  } else {
    initClientMap();
    if (trackedOrder?.driver?.location) updateClientMapDriver(trackedOrder.driver.location);
  }
}

function updateClientWazeMap() {
  const frame = document.getElementById('clientWazeFrame');
  if (!frame || !trackedOrder) return;
  const loc = trackedOrder.driver?.location;
  const lat = loc?.lat || trackedOrder.clientLat || store?.lat || 49.1315;
  const lng = loc?.lng || trackedOrder.clientLng || store?.lng || 6.1710;
  const nextSrc = buildWazeEmbedUrl(lat, lng, loc ? 16 : 15);
  if (frame.dataset.lastSrc !== nextSrc) {
    frame.src = nextSrc;
    frame.dataset.lastSrc = nextSrc;
  }
}

function initClientMap() {
  if (clientMap) { clientMap.remove(); clientMap = null; }
  const rLat = store?.lat || 49.1315, rLng = store?.lng || 6.1710;
  clientMap = L.map('clientMap').setView([rLat, rLng], 14);
  L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
    maxZoom: 19,
    attribution: '© OpenStreetMap'
  }).addTo(clientMap);

  cRestoMarker = L.marker([rLat, rLng], { icon: makePinIcon('Resto', '#141517') }).addTo(clientMap).bindPopup('<b>Original’s Metz</b>');
  cHomeMarker = null; cDriverMarker = null; cRouteLine = null;
  if (trackedOrder?.clientLat && trackedOrder?.clientLng) {
    cHomeMarker = L.marker([trackedOrder.clientLat, trackedOrder.clientLng], { icon: makePinIcon('Vous', '#1d4ed8') })
      .addTo(clientMap).bindPopup(`<b>Votre adresse</b><br/>${esc(trackedOrder.address)}`);
    clientMap.fitBounds([[rLat, rLng], [trackedOrder.clientLat, trackedOrder.clientLng]], { padding: [45, 45] });
  }
  setTimeout(() => clientMap && clientMap.invalidateSize(), 120);
}

function updateClientMapDriver(loc) {
  if (!loc) return;
  if (trackedOrder?.clientLat && trackedOrder?.clientLng) {
    const dist = haversineKm(loc.lat, loc.lng, trackedOrder.clientLat, trackedOrder.clientLng);
    const etaMin = Math.max(1, Math.round((dist / 25) * 60));
    document.getElementById('trEtaText').textContent = `À ${dist.toFixed(1)} km • Arrivée estimée ~${etaMin} min (${new Date(loc.updatedAt).toLocaleTimeString('fr-FR')})`;
  } else {
    document.getElementById('trEtaText').textContent = `Position GPS mise à jour à ${new Date(loc.updatedAt).toLocaleTimeString('fr-FR')}`;
  }

  if (clientMapMode === 'waze') {
    updateClientWazeMap();
    return;
  }
  if (!clientMap) return;
  const ll = [loc.lat, loc.lng];
  if (!cDriverMarker) cDriverMarker = L.marker(ll, { icon: makePinIcon('Livreur', '#15803d') }).addTo(clientMap).bindPopup('<b>Votre livreur</b>').openPopup();
  else cDriverMarker.setLatLng(ll);
  if (trackedOrder?.clientLat && trackedOrder?.clientLng) {
    const dest = [trackedOrder.clientLat, trackedOrder.clientLng];
    if (cRouteLine) cRouteLine.setLatLngs([ll, dest]);
    else cRouteLine = L.polyline([ll, dest], { color: '#15803d', weight: 4, dashArray: '8,8' }).addTo(clientMap);
    clientMap.fitBounds([ll, dest], { padding: [50, 50] });
  } else {
    clientMap.panTo(ll);
  }
}

function renderTrackedOrder() {
  const o = trackedOrder;
  if (!o) return;
  document.getElementById('trOrderNum').textContent = `Commande ${o.orderNumber}`;
  document.getElementById('trTicketStore').textContent = o.restaurantName || 'Original’s';
  document.getElementById('trInvoiceBtn').href = `/invoice/${o.id}?token=${encodeURIComponent(token)}`;
  document.getElementById('trCallRestoBtn').href = 'tel:' + String(o.restaurantPhone || store?.phone || '').replace(/\s+/g, '');
  document.getElementById('trClientQr').src = o.clientQrDataUrl;

  const wazeTarget = (o.clientLat && o.clientLng)
    ? `https://waze.com/ul?ll=${o.clientLat},${o.clientLng}&navigate=yes`
    : `https://waze.com/ul?q=${encodeURIComponent(o.address || '55 Avenue De Thionville, 57050 Metz')}&navigate=yes`;
  document.getElementById('trWazeOpenBtn').href = wazeTarget;

  ['trSt1', 'trSt2', 'trSt3', 'trSt4'].forEach(id => document.getElementById(id).className = 'step-pill');
  const b = document.getElementById('trStatusBadge');
  const acceptBanner = document.getElementById('trAcceptWaitBanner');
  if (acceptBanner) acceptBanner.style.display = o.status === 'AWAITING_ACCEPTANCE' ? 'flex' : 'none';
  const btBanner = document.getElementById('trBankTransferBanner');
  if (btBanner) btBanner.style.display = (o.paymentStatus === 'AWAITING_TRANSFER' && currentBankTransfer) ? 'flex' : 'none';

  if (o.status === 'PENDING_PAYMENT') {
    b.textContent = o.paymentStatus === 'AWAITING_TRANSFER' ? 'Non acceptée — Virement en attente' : 'Non acceptée — Paiement non reçu';
    b.className = 'pill pill-closed';
  } else if (o.status === 'AWAITING_ACCEPTANCE') {
    b.textContent = 'En attente d’acceptation';
    b.className = 'pill pill-amber';
  } else if (o.status === 'CANCELLED') {
    b.textContent = 'Refusée / Annulée';
    b.className = 'pill pill-closed';
  } else if (o.status === 'PREPARING' || o.status === 'SCHEDULED') {
    document.getElementById('trSt1').classList.add('active');
    b.textContent = o.status === 'SCHEDULED' ? 'Planifiée' : 'En préparation';
    b.className = 'pill pill-amber';
  } else if (o.status === 'READY_FOR_PICKUP') {
    document.getElementById('trSt1').classList.add('done');
    document.getElementById('trSt2').classList.add('active');
    b.textContent = 'Prête — en attente du livreur';
    b.className = 'pill pill-open';
  } else if (o.status === 'OUT_FOR_DELIVERY') {
    document.getElementById('trSt1').classList.add('done');
    document.getElementById('trSt2').classList.add('done');
    document.getElementById('trSt3').classList.add('active');
    b.textContent = 'Livreur en route';
    b.className = 'pill pill-blue';
  } else if (o.status === 'DELIVERED') {
    ['trSt1', 'trSt2', 'trSt3'].forEach(id => document.getElementById(id).classList.add('done'));
    document.getElementById('trSt4').classList.add('active');
    b.textContent = 'Livrée';
    b.className = 'pill pill-open';
  }

  const strip = document.getElementById('trDriverStrip');
  if (o.status === 'OUT_FOR_DELIVERY' || o.driver?.startedAt) {
    strip.style.display = 'flex';
    document.getElementById('trDriverName').textContent = `${o.driver?.name || 'Votre livreur'} est en route`;
    document.getElementById('trCallDriverBtn').href = 'tel:' + String(o.driver?.phone || o.restaurantPhone || '').replace(/\s+/g, '');
    if (o.driver?.location) updateClientMapDriver(o.driver.location);
  } else {
    strip.style.display = 'none';
    updateClientWazeMap();
  }

  document.getElementById('trMeta').innerHTML = `
    <div><strong>Client :</strong> ${esc(o.customerName)} (${esc(o.customerPhone)})</div>
    <div><strong>Livraison :</strong> ${esc(o.address)} ${o.addressDetails ? '• ' + esc(o.addressDetails) : ''}</div>
    <div><strong>Date :</strong> ${new Date(o.createdAt).toLocaleString('fr-FR')} • ${esc(o.paymentMethod)}</div>
    ${o.scheduledFor ? `<div style="color:var(--amber);font-weight:600;">Planifiée : ${new Date(o.scheduledFor).toLocaleString('fr-FR')}</div>` : ''}
  `;
  document.getElementById('trItems').innerHTML = o.items.map(it => `
    <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px;">
      <div><strong>${it.qty}x ${esc(it.name)}</strong>${it.instructions ? `<div style="font-size:11.5px;color:var(--amber);font-weight:600;">${esc(it.instructions)}</div>` : ''}</div>
      <strong>${euro(it.price * it.qty)}</strong>
    </div>`).join('');
  const fp = document.getElementById('trFulfillPill');
  if (fp) {
    fp.innerHTML = o.fulfillmentType === 'pickup'
      ? '<span class="pill pill-open">Click &amp; Collect — Retrait sur place (0 €)</span>'
      : `<span class="pill pill-neutral">Livraison${o.deliveryZoneName ? ' • ' + esc(o.deliveryZoneName) : ''}</span>`;
  }
  document.getElementById('trSub').textContent = euro(o.subtotal);
  document.getElementById('trPromoRow').style.display = o.promoDiscount > 0 ? 'flex' : 'none';
  document.getElementById('trPromoVal').textContent = '−' + euro(o.promoDiscount);
  document.getElementById('trLoyRow').style.display = o.loyaltyDiscount > 0 ? 'flex' : 'none';
  document.getElementById('trLoyVal').textContent = '−' + euro(o.loyaltyDiscount);
  document.getElementById('trFee').textContent = o.deliveryFee === 0 ? 'Offert' : euro(o.deliveryFee);
  document.getElementById('trTotalLabel').textContent =
    o.paymentStatus === 'CASH_ON_DELIVERY' ? 'À régler en espèces'
    : (o.paymentStatus === 'AWAITING_TRANSFER' ? 'Total à virer (RIB)' : 'Total payé');
  document.getElementById('trTotal').textContent = euro(o.total);
  document.getElementById('trPtsEarned').textContent = o.loyaltyPointsEarned > 0 ? `+${o.loyaltyPointsEarned} points fidélité crédités` : '';
  renderChatFeed('trChatFeed', o.messages, 'client');
}

function renderChatFeed(elId, msgs, myRole) {
  const box = document.getElementById(elId);
  if (!msgs?.length) { box.innerHTML = '<div style="text-align:center;color:var(--muted);margin-top:60px;font-size:12.5px;">Aucun message pour le moment.</div>'; return; }
  box.innerHTML = msgs.map(m => `
    <div class="bubble ${m.sender === myRole ? 'mine' : 'other'}">
      <small>${esc(m.senderName)} • ${new Date(m.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</small>
      ${esc(m.text)}
    </div>`).join('');
  box.scrollTop = box.scrollHeight;
}

async function sendClientChat() {
  const inp = document.getElementById('trChatInput');
  const text = inp.value.trim();
  if (!text || !trackedOrder) return;
  inp.value = '';
  try {
    const r = await api(`/api/orders/${trackedOrder.id}/messages`, { method: 'POST', body: JSON.stringify({ text }) });
    if (r.message && !trackedOrder.messages.some(m => m.id === r.message.id)) {
      trackedOrder.messages.push(r.message);
      renderChatFeed('trChatFeed', trackedOrder.messages, 'client');
    }
  } catch (err) { showToast(err.message); }
}

// ==================== ESPACE ADMINSHOP ====================
async function loadAdminState() {
  const data = await api('/api/admin/state');
  adminStore = data.store;
  menu = data.menu;
  adminOrders = data.orders;
  adminUsers = data.users || [];
  adminPolls = data.polls;
  adminPromos = data.promos || [];
  adminAnalytics = data.analytics || null;
  adminFleet = data.fleet || null;
  reviews = data.reviews || [];
  adminNotifications = data.notifications || [];
  unreadNotifications = data.unreadNotifications || 0;
  renderAdminStats(data.stats);
  renderAdminStoreBar();
  renderAdminOrders();
  renderAdminFleet();
  renderAdminAnalytics();
  renderAdminPromos();
  renderAdminUsers();
  renderAdminMenu();
  renderAdminPolls();
  renderAdminNotifications();
  renderAdminSecurity(data.security);
  fillAdminSettings();
  updateAudioBanner();
}

function renderAdminStats(st) {
  if (!st) return;
  const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  const withDeliv = st.serviceTotalWithDelivery ?? st.todayRevenue ?? 0;
  const withoutDeliv = st.serviceTotalWithoutDelivery ?? Math.max(0, withDeliv - (st.serviceDeliveryFees || 0));
  const delivFees = st.serviceDeliveryFees ?? 0;
  const count = st.serviceOrdersCount ?? st.todayCount ?? 0;
  const avgWith = st.serviceAvgWithDelivery ?? st.avgBasket ?? 0;
  const avgWithout = st.serviceAvgWithoutDelivery ?? 0;
  const cashRev = st.serviceCashRevenue ?? 0;
  const onlineRev = (st.serviceOnlineRevenue ?? 0) + (st.serviceRibRevenue ?? 0);
  const uberSaved = st.serviceUberSaved30 ?? Number((withoutDeliv * 0.3).toFixed(2));

  setTxt('statTodayCount', count);
  setTxt('statTodayRev', euro(withDeliv));
  setTxt('statAvg', euro(avgWith));
  setTxt('statServiceNoDeliv', euro(withoutDeliv));
  setTxt('statServiceAvgNoDeliv', `Net produits • Panier ${euro(avgWithout)}`);
  setTxt('statServiceDelivFees', euro(delivFees));
  setTxt('statServiceDelivSplit', `${st.serviceDeliveryCount ?? 0} livr. • ${st.servicePickupCount ?? 0} sur place`);
  setTxt('statServicePaySplit', `${euro(cashRev)} / ${euro(onlineRev)}`);
  setTxt('statServiceUberSaved', `+${euro(uberSaved)} économisés vs Uber (30%)`);
  if (st.serviceStartedAt) {
    const tStr = new Date(st.serviceStartedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const dStr = new Date(st.serviceStartedAt).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
    setTxt('admServiceSince', `Service depuis le ${dStr} à ${tStr}`);
    setTxt('statServiceSinceSub', `Avec livraison • depuis ${tStr}`);
  }
}

function switchAdminTab(name, btn) {
  ['orders', 'fleet', 'analytics', 'promos', 'users', 'menu', 'polls', 'security', 'settings'].forEach(t => {
    const el = document.getElementById('admTab-' + t);
    if (el) el.style.display = t === name ? 'block' : 'none';
  });
  document.querySelectorAll('#viewAdmin .tab-btn').forEach(b => b.classList.remove('active'));
  const targetBtn = btn || document.getElementById('tabBtn' + name.charAt(0).toUpperCase() + name.slice(1));
  if (targetBtn) targetBtn.classList.add('active');
  if (name === 'fleet') { refreshAdminFleet(false); setTimeout(initOrRefreshAdminFleetMap, 70); }
  if (name === 'analytics') loadAdminAnalytics();
  if (name === 'settings') setTimeout(initOrRefreshAdminZoneMap, 70);
}

// ==================== ADMINSHOP : FLOTTE LIVREURS GPS & ATTRIBUTION INTELLIGENTE ====================
let adminFleet = null;
let adminFleetMap = null;
let adminFleetLayer = null;
const FLEET_COLORS = ['#15803d', '#1d4ed8', '#7c3aed', '#0f766e', '#be123c', '#b45309'];

async function refreshAdminFleet(toast = false) {
  try {
    const r = await api('/api/admin/fleet');
    adminFleet = r.fleet;
    renderAdminFleet();
    if (toast) showToast('Positions GPS de la flotte actualisées.');
  } catch {}
}

function renderAdminFleet() {
  const f = adminFleet;
  if (!f) return;
  const badge = document.getElementById('admFleetBadge');
  if (badge) badge.textContent = f.drivers?.length || 0;
  const onEl = document.getElementById('admFleetOnlineCount');
  if (onEl) {
    const onCount = (f.drivers || []).filter(d => d.isOnline).length;
    onEl.textContent = `${onCount} en ligne / ${(f.drivers || []).length} livreur(s)`;
  }
  const unEl = document.getElementById('admFleetUnassignedCount');
  if (unEl) unEl.textContent = `${(f.unassignedOrders || []).length} à attribuer`;

  const unassigned = f.unassignedOrders || [];
  const drivers = f.drivers || [];
  const recDriver = drivers[0] || null;

  // 1. Liste des livreurs classés par proximité au restaurant
  const drvBox = document.getElementById('admFleetDriversList');
  if (drvBox) {
    drvBox.innerHTML = drivers.length
      ? drivers.map((d, idx) => {
          const col = FLEET_COLORS[idx % FLEET_COLORS.length];
          const distBadge = d.distanceToRestoKm != null
            ? `<span class="pill pill-open" style="font-size:11px;padding:2px 8px;">à ${d.distanceToRestoKm.toFixed(1).replace('.', ',')} km du resto (~${d.etaToRestoMin} min)</span>`
            : '<span class="pill pill-neutral" style="font-size:11px;padding:2px 8px;">GPS non partagé</span>';
          const stopsHtml = d.route?.stops?.length
            ? d.route.stops.map(s => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px 8px;background:var(--surface);border-radius:8px;margin-top:5px;font-size:12px;border:1px solid var(--border);">
                  <div>
                    <strong style="color:${col};">Étape #${s.stopIndex}</strong> • <strong>${s.orderNumber}</strong> (${esc(s.customerName)})
                    <div style="font-size:11px;color:var(--muted);">${esc(s.address)} • ${s.legKm.toFixed(1).replace('.', ',')} km • ${euro(s.total)}${s.paymentStatus === 'CASH_ON_DELIVERY' ? ' (Espèces)' : ''}</div>
                  </div>
                  <button type="button" class="btn btn-soft btn-sm" style="padding:3px 7px;font-size:11px;" onclick="adminUnassignOrder('${s.orderId}')">Retirer</button>
                </div>`).join('')
            : '<div style="font-size:12px;color:var(--muted);margin-top:6px;">Disponible — aucune commande sur lui.</div>';

          const assignPicker = unassigned.length
            ? `<div style="display:flex;gap:6px;margin-top:9px;flex-wrap:wrap;">
                <select id="assignSel-${d.id}" style="flex:1;min-width:150px;padding:6px 8px;font-size:12px;">
                  ${unassigned.map(o => `<option value="${o.id}">${o.orderNumber} — ${esc(o.customerName)} (${euro(o.total)})</option>`).join('')}
                </select>
                <button type="button" class="btn btn-brand btn-sm" onclick="adminAssignSingleToDriver('${d.id}')">Attribuer</button>
              </div>`
            : '';

          return `
            <div style="border:1px solid ${d.isRecommended ? 'var(--brand-dark)' : 'var(--border)'};border-left:4px solid ${col};background:var(--surface-2);border-radius:12px;padding:12px;margin-bottom:10px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <div>
                  <strong style="font-size:14.5px;">${esc(d.fullName)}</strong>
                  <span class="pill ${d.isOnline ? 'pill-open' : 'pill-neutral'}" style="font-size:10.5px;padding:2px 7px;margin-left:5px;">${d.isOnline ? 'En ligne' : 'Hors ligne'}</span>
                  ${d.isRecommended ? '<span class="pill pill-amber" style="font-size:10.5px;padding:2px 7px;margin-left:4px;">★ Le plus proche</span>' : ''}
                </div>
                ${distBadge}
              </div>
              <div style="font-size:12px;color:var(--muted);margin-top:4px;">
                ${d.phone ? `<a href="tel:${esc(d.phone)}" style="color:var(--brand-dark);font-weight:600;text-decoration:none;">${esc(d.phone)}</a> • ` : ''}
                <strong>${d.carriedCount}</strong> commande(s) sur lui${d.route?.totalKm ? ` • Tournée optimisée : <strong>${d.route.totalKm.toFixed(1).replace('.', ',')} km (~${d.route.totalEtaMin} min)</strong>` : ''}
              </div>
              ${stopsHtml}
              ${assignPicker}
            </div>`;
        }).join('')
      : '<p style="color:var(--muted);font-size:13px;">Aucun compte livreur configuré.</p>';
  }

  // 2. Lots intelligents regroupés par proximité géographique
  const batchBox = document.getElementById('admFleetBatchesList');
  if (batchBox) {
    const batches = f.suggestedBatches || [];
    batchBox.innerHTML = batches.length
      ? batches.map((b, i) => `
          <div style="background:rgba(21,128,61,0.08);border:1px solid rgba(21,128,61,0.28);border-radius:12px;padding:11px;margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:13.5px;color:var(--brand-dark);">Lot optimal #${i + 1} (${b.count} cmd proches)</strong>
              <span class="pill pill-open" style="font-size:11px;">${b.totalKm.toFixed(1).replace('.', ',')} km • ~${b.totalEtaMin} min</span>
            </div>
            <div style="font-size:12px;margin-top:5px;">
              Ordre optimal : <strong>${b.orderNumbers.join(' → ')}</strong>
              ${b.savedKm > 0 ? `<span style="color:var(--brand-dark);font-weight:700;"> (−${b.savedKm.toFixed(1).replace('.', ',')} km économisés)</span>` : ''}
            </div>
            ${drivers.length ? `
              <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">
                <select id="batchDrvSel-${i}" style="flex:1;min-width:140px;padding:6px 8px;font-size:12px;">
                  ${drivers.map(d => `<option value="${d.id}">${esc(d.fullName)}${d.distanceToRestoKm != null ? ` (${d.distanceToRestoKm.toFixed(1)} km)` : ''} — ${d.carriedCount} cmd</option>`).join('')}
                </select>
                <button type="button" class="btn btn-brand btn-sm" onclick="adminAssignBatch(${i})">Attribuer ce lot</button>
              </div>` : ''}
          </div>`).join('')
      : '<div style="font-size:12.5px;color:var(--muted);padding:8px 0;">Toutes les commandes livraison en cours sont déjà attribuées.</div>';
  }

  // 3. Liste des commandes individuelles non attribuées
  const unBox = document.getElementById('admFleetUnassignedList');
  if (unBox) {
    unBox.innerHTML = unassigned.length
      ? unassigned.map(o => `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid var(--border);font-size:12.5px;flex-wrap:wrap;">
            <div>
              <strong>${o.orderNumber}</strong> • ${esc(o.customerName)} (${euro(o.total)})
              <div style="font-size:11.5px;color:var(--muted);">${esc(o.address)}</div>
            </div>
            ${recDriver ? `<button type="button" class="btn btn-ink btn-sm" onclick="adminAssignOrders('${recDriver.id}',['${o.id}'])">→ ${esc(recDriver.fullName)}</button>` : ''}
          </div>`).join('')
      : '<p style="font-size:12px;color:var(--muted);">Aucune commande en attente.</p>';
  }

  initOrRefreshAdminFleetMap();
}

function initOrRefreshAdminFleetMap() {
  const el = document.getElementById('adminFleetMap');
  if (!el || el.offsetParent === null || !adminFleet) return;
  const r = adminFleet.restaurant || { lat: 49.1315, lng: 6.1710 };
  if (!adminFleetMap) {
    adminFleetMap = L.map('adminFleetMap').setView([r.lat, r.lng], 13);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(adminFleetMap);
    adminFleetLayer = L.layerGroup().addTo(adminFleetMap);
  }
  adminFleetMap.invalidateSize();
  adminFleetLayer.clearLayers();

  const bounds = [[r.lat, r.lng]];
  L.marker([r.lat, r.lng], { icon: makePinIcon('Resto', '#111317'), zIndexOffset: 900 })
    .bindPopup(`<b>${esc(r.name)}</b><br/>${esc(r.address)}`).addTo(adminFleetLayer);

  (adminFleet.drivers || []).forEach((d, idx) => {
    const col = FLEET_COLORS[idx % FLEET_COLORS.length];
    const pts = [];
    if (d.hasGps && d.location) {
      pts.push([d.location.lat, d.location.lng]);
      bounds.push([d.location.lat, d.location.lng]);
      const distTxt = d.distanceToRestoKm != null ? `${d.distanceToRestoKm.toFixed(1)} km` : 'GPS';
      L.marker([d.location.lat, d.location.lng], { icon: makePinIcon(`${d.fullName.split(' ')[0]} • ${distTxt}`, col), zIndexOffset: 800 })
        .bindPopup(`<b>${esc(d.fullName)}</b><br/>${d.carriedCount} commande(s) sur lui<br/>Distance resto : ${distTxt}`).addTo(adminFleetLayer);
    } else {
      pts.push([r.lat, r.lng]);
    }
    (d.route?.stops || []).forEach(s => {
      if (Number.isFinite(s.lat) && Number.isFinite(s.lng)) {
        pts.push([s.lat, s.lng]);
        bounds.push([s.lat, s.lng]);
        L.marker([s.lat, s.lng], { icon: makePinIcon(`#${s.stopIndex} ${s.orderNumber}`, '#1d4ed8') })
          .bindPopup(`<b>Étape #${s.stopIndex} — ${s.orderNumber}</b><br/>${esc(s.customerName)}<br/>${esc(s.address)}<br/>Livreur : ${esc(d.fullName)}`).addTo(adminFleetLayer);
      }
    });
    if (pts.length >= 2) {
      L.polyline(pts, { color: col, weight: 4, dashArray: '7,7', opacity: 0.85 }).addTo(adminFleetLayer);
    }
  });

  (adminFleet.unassignedOrders || []).forEach(o => {
    if (o.clientLat != null && o.clientLng != null) {
      bounds.push([Number(o.clientLat), Number(o.clientLng)]);
      L.marker([Number(o.clientLat), Number(o.clientLng)], { icon: makePinIcon(o.orderNumber, '#d97706') })
        .bindPopup(`<b>Non attribuée : ${o.orderNumber}</b><br/>${esc(o.customerName)}<br/>${esc(o.address)}`).addTo(adminFleetLayer);
    }
  });

  if (bounds.length >= 2 && !adminFleetMap._fittedOnce) {
    adminFleetMap._fittedOnce = true;
    try { adminFleetMap.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 }); } catch {}
  }
}

function fitAdminFleetMap() {
  if (!adminFleetMap) { initOrRefreshAdminFleetMap(); return; }
  adminFleetMap._fittedOnce = false;
  initOrRefreshAdminFleetMap();
}

async function adminAssignOrders(driverId, orderIds) {
  try {
    const r = await api('/api/admin/fleet/assign', {
      method: 'POST',
      body: JSON.stringify({ driverId, orderIds })
    });
    if (r.fleet) { adminFleet = r.fleet; renderAdminFleet(); }
    showToast(`${orderIds.length} commande(s) attribuée(s) avec itinéraire optimisé.`);
  } catch (err) { showToast(err.message); }
}

function adminAssignSingleToDriver(driverId) {
  const oid = document.getElementById(`assignSel-${driverId}`)?.value;
  if (oid) adminAssignOrders(driverId, [oid]);
}

function adminAssignBatch(batchIdx) {
  const b = adminFleet?.suggestedBatches?.[batchIdx];
  const driverId = document.getElementById(`batchDrvSel-${batchIdx}`)?.value;
  if (b && driverId) adminAssignOrders(driverId, b.orderIds);
}

async function adminUnassignOrder(orderId) {
  try {
    const r = await api('/api/admin/fleet/unassign', { method: 'POST', body: JSON.stringify({ orderId }) });
    if (r.fleet) { adminFleet = r.fleet; renderAdminFleet(); }
    showToast('Commande retirée du livreur.');
  } catch (err) { showToast(err.message); }
}

async function adminCreateDriver() {
  try {
    const r = await api('/api/admin/fleet/create-driver', {
      method: 'POST',
      body: JSON.stringify({
        fullName: document.getElementById('ndName').value.trim(),
        phone: document.getElementById('ndPhone').value.trim(),
        username: document.getElementById('ndUser').value.trim(),
        password: document.getElementById('ndPass').value
      })
    });
    ['ndName', 'ndPhone', 'ndUser', 'ndPass'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    if (r.users) { adminUsers = r.users; renderAdminUsers(); }
    if (r.fleet) { adminFleet = r.fleet; renderAdminFleet(); }
    showToast(`Livreur ${r.driver?.fullName || ''} créé.`);
  } catch (err) { showToast(err.message); }
}

// --- CAISSE, SERVICE, STATISTIQUES UBER EATS MANAGER & CALCULATEURS ---
let analyticsPeriod = 'service';

function setAnalyticsPeriod(p) {
  analyticsPeriod = String(p || 'service');
  const inp = document.getElementById('analyticsDays');
  if (inp) inp.value = analyticsPeriod;
  document.querySelectorAll('#analyticsPeriodPills .period-pill').forEach(b => {
    b.classList.toggle('active', b.dataset.p === analyticsPeriod);
  });
  loadAdminAnalytics();
}

async function loadAdminAnalytics() {
  const days = document.getElementById('analyticsDays')?.value || analyticsPeriod || 'service';
  const csvBtn = document.getElementById('exportCsvBtn');
  if (csvBtn) csvBtn.href = `/api/admin/export/orders.csv?days=${encodeURIComponent(days)}&token=${encodeURIComponent(token)}`;
  try {
    adminAnalytics = await api(`/api/admin/analytics?days=${encodeURIComponent(days)}`);
    renderAdminAnalytics();
  } catch {}
}

function openTicketZ(overridePeriod = null) {
  const p = overridePeriod || document.getElementById('analyticsDays')?.value || analyticsPeriod || 'service';
  window.open(`/api/admin/service/ticket-z?days=${encodeURIComponent(p)}&token=${encodeURIComponent(token)}`, '_blank', 'width=440,height=780');
}

async function adminStartNewService() {
  if (!confirm('Démarrer un nouveau service maintenant ?\n\nLes compteurs "Ce service" repartiront à 0,00 € à partir de maintenant, mais TOUT votre historique (24h, 7 jours, 30 jours, Excel) reste 100% conservé.')) return;
  try {
    const r = await api('/api/admin/service/start-new', { method: 'POST' });
    if (r.store) adminStore = r.store;
    if (r.stats) renderAdminStats(r.stats);
    if (r.analytics) { adminAnalytics = r.analytics; analyticsPeriod = 'service'; }
    setAnalyticsPeriod('service');
    showToast('Nouveau service démarré — compteurs remis à 0 € (historique conservé).');
  } catch (err) { showToast(err.message); }
}

function calcSyncFromPeriod(showMsg = false) {
  const a = adminAnalytics;
  if (!a) return;
  const pEl = document.getElementById('calcProdRev');
  const dEl = document.getElementById('calcDelivFees');
  if (pEl) pEl.value = Number(a.netProductRevenue || 0).toFixed(2);
  if (dEl) dEl.value = Number(a.totalDeliveryFees || 0).toFixed(2);
  recalcFinanceSimulator();
  if (showMsg) showToast(`Montants chargés depuis : ${a.periodLabel}`);
}

function recalcFinanceSimulator() {
  const prodRev = Math.max(0, Number(document.getElementById('calcProdRev')?.value) || 0);
  const delivFees = Math.max(0, Number(document.getElementById('calcDelivFees')?.value) || 0);
  const vatRate = Math.max(0, Number(document.getElementById('calcVatRate')?.value) || 0);
  const foodPct = Math.max(0, Math.min(95, Number(document.getElementById('calcFoodCostPct')?.value) || 0));
  const cardFeePct = Math.max(0, Math.min(15, Number(document.getElementById('calcCardFeePct')?.value) || 0));
  const drvMode = document.getElementById('calcDriverMode')?.value || 'fees';
  const drvFixedWrap = document.getElementById('calcDriverFixedWrap');
  if (drvFixedWrap) drvFixedWrap.style.display = drvMode === 'fixed' ? 'block' : 'none';
  const drvFixed = Math.max(0, Number(document.getElementById('calcDriverFixed')?.value) || 0);
  const otherCosts = Math.max(0, Number(document.getElementById('calcOtherCosts')?.value) || 0);

  const totalTtc = prodRev + delivFees;
  const totalHt = vatRate > 0 ? totalTtc / (1 + vatRate / 100) : totalTtc;
  const vatDue = totalTtc - totalHt;
  const foodCost = prodRev * (foodPct / 100);
  // Frais bancaires appliqués sur la part en ligne si connue, sinon estimation sur le TTC
  const a = adminAnalytics;
  const onlineShare = (a && a.totalRevenue > 0) ? (a.onlineRevenue / a.totalRevenue) : 0.7;
  const cardFees = totalTtc * onlineShare * (cardFeePct / 100);
  const driverCost = drvMode === 'fees' ? delivFees : (drvMode === 'fixed' ? drvFixed : 0);
  const totalCharges = foodCost + cardFees + driverCost + otherCosts;
  const netProfit = totalHt - totalCharges;
  const marginPct = totalHt > 0 ? Math.round((netProfit / totalHt) * 100) : 0;
  const uberComm30 = prodRev * 0.30;
  const netIfUber = netProfit - uberComm30;

  const box = document.getElementById('calcResultsGrid');
  if (!box) return;
  box.innerHTML = `
    <div class="calc-box">
      <div class="calc-lbl">CA Total TTC / HT</div>
      <div class="calc-big-val">${euro(totalTtc)}</div>
      <div style="font-size:11.5px;color:var(--muted);margin-top:3px;">HT : <strong>${euro(totalHt)}</strong> • TVA (${vatRate}%) : <strong>${euro(vatDue)}</strong></div>
    </div>
    <div class="calc-box">
      <div class="calc-lbl">Coûts estimés</div>
      <div class="calc-big-val" style="color:var(--amber);">-${euro(totalCharges)}</div>
      <div style="font-size:11px;color:var(--muted);margin-top:3px;">Matières ${euro(foodCost)} • Livr. ${euro(driverCost)} • CB ${euro(cardFees)}</div>
    </div>
    <div class="calc-box highlight">
      <div class="calc-lbl">Bénéfice Net Estimé</div>
      <div class="calc-big-val" style="color:${netProfit >= 0 ? 'var(--brand-dark)' : 'var(--danger)'};">${euro(netProfit)}</div>
      <div style="font-size:11.5px;color:var(--brand-dark);font-weight:700;margin-top:3px;">Marge nette : ${marginPct}% du CA HT</div>
    </div>
    <div class="calc-box uber">
      <div class="calc-lbl">Gain vs Uber Eats (30%)</div>
      <div class="calc-big-val" style="color:var(--brand);">+${euro(uberComm30)}</div>
      <div style="font-size:11px;color:rgba(255,255,255,0.78);margin-top:3px;">Sur Uber Eats il vous resterait ${euro(netIfUber)}</div>
    </div>
  `;
}

function recalcCashChange(quickBill = null) {
  const dueEl = document.getElementById('chgDue');
  const givEl = document.getElementById('chgGiven');
  if (quickBill !== null && givEl) givEl.value = quickBill;
  const due = Number(dueEl?.value);
  const given = Number(givEl?.value);
  const valEl = document.getElementById('chgReturnVal');
  const subEl = document.getElementById('chgReturnSub');
  if (!valEl || !subEl) return;
  if (!Number.isFinite(due) || due <= 0 || !Number.isFinite(given) || given <= 0) {
    valEl.textContent = '0,00 €';
    valEl.style.color = 'var(--brand-dark)';
    subEl.textContent = 'Saisissez le montant de la commande et le billet remis.';
    return;
  }
  const diff = Number((given - due).toFixed(2));
  if (diff < 0) {
    valEl.textContent = `Manque ${euro(Math.abs(diff))}`;
    valEl.style.color = 'var(--danger)';
    subEl.textContent = `Le client a remis ${euro(given)} pour un total de ${euro(due)}.`;
  } else if (diff === 0) {
    valEl.textContent = 'Compte exact (0,00 €)';
    valEl.style.color = 'var(--brand-dark)';
    subEl.textContent = 'Rien à rendre.';
  } else {
    valEl.textContent = euro(diff);
    valEl.style.color = 'var(--brand-dark)';
    subEl.textContent = `Billet ${euro(given)} − Commande ${euro(due)} = ${euro(diff)} à rendre.`;
  }
}

function renderAdminAnalytics() {
  const a = adminAnalytics;
  if (!a) return;
  const curP = a.period || analyticsPeriod || 'service';
  const csvBtn = document.getElementById('exportCsvBtn');
  if (csvBtn) csvBtn.href = `/api/admin/export/orders.csv?days=${encodeURIComponent(curP)}&token=${encodeURIComponent(token)}`;
  document.querySelectorAll('#analyticsPeriodPills .period-pill').forEach(b => {
    b.classList.toggle('active', b.dataset.p === curP);
  });

  const subEl = document.getElementById('analyticsPeriodSub');
  if (subEl) {
    subEl.textContent = curP === 'service' && a.serviceStartedAt
      ? `${a.periodLabel} — depuis le ${new Date(a.serviceStartedAt).toLocaleString('fr-FR')}`
      : `${a.periodLabel} — ${a.ordersCount} commande(s) validée(s)`;
  }

  document.getElementById('analyticsKpis').innerHTML = `
    <div class="fin-metric primary">
      <div class="fin-m-lbl">Total encaissé (avec livraison)</div>
      <div class="fin-big-num">${euro(a.totalRevenue)}</div>
      <div class="fin-m-sub">${a.ordersCount} commande(s) • Panier moy. ${euro(a.avgBasket)}</div>
    </div>
    <div class="fin-metric green">
      <div class="fin-m-lbl" style="color:var(--brand-dark);">Gagné hors frais de livraison</div>
      <div class="fin-big-num" style="color:var(--brand-dark);">${euro(a.netProductRevenue)}</div>
      <div class="fin-m-sub">Panier produits moy. ${euro(a.avgBasketWithoutDelivery)} • Brut ${euro(a.grossSubtotal)}</div>
    </div>
    <div class="fin-metric">
      <div class="fin-m-lbl">Frais de livraison collectés</div>
      <div class="fin-big-num" style="color:var(--blue);">${euro(a.totalDeliveryFees)}</div>
      <div class="fin-m-sub">${a.deliveryCount} livraison(s) • ${a.pickupCount} Click &amp; Collect</div>
    </div>
    <div class="fin-metric">
      <div class="fin-m-lbl">Économisé vs Uber Eats (30%)</div>
      <div class="fin-big-num" style="color:var(--brand-dark);">+${euro(a.uberEatsSaved30)}</div>
      <div class="fin-m-sub">0% de commission • TVA estimée (10%) : ${euro(a.vat10Amount)}</div>
    </div>
  `;

  const perfEl = document.getElementById('analyticsPerfStrip');
  if (perfEl) {
    perfEl.innerHTML = `
      <span class="pill pill-open">Acceptation : ${a.acceptanceRate ?? 100}%</span>
      <span class="pill pill-blue">Ponctualité : ${a.onTimeRate ?? 100}%</span>
      <span class="pill pill-neutral">Remises offertes : -${euro(a.totalDiscounts)} (Promo ${euro(a.totalPromoDiscounts || 0)} • Fidélité ${euro(a.totalLoyaltyDiscounts || 0)})</span>
      ${a.cancelledCount > 0 ? `<span class="pill pill-closed">${a.cancelledCount} refusée(s)</span>` : ''}
    `;
  }

  // Ventilation Paiements & Canaux (Barres minimalistes)
  const payEl = document.getElementById('analyticsPaymentsMeters');
  if (payEl) {
    const tot = Math.max(a.totalRevenue, 0.01);
    const pct = (v) => a.totalRevenue > 0 ? Math.round((v / tot) * 100) : 0;
    const rows = [
      { label: `CB · Apple Pay · SumUp (${a.onlineCount})`, val: a.onlineRevenue, color: '#06c167' },
      { label: `Espèces (${a.cashCount})`, val: a.cashRevenue, color: '#d97706' },
      { label: `Virements RIB (${a.ribCount || 0})`, val: a.ribRevenue || 0, color: '#2563eb' }
    ];
    const chRows = [
      { label: `Livraison à domicile (${a.deliveryCount})`, val: a.deliveryRevenue || 0, color: '#101318' },
      { label: `Click & Collect sur place (${a.pickupCount})`, val: a.pickupRevenue || 0, color: '#059669' }
    ];
    const renderMeter = r => `
      <div class="meter-row">
        <div class="meter-head"><span>${r.label}</span><strong class="num">${euro(r.val)} (${pct(r.val)}%)</strong></div>
        <div class="meter-track"><div class="meter-fill" style="width:${pct(r.val)}%;background:${r.color};"></div></div>
      </div>`;
    payEl.innerHTML = `
      <div style="margin-bottom:14px;">${rows.map(renderMeter).join('')}</div>
      <div style="border-top:1px solid var(--border);padding-top:12px;">${chRows.map(renderMeter).join('')}</div>
    `;
  }

  // Caisse par livreur (espèces à remettre en fin de service)
  const drvBox = document.getElementById('analyticsDriversTable');
  const drvTotalEl = document.getElementById('analyticsDriversTotalCash');
  const drvList = a.driverBreakdown || [];
  const totalDrvCash = drvList.reduce((s, d) => s + (d.cashToHandIn || 0), 0);
  if (drvTotalEl) drvTotalEl.textContent = `${euro(totalDrvCash)} espèces livreurs`;
  if (drvBox) {
    drvBox.innerHTML = drvList.length
      ? `<table class="fin-table">
          <thead><tr><th>Livreur</th><th class="r">Courses</th><th class="r">Frais livr.</th><th class="r">Espèces à rendre</th></tr></thead>
          <tbody>
            ${drvList.map(d => `
              <tr>
                <td><strong>${esc(d.driverName)}</strong><div style="font-size:11px;color:var(--muted);">Total porté : ${euro(d.totalCollected)}</div></td>
                <td class="r">${d.deliveriesCount}</td>
                <td class="r" style="color:var(--blue);font-weight:600;">${euro(d.deliveryFeesGenerated)}</td>
                <td class="r" style="color:${d.cashToHandIn > 0 ? 'var(--amber)' : 'var(--muted)'};font-weight:800;">${euro(d.cashToHandIn)}</td>
              </tr>`).join('')}
          </tbody>
        </table>`
      : '<p style="color:var(--muted);font-size:13px;padding:12px 0;">Aucune course attribuée à un livreur sur cette période.</p>';
  }

  // Pré-remplit automatiquement le calculateur Marge / TVA / Bénéfice avec la période affichée
  calcSyncFromPeriod(false);

  // Graphique CA empilé (Produits vert + Livraison bleu)
  const chart = document.getElementById('analyticsChart');
  if (!a.daily?.length) {
    chart.innerHTML = '<div style="width:100%;text-align:center;color:var(--muted);font-size:13px;align-self:center;">Aucune vente sur cette période.</div>';
  } else {
    const maxRev = Math.max(...a.daily.map(d => d.revenue), 1);
    chart.innerHTML = a.daily.map(d => {
      const totalH = Math.max(10, Math.round((d.revenue / maxRev) * 125));
      const feeRatio = d.revenue > 0 ? Math.min(1, (d.deliveryFees || 0) / d.revenue) : 0;
      const feeH = Math.round(totalH * feeRatio);
      const prodH = Math.max(4, totalH - feeH);
      return `
        <div class="bar-col" title="${d.date} : ${euro(d.revenue)} (Produits ${euro(d.netProducts || 0)} + Livr. ${euro(d.deliveryFees || 0)} • ${d.orders} cmd)">
          <div class="bar-val">${Math.round(d.revenue)}€</div>
          <div class="bar-stack" style="height:${totalH}px;">
            ${feeH > 0 ? `<div class="bar-seg-fee" style="height:${feeH}px;"></div>` : ''}
            <div class="bar-seg-prod" style="height:${prodH}px;"></div>
          </div>
          <div class="bar-lbl">${d.date.slice(5)}</div>
        </div>`;
    }).join('');
  }

  // Graphique Heures de pointe
  const hChart = document.getElementById('analyticsHourlyChart');
  if (hChart) {
    if (!a.hourly?.length) {
      hChart.innerHTML = '<div style="width:100%;text-align:center;color:var(--muted);font-size:13px;align-self:center;">Aucune donnée horaire sur cette période.</div>';
    } else {
      const maxOrd = Math.max(...a.hourly.map(h => h.orders), 1);
      hChart.innerHTML = a.hourly.map(h => {
        const bh = Math.max(10, Math.round((h.orders / maxOrd) * 122));
        return `
          <div class="bar-col" title="${h.hour} : ${h.orders} commande(s) (${euro(h.revenue)})">
            <div class="bar-val">${h.orders}</div>
            <div class="bar-fill" style="height:${bh}px;background:var(--ink);"></div>
            <div class="bar-lbl">${h.hour}</div>
          </div>`;
      }).join('');
    }
  }

  // Top 10 produits rentables
  document.getElementById('analyticsTopProducts').innerHTML = a.topProducts?.length
    ? a.topProducts.map((p, idx) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);font-size:13px;gap:10px;">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <span style="width:24px;height:24px;border-radius:7px;background:var(--surface-2);display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:11.5px;flex-shrink:0;">${idx + 1}</span>
            <strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(p.name)}</strong>
          </div>
          <div class="num" style="white-space:nowrap;"><strong>${p.qty}×</strong> • <span style="color:var(--brand-dark);font-weight:700;">${euro(p.revenue)}</span>${p.sharePct ? ` <span style="font-size:11px;color:var(--muted);">(${p.sharePct}%)</span>` : ''}</div>
        </div>`).join('')
    : '<p style="color:var(--muted);font-size:13px;">Aucune vente enregistrée sur cette période.</p>';
}

// --- CODES PROMO ADMIN ---
function renderAdminPromos() {
  const b = document.getElementById('admPromoBadge');
  if (b) b.textContent = adminPromos.filter(p => p.active).length;
  const box = document.getElementById('admPromosList');
  if (!box) return;
  box.innerHTML = adminPromos.length
    ? adminPromos.map(p => {
        const desc = p.type === 'percent' ? `-${p.value}%` : (p.type === 'fixed' ? `-${euro(p.value)}` : 'Livraison offerte');
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);gap:10px;flex-wrap:wrap;">
            <div>
              <strong>${esc(p.code)}</strong> <span class="pill ${p.active ? 'pill-open' : 'pill-neutral'}" style="font-size:11px;padding:2px 8px;">${desc}</span>
              <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">Utilisé ${p.usesCount}${p.maxUses > 0 ? '/' + p.maxUses : ''} fois • Min. ${euro(p.minOrder)}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-soft btn-sm" onclick="adminTogglePromo('${esc(p.code)}',${!p.active})">${p.active ? 'Mettre en pause' : 'Activer'}</button>
              <button class="btn btn-danger-soft btn-sm" onclick="adminDeletePromo('${esc(p.code)}')">${SVG.trash}</button>
            </div>
          </div>`;
      }).join('')
    : '<p style="color:var(--muted);font-size:13px;">Aucun code promo créé.</p>';
}

async function adminSavePromo() {
  try {
    const r = await api('/api/admin/promos', {
      method: 'POST',
      body: JSON.stringify({
        code: document.getElementById('prCode').value,
        type: document.getElementById('prType').value,
        value: Number(document.getElementById('prVal').value),
        minOrder: Number(document.getElementById('prMin').value),
        maxUses: Number(document.getElementById('prMax').value)
      })
    });
    adminPromos = r.promos || [];
    document.getElementById('prCode').value = '';
    renderAdminPromos();
    showToast('Code promo créé.');
  } catch (err) { showToast(err.message); }
}

async function adminTogglePromo(code, active) {
  const r = await api(`/api/admin/promos/${encodeURIComponent(code)}`, { method: 'PATCH', body: JSON.stringify({ active }) });
  adminPromos = r.promos || [];
  renderAdminPromos();
}

async function adminDeletePromo(code) {
  const r = await api(`/api/admin/promos/${encodeURIComponent(code)}`, { method: 'DELETE' });
  adminPromos = r.promos || [];
  renderAdminPromos();
  showToast('Code promo supprimé.');
}

async function adminGiftLoyalty(userId, name) {
  try {
    const r = await api(`/api/admin/users/${userId}/loyalty`, { method: 'POST', body: JSON.stringify({ delta: 100, reason: 'Cadeau +100 pts offert par Original’s' }) });
    if (r.users) adminUsers = r.users;
    renderAdminUsers();
    showToast(`+100 points fidélité offerts à ${name}.`);
  } catch (err) { showToast(err.message); }
}

function renderAdminStoreBar() {
  const st = document.getElementById('admStoreStatus');
  const btn = document.getElementById('admToggleOpenBtn');
  const sc = document.getElementById('admSchedStatus');
  const pulse = document.getElementById('admLivePulse');
  if (adminStore.isOpen) {
    st.textContent = 'Boutique ouverte — réception active'; st.style.color = 'var(--brand-dark)';
    btn.textContent = 'Fermer la boutique'; btn.className = 'btn btn-danger btn-sm';
    if (pulse) pulse.classList.remove('closed');
    sc.textContent = '';
  } else {
    st.textContent = 'Boutique fermée (commandes planifiées autorisées)'; st.style.color = 'var(--danger)';
    btn.textContent = 'Ouvrir maintenant'; btn.className = 'btn btn-brand btn-sm';
    if (pulse) pulse.classList.add('closed');
    sc.textContent = adminStore.scheduledOpenAt ? `Réouverture auto : ${new Date(adminStore.scheduledOpenAt).toLocaleString('fr-FR')}` : '';
  }
}

async function adminToggleOpen() {
  try {
    const r = await api('/api/admin/store', { method: 'PUT', body: JSON.stringify({ isOpen: !adminStore.isOpen, scheduledOpenAt: null }) });
    adminStore = r.store; renderAdminStoreBar();
    showToast(adminStore.isOpen ? 'Boutique ouverte.' : 'Boutique fermée.');
  } catch (err) { showToast(err.message); }
}

async function adminScheduleOpen() {
  const v = document.getElementById('admSchedOpenInput').value;
  if (!v) return showToast('Choisissez une date et heure d’ouverture.');
  try {
    const r = await api('/api/admin/store', { method: 'PUT', body: JSON.stringify({ isOpen: false, scheduledOpenAt: new Date(v).toISOString() }) });
    adminStore = r.store; renderAdminStoreBar();
    showToast('Ouverture automatique planifiée.');
  } catch (err) { showToast(err.message); }
}

let adminOrderFilter = 'all';
let adminOrdersLimit = 50;
let adminUsersLimit = 60;
let _admOrdRenderT = null;
let _admUsrRenderT = null;
let _admFleetRenderT = null;

function scheduleAdminOrdersRender() {
  if (_admOrdRenderT) return;
  _admOrdRenderT = setTimeout(() => { _admOrdRenderT = null; renderAdminOrders(); }, 100);
}
function scheduleAdminUsersRender() {
  if (_admUsrRenderT) return;
  _admUsrRenderT = setTimeout(() => { _admUsrRenderT = null; renderAdminUsers(); }, 150);
}
function scheduleAdminFleetRender() {
  if (_admFleetRenderT) return;
  _admFleetRenderT = setTimeout(() => { _admFleetRenderT = null; renderAdminFleet(); }, 150);
}

function setAdminOrderFilter(f) {
  adminOrderFilter = f || 'all';
  adminOrdersLimit = 50;
  document.querySelectorAll('#admOrdersFilters .filter-pill').forEach(b => {
    b.classList.toggle('active', b.dataset.of === adminOrderFilter);
  });
  renderAdminOrders();
}

function renderAdminOrders() {
  document.getElementById('admOrdBadge').textContent = adminOrders.filter(o => o.status !== 'DELIVERED' && o.status !== 'CANCELLED').length;
  const setCnt = (id, n) => { const el = document.getElementById(id); if (el) el.textContent = n; };
  const isPend = o => o.status === 'AWAITING_ACCEPTANCE' || o.status === 'PENDING_PAYMENT' || !['PAID', 'CASH_ON_DELIVERY'].includes(o.paymentStatus);
  const isKit = o => !isPend(o) && ['PREPARING', 'READY_FOR_PICKUP', 'SCHEDULED'].includes(o.status);
  const isDel = o => o.status === 'OUT_FOR_DELIVERY';
  const isDone = o => o.status === 'DELIVERED' || o.status === 'CANCELLED';

  setCnt('ofCntAll', adminOrders.length);
  setCnt('ofCntPending', adminOrders.filter(isPend).length);
  setCnt('ofCntKitchen', adminOrders.filter(isKit).length);
  setCnt('ofCntDelivery', adminOrders.filter(isDel).length);
  setCnt('ofCntDone', adminOrders.filter(isDone).length);

  const late = adminOrders.filter(o => o.status === 'PREPARING' && o.isLate);
  const lb = document.getElementById('lateAlert');
  if (late.length) {
    lb.classList.add('show');
    document.getElementById('lateAlertText').textContent = `Commande en retard : ${late.map(o => o.orderNumber).join(', ')}`;
  } else lb.classList.remove('show');

  const grid = document.getElementById('admOrdersGrid');
  const visible = adminOrders.filter(o => {
    if (adminOrderFilter === 'pending') return isPend(o);
    if (adminOrderFilter === 'kitchen') return isKit(o);
    if (adminOrderFilter === 'delivery') return isDel(o);
    if (adminOrderFilter === 'done') return isDone(o);
    return true;
  });
  if (!visible.length) {
    grid.innerHTML = `<div class="panel" style="grid-column:1/-1;text-align:center;color:var(--muted);padding:38px;">${adminOrders.length ? 'Aucune commande dans ce filtre.' : 'Aucune commande pour le moment. Les nouvelles commandes arrivent en direct ici.'}</div>`;
    return;
  }
  const sliced = visible.slice(0, adminOrdersLimit);
  grid.innerHTML = sliced.map(o => {
    const isUnpaidPending = o.status === 'PENDING_PAYMENT' || !['PAID', 'CASH_ON_DELIVERY'].includes(o.paymentStatus);
    const isWaitingAccept = !isUnpaidPending && o.status === 'AWAITING_ACCEPTANCE';
    const cls = o.status === 'DELIVERED' ? 'done'
      : o.status === 'OUT_FOR_DELIVERY' ? 'out'
      : o.status === 'READY_FOR_PICKUP' ? 'ready'
      : (isWaitingAccept || isUnpaidPending || o.isLate) ? 'late' : '';
    const badge = o.status === 'DELIVERED' ? '<span class="pill pill-open">Livrée</span>'
      : o.status === 'CANCELLED' ? '<span class="pill pill-closed">Refusée / Annulée</span>'
      : o.status === 'OUT_FOR_DELIVERY' ? '<span class="pill pill-blue">En livraison</span>'
      : o.status === 'READY_FOR_PICKUP' ? '<span class="pill pill-open">Prête au comptoir</span>'
      : isUnpaidPending ? '<span class="pill pill-closed">Non acceptée — Virement à vérifier</span>'
      : isWaitingAccept ? '<span class="pill pill-amber">À ACCEPTER</span>'
      : o.status === 'SCHEDULED' ? '<span class="pill pill-neutral">Planifiée</span>'
      : o.isLate ? '<span class="pill pill-closed">En retard</span>'
      : '<span class="pill pill-amber">En préparation</span>';
    return `
      <div class="ord-card ${cls}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div>
            <strong style="font-size:18px;">${o.orderNumber}</strong>
            <span class="pill ${o.fulfillmentType === 'pickup' ? 'pill-open' : 'pill-neutral'}" style="font-size:11px;padding:2px 8px;margin-left:6px;">${o.fulfillmentType === 'pickup' ? 'Click & Collect' : 'Livraison'}</span>
          </div>
          ${badge}
        </div>
        ${o.scheduledFor ? `<div style="background:var(--amber-soft);color:var(--amber);padding:6px 10px;border-radius:8px;font-size:12px;font-weight:700;">Planifiée : ${new Date(o.scheduledFor).toLocaleString('fr-FR')}</div>` : ''}
        ${o.driver?.name && o.fulfillmentType !== 'pickup' && o.status !== 'CANCELLED' ? `<div style="background:rgba(29,78,216,0.08);color:#1d4ed8;padding:5px 10px;border-radius:8px;font-size:12px;font-weight:700;display:flex;justify-content:space-between;align-items:center;gap:6px;"><span>Livreur : ${esc(o.driver.name)}${o.routeStopIndex ? ' • Étape #' + o.routeStopIndex : ''}</span>${o.status !== 'DELIVERED' ? `<button type="button" class="btn btn-soft btn-sm" style="padding:2px 8px;font-size:11px;" onclick="switchAdminTab('fleet')">Voir GPS</button>` : ''}</div>` : ''}
        <div style="font-size:13px;line-height:1.5;">
          <strong>${esc(o.customerName)}</strong> • <a href="tel:${esc(o.customerPhone)}" style="color:var(--brand-dark);font-weight:600;text-decoration:none;">${esc(o.customerPhone)}</a><br/>
          <span style="color:var(--muted);">${esc(o.address)} ${o.addressDetails ? '• ' + esc(o.addressDetails) : ''}</span>
          ${o.generalNotes ? `<div style="color:var(--amber);font-weight:600;margin-top:2px;">Note : ${esc(o.generalNotes)}</div>` : ''}
        </div>
        <div style="background:var(--surface-2);border-radius:10px;padding:10px;font-size:13px;">
          ${o.items.map(it => `<div style="margin-bottom:5px;"><strong>${it.qty}x ${esc(it.name)}</strong> (${euro(it.price * it.qty)})${it.instructions ? `<div style="color:var(--amber);font-size:11.5px;font-weight:600;">${esc(it.instructions)}</div>` : ''}</div>`).join('')}
          <div style="border-top:1px solid var(--border);margin-top:6px;padding-top:6px;display:flex;justify-content:space-between;font-weight:700;">
            <span>${o.paymentStatus === 'CASH_ON_DELIVERY' ? 'À encaisser en espèces' : `Total (${esc(o.paymentMethod)})`}</span><span style="color:${o.paymentStatus === 'CASH_ON_DELIVERY' ? 'var(--amber)' : 'var(--brand-dark)'};">${euro(o.total)}</span>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${isUnpaidPending && o.status !== 'CANCELLED' ? `
            <button class="btn btn-brand btn-sm" onclick="adminConfirmRevolut('${o.id}')">Argent reçu → Accepter &amp; imprimer</button>
            <button class="btn btn-danger-soft btn-sm" onclick="adminRejectOrder('${o.id}')">Refuser / Annuler</button>
          ` : isWaitingAccept ? `
            <button class="btn btn-brand btn-sm" style="flex:1;" onclick="adminAcceptOrder('${o.id}')">✓ Accepter &amp; imprimer</button>
            <button class="btn btn-danger-soft btn-sm" onclick="adminRejectOrder('${o.id}')">✕ Refuser</button>
          ` : `
            ${o.status !== 'CANCELLED' ? `<a class="btn btn-ink btn-sm" href="/ticket/${o.id}?token=${encodeURIComponent(token)}" target="_blank">${SVG.printer} Ticket WS</a>` : ''}
            ${o.status === 'PREPARING' || o.status === 'SCHEDULED' ? `<button class="btn btn-blue btn-sm" onclick="adminSetStatus('${o.id}','READY_FOR_PICKUP')">Marquer prête</button>` : ''}
            ${o.status === 'READY_FOR_PICKUP' && o.fulfillmentType !== 'pickup' ? `<button class="btn btn-soft btn-sm" onclick="adminSetStatus('${o.id}','OUT_FOR_DELIVERY')">Parti en livraison</button>` : ''}
            ${o.status !== 'DELIVERED' && o.status !== 'CANCELLED' ? `<button class="btn btn-brand btn-sm" onclick="adminSetStatus('${o.id}','DELIVERED')">Clôturer</button>` : ''}
          `}
        </div>
      </div>`;
  }).join('') + (visible.length > adminOrdersLimit
    ? `<div style="grid-column:1/-1;text-align:center;padding:10px 0;"><button type="button" class="btn btn-soft" onclick="adminOrdersLimit += 50; renderAdminOrders();">Afficher plus de commandes (${sliced.length} / ${visible.length})</button></div>`
    : '');
}

function silenceOrderAlarm(orderId) {
  unackedOrderIds.delete(orderId);
  if (unackedOrderIds.size === 0) {
    stopContinuousRing();
    document.getElementById('newOrderAlert')?.classList.remove('show');
  }
}

async function adminAcceptOrder(id) {
  try {
    const r = await api(`/api/admin/orders/${id}/accept`, { method: 'POST' });
    silenceOrderAlarm(id);
    if (r.order) {
      adminOrders = adminOrders.map(o => o.id === id ? r.order : o);
      renderAdminOrders();
      showToast(`Commande ${r.order.orderNumber} acceptée et envoyée en cuisine.`);
      if (r.order.status === 'PREPARING' && adminStore?.printer?.mode === 'browser_auto' && adminStore?.printer?.autoPrint) {
        window.open(`/ticket/${r.order.id}?autoprint=1&token=${encodeURIComponent(token)}`, '_blank', 'width=420,height=720');
      }
    }
  } catch (err) { showToast(err.message); }
}

async function adminRejectOrder(id) {
  if (!confirm('Refuser et annuler cette commande ? (Si elle a été payée en ligne sur SumUp/Stripe, le remboursement automatique sera tenté.)')) return;
  try {
    const r = await api(`/api/admin/orders/${id}/reject`, { method: 'POST' });
    silenceOrderAlarm(id);
    if (r.order) {
      adminOrders = adminOrders.map(o => o.id === id ? r.order : o);
      renderAdminOrders();
      const extra = r.refund?.attempted ? ' — ' + r.refund.message : '';
      showToast(`Commande ${r.order.orderNumber} refusée${extra}`);
    }
  } catch (err) { showToast(err.message); }
}

async function adminTestSumUp() {
  const el = document.getElementById('sumupTestResult');
  if (el) { el.style.color = 'var(--muted)'; el.textContent = 'Vérification en direct auprès de api.sumup.com...'; }
  try {
    const r = await api('/api/admin/payments/test-sumup', { method: 'POST' });
    if (el) { el.style.color = 'var(--brand-dark)'; el.textContent = '✓ ' + r.message; }
    showToast(r.message);
  } catch (err) {
    if (el) { el.style.color = 'var(--danger)'; el.textContent = '✕ ' + err.message; }
    showToast(err.message);
  }
}

async function adminSetStatus(id, status) {
  try {
    const r = await api(`/api/admin/orders/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) });
    if (r.order) {
      adminOrders = adminOrders.map(o => o.id === id ? r.order : o);
      renderAdminOrders();
      const labels = { READY_FOR_PICKUP: 'prête au comptoir', OUT_FOR_DELIVERY: 'en livraison', DELIVERED: 'clôturée' };
      showToast(`Commande ${r.order.orderNumber} marquée ${labels[status] || status}.`);
    }
  } catch (err) {
    showToast(err.message);
  }
}

async function adminConfirmRevolut(id) {
  try {
    await api(`/api/admin/orders/${id}/confirm-payment`, { method: 'POST' });
    silenceOrderAlarm(id);
    await loadAdminState();
    showToast('Virement confirmé, commande acceptée et envoyée en cuisine.');
  } catch (err) { showToast(err.message); }
}

// --- UTILISATEURS & CONTRÔLE DES PERMISSIONS ---
function renderAdminUsers() {
  const clientsOnly = adminUsers.filter(u => u.role === 'client');
  const staffOnly = adminUsers.filter(u => u.role !== 'client');
  const buyers = clientsOnly.filter(u => u.ordersCount > 0);
  const badge = document.getElementById('admUsersBadge');
  const kpi = document.getElementById('statUsersCount');
  if (badge) badge.textContent = adminUsers.length;
  if (kpi) kpi.textContent = clientsOnly.length;

  const summary = document.getElementById('admUsersSummary');
  if (summary) {
    summary.innerHTML = `
      <span class="pill pill-blue">${clientsOnly.length} client(s)</span>
      <span class="pill pill-open">${buyers.length} ayant commandé</span>
      <span class="pill pill-amber">${staffOnly.length} staff</span>
    `;
  }

  const q = (document.getElementById('admUsersSearch')?.value || '').toLowerCase().trim();
  const roleFilter = document.getElementById('admUsersRoleFilter')?.value || 'all';
  const filtered = adminUsers.filter(u => {
    if (roleFilter === 'client' && u.role !== 'client') return false;
    if (roleFilter === 'staff' && u.role === 'client') return false;
    if (!q) return true;
    return [u.fullName, u.phone, u.username, u.address, u.addressDetails].some(f => String(f || '').toLowerCase().includes(q));
  });

  const box = document.getElementById('admUsersList');
  if (!box) return;
  if (!filtered.length) {
    box.innerHTML = '<p style="text-align:center;color:var(--muted);padding:26px;">Aucun utilisateur trouvé.</p>';
    return;
  }

  const roleLabels = { admin: 'Admin', driver: 'Livreur', client: 'Client' };
  const rolePills = { admin: 'pill-amber', driver: 'pill-open', client: 'pill-blue' };
  const displayLimit = q ? 120 : adminUsersLimit;
  const slicedUsers = filtered.slice(0, displayLimit);

  box.innerHTML = slicedUsers.map(u => {
    const initial = (u.fullName || u.username || '?').trim().charAt(0).toUpperCase();
    const p = u.permissions || {};
    const chips = [];
    if (p.isBlocked) chips.push('<span class="perm-chip blocked">Compte bloqué</span>');
    else {
      if (!p.canOrder) chips.push('<span class="perm-chip blocked">Commande bloquée</span>');
      if (p.canDeliver) chips.push('<span class="perm-chip">Livraison</span>');
      if (p.canManageOrders) chips.push('<span class="perm-chip">Commandes</span>');
      if (p.canManageMenu) chips.push('<span class="perm-chip">Menu</span>');
      if (p.canManageStore) chips.push('<span class="perm-chip">Réglages</span>');
      if (p.canManageUsers) chips.push('<span class="perm-chip">Utilisateurs</span>');
    }
    const isPrimaryAdmin = u.id === 'sys-admin';
    return `
      <div class="user-row">
        <div style="display:flex;gap:12px;align-items:flex-start;flex:1;min-width:240px;">
          <div class="user-avatar">${esc(initial)}</div>
          <div style="font-size:13px;line-height:1.5;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:14.5px;">${esc(u.fullName)}</strong>
              <span class="pill ${rolePills[u.role] || 'pill-neutral'}" style="padding:2px 9px;font-size:11px;">${roleLabels[u.role] || u.role}</span>
              ${u.username && u.username !== u.phone ? `<span style="font-size:11.5px;color:var(--muted);">@${esc(u.username)}</span>` : ''}
            </div>
            <div>${u.phone ? `<a href="tel:${esc(u.phone)}" style="color:var(--brand-dark);font-weight:600;text-decoration:none;">${esc(u.phone)}</a>` : '—'} • <span style="color:var(--muted);">${esc(u.address || 'Adresse non renseignée')}${u.addressDetails ? ' (' + esc(u.addressDetails) + ')' : ''}</span></div>
            <div style="font-size:11px;color:var(--muted);">Inscrit le ${new Date(u.createdAt).toLocaleString('fr-FR')}${u.lastOrderAt ? ` • Dernière commande : ${new Date(u.lastOrderAt).toLocaleDateString('fr-FR')}` : ''}</div>
            ${chips.length ? `<div style="margin-top:4px;">${chips.join('')}</div>` : ''}
          </div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;">
          <div style="text-align:right;font-size:12px;">
            <strong>${u.ordersCount}</strong> cmd • <strong style="color:var(--brand-dark);">${euro(u.totalSpent)}</strong> • <strong>${u.loyaltyPoints || 0} pts</strong>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${u.role === 'client' ? `<button class="btn btn-soft btn-sm" onclick="adminGiftLoyalty('${u.id}','${esc(u.fullName).replace(/'/g, "\\'")}')">+100 pts</button>` : ''}
            ${!isPrimaryAdmin ? `<button class="btn btn-ink btn-sm" onclick="openUserPermModal('${u.id}')">${SVG.shield} Permissions</button>` : '<span class="pill pill-neutral" style="font-size:11px;">Compte principal</span>'}
            ${u.phone ? `<a href="tel:${esc(u.phone)}" class="btn btn-soft btn-sm">${SVG.phone}</a>` : ''}
            ${!isPrimaryAdmin && u.id !== 'sys-driver' ? `<button class="btn btn-danger-soft btn-sm" onclick="adminDeleteUser('${u.id}','${esc(u.fullName).replace(/'/g, "\\'")}')">${SVG.trash}</button>` : ''}
          </div>
        </div>
      </div>`;
  }).join('') + (filtered.length > displayLimit
    ? `<div style="text-align:center;padding:14px 0;"><button type="button" class="btn btn-soft" onclick="adminUsersLimit += 60; renderAdminUsers();">Afficher plus d’utilisateurs (${slicedUsers.length} / ${filtered.length})</button></div>`
    : '');
}

function openUserPermModal(userId) {
  const u = adminUsers.find(x => x.id === userId);
  if (!u) return;
  permTargetUserId = u.id;
  document.getElementById('permUserTitle').textContent = `Permissions — ${u.fullName}`;
  document.getElementById('permUserSub').textContent = `${u.phone || u.username} • Inscrit le ${new Date(u.createdAt).toLocaleDateString('fr-FR')}`;
  document.getElementById('permRoleSelect').value = u.role || 'client';
  const p = u.permissions || {};
  document.getElementById('pCanOrder').checked = p.canOrder !== false;
  document.getElementById('pCanReview').checked = p.canReview !== false;
  document.getElementById('pCanChat').checked = p.canChat !== false;
  document.getElementById('pCanDeliver').checked = Boolean(p.canDeliver);
  document.getElementById('pCanManageOrders').checked = Boolean(p.canManageOrders);
  document.getElementById('pCanManageMenu').checked = Boolean(p.canManageMenu);
  document.getElementById('pCanManageStore').checked = Boolean(p.canManageStore);
  document.getElementById('pCanManageUsers').checked = Boolean(p.canManageUsers);
  document.getElementById('pIsBlocked').checked = Boolean(p.isBlocked);
  document.getElementById('userPermModal').classList.add('open');
}

function applyRolePresetToPerms() {
  const role = document.getElementById('permRoleSelect').value;
  document.getElementById('pCanOrder').checked = true;
  document.getElementById('pCanReview').checked = true;
  document.getElementById('pCanChat').checked = true;
  document.getElementById('pCanDeliver').checked = (role === 'driver' || role === 'admin');
  document.getElementById('pCanManageOrders').checked = (role === 'admin');
  document.getElementById('pCanManageMenu').checked = (role === 'admin');
  document.getElementById('pCanManageStore').checked = (role === 'admin');
  document.getElementById('pCanManageUsers').checked = (role === 'admin');
  document.getElementById('pIsBlocked').checked = false;
}

async function saveUserPermissions() {
  if (!permTargetUserId) return;
  try {
    const r = await api(`/api/admin/users/${permTargetUserId}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({
        role: document.getElementById('permRoleSelect').value,
        permissions: {
          canOrder: document.getElementById('pCanOrder').checked,
          canReview: document.getElementById('pCanReview').checked,
          canChat: document.getElementById('pCanChat').checked,
          canDeliver: document.getElementById('pCanDeliver').checked,
          canManageOrders: document.getElementById('pCanManageOrders').checked,
          canManageMenu: document.getElementById('pCanManageMenu').checked,
          canManageStore: document.getElementById('pCanManageStore').checked,
          canManageUsers: document.getElementById('pCanManageUsers').checked,
          isBlocked: document.getElementById('pIsBlocked').checked
        }
      })
    });
    if (r.users) adminUsers = r.users;
    renderAdminUsers();
    closeModal('userPermModal');
    showToast('Permissions enregistrées.');
  } catch (err) { showToast(err.message); }
}

async function adminDeleteUser(userId, name) {
  if (!confirm(`Supprimer le compte "${name}" ?`)) return;
  try {
    const r = await api(`/api/admin/users/${userId}`, { method: 'DELETE' });
    adminUsers = r.users || adminUsers.filter(u => u.id !== userId);
    renderAdminUsers();
    showToast('Compte supprimé.');
  } catch (err) { showToast(err.message); }
}

// --- MENU : MODIFIER NOM / PRIX / PHOTO + RUPTURE EN 1 CLIC ---
function renderAdminMenu() {
  const q = (document.getElementById('admMenuSearch')?.value || '').toLowerCase();
  const list = menu.filter(m => !q || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q));
  document.getElementById('admMenuList').innerHTML = list.map(m => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);gap:10px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:11px;flex:1;min-width:210px;">
        <img src="${m.img}" style="width:48px;height:48px;border-radius:10px;object-fit:cover;border:1px solid var(--border);" alt="" />
        <div>
          <strong>${esc(m.name)}</strong> • ${euro(m.price)}
          <div style="font-size:11.5px;color:var(--muted);">${esc(m.category)}</div>
        </div>
      </div>
      <div style="display:flex;gap:7px;align-items:center;">
        <button class="btn btn-soft btn-sm" onclick="openEditProductModal('${m.id}')">${SVG.edit} Modifier</button>
        <button class="btn btn-sm ${m.available ? 'btn-brand' : 'btn-danger'}" onclick="adminToggleItem('${m.id}',${!m.available})">
          ${m.available ? 'En stock' : 'Rupture'}
        </button>
      </div>
    </div>`).join('');
}

async function adminToggleItem(id, available) {
  try {
    const r = await api(`/api/admin/menu/${id}/availability`, { method: 'PATCH', body: JSON.stringify({ available }) });
    if (r.menu) menu = r.menu;
    else menu = menu.map(m => m.id === id ? { ...m, available } : m);
    renderAdminMenu();
    renderMenu();
    showToast(available ? 'Produit remis en stock.' : 'Produit mis en rupture.');
  } catch (err) {
    showToast(err.message);
  }
}

function openEditProductModal(itemId) {
  const m = menu.find(x => x.id === itemId);
  if (!m) return;
  editingProductId = m.id;
  document.getElementById('epImgPrev').src = m.img || '';
  document.getElementById('epImg').value = m.img || '';
  document.getElementById('epImgFile').value = '';
  document.getElementById('epName').value = m.name || '';
  document.getElementById('epPrice').value = m.price ?? 0;
  document.getElementById('epCat').value = m.category || '';
  document.getElementById('epDesc').value = m.desc || '';
  document.getElementById('epPopular').checked = Boolean(m.popular);
  document.getElementById('epAvailable').checked = Boolean(m.available);
  document.getElementById('editProductModal').classList.add('open');
}

// Compression & upload direct d'une photo depuis téléphone ou PC
async function handleProductPhotoSelect(fileInput, targetUrlInputId, previewImgId) {
  const file = fileInput.files?.[0];
  if (!file) return;
  showToast('Envoi de la photo en cours...');
  try {
    const dataUrl = await compressImageFile(file, 900, 0.84);
    const res = await api('/api/admin/upload-image', { method: 'POST', body: JSON.stringify({ dataUrl }) });
    document.getElementById(targetUrlInputId).value = res.url;
    const prev = document.getElementById(previewImgId);
    if (prev) { prev.src = res.url; prev.style.display = 'block'; }
    showToast('Photo importée avec succès.');
  } catch (err) {
    showToast(err.message);
  }
}

function compressImageFile(file, maxWidth = 900, quality = 0.84) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire cette image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function saveEditedProduct() {
  if (!editingProductId) return;
  try {
    const r = await api(`/api/admin/menu/${editingProductId}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: document.getElementById('epName').value.trim(),
        price: Number(document.getElementById('epPrice').value),
        category: document.getElementById('epCat').value.trim(),
        desc: document.getElementById('epDesc').value.trim(),
        img: document.getElementById('epImg').value.trim(),
        popular: document.getElementById('epPopular').checked,
        available: document.getElementById('epAvailable').checked
      })
    });
    if (r.menu) menu = r.menu;
    renderAdminMenu();
    renderMenu();
    closeModal('editProductModal');
    showToast('Produit modifié et mis à jour en direct.');
  } catch (err) { showToast(err.message); }
}

async function deleteEditedProduct() {
  if (!editingProductId || !confirm('Supprimer définitivement ce produit du menu ?')) return;
  try {
    const r = await api(`/api/admin/menu/${editingProductId}`, { method: 'DELETE' });
    if (r.menu) menu = r.menu;
    renderAdminMenu();
    renderMenu();
    closeModal('editProductModal');
    showToast('Produit supprimé du catalogue.');
  } catch (err) { showToast(err.message); }
}

async function adminAddMenu() {
  try {
    const r = await api('/api/admin/menu', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('nmName').value,
        price: Number(document.getElementById('nmPrice').value),
        category: document.getElementById('nmCat').value,
        img: document.getElementById('nmImg').value || undefined,
        desc: document.getElementById('nmDesc').value
      })
    });
    if (r.menu) menu = r.menu;
    renderAdminMenu();
    renderMenu();
    ['nmName', 'nmPrice', 'nmDesc', 'nmImg', 'nmImgFile'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.getElementById('nmImgPrev').style.display = 'none';
    showToast('Produit ajouté au menu.');
  } catch (err) { showToast(err.message); }
}

// --- SONDAGES, AVIS PRIVÉS & NOTIFICATIONS ADMIN ---
function renderAdminPolls() {
  document.getElementById('admPollsList').innerHTML = adminPolls.map(p => `
    <div style="border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:10px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <strong style="font-size:13px;">${esc(p.question)}</strong>
        <button class="btn btn-danger-soft btn-sm" onclick="adminDeletePoll('${p.id}')">Supprimer</button>
      </div>
      <div style="font-size:12px;color:var(--muted);margin-top:6px;">
        ${p.options.map(o => `${esc(o.label)} : <b>${o.votes} (${o.percent}%)</b>`).join(' • ')}
      </div>
    </div>`).join('') || '<p style="color:var(--muted);font-size:13px;">Aucun sondage.</p>';

  const revBadge = document.getElementById('admRevBadge');
  if (revBadge) revBadge.textContent = reviews.length;
  const revAvg = document.getElementById('admReviewsAvg');
  if (revAvg) {
    revAvg.textContent = reviews.length ? `Moyenne : ${(reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)} / 5` : '';
  }

  document.getElementById('admReviewsList').innerHTML = reviews.map(r => `
    <div class="review-card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
        <div>
          <strong>${esc(r.authorName)}</strong>
          ${r.authorPhone ? `<a href="tel:${esc(r.authorPhone)}" style="font-size:11.5px;color:var(--brand-dark);font-weight:600;margin-left:6px;text-decoration:none;">${esc(r.authorPhone)}</a>` : ''}
          <div style="color:#eab308;font-weight:700;margin-top:2px;">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)} <span style="font-size:11.5px;color:var(--muted);font-weight:500;">${r.itemName ? '• ' + esc(r.itemName) : '• Boutique'}</span></div>
        </div>
        <button class="btn btn-soft btn-sm" onclick="adminDeleteReview('${r.id}')">${SVG.trash}</button>
      </div>
      <div style="margin-top:5px;">${esc(r.comment)}</div>
      <div style="font-size:11px;color:var(--muted);margin-top:4px;">${new Date(r.createdAt).toLocaleString('fr-FR')}</div>
    </div>`).join('') || '<p style="color:var(--muted);font-size:13px;padding:12px 0;">Aucun avis privé pour le moment.</p>';
}

async function adminDeleteReview(id) {
  try {
    const r = await api(`/api/admin/reviews/${id}`, { method: 'DELETE' });
    reviews = r.reviews || reviews.filter(x => x.id !== id);
    renderAdminPolls();
    showToast('Avis supprimé.');
  } catch (err) { showToast(err.message); }
}

async function adminCreatePoll() {
  const question = document.getElementById('npQuestion').value;
  const options = document.getElementById('npOptions').value.split('\n').map(s => s.trim()).filter(Boolean);
  try {
    await api('/api/admin/polls', { method: 'POST', body: JSON.stringify({ question, options }) });
    document.getElementById('npQuestion').value = ''; document.getElementById('npOptions').value = '';
    await loadAdminState();
    showToast('Sondage publié.');
  } catch (err) { showToast(err.message); }
}
async function adminDeletePoll(id) { await api(`/api/admin/polls/${id}`, { method: 'DELETE' }); await loadAdminState(); }

function renderAdminNotifications() {
  const badge = document.getElementById('admNotifBadge');
  if (badge) { badge.textContent = unreadNotifications; badge.style.display = unreadNotifications > 0 ? 'inline-block' : 'none'; }
  const list = document.getElementById('adminNotifList');
  if (!list) return;
  if (!adminNotifications.length) {
    list.innerHTML = '<p style="text-align:center;color:var(--muted);padding:24px;">Aucune notification pour le moment.</p>';
    return;
  }
  list.innerHTML = adminNotifications.map(n => `
    <div class="notif-item ${n.isRead ? '' : 'unread'}" onclick="handleAdminNotifClick('${n.id}','${n.type}')">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <strong style="font-size:13px;">${esc(n.title)}</strong>
        <span style="font-size:10.5px;color:var(--muted);white-space:nowrap;">${new Date(n.createdAt).toLocaleString('fr-FR')}</span>
      </div>
      <div style="font-size:12px;color:var(--muted);margin-top:4px;">${esc(n.body)}</div>
    </div>`).join('');
}

function openAdminNotifModal() { renderAdminNotifications(); document.getElementById('adminNotifModal').classList.add('open'); }
async function handleAdminNotifClick(id, type) {
  const r = await api('/api/admin/notifications/read', { method: 'POST', body: JSON.stringify({ id }) }).catch(() => null);
  if (r) { adminNotifications = r.notifications; unreadNotifications = r.unreadNotifications; renderAdminNotifications(); }
  closeModal('adminNotifModal');
  if (type === 'order') switchAdminTab('orders', document.getElementById('tabBtnOrders'));
  else if (type === 'user') switchAdminTab('users', document.getElementById('tabBtnUsers'));
  else if (type === 'review') switchAdminTab('polls', document.getElementById('tabBtnPolls'));
}
async function markAllAdminNotifsRead() {
  const r = await api('/api/admin/notifications/read', { method: 'POST', body: JSON.stringify({}) }).catch(() => null);
  if (r) { adminNotifications = r.notifications; unreadNotifications = r.unreadNotifications; renderAdminNotifications(); }
}
async function adminSendTestNotification() {
  try {
    await enableAdminAlertsAndAudio(true);
    await sendBrowserNotification('Original’s — Notification de test', 'Votre alerte commande est bien active.');
    const r = await api('/api/admin/notifications/test', { method: 'POST' });
    adminNotifications = r.notifications || adminNotifications;
    unreadNotifications = r.unreadNotifications ?? unreadNotifications;
    renderAdminNotifications();
    const ext = (r.external || []).map(x => `${x.channel}: ${x.ok ? 'OK' : 'Erreur'}`).join(' • ');
    showToast(ext ? `Notification test envoyée (${ext})` : 'Notification test envoyée.');
  } catch (err) { showToast(err.message); }
}

function renderAdminSecurity(sec) {
  if (!sec) return;
  document.getElementById('admSecBadge').textContent = sec.activeBans?.length || 0;
  document.getElementById('admBansList').innerHTML = sec.activeBans?.length
    ? sec.activeBans.map(b => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);gap:8px;">
          <div><strong>${esc(b.ip)}</strong> (${b.minutesLeft} min)<div style="font-size:11.5px;color:var(--danger);">${esc(b.reason)}</div></div>
          <button class="btn btn-soft btn-sm" onclick="adminUnbanIp('${esc(b.ip)}')">Débloquer</button>
        </div>`).join('')
    : '<p style="color:var(--brand-dark);font-weight:600;padding:10px 0;">Aucune IP bloquée.</p>';
  document.getElementById('admSecLogs').innerHTML = sec.recentLogs?.length
    ? sec.recentLogs.map(l => `
        <div style="padding:7px 0;border-bottom:1px solid var(--border);">
          <strong style="color:${l.severity === 'critical' ? 'var(--danger)' : 'var(--amber)'};">[${esc(l.type)}]</strong>
          <code>${esc(l.ip)}</code> — ${esc(l.detail)}
          <div style="font-size:10.5px;color:var(--muted);">${new Date(l.at).toLocaleString('fr-FR')}</div>
        </div>`).join('')
    : '<p style="color:var(--muted);padding:10px 0;">Aucune tentative suspecte détectée.</p>';
}
async function adminUnbanIp(ip) {
  const r = await api('/api/admin/security/unban', { method: 'POST', body: JSON.stringify({ ip }) });
  renderAdminSecurity(r.security);
  showToast('IP débloquée.');
}

// --- CARTE GPS INTERACTIVE DU RESTAURANT & DESSIN DES RAYONS DE LIVRAISON (KM / AU KM) ---
let adminZoneMap = null;
let zoneRestoMarker = null;
let zoneCircles = {};
let zoneHandles = {};
let zoneTestMarker = null;
let zoneDrawMode = 'drag'; // 'drag' | 'z1' | 'z2' | 'z3' | 'test'
let adminDeliveryPricingMode = 'zones'; // 'zones' | 'per_km'

function computePreviewDeliveryFee(distKm) {
  const z1 = Number(document.getElementById('z1Km')?.value) || 3;
  const z2 = Number(document.getElementById('z2Km')?.value) || 7;
  const z3 = Number(document.getElementById('z3Km')?.value) || 12;
  if (distKm > z3) return { outOfZone: true, fee: 0, label: `Hors zone (> ${z3} km)` };
  if (adminDeliveryPricingMode === 'per_km') {
    const base = readNumField('asDelBaseFee', 0);
    const pkm = readNumField('asDelPerKm', 0);
    const freeKm = readNumField('asDelFreeKm', 0);
    const minF = readNumField('asDelMinFee', 0);
    const maxF = readNumField('asDelMaxFee', 0);
    let fee = base + Math.max(0, distKm - freeKm) * pkm;
    if (minF > 0) fee = Math.max(minF, fee);
    if (maxF > 0) fee = Math.min(maxF, fee);
    fee = Number(fee.toFixed(2));
    return { outOfZone: false, fee, label: `${euro(fee)} (au km)` };
  }
  if (distKm <= z1) { const f = readNumField('z1Fee', 0); return { outOfZone: false, fee: f, label: `Zone 1 • ${euro(f)}` }; }
  if (distKm <= z2) { const f = readNumField('z2Fee', 0); return { outOfZone: false, fee: f, label: `Zone 2 • ${euro(f)}` }; }
  const f = readNumField('z3Fee', 0);
  return { outOfZone: false, fee: f, label: `Zone 3 • ${euro(f)}` };
}

function updatePerKmPreview() {
  const maxKm = Number(document.getElementById('z3Km')?.value) || 12;
  const lbl = document.getElementById('pkMaxKmLabel');
  if (lbl) lbl.textContent = maxKm.toFixed(1).replace('.', ',');
  const rng = document.getElementById('pkMaxKmRange');
  if (rng) rng.value = Math.min(Number(rng.max), maxKm);
  const bar = document.getElementById('perKmPreviewBar');
  if (!bar) return;
  const samples = [1, 3, 5, 8, Math.min(12, maxKm)].filter((v, i, arr) => v <= maxKm && arr.indexOf(v) === i);
  const prevMode = adminDeliveryPricingMode;
  adminDeliveryPricingMode = 'per_km';
  const chips = samples.map(km => `<strong>${km} km</strong> → ${euro(computePreviewDeliveryFee(km).fee)}`).join(' &nbsp;•&nbsp; ');
  adminDeliveryPricingMode = prevMode;
  bar.innerHTML = `<div style="color:var(--muted);font-size:11px;margin-bottom:3px;">Aperçu automatique selon la distance client :</div><div>${chips} &nbsp;•&nbsp; <span style="color:var(--danger);font-weight:700;">&gt; ${maxKm} km = Hors zone</span></div>`;
}

function setDeliveryPricingMode(mode) {
  adminDeliveryPricingMode = mode === 'per_km' ? 'per_km' : 'zones';
  document.getElementById('dpModeZones')?.classList.toggle('active', adminDeliveryPricingMode === 'zones');
  document.getElementById('dpModePerKm')?.classList.toggle('active', adminDeliveryPricingMode === 'per_km');
  const pkBox = document.getElementById('perKmPricingBox');
  const zGrid = document.getElementById('zonesCardsGrid');
  if (pkBox) pkBox.style.display = adminDeliveryPricingMode === 'per_km' ? 'block' : 'none';
  if (zGrid) zGrid.style.display = adminDeliveryPricingMode === 'per_km' ? 'none' : 'grid';
  const z1Btn = document.getElementById('zmModeZ1');
  const z2Btn = document.getElementById('zmModeZ2');
  if (z1Btn) z1Btn.style.display = adminDeliveryPricingMode === 'per_km' ? 'none' : 'inline-block';
  if (z2Btn) z2Btn.style.display = adminDeliveryPricingMode === 'per_km' ? 'none' : 'inline-block';
  const stdBtn = document.getElementById('zonePresetStdBtn');
  if (stdBtn) stdBtn.textContent = adminDeliveryPricingMode === 'per_km' ? '0,50 € / km' : '3,50 / 5 / 7 €';
  const leg = document.getElementById('zoneMapLegend');
  if (leg) {
    leg.innerHTML = adminDeliveryPricingMode === 'per_km'
      ? '<span style="color:#d97706;">● Rayon max de livraison (prix calculé automatiquement au km)</span>'
      : '<span style="color:#15803d;">● Zone 1 proche</span><span style="color:#1d4ed8;">● Zone 2 agglo</span><span style="color:#d97706;">● Zone 3 rayon max (hors cercle = hors zone)</span>';
  }
  if (adminDeliveryPricingMode === 'per_km' && (zoneDrawMode === 'z1' || zoneDrawMode === 'z2')) {
    setZoneDrawMode('drag');
  }
  updatePerKmPreview();
  if (adminZoneMap) redrawAdminZoneShapes(false);
}

function offsetPointByKm(lat, lng, km, bearingDeg) {
  const R = 6371;
  const brng = bearingDeg * Math.PI / 180;
  const lat1 = lat * Math.PI / 180;
  const lng1 = lng * Math.PI / 180;
  const d = km / R;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng));
  const lng2 = lng1 + Math.atan2(Math.sin(brng) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return [lat2 * 180 / Math.PI, lng2 * 180 / Math.PI];
}

function makeRadiusHandleIcon(label, bg) {
  return L.divIcon({
    className: 'zone-handle-pin',
    html: `<div class="zh-pill" style="background:${bg};color:#fff;font-size:11px;font-weight:800;padding:3px 8px;border-radius:999px;border:2px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.32);white-space:nowrap;cursor:ew-resize;">↔ <span class="zh-lbl">${label}</span></div>`,
    iconSize: [78, 24],
    iconAnchor: [39, 12]
  });
}

function getAdminZoneCenter() {
  const lat = Number(document.getElementById('asLat')?.value);
  const lng = Number(document.getElementById('asLng')?.value);
  return {
    lat: Number.isFinite(lat) && lat !== 0 ? lat : (adminStore?.lat || 49.1315),
    lng: Number.isFinite(lng) && lng !== 0 ? lng : (adminStore?.lng || 6.1710)
  };
}

function updateGpsCoordsLabel(lat, lng) {
  const el = document.getElementById('asGpsCoordsLabel');
  if (el) {
    el.textContent = `GPS restaurant : ${lat.toFixed(5)}, ${lng.toFixed(5)} — Glissez le point noir pour déplacer le resto, ou tirez les poignées colorées (ou cliquez sur la carte en mode Tracer) pour dessiner vos rayons en km.`;
  }
}

function setZoneDrawMode(mode) {
  zoneDrawMode = mode;
  ['drag', 'z1', 'z2', 'z3', 'test'].forEach(m => {
    const id = m === 'drag' ? 'zmModeDrag' : (m === 'test' ? 'zmModeTest' : ('zmMode' + m.toUpperCase()));
    document.getElementById(id)?.classList.toggle('active', mode === m);
  });
  const mapEl = document.getElementById('adminZoneMap');
  if (mapEl) mapEl.style.cursor = mode === 'drag' ? '' : 'crosshair';
  if (mode === 'test') {
    showToast('Cliquez sur n’importe quelle rue / ville pour calculer la distance et le tarif client.');
  } else if (mode !== 'drag') {
    const names = { z1: 'Zone 1 (Proche)', z2: 'Zone 2 (Agglo)', z3: 'Rayon Max' };
    showToast(`Cliquez sur un point de la carte pour fixer le rayon de ${names[mode]}.`);
  }
}

function setZoneInputValues(z1, z2, z3) {
  const vals = [z1, z2, z3].map(v => Math.max(0.5, Math.min(80, Math.round(Number(v) * 2) / 2)));
  vals.forEach((v, i) => {
    const idx = i + 1;
    const kmEl = document.getElementById(`z${idx}Km`);
    const rngEl = document.getElementById(`z${idx}Range`);
    const lblEl = document.getElementById(`z${idx}KmLabel`);
    if (kmEl) kmEl.value = v;
    if (rngEl) rngEl.value = Math.min(Number(rngEl.max), v);
    if (lblEl) lblEl.textContent = v.toFixed(1).replace('.', ',');
  });
}

function syncZoneRadiusFromUI(zoneIdx, rawVal, fit = false, draggingKey = null) {
  const v = Math.max(0.5, Math.min(80, Math.round((Number(rawVal) || 0.5) * 2) / 2));
  let z1 = Number(document.getElementById('z1Km')?.value) || 3;
  let z2 = Number(document.getElementById('z2Km')?.value) || 7;
  let z3 = Number(document.getElementById('z3Km')?.value) || 12;
  if (zoneIdx === 1) { z1 = v; if (z2 < z1) z2 = z1; if (z3 < z2) z3 = z2; }
  if (zoneIdx === 2) { z2 = v; if (z1 > z2) z1 = z2; if (z3 < z2) z3 = z2; }
  if (zoneIdx === 3) { z3 = v; if (z2 > z3) z2 = z3; if (z1 > z2) z1 = z2; }
  setZoneInputValues(z1, z2, z3);
  updatePerKmPreview();
  redrawAdminZoneShapes(fit, draggingKey);
}

function applyZoneFeePreset(preset) {
  if (preset === 'free') {
    document.getElementById('asFee').value = 0;
    document.getElementById('z1Fee').value = 0;
    document.getElementById('z2Fee').value = 0;
    document.getElementById('z3Fee').value = 0;
    if (document.getElementById('asDelBaseFee')) {
      document.getElementById('asDelBaseFee').value = 0;
      document.getElementById('asDelPerKm').value = 0;
      document.getElementById('asDelMinFee').value = 0;
      updatePerKmPreview();
    }
    showToast('Tarifs réglés à 0,00 € — cliquez sur Enregistrer en bas pour valider.');
  } else if (adminDeliveryPricingMode === 'per_km') {
    document.getElementById('asDelBaseFee').value = 0;
    document.getElementById('asDelPerKm').value = 0.5;
    document.getElementById('asDelFreeKm').value = 0;
    document.getElementById('asDelMinFee').value = 0;
    document.getElementById('asDelMaxFee').value = 0;
    updatePerKmPreview();
    showToast('Tarif 0,50 € / km appliqué — cliquez sur Enregistrer en bas.');
  } else {
    document.getElementById('asFee').value = 5;
    document.getElementById('z1Fee').value = 3.5;
    document.getElementById('z2Fee').value = 5;
    document.getElementById('z3Fee').value = 7;
    showToast('Tarifs 3,50 € / 5,00 € / 7,00 € appliqués — cliquez sur Enregistrer en bas.');
  }
}

function initOrRefreshAdminZoneMap() {
  const container = document.getElementById('adminZoneMap');
  if (!container || container.offsetParent === null) return;
  const { lat, lng } = getAdminZoneCenter();

  if (!adminZoneMap) {
    adminZoneMap = L.map('adminZoneMap', { scrollWheelZoom: true }).setView([lat, lng], 12);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap'
    }).addTo(adminZoneMap);

    // 3 cercles concentriques (du plus grand au plus petit pour un rendu net)
    zoneCircles.z3 = L.circle([lat, lng], { radius: 12000, color: '#d97706', weight: 2.5, fillColor: '#f59e0b', fillOpacity: 0.10, dashArray: '6,6' }).addTo(adminZoneMap);
    zoneCircles.z2 = L.circle([lat, lng], { radius: 7000, color: '#2563eb', weight: 2.5, fillColor: '#3b82f6', fillOpacity: 0.12 }).addTo(adminZoneMap);
    zoneCircles.z1 = L.circle([lat, lng], { radius: 3000, color: '#16a34a', weight: 2.5, fillColor: '#22c55e', fillOpacity: 0.18 }).addTo(adminZoneMap);

    // Marqueur déplaçable du restaurant
    zoneRestoMarker = L.marker([lat, lng], {
      icon: makePinIcon('Resto', '#111317'),
      draggable: true,
      zIndexOffset: 900
    }).addTo(adminZoneMap).bindPopup('<b>Point GPS du restaurant</b><br/>Glissez-moi pour ajuster la position exacte.');

    zoneRestoMarker.on('drag', (e) => {
      const p = e.target.getLatLng();
      document.getElementById('asLat').value = p.lat.toFixed(6);
      document.getElementById('asLng').value = p.lng.toFixed(6);
      updateGpsCoordsLabel(p.lat, p.lng);
      redrawAdminZoneShapes(false, 'resto');
    });
    zoneRestoMarker.on('dragend', async (e) => {
      const p = e.target.getLatLng();
      try {
        const rev = await api(`/api/geo/reverse?lat=${p.lat}&lng=${p.lng}`);
        if (rev?.address) document.getElementById('asAddress').value = rev.address;
      } catch {}
      showToast('Position du restaurant déplacée — cliquez sur Enregistrer en bas pour sauvegarder.');
    });

    // 3 poignées glissables sur le bord de chaque cercle pour dessiner les rayons en direct
    const handleSpecs = [
      { key: 'z1', idx: 1, bearing: 90, color: '#15803d' },
      { key: 'z2', idx: 2, bearing: 45, color: '#1d4ed8' },
      { key: 'z3', idx: 3, bearing: 135, color: '#b45309' }
    ];
    handleSpecs.forEach(spec => {
      const h = L.marker([lat, lng], {
        icon: makeRadiusHandleIcon('3 km', spec.color),
        draggable: true,
        zIndexOffset: 700 + spec.idx * 20
      }).addTo(adminZoneMap);
      h.on('drag', (e) => {
        const c = getAdminZoneCenter();
        const p = e.target.getLatLng();
        const distKm = Math.max(0.5, haversineKm(c.lat, c.lng, p.lat, p.lng));
        syncZoneRadiusFromUI(spec.idx, distKm, false, spec.key);
      });
      h.on('dragend', () => redrawAdminZoneShapes(false, null));
      zoneHandles[spec.key] = { marker: h, bearing: spec.bearing, color: spec.color };
    });

    // Clic sur la carte en mode "Tracer Z1 / Z2 / Rayon Max" ou "Tester un point"
    adminZoneMap.on('click', (e) => {
      if (zoneDrawMode === 'drag') return;
      const c = getAdminZoneCenter();
      const distKm = Number(haversineKm(c.lat, c.lng, e.latlng.lat, e.latlng.lng).toFixed(2));
      if (zoneDrawMode === 'test') {
        const res = computePreviewDeliveryFee(distKm);
        if (zoneTestMarker) adminZoneMap.removeLayer(zoneTestMarker);
        zoneTestMarker = L.marker([e.latlng.lat, e.latlng.lng], {
          icon: makePinIcon(res.outOfZone ? 'Hors zone' : euro(res.fee), res.outOfZone ? '#dc2626' : '#15803d')
        }).addTo(adminZoneMap).bindPopup(`<b>Test client</b><br/>Distance : <strong>${distKm.toFixed(1).replace('.', ',')} km</strong><br/>Tarif : <strong>${res.label}</strong>`).openPopup();
        return;
      }
      const idx = zoneDrawMode === 'z1' ? 1 : (zoneDrawMode === 'z2' ? 2 : 3);
      syncZoneRadiusFromUI(idx, Math.max(0.5, distKm), true);
      showToast(`Rayon ${idx === 3 ? 'Max' : 'Zone ' + idx} tracé à ${(Math.round(Math.max(0.5, distKm) * 2) / 2).toFixed(1).replace('.', ',')} km.`);
    });
  }

  adminZoneMap.invalidateSize();
  redrawAdminZoneShapes(true);
}

function redrawAdminZoneShapes(fit = false, draggingKey = null) {
  if (!adminZoneMap) return;
  const { lat, lng } = getAdminZoneCenter();
  const z1 = Math.max(0.5, Number(document.getElementById('z1Km')?.value) || 3);
  const z2 = Math.max(z1, Number(document.getElementById('z2Km')?.value) || 7);
  const z3 = Math.max(z2, Number(document.getElementById('z3Km')?.value) || 12);

  if (draggingKey !== 'resto') zoneRestoMarker?.setLatLng([lat, lng]);
  const isPerKm = adminDeliveryPricingMode === 'per_km';
  zoneCircles.z1?.setLatLng([lat, lng]).setRadius(z1 * 1000).setStyle({ opacity: isPerKm ? 0 : 1, fillOpacity: isPerKm ? 0 : 0.18 });
  zoneCircles.z2?.setLatLng([lat, lng]).setRadius(z2 * 1000).setStyle({ opacity: isPerKm ? 0 : 1, fillOpacity: isPerKm ? 0 : 0.12 });
  zoneCircles.z3?.setLatLng([lat, lng]).setRadius(z3 * 1000).setStyle({ opacity: 1, fillOpacity: isPerKm ? 0.14 : 0.10 });

  const mapVals = { z1, z2, z3 };
  Object.entries(zoneHandles).forEach(([k, h]) => {
    const visible = !isPerKm || k === 'z3';
    h.marker.setOpacity(visible ? 1 : 0);
    if (h.marker.getElement()) h.marker.getElement().style.pointerEvents = visible ? 'auto' : 'none';
    const km = mapVals[k];
    const lblText = `${km.toFixed(1).replace('.', ',')} km`;
    if (draggingKey === k) {
      const span = h.marker.getElement()?.querySelector('.zh-lbl');
      if (span) span.textContent = lblText;
    } else {
      const pt = offsetPointByKm(lat, lng, km, h.bearing);
      h.marker.setLatLng(pt);
      const span = h.marker.getElement()?.querySelector('.zh-lbl');
      if (span) span.textContent = lblText;
      else h.marker.setIcon(makeRadiusHandleIcon(lblText, h.color));
    }
  });

  if (fit && zoneCircles.z3) {
    try { adminZoneMap.fitBounds(zoneCircles.z3.getBounds(), { padding: [26, 26] }); } catch {}
  }
}

function fitAdminZoneMap() {
  if (!adminZoneMap) initOrRefreshAdminZoneMap();
  else { adminZoneMap.invalidateSize(); redrawAdminZoneShapes(true); }
}

async function adminLocateStoreByAddress() {
  const q = (document.getElementById('asAddress')?.value || '').trim();
  if (!q) return showToast('Indiquez l’adresse du restaurant.');
  try {
    const geo = await api(`/api/geo/search?q=${encodeURIComponent(q)}`);
    document.getElementById('asLat').value = Number(geo.lat).toFixed(6);
    document.getElementById('asLng').value = Number(geo.lng).toFixed(6);
    updateGpsCoordsLabel(Number(geo.lat), Number(geo.lng));
    initOrRefreshAdminZoneMap();
    showToast('Point du restaurant centré sur cette adresse — cliquez sur Enregistrer en bas.');
  } catch (err) { showToast(err.message); }
}

function adminLocateStoreByGps() {
  if (!navigator.geolocation) return showToast('GPS non disponible sur cet appareil.');
  showToast('Localisation GPS du restaurant en cours...');
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const lat = pos.coords.latitude, lng = pos.coords.longitude;
      document.getElementById('asLat').value = lat.toFixed(6);
      document.getElementById('asLng').value = lng.toFixed(6);
      updateGpsCoordsLabel(lat, lng);
      try {
        const rev = await api(`/api/geo/reverse?lat=${lat}&lng=${lng}`);
        if (rev?.address) document.getElementById('asAddress').value = rev.address;
      } catch {}
      initOrRefreshAdminZoneMap();
      showToast('Point GPS du restaurant détecté — cliquez sur Enregistrer en bas.');
    },
    () => showToast('Autorisez l’accès au GPS dans votre navigateur.'),
    { enableHighAccuracy: true }
  );
}

// --- RÉGLAGES & BANQUE (SUMUP / RIB / VISA / ZONES / VALIDATION MANUELLE) ---
function togglePayProviderFields() {
  const p = document.getElementById('asPayProvider')?.value;
  const allowRib = document.getElementById('asAllowBankTransfer')?.checked;
  const ribBox = document.getElementById('payBox-bank_rib');
  if (ribBox) ribBox.style.display = (p === 'bank_rib' || allowRib) ? 'block' : 'none';
  ['sumup', 'stripe'].forEach(k => {
    const el = document.getElementById('payBox-' + k);
    if (el) el.style.display = p === k ? 'block' : 'none';
  });
}

function fillAdminSettings() {
  document.getElementById('asName').value = adminStore.restaurantName || '';
  document.getElementById('asPhone').value = adminStore.phone || '';
  document.getElementById('asFee').value = adminStore.deliveryFee ?? 0;
  document.getElementById('asLate').value = adminStore.prepMinutesBeforeLate ?? 15;
  const ma = document.getElementById('asManualAccept');
  if (ma) ma.checked = !adminStore.autoAcceptOrders;

  const n = adminStore.notifications || {};
  document.getElementById('asRingtone').value = n.ringtone || 'uber_pro';
  const vol = typeof n.soundVolume === 'number' ? n.soundVolume : 1.0;
  document.getElementById('asVolume').value = vol;
  document.getElementById('asVolLabel').textContent = Math.round(vol * 100) + '%';
  document.getElementById('asRepeatRing').checked = n.repeatUntilAck !== false;
  document.getElementById('asNtfyTopic').value = n.ntfyTopic || '';
  document.getElementById('asDiscordWebhook').value = '';
  document.getElementById('asDiscordWebhook').placeholder = n.discordConfigured ? `Configuré (${n.discordMasked})` : 'https://discord.com/api/webhooks/...';
  document.getElementById('asTgToken').value = '';
  document.getElementById('asTgToken').placeholder = n.telegramConfigured ? 'Configuré' : '123456:ABC...';
  document.getElementById('asTgChatId').value = n.telegramChatId || '';
  updateBrowserNotifState();

  const provVal = ['test', 'sumup', 'bank_rib', 'stripe'].includes(adminStore.paymentProvider) ? adminStore.paymentProvider : 'test';
  document.getElementById('asPayProvider').value = provVal;
  const ac = document.getElementById('asAllowCash'); if (ac) ac.checked = adminStore.allowCashPayment !== false;
  const abt = document.getElementById('asAllowBankTransfer'); if (abt) abt.checked = Boolean(adminStore.allowBankTransfer);
  const cc = document.getElementById('asClickCollect'); if (cc) cc.checked = adminStore.clickAndCollectEnabled !== false;
  const ly = document.getElementById('asLoyalty'); if (ly) ly.checked = adminStore.loyaltyEnabled !== false;

  const zs = adminStore.deliveryZones || [{ maxKm: 3, fee: 0 }, { maxKm: 7, fee: 0 }, { maxKm: 12, fee: 0 }];
  if (document.getElementById('asAddress')) document.getElementById('asAddress').value = adminStore.address || '';
  const rLat = Number(adminStore.lat) || 49.1315;
  const rLng = Number(adminStore.lng) || 6.1710;
  if (document.getElementById('asLat')) document.getElementById('asLat').value = rLat.toFixed(6);
  if (document.getElementById('asLng')) document.getElementById('asLng').value = rLng.toFixed(6);
  updateGpsCoordsLabel(rLat, rLng);
  if (document.getElementById('z1Km')) {
    setZoneInputValues(zs[0]?.maxKm ?? 3, zs[1]?.maxKm ?? 7, zs[2]?.maxKm ?? 12);
    document.getElementById('z1Fee').value = zs[0]?.fee ?? 0;
    document.getElementById('z2Fee').value = zs[1]?.fee ?? 0;
    document.getElementById('z3Fee').value = zs[2]?.fee ?? 0;
  }
  if (document.getElementById('asDelBaseFee')) {
    document.getElementById('asDelBaseFee').value = adminStore.deliveryBaseFee ?? 0;
    document.getElementById('asDelPerKm').value = adminStore.deliveryPricePerKm ?? 0.5;
    document.getElementById('asDelFreeKm').value = adminStore.deliveryFreeRadiusKm ?? 0;
    document.getElementById('asDelMinFee').value = adminStore.deliveryMinFee ?? 0;
    document.getElementById('asDelMaxFee').value = adminStore.deliveryMaxFee ?? 0;
  }
  setDeliveryPricingMode(adminStore.deliveryPricingMode || 'zones');
  if (adminZoneMap) redrawAdminZoneShapes(false);

  document.getElementById('asSumupMerchant').value = adminStore.sumupMerchantCode || '';
  document.getElementById('asSumupKey').value = '';
  document.getElementById('asSumupKey').placeholder = adminStore.sumupConfigured ? `Clé chiffrée (${adminStore.sumupKeyMasked})` : 'sup_sk_...';
  const sks = document.getElementById('sumupKeyStatus');
  if (sks) sks.textContent = adminStore.sumupConfigured ? `SumUp prêt — clé chiffrée AES-256 (${adminStore.sumupKeyMasked})` : '';

  document.getElementById('asBankHolder').value = adminStore.bankHolderName || 'Original’s Metz';
  document.getElementById('asBankName').value = adminStore.bankName || '';
  document.getElementById('asBankIban').value = '';
  document.getElementById('asBankIban').placeholder = adminStore.bankRibConfigured ? `RIB chiffré (${adminStore.bankIbanMasked})` : 'Ex : FR76 3000 6000 0112 3456 7890 189';
  const bis = document.getElementById('bankIbanStatus');
  if (bis) bis.textContent = adminStore.bankRibConfigured ? `Enregistré en coffre-fort AES-256 : ${adminStore.bankIbanMasked}` : '';
  document.getElementById('asBankBic').value = adminStore.bankBic || '';
  document.getElementById('asBankVisaNote').value = adminStore.bankVisaPayoutNote || '';

  document.getElementById('asStripe').value = '';
  document.getElementById('asStripe').placeholder = adminStore.stripeConfigured ? `Configurée (${adminStore.stripeKeyMasked})` : 'sk_test_... ou sk_live_...';
  togglePayProviderFields();

  document.getElementById('asPrintMode').value = adminStore.printer?.mode || 'browser_auto';
  document.getElementById('asPrintHost').value = adminStore.printer?.host || '';
  document.getElementById('asPrintPort').value = adminStore.printer?.port || 9100;
  document.getElementById('asPrintWin').value = adminStore.printer?.windowsPrinterName || '';
}

function readNumField(id, fallback = 0) {
  const n = Number(document.getElementById(id)?.value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

async function adminSaveSettings() {
  try {
    const z1Km = readNumField('z1Km', 3) || 3;
    const z2Km = readNumField('z2Km', 7) || 7;
    const z3Km = readNumField('z3Km', 12) || 12;
    const r = await api('/api/admin/store', {
      method: 'PUT',
      body: JSON.stringify({
        restaurantName: document.getElementById('asName').value,
        address: document.getElementById('asAddress')?.value?.trim() || adminStore.address,
        lat: Number(document.getElementById('asLat')?.value) || adminStore.lat || 49.1315,
        lng: Number(document.getElementById('asLng')?.value) || adminStore.lng || 6.1710,
        phone: document.getElementById('asPhone').value,
        deliveryFee: readNumField('asFee', 0),
        deliveryPricingMode: adminDeliveryPricingMode,
        deliveryBaseFee: readNumField('asDelBaseFee', 0),
        deliveryPricePerKm: readNumField('asDelPerKm', 0),
        deliveryFreeRadiusKm: readNumField('asDelFreeKm', 0),
        deliveryMinFee: readNumField('asDelMinFee', 0),
        deliveryMaxFee: readNumField('asDelMaxFee', 0),
        prepMinutesBeforeLate: Number(document.getElementById('asLate').value) || 15,
        autoAcceptOrders: !(document.getElementById('asManualAccept')?.checked !== false),
        notifications: {
          ringtone: document.getElementById('asRingtone').value,
          soundVolume: Number(document.getElementById('asVolume').value),
          repeatUntilAck: document.getElementById('asRepeatRing').checked,
          ntfyTopic: document.getElementById('asNtfyTopic').value.trim(),
          discordWebhook: document.getElementById('asDiscordWebhook').value.trim(),
          telegramBotToken: document.getElementById('asTgToken').value.trim(),
          telegramChatId: document.getElementById('asTgChatId').value.trim()
        },
        paymentProvider: document.getElementById('asPayProvider').value,
        allowCashPayment: document.getElementById('asAllowCash')?.checked !== false,
        allowBankTransfer: Boolean(document.getElementById('asAllowBankTransfer')?.checked),
        clickAndCollectEnabled: document.getElementById('asClickCollect')?.checked !== false,
        loyaltyEnabled: document.getElementById('asLoyalty')?.checked !== false,
        deliveryZones: [
          { id: 'z1', name: `Metz Proche (0 – ${z1Km} km)`, maxKm: z1Km, fee: readNumField('z1Fee', 0) },
          { id: 'z2', name: `Metz Agglo (${z1Km} – ${z2Km} km)`, maxKm: z2Km, fee: readNumField('z2Fee', 0) },
          { id: 'z3', name: `Périphérie (${z2Km} – ${z3Km} km)`, maxKm: z3Km, fee: readNumField('z3Fee', 0) }
        ],
        sumupMerchantCode: document.getElementById('asSumupMerchant').value.trim(),
        sumupApiKey: document.getElementById('asSumupKey').value.trim(),
        bankHolderName: document.getElementById('asBankHolder').value.trim(),
        bankName: document.getElementById('asBankName').value.trim(),
        bankIban: document.getElementById('asBankIban').value.trim(),
        bankBic: document.getElementById('asBankBic').value.trim(),
        bankVisaPayoutNote: document.getElementById('asBankVisaNote').value.trim(),
        stripeSecretKey: document.getElementById('asStripe').value.trim(),
        printer: {
          mode: document.getElementById('asPrintMode').value,
          host: document.getElementById('asPrintHost').value.trim(),
          port: Number(document.getElementById('asPrintPort').value) || 9100,
          windowsPrinterName: document.getElementById('asPrintWin').value.trim()
        }
      })
    });
    adminStore = r.store;
    fillAdminSettings();
    renderAdminStoreBar();
    showToast('Configuration SumUp, banque & boutique enregistrée (chiffrée AES-256).');
  } catch (err) { showToast(err.message); }
}

// ==================== ESPACE LIVREUR (MULTI-COMMANDES + ITINÉRAIRE OPTIMISÉ + GPS FLOTTE) ====================
let driverFleetState = null;
let driverSelectedBatchIds = new Set();
let driverTourMap = null;
let driverTourLayer = null;
let fleetGpsWatchId = null;
let fleetSimTimer = null;

async function loadDriverOrders() {
  document.getElementById('drvListSection').style.display = 'block';
  document.getElementById('drvActiveSection').style.display = 'none';
  try {
    const state = await api('/api/driver/fleet-state');
    driverFleetState = state;
    driverOrders = [...(state.carriedOrders || []), ...(state.availableOrders || [])];
    renderDriverDashboard();
  } catch {
    const res = await api('/api/driver/orders').catch(() => ({ orders: [] }));
    driverOrders = res.orders || [];
  }
}

function renderDriverDashboard() {
  const st = driverFleetState;
  if (!st) return;

  // 1. Barre de présence GPS flotte + lien appel restaurant
  const pTxt = document.getElementById('drvFleetPresenceText');
  const pBtn = document.getElementById('drvFleetGpsBtn');
  const pPulse = document.getElementById('drvLivePulse');
  const restoTel = 'tel:' + String(store?.phone || '0699658594').replace(/\s+/g, '');
  const topCall = document.getElementById('drvTopCallRestoBtn');
  const tourCall = document.getElementById('drvTourCallRestoBtn');
  if (topCall) topCall.href = restoTel;
  if (tourCall) tourCall.href = restoTel;

  if (pTxt) {
    if (st.driver?.driverLat != null) {
      const distStr = st.driver.distanceToRestoKm != null ? ` • à ${st.driver.distanceToRestoKm.toFixed(1).replace('.', ',')} km du restaurant` : '';
      pTxt.textContent = `GPS actif (${st.driver.driverLat.toFixed(4)}, ${st.driver.driverLng.toFixed(4)})${distStr}`;
      pTxt.style.color = 'var(--brand-dark)';
      if (pPulse) pPulse.classList.remove('closed');
    } else {
      pTxt.textContent = 'Partage GPS inactif — activez-le pour être visible et optimiser votre itinéraire';
      pTxt.style.color = 'inherit';
      if (pPulse) pPulse.classList.add('closed');
    }
  }
  if (pBtn) pBtn.textContent = fleetGpsWatchId !== null ? 'GPS actif (Arrêter)' : 'Activer mon GPS';

  // 2. Ma tournée optimisée (commandes actuellement portées par ce livreur)
  const tourPanel = document.getElementById('drvTourPanel');
  const stops = st.route?.stops || [];
  if (stops.length > 0) {
    tourPanel.style.display = 'block';
    document.getElementById('drvTourTitle').textContent = `Ma tournée optimisée (${stops.length} commande${stops.length > 1 ? 's' : ''})`;
    document.getElementById('drvTourSummaryPill').textContent = `${st.route.totalKm.toFixed(1).replace('.', ',')} km • ~${st.route.totalEtaMin} min`;
    const saved = document.getElementById('drvTourSavedHint');
    if (saved) {
      saved.textContent = st.route.savedKm > 0
        ? `Itinéraire optimisé automatiquement : −${st.route.savedKm.toFixed(1).replace('.', ',')} km économisés !`
        : 'Ordre de livraison calculé du plus proche au plus optimisé depuis votre position.';
    }
    const gmBtn = document.getElementById('drvMultiGmapsBtn');
    if (gmBtn) { gmBtn.href = st.route.googleMapsMultiUrl || '#'; gmBtn.style.display = st.route.googleMapsMultiUrl ? 'inline-flex' : 'none'; }
    const wzBtn = document.getElementById('drvNextWazeBtn');
    if (wzBtn) { wzBtn.href = st.route.nextWazeUrl || '#'; wzBtn.style.display = st.route.nextWazeUrl ? 'inline-flex' : 'none'; }
    const anyNotStarted = stops.some(s => s.status !== 'OUT_FOR_DELIVERY');
    const stBtn = document.getElementById('drvStartTourBtn');
    if (stBtn) stBtn.style.display = anyNotStarted ? 'inline-flex' : 'none';

    document.getElementById('drvTourStopsList').innerHTML = stops.map(s => `
      <div style="border:1px solid var(--border);border-left:4px solid ${s.stopIndex === 1 ? '#16a34a' : '#2563eb'};border-radius:12px;padding:12px;margin-bottom:9px;background:var(--surface-2);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div>
            <span class="pill ${s.stopIndex === 1 ? 'pill-open' : 'pill-blue'}" style="font-size:11px;padding:2px 8px;">Étape #${s.stopIndex}</span>
            <strong style="margin-left:6px;">${s.orderNumber} — ${esc(s.customerName)}</strong>
          </div>
          <span style="font-size:12px;font-weight:700;color:var(--brand-dark);">+${s.legKm.toFixed(1).replace('.', ',')} km • ~${s.etaMinutes} min</span>
        </div>
        <div style="font-size:12.5px;color:var(--muted);margin-top:4px;">${esc(s.address)}${s.addressDetails ? ' • ' + esc(s.addressDetails) : ''}</div>
        <div style="font-size:12px;margin-top:4px;">
          ${s.items.map(i => `${i.qty}x ${esc(i.name)}`).join(', ')} •
          <strong style="color:${s.paymentStatus === 'CASH_ON_DELIVERY' ? 'var(--amber)' : 'var(--brand-dark)'};">${euro(s.total)}${s.paymentStatus === 'CASH_ON_DELIVERY' ? ' — À ENCAISSER EN ESPÈCES' : ' (PAYÉ)'}</strong>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px;">
          <a href="${s.wazeUrl}" target="_blank" class="btn btn-blue btn-sm">Waze</a>
          <a href="tel:${esc(String(s.customerPhone || '').replace(/\s+/g, ''))}" class="btn btn-soft btn-sm">Appeler client</a>
          <button type="button" class="btn btn-ink btn-sm" onclick="loadDriverOrderByTicket('${s.ticketQrToken}')">Message client</button>
          <a href="${restoTel}" class="btn btn-ghost btn-sm">Appeler resto</a>
          <button type="button" class="btn btn-brand btn-sm" onclick="driverCompleteStopQuick('${s.clientQrToken}','${s.orderNumber}')">✓ Livrée</button>
        </div>
      </div>`).join('');

    setTimeout(renderDriverTourMap, 60);
  } else {
    tourPanel.style.display = 'none';
  }

  // 3. Lot optimal recommandé par l'algorithme
  const sugBox = document.getElementById('drvSuggestedBatchBox');
  const bestBatch = st.suggestedBatches?.[0];
  if (sugBox) {
    if (bestBatch && bestBatch.count > 0) {
      sugBox.innerHTML = `
        <div style="background:rgba(21,128,61,0.08);border:1px solid rgba(21,128,61,0.28);border-radius:12px;padding:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div style="font-size:12.5px;">
            <strong style="color:var(--brand-dark);">Algo proximité : ${bestBatch.count} commande${bestBatch.count > 1 ? 's' : ''} les plus proches (${bestBatch.orderNumbers.join(' → ')})</strong>
            <div style="color:var(--muted);margin-top:2px;">Tournée estimée : ${bestBatch.totalKm.toFixed(1).replace('.', ',')} km (~${bestBatch.totalEtaMin} min)${bestBatch.savedKm > 0 ? ` • −${bestBatch.savedKm.toFixed(1)} km économisés` : ''}</div>
          </div>
          <button type="button" class="btn btn-brand btn-sm" onclick="driverTakeAutoBatch()">Prendre ce lot optimal</button>
        </div>`;
    } else {
      sugBox.innerHTML = '';
    }
  }

  // 4. Liste à cases à cocher des commandes disponibles (multi-sélection)
  const avail = st.availableOrders || [];
  const validIds = new Set(avail.map(o => o.id));
  for (const id of [...driverSelectedBatchIds]) { if (!validIds.has(id)) driverSelectedBatchIds.delete(id); }

  const box = document.getElementById('drvOrdersList');
  box.innerHTML = avail.length
    ? avail.map(o => {
        const checked = driverSelectedBatchIds.has(o.id);
        return `
          <div style="border:1px solid ${checked ? 'var(--brand-dark)' : 'var(--border)'};background:${checked ? 'rgba(21,128,61,0.06)' : 'transparent'};border-radius:12px;padding:12px;margin-bottom:9px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <label style="display:flex;align-items:flex-start;gap:10px;cursor:pointer;margin:0;flex:1;min-width:210px;">
              <input type="checkbox" style="width:18px;height:18px;margin-top:2px;" ${checked ? 'checked' : ''} onchange="driverToggleOrderPick('${o.id}', this.checked)" />
              <div>
                <strong>${o.orderNumber} — ${esc(o.customerName)}</strong>
                <span class="pill ${o.status === 'READY_FOR_PICKUP' ? 'pill-open' : 'pill-amber'}" style="font-size:10.5px;padding:2px 7px;margin-left:5px;">${o.status === 'READY_FOR_PICKUP' ? 'Prête' : 'En préparation'}</span>
                <div style="font-size:12px;color:var(--muted);margin-top:2px;">${esc(o.address)} • ${euro(o.total)}${o.paymentStatus === 'CASH_ON_DELIVERY' ? ' (Espèces)' : ''}</div>
              </div>
            </label>
            <button type="button" class="btn btn-soft btn-sm" onclick="loadDriverOrderByTicket('${o.ticketQrToken}')">Ouvrir →</button>
          </div>`;
      }).join('')
    : '<p style="text-align:center;color:var(--muted);padding:18px;">Aucune nouvelle commande libre au restaurant.</p>';

  updateDriverBatchActionBar();
}

function driverToggleOrderPick(orderId, checked) {
  if (checked) driverSelectedBatchIds.add(orderId);
  else driverSelectedBatchIds.delete(orderId);
  renderDriverDashboard();
}

function updateDriverBatchActionBar() {
  const bar = document.getElementById('drvBatchActionBar');
  const lbl = document.getElementById('drvSelectedCountLabel');
  const n = driverSelectedBatchIds.size;
  if (bar) bar.style.display = n > 0 ? 'flex' : 'none';
  if (lbl) lbl.textContent = `${n} commande${n > 1 ? 's' : ''} sélectionnée${n > 1 ? 's' : ''}`;
}

async function driverTakeAutoBatch() {
  try {
    driverFleetState = await api('/api/driver/take-batch', { method: 'POST', body: JSON.stringify({ autoClosest: true, startNow: false }) });
    driverSelectedBatchIds.clear();
    renderDriverDashboard();
    showToast('Lot optimal pris en charge — itinéraire calculé !');
  } catch (err) { showToast(err.message); }
}

async function driverTakeSelectedBatch() {
  if (!driverSelectedBatchIds.size) return;
  try {
    driverFleetState = await api('/api/driver/take-batch', {
      method: 'POST',
      body: JSON.stringify({ orderIds: [...driverSelectedBatchIds], startNow: false })
    });
    driverSelectedBatchIds.clear();
    renderDriverDashboard();
    showToast('Commandes ajoutées à votre tournée optimisée.');
  } catch (err) { showToast(err.message); }
}

async function driverStartFullTour() {
  try {
    driverFleetState = await api('/api/driver/start-tour', { method: 'POST' });
    renderDriverDashboard();
    showToast('Tournée démarrée — tous les clients ont été notifiés !');
    if (fleetGpsWatchId === null && navigator.geolocation) driverToggleFleetGps();
  } catch (err) { showToast(err.message); }
}

async function driverCompleteStopQuick(clientQrToken, orderNum) {
  if (!confirm(`Confirmer que la commande ${orderNum} a bien été livrée ?`)) return;
  try {
    await api(`/api/driver/complete/${clientQrToken}`, { method: 'POST' });
    showToast(`Commande ${orderNum} livrée — itinéraire recalculé.`);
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
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(driverTourMap);
    driverTourLayer = L.layerGroup().addTo(driverTourMap);
  }
  driverTourMap.invalidateSize();
  driverTourLayer.clearLayers();

  const pts = [];
  L.marker([r.lat, r.lng], { icon: makePinIcon('Resto', '#111317') }).addTo(driverTourLayer);
  const orig = st.route.origin || r;
  pts.push([orig.lat, orig.lng]);
  if (st.driver?.driverLat != null) {
    L.marker([st.driver.driverLat, st.driver.driverLng], { icon: makePinIcon('Moi', '#15803d'), zIndexOffset: 900 }).addTo(driverTourLayer);
  }
  st.route.stops.forEach(s => {
    if (Number.isFinite(s.lat) && Number.isFinite(s.lng)) {
      pts.push([s.lat, s.lng]);
      L.marker([s.lat, s.lng], { icon: makePinIcon(`#${s.stopIndex} ${s.orderNumber}`, s.stopIndex === 1 ? '#16a34a' : '#1d4ed8') })
        .bindPopup(`<b>Étape #${s.stopIndex} — ${s.orderNumber}</b><br/>${esc(s.customerName)}<br/>${esc(s.address)}`).addTo(driverTourLayer);
    }
  });
  if (pts.length >= 2) {
    L.polyline(pts, { color: '#15803d', weight: 4, dashArray: '8,7' }).addTo(driverTourLayer);
    try { driverTourMap.fitBounds(pts, { padding: [32, 32], maxZoom: 15 }); } catch {}
  }
}

function driverToggleFleetGps() {
  if (fleetGpsWatchId !== null) {
    navigator.geolocation.clearWatch(fleetGpsWatchId);
    fleetGpsWatchId = null;
    api('/api/driver/presence', { method: 'POST', body: JSON.stringify({ online: false }) }).catch(() => {});
    renderDriverDashboard();
    showToast('Partage GPS flotte arrêté.');
    return;
  }
  if (!navigator.geolocation) { showToast('GPS non disponible sur cet appareil.'); return; }
  showToast('Activation du GPS en direct...');
  fleetGpsWatchId = navigator.geolocation.watchPosition(
    async (pos) => {
      try {
        driverFleetState = await api('/api/driver/presence', {
          method: 'POST',
          body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude, online: true })
        });
        renderDriverDashboard();
      } catch {}
    },
    (err) => showToast('Autorisez le GPS : ' + err.message),
    { enableHighAccuracy: true, maximumAge: 4000 }
  );
}

function driverToggleFleetSimGps() {
  const btn = document.getElementById('drvFleetSimBtn');
  if (fleetSimTimer) {
    clearInterval(fleetSimTimer);
    fleetSimTimer = null;
    if (btn) btn.textContent = 'Simuler GPS (Test PC)';
    return;
  }
  if (btn) btn.textContent = 'Arrêter simu GPS';
  let lat = (driverFleetState?.restaurant?.lat || 49.1315) + 0.004;
  let lng = (driverFleetState?.restaurant?.lng || 6.1710) + 0.004;
  const tick = async () => {
    const first = driverFleetState?.route?.stops?.[0];
    const tLat = first?.lat || (driverFleetState?.restaurant?.lat || 49.1315);
    const tLng = first?.lng || (driverFleetState?.restaurant?.lng || 6.1710);
    lat += (tLat - lat) * 0.2;
    lng += (tLng - lng) * 0.2;
    try {
      driverFleetState = await api('/api/driver/presence', { method: 'POST', body: JSON.stringify({ lat, lng, online: true }) });
      renderDriverDashboard();
    } catch {}
  };
  tick();
  fleetSimTimer = setInterval(tick, 3000);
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
  history.replaceState({}, '', '/');
  loadDriverOrders();
}

function switchDriverMapMode(mode) {
  driverMapMode = mode;
  document.getElementById('dMapTabWaze').classList.toggle('active', mode === 'waze');
  document.getElementById('dMapTabLive').classList.toggle('active', mode === 'osm');
  document.getElementById('driverWazeWrap').style.display = mode === 'waze' ? 'block' : 'none';
  document.getElementById('driverMap').style.display = mode === 'osm' ? 'block' : 'none';
  if (mode === 'waze') {
    const lat = activeDriverOrder?.clientLat || store?.lat || 49.1315;
    const lng = activeDriverOrder?.clientLng || store?.lng || 6.1710;
    document.getElementById('driverWazeFrame').src = buildWazeEmbedUrl(lat, lng, 15);
  } else {
    initDriverMap();
  }
}

function initDriverMap() {
  if (driverMap) { driverMap.remove(); driverMap = null; }
  const rLat = store?.lat || 49.1315, rLng = store?.lng || 6.1710;
  driverMap = L.map('driverMap').setView([rLat, rLng], 14);
  L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(driverMap);
  L.marker([rLat, rLng], { icon: makePinIcon('Resto', '#141517') }).addTo(driverMap);
  dHomeMarker = null; dDriverMarker = null; dRouteLine = null;
  if (activeDriverOrder?.clientLat && activeDriverOrder?.clientLng) {
    dHomeMarker = L.marker([activeDriverOrder.clientLat, activeDriverOrder.clientLng], { icon: makePinIcon('Client', '#1d4ed8') }).addTo(driverMap);
    driverMap.fitBounds([[rLat, rLng], [activeDriverOrder.clientLat, activeDriverOrder.clientLng]], { padding: [40, 40] });
  }
  setTimeout(() => driverMap && driverMap.invalidateSize(), 120);
}

function renderDriverActiveOrder() {
  const o = activeDriverOrder;
  if (!o) return;
  document.getElementById('drvOrdTitle').textContent = `${o.orderNumber} — ${o.customerName}`;
  const b = document.getElementById('drvOrdBadge');
  const startBtn = document.getElementById('drvStartBtn');
  if (o.status === 'DELIVERED') {
    b.textContent = 'Livrée'; b.className = 'pill pill-open'; startBtn.style.display = 'none';
  } else if (o.status === 'OUT_FOR_DELIVERY') {
    b.textContent = 'En livraison'; b.className = 'pill pill-blue';
    startBtn.textContent = 'Réactiver le GPS en direct';
    document.getElementById('drvSimGpsBtn').style.display = 'inline-flex';
  } else {
    b.textContent = 'À récupérer'; b.className = 'pill pill-amber';
    startBtn.style.display = 'inline-flex';
  }

  document.getElementById('drvOrdInfo').innerHTML = `
    <div><strong>Client :</strong> ${esc(o.customerName)} (${esc(o.customerPhone)})</div>
    <div><strong>Adresse :</strong> ${esc(o.address)} ${o.addressDetails ? '• ' + esc(o.addressDetails) : ''}</div>
    ${o.generalNotes ? `<div style="color:var(--amber);font-weight:600;">Note : ${esc(o.generalNotes)}</div>` : ''}
    <div style="margin-top:6px;font-size:12px;color:var(--muted);">${o.items.map(i => `${i.qty}x ${esc(i.name)}`).join(', ')} • <strong style="color:${o.paymentStatus === 'CASH_ON_DELIVERY' ? 'var(--amber)' : 'inherit'};">${euro(o.total)}${o.paymentStatus === 'CASH_ON_DELIVERY' ? ' — À ENCAISSER EN ESPÈCES' : ' (PAYÉ)'}</strong></div>
  `;
  document.getElementById('drvWazeBtn').href = (o.clientLat && o.clientLng)
    ? `https://waze.com/ul?ll=${o.clientLat},${o.clientLng}&navigate=yes`
    : `https://waze.com/ul?q=${encodeURIComponent(o.address)}&navigate=yes`;
  document.getElementById('drvCallClientBtn').href = 'tel:' + String(o.customerPhone || '').replace(/\s+/g, '');
  document.getElementById('drvCallRestoBtn').href = 'tel:' + String(o.restaurantPhone || store?.phone || '').replace(/\s+/g, '');
  renderChatFeed('drvChatFeed', o.messages, 'driver');
}

async function driverStartWithGps() {
  if (!activeDriverOrder) return;
  const res = await api(`/api/driver/scan-ticket/${activeDriverOrder.ticketQrToken}`, {
    method: 'POST',
    body: JSON.stringify({ driverName: user.fullName, driverPhone: user.phone })
  });
  activeDriverOrder = res.order;
  renderDriverActiveOrder();
  showToast('Course démarrée — le client a été notifié.');
  if (!navigator.geolocation) {
    document.getElementById('drvGpsStatus').textContent = 'GPS indisponible sur cet appareil.';
    return;
  }
  document.getElementById('drvGpsStatus').textContent = 'Autorisation GPS en cours...';
  if (gpsWatchId !== null) navigator.geolocation.clearWatch(gpsWatchId);
  gpsWatchId = navigator.geolocation.watchPosition(
    async pos => { await pushDriverLocation(pos.coords.latitude, pos.coords.longitude); },
    err => { document.getElementById('drvGpsStatus').textContent = `Autorisez le GPS (${err.message}).`; },
    { enableHighAccuracy: true, maximumAge: 3000 }
  );
}

async function pushDriverLocation(lat, lng) {
  if (!activeDriverOrder) return;
  await api(`/api/driver/location/${activeDriverOrder.ticketQrToken}`, { method: 'POST', body: JSON.stringify({ lat, lng }) });
  document.getElementById('drvGpsStatus').textContent = `GPS actif (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
  if (driverMapMode === 'osm' && driverMap) {
    const ll = [lat, lng];
    if (!dDriverMarker) dDriverMarker = L.marker(ll, { icon: makePinIcon('Livreur', '#15803d') }).addTo(driverMap);
    else dDriverMarker.setLatLng(ll);
    if (activeDriverOrder.clientLat && activeDriverOrder.clientLng) {
      const dest = [activeDriverOrder.clientLat, activeDriverOrder.clientLng];
      if (dRouteLine) dRouteLine.setLatLngs([ll, dest]);
      else dRouteLine = L.polyline([ll, dest], { color: '#15803d', weight: 4, dashArray: '8,8' }).addTo(driverMap);
    }
  }
}

function driverToggleSimGps() {
  if (simGpsTimer) { clearInterval(simGpsTimer); simGpsTimer = null; document.getElementById('drvSimGpsBtn').textContent = 'Simuler trajet GPS (Test PC)'; return; }
  let lat = store?.lat || 49.1315, lng = store?.lng || 6.1710;
  const tLat = activeDriverOrder?.clientLat || 49.1193, tLng = activeDriverOrder?.clientLng || 6.1757;
  let step = 0;
  document.getElementById('drvSimGpsBtn').textContent = 'Arrêter la simulation GPS';
  const tick = () => { step = Math.min(1, step + 0.12); pushDriverLocation(lat + (tLat - lat) * step, lng + (tLng - lng) * step); };
  tick();
  simGpsTimer = setInterval(tick, 2500);
}

async function driverQuickMsg(txt) { document.getElementById('drvChatInput').value = txt; await sendDriverChat(); }
async function sendDriverChat() {
  const inp = document.getElementById('drvChatInput');
  const text = inp.value.trim();
  if (!text || !activeDriverOrder) return;
  inp.value = '';
  const r = await api(`/api/orders/${activeDriverOrder.id}/messages`, { method: 'POST', body: JSON.stringify({ text }) });
  if (r.message && !activeDriverOrder.messages.some(m => m.id === r.message.id)) {
    activeDriverOrder.messages.push(r.message);
    renderChatFeed('drvChatFeed', activeDriverOrder.messages, 'driver');
  }
}
async function driverCompleteOrder() { if (activeDriverOrder) await completeOrderByClientToken(activeDriverOrder.clientQrToken); }
async function completeOrderByClientToken(clientToken) {
  const res = await api(`/api/driver/complete/${clientToken}`, { method: 'POST' });
  activeDriverOrder = res.order;
  if (simGpsTimer) { clearInterval(simGpsTimer); simGpsTimer = null; }
  if (gpsWatchId !== null) { navigator.geolocation.clearWatch(gpsWatchId); gpsWatchId = null; }
  renderDriverActiveOrder();
  showToast('Commande clôturée.');
}

async function driverScanAndAddTicket(ticketToken) {
  try {
    const res = await api(`/api/driver/scan-ticket/${encodeURIComponent(ticketToken)}`, {
      method: 'POST',
      body: JSON.stringify({ driverName: user?.fullName, driverPhone: user?.phone })
    });
    if (res.fleetState) {
      driverFleetState = res.fleetState;
      driverOrders = [...(res.fleetState.carriedOrders || []), ...(res.fleetState.availableOrders || [])];
      document.getElementById('drvListSection').style.display = 'block';
      document.getElementById('drvActiveSection').style.display = 'none';
      renderDriverDashboard();
    } else {
      await loadDriverOrders();
    }
    const nStops = driverFleetState?.route?.stops?.length || 1;
    showToast(`Ticket ${res.order?.orderNumber || ''} scanné ! Itinéraire optimisé mis à jour (${nStops} étape${nStops > 1 ? 's' : ''}).`);
    if (fleetGpsWatchId === null && navigator.geolocation) driverToggleFleetGps();
  } catch (err) {
    showToast(err.message);
  }
}

async function driverToggleCamera(mode) {
  const targetId = mode === 'ticket' ? 'drvQrTicket' : 'drvQrClient';
  const mainBtn = document.getElementById('drvScanMainBtn');
  if (html5Qr) {
    await html5Qr.stop().catch(() => {});
    html5Qr = null;
    document.getElementById(targetId).innerHTML = '';
    if (mode === 'ticket' && mainBtn) mainBtn.textContent = 'Scanner un QR Code';
    return;
  }
  try {
    if (mode === 'ticket' && mainBtn) mainBtn.textContent = 'Fermer la caméra';
    html5Qr = new Html5Qrcode(targetId);
    await html5Qr.start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 }, async (decoded) => {
      await html5Qr.stop().catch(() => {});
      html5Qr = null;
      document.getElementById(targetId).innerHTML = '';
      if (mode === 'ticket' && mainBtn) mainBtn.textContent = 'Scanner un QR Code';
      try {
        const u = new URL(decoded);
        if (u.searchParams.get('ticket')) await driverScanAndAddTicket(u.searchParams.get('ticket'));
        else if (u.searchParams.get('complete')) {
          await completeOrderByClientToken(u.searchParams.get('complete'));
          await loadDriverOrders();
        }
      } catch { showToast('QR lu : ' + decoded); }
    });
  } catch (err) {
    if (mode === 'ticket' && mainBtn) mainBtn.textContent = 'Scanner un QR Code';
    showToast('Caméra indisponible : ' + err);
  }
}

// --- TEMPS RÉEL (SSE HAUTE CHARGE + PAUSE ONGLET ARRIÈRE-PLAN) ---
let _publicSsePauseTimer = null;
function connectPublicSSE() {
  if (publicSSE) publicSSE.close();
  publicSSE = new EventSource('/api/events?channels=public');
  publicSSE.addEventListener('store_updated', e => { store = JSON.parse(e.data).store; renderStoreHero(); renderNavbar(); });
  publicSSE.addEventListener('menu_updated', e => { menu = JSON.parse(e.data).menu; renderMenu(); if (hasAdminAccess(user)) renderAdminMenu(); });
  publicSSE.addEventListener('polls_updated', e => {
    const incoming = JSON.parse(e.data).polls;
    polls = incoming.map(np => ({ ...np, userVote: polls.find(op => op.id === np.id)?.userVote ?? null }));
    renderPolls();
  });
}

document.addEventListener('visibilitychange', () => {
  if (hasAdminAccess(user) || hasDriverAccess(user)) return;
  if (document.hidden) {
    if (_publicSsePauseTimer) clearTimeout(_publicSsePauseTimer);
    _publicSsePauseTimer = setTimeout(() => {
      if (document.hidden && publicSSE) { publicSSE.close(); publicSSE = null; }
    }, 20000);
  } else {
    if (_publicSsePauseTimer) { clearTimeout(_publicSsePauseTimer); _publicSsePauseTimer = null; }
    if (!publicSSE) connectPublicSSE();
  }
});

function connectRoleSSE(roleChannel) {
  if (roleSSE) roleSSE.close();
  roleSSE = new EventSource(`/api/events?channels=${roleChannel}&token=${encodeURIComponent(token)}`);
  if (roleChannel === 'admin') {
    roleSSE.addEventListener('order_pending_payment', e => {
      const { order, notification, unreadNotifications: uc, users: updatedUsers } = JSON.parse(e.data);
      adminOrders = [order, ...adminOrders.filter(o => o.id !== order.id)].slice(0, 250);
      if (updatedUsers) { adminUsers = updatedUsers; scheduleAdminUsersRender(); }
      if (notification) {
        adminNotifications = [notification, ...adminNotifications.filter(n => n.id !== notification.id)].slice(0, 100);
        unreadNotifications = uc ?? (unreadNotifications + 1);
        renderAdminNotifications();
      }
      scheduleAdminOrdersRender();
      showToast(`Virement RIB en attente (${order.orderNumber}) — non acceptée tant que l’argent n’est pas vérifié.`);
    });
    roleSSE.addEventListener('order_new', e => {
      const { order, stats, notification, unreadNotifications: uc, users: updatedUsers } = JSON.parse(e.data);
      adminOrders = [order, ...adminOrders.filter(o => o.id !== order.id)].slice(0, 250);
      if (stats) renderAdminStats(stats);
      if (updatedUsers) {
        adminUsers = updatedUsers;
        scheduleAdminUsersRender();
      } else if (order?.userId) {
        const u = adminUsers.find(x => x.id === order.userId);
        if (u) {
          u.ordersCount = (u.ordersCount || 0) + 1;
          u.totalSpent = Number(((u.totalSpent || 0) + Number(order.total || 0)).toFixed(2));
          u.lastOrderAt = order.createdAt;
          scheduleAdminUsersRender();
        }
      }
      if (notification) {
        adminNotifications = [notification, ...adminNotifications.filter(n => n.id !== notification.id)].slice(0, 100);
        unreadNotifications = uc ?? (unreadNotifications + 1);
        renderAdminNotifications();
      }
      scheduleAdminOrdersRender();
      triggerNewOrderAlert(order);
      showToast(order.status === 'AWAITING_ACCEPTANCE'
        ? `Nouvelle commande À ACCEPTER : ${order.orderNumber} (${euro(order.total)})`
        : `Nouvelle commande ${order.orderNumber} (${euro(order.total)})`);
      // N'imprime JAMAIS avant acceptation manuelle !
      if (order.status === 'PREPARING' && adminStore?.printer?.mode === 'browser_auto' && adminStore?.printer?.autoPrint) {
        window.open(`/ticket/${order.id}?autoprint=1&token=${encodeURIComponent(token)}`, '_blank', 'width=420,height=720');
      }
    });
    roleSSE.addEventListener('user_registered', e => {
      const { user: newUser, users: updatedUsers, notification, unreadNotifications: uc } = JSON.parse(e.data);
      if (updatedUsers) {
        adminUsers = updatedUsers;
        scheduleAdminUsersRender();
      } else if (newUser) {
        adminUsers = [newUser, ...adminUsers.filter(u => u.id !== newUser.id)];
        scheduleAdminUsersRender();
      }
      if (notification) {
        adminNotifications = [notification, ...adminNotifications.filter(n => n.id !== notification.id)].slice(0, 100);
        unreadNotifications = uc ?? (unreadNotifications + 1);
        renderAdminNotifications();
      }
      showToast(`Nouveau client inscrit : ${newUser?.fullName || ''}`);
    });
    roleSSE.addEventListener('users_updated', e => { adminUsers = JSON.parse(e.data).users || adminUsers; scheduleAdminUsersRender(); });
    roleSSE.addEventListener('review_new', e => {
      const { reviews: allRev, review, notification, unreadNotifications: uc } = JSON.parse(e.data);
      if (allRev) reviews = allRev;
      else if (review) reviews = [review, ...reviews.filter(r => r.id !== review.id)].slice(0, 200);
      if (notification) {
        adminNotifications = [notification, ...adminNotifications.filter(n => n.id !== notification.id)].slice(0, 100);
        unreadNotifications = uc ?? (unreadNotifications + 1);
        renderAdminNotifications();
      }
      renderAdminPolls();
      showToast(`Nouvel avis privé (${review?.rating || 5}/5) de ${review?.authorName || 'un client'}`);
    });
    roleSSE.addEventListener('reviews_updated', e => { reviews = JSON.parse(e.data).reviews || reviews; renderAdminPolls(); });
    roleSSE.addEventListener('menu_updated', e => { menu = JSON.parse(e.data).menu || menu; renderAdminMenu(); });
    roleSSE.addEventListener('order_updated', e => {
      const { order, stats } = JSON.parse(e.data);
      adminOrders = adminOrders.map(o => o.id === order.id ? order : o);
      if (stats) renderAdminStats(stats);
      scheduleAdminOrdersRender();
    });
    roleSSE.addEventListener('orders_late_batch', e => {
      const { lateOrders } = JSON.parse(e.data);
      lateOrders.forEach(lo => { const t = adminOrders.find(o => o.id === lo.orderId); if (t) t.isLate = true; });
      scheduleAdminOrdersRender();
      playLateSiren();
    });
    roleSSE.addEventListener('chat_message', e => {
      const d = JSON.parse(e.data);
      if (d.message?.sender !== 'restaurant') showToast(`Message ${d.orderNumber || ''} (${d.message.senderName}) : ${d.message.text}`);
    });
    roleSSE.addEventListener('store_updated', e => { adminStore = JSON.parse(e.data).store; renderAdminStoreBar(); });
    roleSSE.addEventListener('fleet_updated', e => { adminFleet = JSON.parse(e.data).fleet; scheduleAdminFleetRender(); });
  } else if (roleChannel === 'driver') {
    roleSSE.addEventListener('order_new', () => { playChime(); if (!activeDriverOrder) loadDriverOrders(); });
    roleSSE.addEventListener('order_updated', () => { if (!activeDriverOrder) loadDriverOrders(); });
    roleSSE.addEventListener('fleet_updated', () => { if (!activeDriverOrder) loadDriverOrders(); });
    roleSSE.addEventListener('driver_assigned', e => {
      const d = JSON.parse(e.data);
      if (user && d.driverId === user.id) {
        playChime();
        showToast(`Le restaurant vient de vous attribuer ${d.orderCount} commande(s) !`);
      }
      if (!activeDriverOrder) loadDriverOrders();
    });
  }
}

function connectOrderSSE(orderId) {
  if (orderSSE) orderSSE.close();
  orderSSE = new EventSource(`/api/events?channels=order:${orderId}&token=${encodeURIComponent(token)}`);
  orderSSE.addEventListener('driver_on_the_way', e => {
    const o = JSON.parse(e.data).order;
    if (trackedOrder && trackedOrder.id === o.id) {
      trackedOrder = o; renderTrackedOrder();
      playChime();
      showToast('Votre livreur vient de partir, il est en route.');
    }
  });
  orderSSE.addEventListener('driver_location', e => {
    const d = JSON.parse(e.data);
    if (trackedOrder && trackedOrder.id === d.orderId) {
      trackedOrder.driver = { ...(trackedOrder.driver || {}), location: d.location };
      updateClientMapDriver(d.location);
    }
  });
  orderSSE.addEventListener('chat_message', e => {
    const { orderId: oid, message } = JSON.parse(e.data);
    if (trackedOrder && trackedOrder.id === oid && !trackedOrder.messages.some(m => m.id === message.id)) {
      trackedOrder.messages.push(message);
      renderChatFeed('trChatFeed', trackedOrder.messages, 'client');
      if (message.sender !== 'client') { playChime(); showToast(`${message.senderName} : ${message.text}`); }
    }
    if (activeDriverOrder && activeDriverOrder.id === oid && !activeDriverOrder.messages.some(m => m.id === message.id)) {
      activeDriverOrder.messages.push(message);
      renderChatFeed('drvChatFeed', activeDriverOrder.messages, 'driver');
      if (message.sender !== 'driver') { playChime(); showToast(`${message.senderName} : ${message.text}`); }
    }
  });
  orderSSE.addEventListener('order_delivered', e => {
    const o = JSON.parse(e.data).order;
    if (trackedOrder && trackedOrder.id === o.id) {
      trackedOrder = o; renderTrackedOrder();
      playChime(); showToast('Commande livrée. Bon appétit.');
    }
  });
  orderSSE.addEventListener('order_accepted', e => {
    const o = JSON.parse(e.data).order;
    if (trackedOrder && trackedOrder.id === o.id) {
      trackedOrder = o; renderTrackedOrder();
      playChime();
      showToast('Bonne nouvelle : votre commande a été acceptée par Original’s !');
    }
  });
  orderSSE.addEventListener('order_rejected', e => {
    const o = JSON.parse(e.data).order;
    if (trackedOrder && trackedOrder.id === o.id) {
      trackedOrder = o; renderTrackedOrder();
      showToast('Votre commande a été refusée par le restaurant.');
    }
  });
  orderSSE.addEventListener('order_updated', e => {
    const o = JSON.parse(e.data).order;
    if (trackedOrder && trackedOrder.id === o.id) { trackedOrder = o; renderTrackedOrder(); }
    if (activeDriverOrder && activeDriverOrder.id === o.id) { activeDriverOrder = o; renderDriverActiveOrder(); }
  });
}

function closeModal(id) { document.getElementById(id).classList.remove('open'); }

bootstrap();
