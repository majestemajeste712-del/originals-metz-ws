/**
 * Coffre-fort cryptographique AES-256-GCM + Validation bancaire ISO 13616 (IBAN MOD-97 & BIC).
 * Chiffre les coordonnées bancaires (IBAN, BIC) et clés API (SumUp, Stripe, Discord, Telegram)
 * au repos dans la base de données PostgreSQL / SQLite.
 */
const crypto = require('crypto');

const PREFIX = 'enc:v1:';

function getKey() {
  const seed = process.env.ENCRYPTION_KEY
    || process.env.DATABASE_URL
    || 'ws-originals-metz-local-vault-key-2026';
  return crypto.createHash('sha256').update(String(seed)).digest();
}

function encryptSecret(plain) {
  const txt = String(plain || '').trim();
  if (!txt) return '';
  if (txt.startsWith(PREFIX)) return txt;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(txt, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(value) {
  const txt = String(value || '').trim();
  if (!txt) return '';
  if (!txt.startsWith(PREFIX)) return txt;
  try {
    const [ivHex, tagHex, dataHex] = txt.slice(PREFIX.length).split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const dec = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return dec.toString('utf8');
  } catch {
    return '';
  }
}

function normalizeIban(iban) {
  return String(iban || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function formatIban(iban) {
  const clean = normalizeIban(iban);
  return clean.replace(/(.{4})/g, '$1 ').trim();
}

function maskIban(iban) {
  const clean = normalizeIban(iban);
  if (clean.length < 10) return '';
  return `${clean.slice(0, 4)} •••• •••• •••• ${clean.slice(-4)}`;
}

// Vérification bancaire officielle ISO 13616 (MOD-97)
function isValidIban(iban) {
  const clean = normalizeIban(iban);
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(clean)) return false;
  if (/^[A-Z]{2}[0-9]{2}0+$/.test(clean)) return false;
  const rearranged = clean.slice(4) + clean.slice(0, 4);
  let remainder = '';
  for (const ch of rearranged) {
    const code = ch.charCodeAt(0);
    const digits = (code >= 65 && code <= 90) ? String(code - 55) : ch;
    remainder += digits;
    if (remainder.length >= 9) {
      remainder = String(Number(remainder) % 97);
    }
  }
  return (Number(remainder) % 97) === 1;
}

function isValidBic(bic) {
  const clean = String(bic || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return true;
  return /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(clean);
}

function signQrSeal(parts = []) {
  const payload = (Array.isArray(parts) ? parts : [parts]).map(v => String(v ?? '')).join('|');
  return crypto.createHmac('sha256', getKey()).update('qr-seal:' + payload).digest('hex').slice(0, 16).toUpperCase();
}

function verifyQrSeal(parts = [], providedSeal = '') {
  const clean = String(providedSeal || '').trim().toUpperCase();
  if (!clean || clean.length !== 16) return false;
  const expected = signQrSeal(parts);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(clean, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function createCashCertHash(parts = []) {
  const payload = (Array.isArray(parts) ? parts : [parts]).map(v => String(v ?? '')).join('|');
  return 'WS-CERT-' + crypto.createHmac('sha256', getKey()).update('cash-cert:' + payload).digest('hex').slice(0, 12).toUpperCase();
}

module.exports = {
  encryptSecret,
  decryptSecret,
  normalizeIban,
  formatIban,
  maskIban,
  isValidIban,
  isValidBic,
  signQrSeal,
  verifyQrSeal,
  createCashCertHash
};
