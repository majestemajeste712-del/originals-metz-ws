const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { INITIAL_MENU } = require('./menuData');
const { createAdapter } = require('./sqlAdapter');
const vault = require('./cryptoVault');

let adapter = null;

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(String(password), salt, 64).toString('hex');
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(test, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function normalizePhone(phone) {
  return String(phone || '').replace(/[^\d+]/g, '').trim();
}

function clip(str, max = 300) {
  return String(str || '').trim().slice(0, max);
}

function defaultStoreConfig() {
  return {
    brandLabel: 'WS',
    restaurantName: 'Original’s 🍔',
    address: '55 Avenue De Thionville, 57050 Metz',
    lat: 49.1315,
    lng: 6.1710,
    phone: '06 99 65 85 94',
    hoursText: '17:00 – 04:30',
    isOpen: true,
    scheduledOpenAt: null,
    deliveryFee: 5.00,
    minOrder: 0,
    prepMinutesBeforeLate: 15,
    autoAcceptOrders: true,
    allowCashPayment: true,
    allowBankTransfer: false,
    paymentProvider: 'test', // 'test' | 'sumup' | 'bank_rib' | 'stripe' | 'revolut_me' | 'revolut_merchant'
    sumupApiKey: process.env.SUMUP_API_KEY || '',
    sumupMerchantCode: process.env.SUMUP_MERCHANT_CODE || '',
    stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
    revolutSecretKey: process.env.REVOLUT_SECRET_KEY || '',
    revolutSandbox: true,
    revolutMeTag: '',
    revolutIban: '',
    revolutAccountName: 'Original’s Metz',
    bankHolderName: 'Original’s Metz',
    bankName: '',
    bankIban: '',
    bankBic: '',
    bankVisaPayoutNote: '',
    baseUrl: process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:3100',
    orderCounter: 100,
    printer: {
      mode: 'browser_auto',
      host: '192.168.1.100',
      port: 9100,
      windowsPrinterName: 'POS-80',
      autoPrint: true,
      paperWidth: 42
    },
    notifications: {
      ringtone: 'uber_pro',
      repeatUntilAck: true,
      soundVolume: 1.0,
      ntfyTopic: '',
      discordWebhook: '',
      telegramBotToken: '',
      telegramChatId: ''
    }
  };
}

function getDb() {
  if (!adapter) adapter = createAdapter();
  return adapter;
}

function getDbMode() {
  return getDb().mode;
}

async function init() {
  const db = getDb();

  await db.exec(`
    CREATE TABLE IF NOT EXISTS store_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE,
      role TEXT NOT NULL DEFAULT 'client',
      full_name TEXT NOT NULL,
      phone TEXT,
      address TEXT,
      address_details TEXT,
      lat DOUBLE PRECISION,
      lng DOUBLE PRECISION,
      password_hash TEXT NOT NULL,
      permissions_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      price DOUBLE PRECISION NOT NULL,
      "desc" TEXT,
      img TEXT,
      popular INTEGER DEFAULT 0,
      customizable INTEGER DEFAULT 1,
      available INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT UNIQUE NOT NULL,
      ticket_qr_token TEXT UNIQUE NOT NULL,
      client_qr_token TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      address TEXT NOT NULL,
      address_details TEXT,
      client_lat DOUBLE PRECISION,
      client_lng DOUBLE PRECISION,
      restaurant_name TEXT NOT NULL,
      restaurant_phone TEXT,
      items_json TEXT NOT NULL,
      general_notes TEXT,
      scheduled_for TEXT,
      subtotal DOUBLE PRECISION NOT NULL,
      delivery_fee DOUBLE PRECISION NOT NULL,
      total DOUBLE PRECISION NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      stripe_session_id TEXT,
      status TEXT NOT NULL,
      accepted_at TEXT,
      due_at TEXT,
      is_late INTEGER DEFAULT 0,
      printed INTEGER DEFAULT 0,
      printed_at TEXT,
      driver_json TEXT,
      created_at TEXT NOT NULL,
      delivered_at TEXT
    );

    CREATE TABLE IF NOT EXISTS order_messages (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      sender TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      text TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      menu_item_id TEXT,
      user_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS polls (
      id TEXT PRIMARY KEY,
      question TEXT NOT NULL,
      options_json TEXT NOT NULL,
      active INTEGER DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS poll_votes (
      id TEXT PRIMARY KEY,
      poll_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      option_index INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(poll_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS admin_notifications (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      order_id TEXT,
      is_read INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS media_assets (
      filename TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data_b64 TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(payment_status, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, payment_status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_stripe ON orders(stripe_session_id);
    CREATE INDEX IF NOT EXISTS idx_messages_order ON order_messages(order_id, timestamp ASC);
    CREATE INDEX IF NOT EXISTS idx_reviews_item ON reviews(menu_item_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_admin_notif_created ON admin_notifications(is_read, created_at DESC);
  `);

  // Migration douce permissions_json + RLS de défense en profondeur sur PostgreSQL/Supabase
  if (db.mode === 'postgres') {
    await db.exec('ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions_json TEXT;');
    const tables = [
      'store_settings', 'users', 'sessions', 'menu_items', 'orders',
      'order_messages', 'reviews', 'polls', 'poll_votes', 'admin_notifications', 'media_assets'
    ];
    for (const t of tables) {
      await db.exec(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY;`).catch(() => {});
    }
  } else {
    const userCols = await db.all('PRAGMA table_info(users)');
    if (!userCols.some(c => c.name === 'permissions_json')) {
      await db.exec('ALTER TABLE users ADD COLUMN permissions_json TEXT;');
    }
  }

  const cfgRow = await db.get('SELECT value FROM store_settings WHERE key = ?', ['config']);
  if (!cfgRow) {
    await db.run('INSERT INTO store_settings (key, value) VALUES (?, ?)', ['config', JSON.stringify(defaultStoreConfig())]);
  } else {
    try {
      const parsed = JSON.parse(cfgRow.value);
      if (parsed.paymentProvider === 'revolut_me' || parsed.paymentProvider === 'revolut_merchant' || parsed.revolutMeTag) {
        parsed.paymentProvider = 'test';
        parsed.revolutMeTag = '';
        parsed.revolutSecretKey = '';
        parsed.revolutIban = '';
        await db.run('UPDATE store_settings SET value = ? WHERE key = ?', [JSON.stringify(parsed), 'config']);
      }
    } catch {}
  }

  const ensureSystemAccount = async (username, password, role, fullName, phone) => {
    const existing = await db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [username]);
    if (!existing) {
      await db.run(`
        INSERT INTO users (id, username, role, full_name, phone, address, address_details, lat, lng, password_hash, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        `sys-${role}`, username, role, fullName, phone,
        '55 Avenue De Thionville, 57050 Metz', '', 49.1315, 6.1710,
        hashPassword(password), new Date().toISOString()
      ]);
    }
  };
  await ensureSystemAccount('ADMINSHOP', 'Kaderlefou', 'admin', 'Original’s — Gérant', '0699658594');
  await ensureSystemAccount('Livreur', 'Lefoukader', 'driver', 'Livreur Original’s', '0699658594');

  const menuCountRow = await db.get('SELECT COUNT(*) as c FROM menu_items');
  if (Number(menuCountRow?.c || 0) === 0) {
    for (let idx = 0; idx < INITIAL_MENU.length; idx++) {
      const m = INITIAL_MENU[idx];
      await db.run(`
        INSERT INTO menu_items (id, category, name, price, "desc", img, popular, customizable, available, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [m.id, m.category, m.name, m.price, m.desc || '', m.img || '', m.popular ? 1 : 0, m.customizable ? 1 : 0, m.available ? 1 : 0, idx]);
    }
  }

  const pollCountRow = await db.get('SELECT COUNT(*) as c FROM polls');
  if (Number(pollCountRow?.c || 0) === 0) {
    const now = new Date().toISOString();
    await db.run('INSERT INTO polls (id, question, options_json, active, created_at) VALUES (?, ?, ?, 1, ?)', [
      'poll-1',
      'Quel nouveau burger voulez-vous voir arriver chez Original’s ?',
      JSON.stringify(['Le Smash Truffe & Cheddar', 'Le Crispy Avocat Mango', 'Le Double Raclette Montagnard', 'Le Spicy Tenders Jalapeño']),
      now
    ]);
    await db.run('INSERT INTO polls (id, question, options_json, active, created_at) VALUES (?, ?, ?, 1, ?)', [
      'poll-2',
      'Quelle est votre sauce préférée dans nos burgers ?',
      JSON.stringify(['Algérienne', 'Samouraï', 'Biggy Burger', 'Sauce Blanche Maison']),
      now
    ]);
  }

  return db;
}

// --- MEDIA PERSISTANTS EN BASE (jamais perdus sur Render Free) ---
async function saveMediaAsset(filename, mimeType, base64Data) {
  await getDb().run(`
    INSERT INTO media_assets (filename, mime_type, data_b64, created_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (filename) DO UPDATE SET mime_type = EXCLUDED.mime_type, data_b64 = EXCLUDED.data_b64
  `, [filename, mimeType, base64Data, new Date().toISOString()]);
}

async function getMediaAsset(filename) {
  return getDb().get('SELECT filename, mime_type, data_b64 FROM media_assets WHERE filename = ?', [filename]);
}

// --- STORE CONFIG (DONNÉES BANCAIRES CHIFFRÉES AES-256-GCM AU REPOS) ---
async function getStore(runner = null) {
  const db = runner || getDb();
  const row = await db.get('SELECT value FROM store_settings WHERE key = ?', ['config']);
  const def = defaultStoreConfig();
  if (!row) return def;
  const parsed = JSON.parse(row.value);
  const merged = {
    ...def,
    ...parsed,
    printer: { ...def.printer, ...(parsed.printer || {}) },
    notifications: { ...def.notifications, ...(parsed.notifications || {}) }
  };
  if (merged.paymentProvider === 'revolut_me' || merged.paymentProvider === 'revolut_merchant') {
    merged.paymentProvider = 'test';
  }
  // Déchiffrement transparent en mémoire serveur uniquement
  merged.sumupApiKey = vault.decryptSecret(merged.sumupApiKey);
  merged.stripeSecretKey = vault.decryptSecret(merged.stripeSecretKey);
  merged.revolutSecretKey = vault.decryptSecret(merged.revolutSecretKey);
  merged.revolutIban = vault.decryptSecret(merged.revolutIban);
  merged.bankIban = vault.decryptSecret(merged.bankIban);
  merged.bankBic = vault.decryptSecret(merged.bankBic);
  if (merged.notifications) {
    merged.notifications.discordWebhook = vault.decryptSecret(merged.notifications.discordWebhook);
    merged.notifications.telegramBotToken = vault.decryptSecret(merged.notifications.telegramBotToken);
  }
  return merged;
}

function maskSecret(key) {
  if (!key || key.length < 10) return '';
  return key.slice(0, 8) + '••••••••' + key.slice(-4);
}

async function getPublicStore() {
  const { sumupApiKey, stripeSecretKey, revolutSecretKey, revolutIban, bankIban, bankBic, notifications, ...pub } = await getStore();
  const hasBankRib = Boolean(bankIban && bankIban.trim().length >= 14);
  return {
    ...pub,
    allowBankTransfer: Boolean(pub.allowBankTransfer && hasBankRib),
    sumupConfigured: Boolean(sumupApiKey && sumupApiKey.length >= 12 && pub.sumupMerchantCode && pub.sumupMerchantCode.trim().length >= 4),
    stripeConfigured: Boolean(stripeSecretKey && stripeSecretKey.startsWith('sk_')),
    revolutMerchantConfigured: Boolean(revolutSecretKey && revolutSecretKey.length >= 12),
    revolutMeConfigured: Boolean(pub.revolutMeTag && pub.revolutMeTag.trim().length >= 2),
    revolutIbanConfigured: Boolean(revolutIban && revolutIban.trim().length >= 10),
    bankRibConfigured: hasBankRib,
    bankIbanMasked: vault.maskIban(bankIban)
  };
}

function encryptStoreForPersistence(storeObj) {
  return {
    ...storeObj,
    sumupApiKey: vault.encryptSecret(storeObj.sumupApiKey),
    stripeSecretKey: vault.encryptSecret(storeObj.stripeSecretKey),
    revolutSecretKey: vault.encryptSecret(storeObj.revolutSecretKey),
    revolutIban: vault.encryptSecret(storeObj.revolutIban),
    bankIban: vault.encryptSecret(storeObj.bankIban),
    bankBic: vault.encryptSecret(storeObj.bankBic),
    notifications: {
      ...(storeObj.notifications || {}),
      discordWebhook: vault.encryptSecret(storeObj.notifications?.discordWebhook),
      telegramBotToken: vault.encryptSecret(storeObj.notifications?.telegramBotToken)
    }
  };
}

async function getSafeAdminStore() {
  const { sumupApiKey, stripeSecretKey, revolutSecretKey, revolutIban, bankIban, bankBic, notifications, ...rest } = await getStore();
  const n = notifications || {};
  return {
    ...rest,
    sumupConfigured: Boolean(sumupApiKey && sumupApiKey.length >= 12 && rest.sumupMerchantCode && rest.sumupMerchantCode.trim().length >= 4),
    sumupKeyMasked: maskSecret(sumupApiKey),
    stripeConfigured: Boolean(stripeSecretKey && stripeSecretKey.startsWith('sk_')),
    stripeKeyMasked: maskSecret(stripeSecretKey),
    revolutMerchantConfigured: Boolean(revolutSecretKey && revolutSecretKey.length >= 12),
    revolutKeyMasked: maskSecret(revolutSecretKey),
    revolutMeConfigured: Boolean(rest.revolutMeTag && rest.revolutMeTag.trim().length >= 2),
    revolutIbanConfigured: Boolean(revolutIban && revolutIban.trim().length >= 10),
    revolutIbanMasked: vault.maskIban(revolutIban),
    bankRibConfigured: Boolean(bankIban && bankIban.trim().length >= 14),
    bankIbanMasked: vault.maskIban(bankIban),
    bankBic: bankBic || '',
    notifications: {
      ringtone: n.ringtone || 'uber_pro',
      repeatUntilAck: n.repeatUntilAck !== false,
      soundVolume: typeof n.soundVolume === 'number' ? n.soundVolume : 1.0,
      ntfyTopic: n.ntfyTopic || '',
      discordConfigured: Boolean(n.discordWebhook),
      discordMasked: maskSecret(n.discordWebhook),
      telegramConfigured: Boolean(n.telegramBotToken && n.telegramChatId),
      telegramChatId: n.telegramChatId || ''
    }
  };
}

async function updateStore(patch) {
  const current = await getStore();
  const next = { ...current };
  const allowed = [
    'restaurantName', 'address', 'lat', 'lng', 'phone', 'hoursText',
    'isOpen', 'scheduledOpenAt', 'deliveryFee', 'prepMinutesBeforeLate',
    'autoAcceptOrders', 'allowCashPayment', 'allowBankTransfer', 'paymentProvider', 'sumupMerchantCode',
    'revolutSandbox', 'revolutMeTag', 'revolutAccountName', 'bankHolderName', 'bankName', 'bankVisaPayoutNote',
    'baseUrl', 'orderCounter'
  ];
  for (const k of allowed) {
    if (patch[k] !== undefined) next[k] = patch[k];
  }
  if (next.revolutMeTag) {
    next.revolutMeTag = String(next.revolutMeTag).replace(/^https?:\/\/(www\.)?revolut\.me\//i, '').replace(/^@/, '').trim();
  }
  if (next.revolutAccountName !== undefined) next.revolutAccountName = clip(next.revolutAccountName, 80);
  if (next.bankHolderName !== undefined) next.bankHolderName = clip(next.bankHolderName, 90);
  if (next.bankName !== undefined) next.bankName = clip(next.bankName, 80);
  if (next.bankVisaPayoutNote !== undefined) next.bankVisaPayoutNote = clip(next.bankVisaPayoutNote, 120);

  // Validation ISO 13616 MOD-97 pour RIB / IBAN bancaire & Revolut IBAN
  if (patch.clearBankIban) {
    next.bankIban = '';
  } else if (patch.bankIban && String(patch.bankIban).trim()) {
    const cleanIban = vault.normalizeIban(patch.bankIban);
    if (!vault.isValidIban(cleanIban)) {
      throw new Error('IBAN / RIB invalide : vérifiez les chiffres de votre IBAN (ex : FR76...).');
    }
    next.bankIban = vault.formatIban(cleanIban);
  }
  if (patch.bankBic !== undefined) {
    const cleanBic = String(patch.bankBic || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanBic && !vault.isValidBic(cleanBic)) {
      throw new Error('Code BIC / SWIFT invalide (8 ou 11 caractères, ex : BNPAFRPPXXX).');
    }
    next.bankBic = cleanBic;
  }

  if (patch.clearRevolutIban) {
    next.revolutIban = '';
  } else if (patch.revolutIban && String(patch.revolutIban).trim()) {
    const cleanRevIban = vault.normalizeIban(patch.revolutIban);
    if (!vault.isValidIban(cleanRevIban)) {
      throw new Error('IBAN Revolut invalide : vérifiez les chiffres (ex : FR76... ou LT...).');
    }
    next.revolutIban = vault.formatIban(cleanRevIban);
  }

  if (next.sumupMerchantCode !== undefined) {
    next.sumupMerchantCode = String(next.sumupMerchantCode || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  }
  if (patch.clearSumupKey) next.sumupApiKey = '';
  else if (patch.sumupApiKey && String(patch.sumupApiKey).trim().length >= 12) next.sumupApiKey = String(patch.sumupApiKey).trim();

  if (patch.clearStripeKey) next.stripeSecretKey = '';
  else if (patch.stripeSecretKey && String(patch.stripeSecretKey).startsWith('sk_')) next.stripeSecretKey = String(patch.stripeSecretKey).trim();

  if (patch.clearRevolutKey) next.revolutSecretKey = '';
  else if (patch.revolutSecretKey && String(patch.revolutSecretKey).trim().length >= 12) next.revolutSecretKey = String(patch.revolutSecretKey).trim();

  if (patch.printer) next.printer = { ...current.printer, ...patch.printer };

  if (patch.notifications && typeof patch.notifications === 'object') {
    const curN = current.notifications || {};
    const pN = patch.notifications;
    const updatedN = { ...curN };
    if (['uber_pro', 'bell_service', 'rush_alert'].includes(pN.ringtone)) updatedN.ringtone = pN.ringtone;
    if (typeof pN.repeatUntilAck === 'boolean') updatedN.repeatUntilAck = pN.repeatUntilAck;
    if (pN.soundVolume !== undefined) updatedN.soundVolume = Math.max(0.2, Math.min(1, Number(pN.soundVolume) || 1));
    if (pN.ntfyTopic !== undefined) updatedN.ntfyTopic = clip(String(pN.ntfyTopic).replace(/^https?:\/\/ntfy\.sh\//i, '').replace(/^\/+/, ''), 80);
    if (pN.clearDiscord) updatedN.discordWebhook = '';
    else if (pN.discordWebhook && String(pN.discordWebhook).startsWith('https://')) updatedN.discordWebhook = clip(pN.discordWebhook, 260);
    if (pN.clearTelegram) { updatedN.telegramBotToken = ''; updatedN.telegramChatId = ''; }
    else {
      if (pN.telegramBotToken && String(pN.telegramBotToken).includes(':')) updatedN.telegramBotToken = clip(pN.telegramBotToken, 120);
      if (pN.telegramChatId !== undefined) updatedN.telegramChatId = clip(pN.telegramChatId, 60);
    }
    next.notifications = updatedN;
  }

  // Chiffrement AES-256-GCM des données bancaires & clés secrètes avant sauvegarde en base
  const toStore = encryptStoreForPersistence(next);

  await getDb().run(`
    INSERT INTO store_settings (key, value) VALUES (?, ?)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
  `, ['config', JSON.stringify(toStore)]);
  return next;
}

// --- UTILISATEURS, PERMISSIONS & SESSIONS ---
function defaultPermissionsForRole(role) {
  if (role === 'admin') {
    return {
      canOrder: true, canReview: true, canChat: true,
      canManageOrders: true, canManageMenu: true, canManageStore: true,
      canManageUsers: true, canDeliver: true, isBlocked: false
    };
  }
  if (role === 'driver') {
    return {
      canOrder: true, canReview: true, canChat: true,
      canManageOrders: false, canManageMenu: false, canManageStore: false,
      canManageUsers: false, canDeliver: true, isBlocked: false
    };
  }
  return {
    canOrder: true, canReview: true, canChat: true,
    canManageOrders: false, canManageMenu: false, canManageStore: false,
    canManageUsers: false, canDeliver: false, isBlocked: false
  };
}

function mapUser(row) {
  if (!row) return null;
  let customPerms = {};
  try { customPerms = row.permissions_json ? JSON.parse(row.permissions_json) : {}; } catch {}
  const perms = row.id === 'sys-admin'
    ? defaultPermissionsForRole('admin')
    : { ...defaultPermissionsForRole(row.role), ...customPerms };
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    fullName: row.full_name,
    phone: row.phone,
    address: row.address,
    addressDetails: row.address_details || '',
    lat: row.lat,
    lng: row.lng,
    permissions: perms,
    createdAt: row.created_at
  };
}

async function registerClient({ fullName, phone, address, addressDetails, lat, lng, password }) {
  const db = getDb();
  const cleanPhone = normalizePhone(phone);
  if (!fullName || !cleanPhone || !address || !password) {
    throw new Error('Prénom/Nom, téléphone, adresse de livraison et mot de passe sont requis.');
  }
  if (['adminshop', 'livreur'].includes(cleanPhone.toLowerCase()) || ['adminshop', 'livreur'].includes(String(fullName).trim().toLowerCase())) {
    throw new Error('Identifiant réservé.');
  }
  const existing = await db.get("SELECT id FROM users WHERE role = 'client' AND (phone = ? OR LOWER(username) = LOWER(?))", [cleanPhone, cleanPhone]);
  if (existing) throw new Error('Un compte client existe déjà avec ce numéro. Connectez-vous !');

  const id = 'usr-' + uuidv4().slice(0, 8);
  const now = new Date().toISOString();
  await db.run(`
    INSERT INTO users (id, username, role, full_name, phone, address, address_details, lat, lng, password_hash, created_at)
    VALUES (?, ?, 'client', ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    id, cleanPhone, clip(fullName, 80), cleanPhone,
    clip(address, 200), clip(addressDetails, 120),
    lat != null ? Number(lat) : null, lng != null ? Number(lng) : null,
    hashPassword(password), now
  ]);

  const token = uuidv4() + '-' + crypto.randomBytes(12).toString('hex');
  await db.run('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)', [token, id, now]);
  const created = await db.get('SELECT * FROM users WHERE id = ?', [id]);
  return { user: mapUser(created), token };
}

async function loginAccount({ identifier, password }) {
  const db = getDb();
  const raw = String(identifier || '').trim();
  const cleanPhone = normalizePhone(raw);
  if (!raw || !password) throw new Error('Veuillez remplir vos identifiants.');

  let row = await db.get('SELECT * FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1', [raw]);
  if (!row && cleanPhone) {
    row = await db.get("SELECT * FROM users WHERE role = 'client' AND phone = ? LIMIT 1", [cleanPhone]);
  }

  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new Error('Identifiant ou mot de passe incorrect.');
  }
  const mapped = mapUser(row);
  if (mapped.permissions?.isBlocked) {
    throw new Error('Ce compte a été suspendu par l’administrateur.');
  }

  const token = uuidv4() + '-' + crypto.randomBytes(12).toString('hex');
  await db.run('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)', [token, row.id, new Date().toISOString()]);
  return { user: mapped, token };
}

async function getUserByToken(token) {
  if (!token) return null;
  const row = await getDb().get(`
    SELECT u.*, s.created_at as sess_created FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?
  `, [token]);
  if (!row) return null;
  if (Date.now() - new Date(row.sess_created).getTime() > 7 * 24 * 60 * 60 * 1000) {
    await logoutToken(token);
    return null;
  }
  return mapUser(row);
}

async function logoutToken(token) {
  if (token) await getDb().run('DELETE FROM sessions WHERE token = ?', [token]);
}

async function updateUserProfile(userId, patch) {
  const db = getDb();
  const row = await db.get('SELECT * FROM users WHERE id = ?', [userId]);
  if (!row) return null;
  await db.run(`
    UPDATE users SET full_name = ?, phone = ?, address = ?, address_details = ?, lat = ?, lng = ? WHERE id = ?
  `, [
    patch.fullName !== undefined ? clip(patch.fullName, 80) : row.full_name,
    patch.phone !== undefined ? normalizePhone(patch.phone) : row.phone,
    patch.address !== undefined ? clip(patch.address, 200) : row.address,
    patch.addressDetails !== undefined ? clip(patch.addressDetails, 120) : row.address_details,
    patch.lat !== undefined ? (patch.lat === null ? null : Number(patch.lat)) : row.lat,
    patch.lng !== undefined ? (patch.lng === null ? null : Number(patch.lng)) : row.lng,
    userId
  ]);
  return mapUser(await db.get('SELECT * FROM users WHERE id = ?', [userId]));
}

async function getAllUsersWithStats() {
  const rows = await getDb().all(`
    SELECT u.*,
      COUNT(CASE WHEN o.payment_status IN ('PAID', 'AWAITING_REVOLUT', 'CASH_ON_DELIVERY') THEN 1 END) as orders_count,
      COALESCE(SUM(CASE WHEN o.payment_status IN ('PAID', 'CASH_ON_DELIVERY') THEN o.total ELSE 0 END), 0) as total_spent,
      MAX(o.created_at) as last_order_at
    FROM users u
    LEFT JOIN orders o ON o.user_id = u.id
    GROUP BY u.id
    ORDER BY
      CASE u.role WHEN 'client' THEN 0 WHEN 'driver' THEN 1 ELSE 2 END,
      u.created_at DESC
  `);
  return rows.map(r => ({
    ...mapUser(r),
    ordersCount: Number(r.orders_count || 0),
    totalSpent: Number(Number(r.total_spent || 0).toFixed(2)),
    lastOrderAt: r.last_order_at || null
  }));
}

async function deleteUserAccount(userId) {
  const db = getDb();
  const row = await db.get('SELECT id, role FROM users WHERE id = ?', [userId]);
  if (!row) throw new Error('Utilisateur introuvable.');
  if (row.id === 'sys-admin' || row.id === 'sys-driver') {
    throw new Error('Impossible de supprimer les comptes principaux ADMINSHOP ou Livreur.');
  }
  await db.run('DELETE FROM sessions WHERE user_id = ?', [userId]);
  await db.run('DELETE FROM users WHERE id = ?', [userId]);
  return true;
}

async function updateUserPermissions(userId, { role, permissions }) {
  const db = getDb();
  const row = await db.get('SELECT * FROM users WHERE id = ?', [userId]);
  if (!row) throw new Error('Utilisateur introuvable.');
  if (row.id === 'sys-admin') throw new Error('Les permissions du compte principal ADMINSHOP sont protégées.');

  const nextRole = ['client', 'driver', 'admin'].includes(role) ? role : row.role;
  const basePerms = defaultPermissionsForRole(nextRole);
  const nextPerms = { ...basePerms };
  if (permissions && typeof permissions === 'object') {
    for (const k of Object.keys(basePerms)) {
      if (typeof permissions[k] === 'boolean') nextPerms[k] = permissions[k];
    }
  }
  await db.run('UPDATE users SET role = ?, permissions_json = ? WHERE id = ?', [nextRole, JSON.stringify(nextPerms), userId]);
  if (nextPerms.isBlocked) {
    await db.run('DELETE FROM sessions WHERE user_id = ?', [userId]);
  }
  return mapUser(await db.get('SELECT * FROM users WHERE id = ?', [userId]));
}

// --- MENU ---
async function getMenuWithRatings(includeRatings = false) {
  const db = getDb();
  const items = await db.all('SELECT * FROM menu_items ORDER BY sort_order ASC, name ASC');
  let statsMap = new Map();
  if (includeRatings) {
    const statsRows = await db.all(`
      SELECT menu_item_id, COUNT(*) as count, AVG(rating) as avg_rating
      FROM reviews WHERE menu_item_id IS NOT NULL GROUP BY menu_item_id
    `);
    statsMap = new Map(statsRows.map(r => [r.menu_item_id, { count: Number(r.count), avg: Number(Number(r.avg_rating).toFixed(1)) }]));
  }
  return items.map(r => {
    const st = statsMap.get(r.id) || { count: 0, avg: 0 };
    return {
      id: r.id, category: r.category, name: r.name, price: Number(r.price),
      desc: r.desc || '', img: r.img || '', popular: Boolean(r.popular),
      customizable: Boolean(r.customizable), available: Boolean(r.available),
      ratingAvg: st.avg, ratingCount: st.count
    };
  });
}

async function toggleMenuItemAvailability(itemId, available) {
  const res = await getDb().run('UPDATE menu_items SET available = ? WHERE id = ?', [available ? 1 : 0, itemId]);
  if (!res.changes) return null;
  const menu = await getMenuWithRatings(true);
  return menu.find(m => m.id === itemId) || null;
}

async function upsertMenuItem(data) {
  const db = getDb();
  const safeImg = (url) => {
    const s = String(url || '').trim();
    return (s.startsWith('https://') || s.startsWith('http://') || s.startsWith('/'))
      ? s
      : 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600';
  };
  const id = 'item-' + uuidv4().slice(0, 8);
  const maxRow = await db.get('SELECT COALESCE(MAX(sort_order), 0) as m FROM menu_items');
  await db.run(`
    INSERT INTO menu_items (id, category, name, price, "desc", img, popular, customizable, available, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `, [
    id, clip(data.category || 'Les Original’s 🍔', 60), clip(data.name || 'Nouveau produit', 90),
    Math.max(0, Number(data.price) || 0), clip(data.desc || '', 300), safeImg(data.img),
    data.popular ? 1 : 0, data.customizable !== false ? 1 : 0, Number(maxRow?.m || 0) + 1
  ]);
  const menu = await getMenuWithRatings(true);
  return menu.find(m => m.id === id);
}

async function updateMenuItem(itemId, data) {
  const db = getDb();
  const cur = await db.get('SELECT * FROM menu_items WHERE id = ?', [itemId]);
  if (!cur) return null;
  const safeImg = (url, fallback) => {
    const s = String(url || '').trim();
    if (!s) return fallback;
    return (s.startsWith('https://') || s.startsWith('http://') || s.startsWith('/')) ? s : fallback;
  };
  await db.run(`
    UPDATE menu_items
    SET name = ?, category = ?, price = ?, "desc" = ?, img = ?, popular = ?, customizable = ?, available = ?
    WHERE id = ?
  `, [
    data.name !== undefined ? clip(data.name, 90) : cur.name,
    data.category !== undefined ? clip(data.category, 60) : cur.category,
    data.price !== undefined ? Math.max(0, Number(data.price) || 0) : Number(cur.price),
    data.desc !== undefined ? clip(data.desc, 300) : cur.desc,
    data.img !== undefined ? safeImg(data.img, cur.img) : cur.img,
    data.popular !== undefined ? (data.popular ? 1 : 0) : cur.popular,
    data.customizable !== undefined ? (data.customizable ? 1 : 0) : cur.customizable,
    data.available !== undefined ? (data.available ? 1 : 0) : cur.available,
    itemId
  ]);
  const menu = await getMenuWithRatings(true);
  return menu.find(m => m.id === itemId);
}

async function deleteMenuItem(itemId) {
  const res = await getDb().run('DELETE FROM menu_items WHERE id = ?', [itemId]);
  return res.changes > 0;
}

// --- AVIS PRIVÉS & SONDAGES ---
async function getReviews(menuItemId = null) {
  const db = getDb();
  const rows = menuItemId
    ? await db.all(`
        SELECT r.*, m.name as item_name, u.phone as author_phone
        FROM reviews r
        LEFT JOIN menu_items m ON m.id = r.menu_item_id
        LEFT JOIN users u ON u.id = r.user_id
        WHERE r.menu_item_id = ?
        ORDER BY r.created_at DESC LIMIT 100
      `, [menuItemId])
    : await db.all(`
        SELECT r.*, m.name as item_name, u.phone as author_phone
        FROM reviews r
        LEFT JOIN menu_items m ON m.id = r.menu_item_id
        LEFT JOIN users u ON u.id = r.user_id
        ORDER BY r.created_at DESC LIMIT 200
      `);
  return rows.map(r => ({
    id: r.id, menuItemId: r.menu_item_id, itemName: r.item_name || null,
    userId: r.user_id, authorName: r.author_name, authorPhone: r.author_phone || '',
    rating: Number(r.rating), comment: r.comment, createdAt: r.created_at
  }));
}

async function deleteReview(reviewId) {
  const res = await getDb().run('DELETE FROM reviews WHERE id = ?', [reviewId]);
  return res.changes > 0;
}

async function addReview({ menuItemId, user, rating, comment }) {
  const db = getDb();
  const r = Math.max(1, Math.min(5, parseInt(rating, 10) || 5));
  const txt = clip(comment, 400);
  if (!txt) throw new Error('Écrivez un petit commentaire avec votre note.');
  const prev = menuItemId
    ? await db.get('SELECT id FROM reviews WHERE user_id = ? AND menu_item_id = ?', [user.id, menuItemId])
    : await db.get('SELECT id FROM reviews WHERE user_id = ? AND menu_item_id IS NULL', [user.id]);
  const now = new Date().toISOString();
  if (prev) {
    await db.run('UPDATE reviews SET rating = ?, comment = ?, created_at = ? WHERE id = ?', [r, txt, now, prev.id]);
    return { id: prev.id, menuItemId: menuItemId || null, userId: user.id, authorName: user.fullName, rating: r, comment: txt, createdAt: now };
  }
  const id = 'rev-' + uuidv4().slice(0, 8);
  await db.run(`
    INSERT INTO reviews (id, menu_item_id, user_id, author_name, rating, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [id, menuItemId || null, user.id, user.fullName, r, txt, now]);
  return { id, menuItemId: menuItemId || null, userId: user.id, authorName: user.fullName, rating: r, comment: txt, createdAt: now };
}

async function getPolls(userId = null, includeInactive = false) {
  const db = getDb();
  const polls = includeInactive
    ? await db.all('SELECT * FROM polls ORDER BY created_at DESC')
    : await db.all('SELECT * FROM polls WHERE active = 1 ORDER BY created_at DESC');
  const results = [];
  for (const p of polls) {
    const options = JSON.parse(p.options_json || '[]');
    const votes = await db.all('SELECT option_index, COUNT(*) as c FROM poll_votes WHERE poll_id = ? GROUP BY option_index', [p.id]);
    const counts = options.map((_, i) => Number(votes.find(v => Number(v.option_index) === i)?.c || 0));
    const totalVotes = counts.reduce((a, b) => a + b, 0);
    let userVote = null;
    if (userId) {
      const uv = await db.get('SELECT option_index FROM poll_votes WHERE poll_id = ? AND user_id = ?', [p.id, userId]);
      if (uv !== undefined) userVote = Number(uv.option_index);
    }
    results.push({
      id: p.id, question: p.question,
      options: options.map((label, idx) => ({
        index: idx, label, votes: counts[idx],
        percent: totalVotes > 0 ? Math.round((counts[idx] / totalVotes) * 100) : 0
      })),
      totalVotes, userVote, active: Boolean(p.active), createdAt: p.created_at
    });
  }
  return results;
}

async function votePoll({ pollId, userId, optionIndex }) {
  const db = getDb();
  const poll = await db.get('SELECT * FROM polls WHERE id = ? AND active = 1', [pollId]);
  if (!poll) throw new Error('Sondage introuvable ou fermé.');
  const options = JSON.parse(poll.options_json || '[]');
  const idx = parseInt(optionIndex, 10);
  if (Number.isNaN(idx) || idx < 0 || idx >= options.length) throw new Error('Option invalide.');
  await db.run(`
    INSERT INTO poll_votes (id, poll_id, user_id, option_index, created_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(poll_id, user_id) DO UPDATE SET option_index = EXCLUDED.option_index, created_at = EXCLUDED.created_at
  `, ['vt-' + uuidv4().slice(0, 8), pollId, userId, idx, new Date().toISOString()]);
  const all = await getPolls(userId, false);
  return all.find(p => p.id === pollId);
}

async function createPoll({ question, options }) {
  const q = clip(question, 160);
  const opts = (Array.isArray(options) ? options : []).map(o => clip(o, 80)).filter(Boolean).slice(0, 8);
  if (!q || opts.length < 2) throw new Error('Indiquez une question et au moins 2 choix.');
  const id = 'poll-' + uuidv4().slice(0, 8);
  await getDb().run('INSERT INTO polls (id, question, options_json, active, created_at) VALUES (?, ?, ?, 1, ?)', [
    id, q, JSON.stringify(opts), new Date().toISOString()
  ]);
  const all = await getPolls(null, true);
  return all.find(p => p.id === id);
}

async function deletePoll(pollId) {
  const db = getDb();
  await db.run('DELETE FROM poll_votes WHERE poll_id = ?', [pollId]);
  await db.run('DELETE FROM polls WHERE id = ?', [pollId]);
}

// --- NOTIFICATIONS PERSISTANTES ADMIN ---
async function addAdminNotification({ type, title, body, orderId = null }) {
  const db = getDb();
  const item = {
    id: 'ntf-' + uuidv4().slice(0, 8),
    type: clip(type || 'order', 40),
    title: clip(title, 140),
    body: clip(body, 400),
    orderId: orderId || null,
    isRead: false,
    createdAt: new Date().toISOString()
  };
  await db.run(`
    INSERT INTO admin_notifications (id, type, title, body, order_id, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `, [item.id, item.type, item.title, item.body, item.orderId, item.createdAt]);
  await db.run(`
    DELETE FROM admin_notifications WHERE id NOT IN (
      SELECT id FROM admin_notifications ORDER BY created_at DESC LIMIT 150
    )
  `);
  return item;
}

async function getAdminNotifications(limit = 60) {
  const rows = await getDb().all('SELECT * FROM admin_notifications ORDER BY created_at DESC LIMIT ?', [limit]);
  return rows.map(r => ({
    id: r.id, type: r.type, title: r.title, body: r.body,
    orderId: r.order_id, isRead: Boolean(r.is_read), createdAt: r.created_at
  }));
}

async function getUnreadNotificationCount() {
  const row = await getDb().get('SELECT COUNT(*) as c FROM admin_notifications WHERE is_read = 0');
  return Number(row?.c || 0);
}

async function markAdminNotificationsRead(notifId = null) {
  if (notifId) await getDb().run('UPDATE admin_notifications SET is_read = 1 WHERE id = ?', [notifId]);
  else await getDb().run('UPDATE admin_notifications SET is_read = 1 WHERE is_read = 0');
  return getUnreadNotificationCount();
}

// --- COMMANDES ---
async function mapOrder(row, includeMessages = true) {
  if (!row) return null;
  const msgs = includeMessages
    ? await getDb().all('SELECT * FROM order_messages WHERE order_id = ? ORDER BY timestamp ASC', [row.id])
    : [];
  return {
    id: row.id, orderNumber: row.order_number,
    ticketQrToken: row.ticket_qr_token, clientQrToken: row.client_qr_token,
    userId: row.user_id, customerName: row.customer_name, customerPhone: row.customer_phone,
    address: row.address, addressDetails: row.address_details || '',
    clientLat: row.client_lat, clientLng: row.client_lng,
    restaurantName: row.restaurant_name, restaurantPhone: row.restaurant_phone,
    items: JSON.parse(row.items_json || '[]'),
    generalNotes: row.general_notes || '',
    scheduledFor: row.scheduled_for,
    subtotal: Number(row.subtotal), deliveryFee: Number(row.delivery_fee), total: Number(row.total),
    paymentMethod: row.payment_method, paymentStatus: row.payment_status,
    stripeSessionId: row.stripe_session_id, status: row.status,
    acceptedAt: row.accepted_at, dueAt: row.due_at,
    isLate: Boolean(row.is_late), printed: Boolean(row.printed), printedAt: row.printed_at,
    driver: JSON.parse(row.driver_json || '{}'),
    messages: msgs.map(m => ({ id: m.id, sender: m.sender, senderName: m.sender_name, text: m.text, timestamp: m.timestamp })),
    createdAt: row.created_at, deliveredAt: row.delivered_at
  };
}

async function createOrder({ user, items, generalNotes, scheduledFor, paymentMethod, paymentStatus, stripeSessionId, clientLat, clientLng }) {
  if (!Array.isArray(items) || items.length === 0) throw new Error('Votre panier est vide.');

  const id = await getDb().transaction(async (tx) => {
    const store = await getStore(tx);
    const verifiedItems = [];
    for (const reqItem of items.slice(0, 40)) {
      const m = await tx.get('SELECT * FROM menu_items WHERE id = ?', [reqItem.id]);
      if (!m) throw new Error('Article introuvable.');
      if (!m.available) throw new Error(`"${m.name}" est actuellement en rupture de stock.`);
      const qty = Math.max(1, Math.min(30, parseInt(reqItem.qty, 10) || 1));
      verifiedItems.push({
        id: m.id, name: m.name, price: Number(m.price), qty,
        instructions: clip(reqItem.instructions, 200)
      });
    }

    const subtotal = Number(verifiedItems.reduce((s, it) => s + it.price * it.qty, 0).toFixed(2));
    const deliveryFee = Number(store.deliveryFee) || 0;
    const total = Number((subtotal + deliveryFee).toFixed(2));

    const nextCounter = (store.orderCounter || 100) + 1;
    store.orderCounter = nextCounter;
    await tx.run(`
      INSERT INTO store_settings (key, value) VALUES (?, ?)
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
    `, ['config', JSON.stringify(encryptStoreForPersistence(store))]);
    const orderNumber = `WS-${String(nextCounter).padStart(4, '0')}`;

    const now = Date.now();
    const prepMs = (Number(store.prepMinutesBeforeLate) || 15) * 60 * 1000;
    const schedMs = scheduledFor ? new Date(scheduledFor).getTime() : null;
    const isFutureScheduled = schedMs && schedMs > now + prepMs;
    const targetDue = schedMs ? Math.max(now + prepMs, schedMs) : now + prepMs;

    const newId = uuidv4();
    const isConfirmedForKitchen = ['PAID', 'CASH_ON_DELIVERY'].includes(paymentStatus || 'PAID');
    const initialStatus = !isConfirmedForKitchen ? 'PENDING_PAYMENT' : (isFutureScheduled ? 'SCHEDULED' : 'PREPARING');
    const nowIso = new Date().toISOString();

    await tx.run(`
      INSERT INTO orders (
        id, order_number, ticket_qr_token, client_qr_token, user_id,
        customer_name, customer_phone, address, address_details, client_lat, client_lng,
        restaurant_name, restaurant_phone, items_json, general_notes, scheduled_for,
        subtotal, delivery_fee, total, payment_method, payment_status, stripe_session_id,
        status, accepted_at, due_at, is_late, printed, driver_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, '{}', ?)
    `, [
      newId, orderNumber, uuidv4(), uuidv4(), user.id,
      user.fullName, user.phone, user.address, user.addressDetails || '',
      clientLat ?? user.lat ?? null, clientLng ?? user.lng ?? null,
      store.restaurantName, store.phone, JSON.stringify(verifiedItems),
      clip(generalNotes, 250), scheduledFor || null,
      subtotal, deliveryFee, total, paymentMethod || 'apple_pay',
      paymentStatus || 'PAID', stripeSessionId || null,
      initialStatus, isConfirmedForKitchen ? nowIso : null,
      new Date(targetDue).toISOString(), nowIso
    ]);
    return newId;
  });

  return getOrderById(id);
}

async function markOrderPaidAtomic(orderId, targetStatus) {
  const nowIso = new Date().toISOString();
  const res = await getDb().run(`
    UPDATE orders SET payment_status = 'PAID', status = ?, accepted_at = ?
    WHERE id = ? AND payment_status != 'PAID'
  `, [targetStatus, nowIso, orderId]);
  return res.changes > 0 ? getOrderById(orderId) : null;
}

async function updateOrderFields(id, patch) {
  const sets = [];
  const vals = [];
  const mapping = {
    stripeSessionId: 'stripe_session_id',
    status: 'status',
    isLate: 'is_late',
    printed: 'printed',
    printedAt: 'printed_at',
    driver: 'driver_json',
    deliveredAt: 'delivered_at'
  };
  for (const [k, col] of Object.entries(mapping)) {
    if (patch[k] !== undefined) {
      sets.push(`${col} = ?`);
      if (k === 'isLate' || k === 'printed') vals.push(patch[k] ? 1 : 0);
      else if (k === 'driver') vals.push(JSON.stringify(patch[k]));
      else vals.push(patch[k]);
    }
  }
  if (!sets.length) return getOrderById(id);
  vals.push(id);
  await getDb().run(`UPDATE orders SET ${sets.join(', ')} WHERE id = ?`, vals);
  return getOrderById(id);
}

async function addOrderMessage(orderId, { sender, senderName, text }) {
  const msg = {
    id: uuidv4(),
    sender: ['client', 'driver', 'restaurant'].includes(sender) ? sender : 'client',
    senderName: clip(senderName || sender, 60),
    text: clip(text, 500),
    timestamp: new Date().toISOString()
  };
  await getDb().run(`
    INSERT INTO order_messages (id, order_id, sender, sender_name, text, timestamp)
    VALUES (?, ?, ?, ?, ?, ?)
  `, [msg.id, orderId, msg.sender, msg.senderName, msg.text, msg.timestamp]);
  return msg;
}

async function getOrderById(id) { return mapOrder(await getDb().get('SELECT * FROM orders WHERE id = ?', [id])); }
async function getOrderByTicketToken(t) { return mapOrder(await getDb().get('SELECT * FROM orders WHERE ticket_qr_token = ?', [t])); }
async function getOrderByClientToken(t) { return mapOrder(await getDb().get('SELECT * FROM orders WHERE client_qr_token = ?', [t])); }
async function getOrderByStripeSession(sid) { return mapOrder(await getDb().get('SELECT * FROM orders WHERE stripe_session_id = ?', [sid])); }

async function getUserOrders(userId, limit = 30) {
  const rows = await getDb().all("SELECT * FROM orders WHERE user_id = ? AND payment_status IN ('PAID', 'AWAITING_REVOLUT', 'AWAITING_TRANSFER', 'CASH_ON_DELIVERY') ORDER BY created_at DESC LIMIT ?", [userId, limit]);
  return Promise.all(rows.map(r => mapOrder(r, false)));
}
async function getRecentPaidOrders(limit = 100) {
  const rows = await getDb().all("SELECT * FROM orders WHERE payment_status IN ('PAID', 'AWAITING_REVOLUT', 'AWAITING_TRANSFER', 'CASH_ON_DELIVERY') ORDER BY created_at DESC LIMIT ?", [limit]);
  return Promise.all(rows.map(r => mapOrder(r, false)));
}
async function getActiveKitchenAndScheduledOrders() {
  const rows = await getDb().all("SELECT * FROM orders WHERE payment_status IN ('PAID', 'CASH_ON_DELIVERY') AND status IN ('PREPARING', 'SCHEDULED')");
  return Promise.all(rows.map(r => mapOrder(r, false)));
}
async function getDriverActiveOrders() {
  const rows = await getDb().all("SELECT * FROM orders WHERE payment_status IN ('PAID', 'CASH_ON_DELIVERY') AND status IN ('PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY') ORDER BY created_at DESC LIMIT 50");
  return Promise.all(rows.map(r => mapOrder(r, false)));
}

async function getTodayStats() {
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const row = await getDb().get(`
    SELECT COUNT(*) as count, COALESCE(SUM(total), 0) as revenue
    FROM orders WHERE payment_status IN ('PAID', 'CASH_ON_DELIVERY') AND created_at LIKE ?
  `, [todayPrefix + '%']);
  const count = Number(row?.count || 0);
  const revenue = Number(row?.revenue || 0);
  return {
    todayCount: count,
    todayRevenue: Number(revenue.toFixed(2)),
    avgBasket: count > 0 ? Number((revenue / count).toFixed(2)) : 0
  };
}

module.exports = {
  init, getDb, getDbMode, saveMediaAsset, getMediaAsset,
  getStore, getPublicStore, getSafeAdminStore, updateStore,
  registerClient, loginAccount, getUserByToken, logoutToken, updateUserProfile,
  getAllUsersWithStats, deleteUserAccount, updateUserPermissions,
  getMenuWithRatings, toggleMenuItemAvailability, upsertMenuItem, updateMenuItem, deleteMenuItem,
  getReviews, addReview, deleteReview, getPolls, votePoll, createPoll, deletePoll,
  addAdminNotification, getAdminNotifications, getUnreadNotificationCount, markAdminNotificationsRead,
  createOrder, markOrderPaidAtomic, updateOrderFields, addOrderMessage,
  getOrderById, getOrderByTicketToken, getOrderByClientToken, getOrderByStripeSession,
  getUserOrders, getRecentPaidOrders, getActiveKitchenAndScheduledOrders, getDriverActiveOrders,
  getTodayStats
};
