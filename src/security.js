/**
 * Bouclier Anti-Cheat & Anti-Hack pour Original's WS
 * - En-têtes HTTP de sécurité (Anti-Clickjacking, Anti-MIME sniffing, Permissions-Policy)
 * - Anti-Prototype Pollution (__proto__, constructor)
 * - Détection de triche (prix falsifiés, quantités négatives, escalade de rôle, XSS/SQLi)
 * - Rate-limiting par endpoint (Login, Inscription, Commandes, Avis, Chat, Global)
 * - Bannissement automatique temporaire d'IP après récidive + tableau de bord ADMINSHOP
 */

const WINDOW_CLEANUP_MS = 60 * 1000;
const BAN_DURATION_MS = 15 * 60 * 1000; // 15 min auto-ban
const MAX_STRIKES = 5;

const buckets = new Map(); // key -> [timestamps]
const strikes = new Map(); // ip -> { count, lastAt }
const bannedIps = new Map(); // ip -> { until, reason, bannedAt }
const securityLogs = []; // max 100 derniers événements

const SUSPICIOUS_PATTERNS = [
  /<script\b/i,
  /javascript:/i,
  /on(error|load|click|mouseover)\s*=/i,
  /(\bunion\b.*\bselect\b|\bdrop\s+table\b|\bdelete\s+from\b|--\s*$)/i,
  /\.\.[\/\\]/
];

function getClientIp(req) {
  const fwd = req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.ip || 'unknown';
  return String(fwd).split(',')[0].trim();
}

function logEvent(type, ip, detail, severity = 'warn') {
  securityLogs.unshift({
    id: Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    type,
    ip,
    detail: String(detail || '').slice(0, 220),
    severity,
    at: new Date().toISOString()
  });
  if (securityLogs.length > 100) securityLogs.length = 100;
}

function addStrike(ip, reason) {
  const now = Date.now();
  const prev = strikes.get(ip) || { count: 0, lastAt: 0 };
  const count = (now - prev.lastAt > 15 * 60 * 1000) ? 1 : prev.count + 1;
  strikes.set(ip, { count, lastAt: now });
  logEvent('CHEAT_STRIKE', ip, `${reason} (avertissement ${count}/${MAX_STRIKES})`, count >= MAX_STRIKES ? 'critical' : 'warn');

  if (count >= MAX_STRIKES) {
    bannedIps.set(ip, {
      until: now + BAN_DURATION_MS,
      reason: `Auto-ban (${MAX_STRIKES} tentatives : ${reason})`,
      bannedAt: new Date().toISOString()
    });
    logEvent('IP_BANNED', ip, `Banni automatiquement 15 min : ${reason}`, 'critical');
  }
}

function isBanned(ip) {
  const rec = bannedIps.get(ip);
  if (!rec) return null;
  if (Date.now() > rec.until) {
    bannedIps.delete(ip);
    strikes.delete(ip);
    return null;
  }
  return rec;
}

function banIpManual(ip, reason = 'Banni manuellement par ADMINSHOP') {
  bannedIps.set(ip, {
    until: Date.now() + 24 * 60 * 60 * 1000,
    reason,
    bannedAt: new Date().toISOString()
  });
  logEvent('IP_BANNED_MANUAL', ip, reason, 'critical');
}

function unbanIp(ip) {
  bannedIps.delete(ip);
  strikes.delete(ip);
  logEvent('IP_UNBANNED', ip, 'Débloqué par ADMINSHOP', 'info');
}

function checkRate(key, maxReqs, windowMs) {
  const now = Date.now();
  const list = (buckets.get(key) || []).filter(t => now - t < windowMs);
  if (list.length >= maxReqs) {
    buckets.set(key, list);
    return false;
  }
  list.push(now);
  buckets.set(key, list);
  return true;
}

function hasForbiddenKeys(obj) {
  if (!obj || typeof obj !== 'object') return false;
  for (const k of Object.keys(obj)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return true;
    if (typeof obj[k] === 'object' && hasForbiddenKeys(obj[k])) return true;
  }
  return false;
}

function scanSuspiciousStrings(obj) {
  if (typeof obj === 'string') {
    for (const rx of SUSPICIOUS_PATTERNS) {
      if (rx.test(obj)) return rx.toString();
    }
    return null;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const hit = scanSuspiciousStrings(item);
      if (hit) return hit;
    }
  } else if (obj && typeof obj === 'object') {
    for (const v of Object.values(obj)) {
      const hit = scanSuspiciousStrings(v);
      if (hit) return hit;
    }
  }
  return null;
}

// Middleware global Anti-Cheat & En-têtes de sécurité
function securityHeadersAndShield(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=()');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  const ip = getClientIp(req);
  const ban = isBanned(ip);
  if (ban) {
    return res.status(403).json({
      error: 'Accès temporairement bloqué par le système Anti-Cheat.',
      reason: ban.reason
    });
  }

  // Rate limit global adapté haute charge (Wi-Fi partagés / 4G NAT) : 450 req/min par IP
  if (req.path.startsWith('/api/') && req.path !== '/api/events' && !req.path.startsWith('/api/admin/')) {
    if (!checkRate(`global:${ip}`, 450, 60 * 1000)) {
      addStrike(ip, 'Flood API excessif');
      return res.status(429).json({ error: 'Trop de requêtes. Patientez quelques secondes.' });
    }
  }

  // Inspection Anti-Hack sur le corps JSON (sauf configuration admin)
  if (req.body && typeof req.body === 'object' && !req.path.startsWith('/api/admin/')) {
    if (hasForbiddenKeys(req.body)) {
      addStrike(ip, 'Tentative Prototype Pollution');
      return res.status(400).json({ error: 'Requête bloquée par Anti-Cheat.' });
    }
    const hit = scanSuspiciousStrings(req.body);
    if (hit) {
      addStrike(ip, `Payload malveillant détecté (${req.path})`);
      return res.status(400).json({ error: 'Contenu non autorisé détecté par Anti-Cheat.' });
    }
  }

  next();
}

// Détection de triche spécifique sur le Checkout (prix/rôle/statut falsifiés)
function inspectCheckoutAntiCheat(req, res, next) {
  const ip = getClientIp(req);
  const b = req.body || {};

  // Si un tricheur tente d'envoyer un faux statut payé, un faux rôle, un total à 0 ou une quantité <= 0
  if (
    b.paymentStatus !== undefined || b.status !== undefined || b.role !== undefined ||
    b.total !== undefined || b.subtotal !== undefined || b.deliveryFee !== undefined ||
    b.promoDiscount !== undefined || b.loyaltyDiscount !== undefined || b.loyaltyPointsEarned !== undefined
  ) {
    addStrike(ip, 'Tentative de falsification de prix/statut au checkout');
    return res.status(403).json({ error: '🛡️ Anti-Cheat : modification de prix ou de statut détectée et bloquée.' });
  }
  if (Array.isArray(b.items)) {
    for (const it of b.items) {
      if (Number(it.qty) <= 0 || Number(it.qty) > 30 || !Number.isFinite(Number(it.qty))) {
        addStrike(ip, 'Quantité de panier falsifiée');
        return res.status(400).json({ error: '🛡️ Anti-Cheat : quantité invalide.' });
      }
      if (it.price !== undefined && Number(it.price) <= 0) {
        addStrike(ip, 'Prix article négatif ou nul injecté');
        return res.status(403).json({ error: '🛡️ Anti-Cheat : falsification de prix bloquée.' });
      }
    }
  }
  // Limite par utilisateur (6 cmd / 5 min) + limite large par IP (30 cmd / 5 min pour Wi-Fi / 4G partagés)
  if (req.user?.id && !checkRate(`checkout-usr:${req.user.id}`, 6, 5 * 60 * 1000)) {
    return res.status(429).json({ error: 'Vous avez déjà passé plusieurs commandes récemment. Patientez quelques minutes.' });
  }
  if (!checkRate(`checkout:${ip}`, 30, 5 * 60 * 1000)) {
    addStrike(ip, 'Spam de commandes');
    return res.status(429).json({ error: 'Trop de commandes en peu de temps. Patientez quelques minutes.' });
  }
  next();
}

function rateLimit(name, maxReqs, windowMs) {
  return (req, res, next) => {
    const ip = getClientIp(req);
    if (!checkRate(`${name}:${ip}`, maxReqs, windowMs)) {
      addStrike(ip, `Dépassement limite ${name}`);
      return res.status(429).json({ error: 'Trop de tentatives. Réessayez dans quelques minutes.' });
    }
    next();
  };
}

function getSecurityReport() {
  const now = Date.now();
  const activeBans = [];
  for (const [ip, rec] of bannedIps.entries()) {
    if (now < rec.until) {
      activeBans.push({ ip, reason: rec.reason, bannedAt: rec.bannedAt, minutesLeft: Math.ceil((rec.until - now) / 60000) });
    } else {
      bannedIps.delete(ip);
    }
  }
  return {
    activeBans,
    recentLogs: securityLogs.slice(0, 40),
    totalEvents: securityLogs.length
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [k, list] of buckets.entries()) {
    const fresh = list.filter(t => now - t < 15 * 60 * 1000);
    if (fresh.length) buckets.set(k, fresh);
    else buckets.delete(k);
  }
}, WINDOW_CLEANUP_MS);

module.exports = {
  getClientIp,
  logEvent,
  addStrike,
  banIpManual,
  unbanIp,
  securityHeadersAndShield,
  inspectCheckoutAntiCheat,
  rateLimit,
  getSecurityReport
};
