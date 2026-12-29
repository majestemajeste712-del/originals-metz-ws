const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { INITIAL_MENU } = require('./menuData');
const { createAdapter } = require('./sqlAdapter');
const v2Catalog = require('./v2Catalog');
const vault = require('./cryptoVault');

let adapter = null;

// --- CACHE MÉMOIRE HAUTE CHARGE (invalidation immédiate à chaque écriture) ---
const cache = {
  store: null, storeAt: 0,
  publicStore: null,
  menuPublic: null, menuRated: null, menuMap: null,
  pollsPublic: null,
  todayStats: null, todayStatsAt: 0,
  sessions: new Map(), // token -> { user, exp }
  media: new Map()     // filename -> { mime_type, buffer }
};

function invalidateStoreCache() { cache.store = null; cache.storeAt = 0; cache.publicStore = null; }
function invalidateMenuCache() { cache.menuPublic = null; cache.menuRated = null; cache.menuMap = null; }
function invalidatePollsCache() { cache.pollsPublic = null; }
function invalidateStatsCache() { cache.todayStats = null; cache.todayStatsAt = 0; }
function invalidateSessionForUser(userId) {
  if (!userId) return;
  for (const [tk, entry] of cache.sessions.entries()) {
    if (entry?.user?.id === userId) cache.sessions.delete(tk);
  }
}

function scryptAsync(password, salt, keylen) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(String(password), salt, keylen, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = await scryptAsync(password, salt, 64);
  return `${salt}:${derived.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const test = await scryptAsync(password, salt, 64);
  const a = Buffer.from(hash, 'hex');
  if (a.length !== test.length) return false;
  return crypto.timingSafeEqual(a, test);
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
    deliveryFee: 0,
    deliveryPricingMode: 'per_km', // 'zones' | 'per_km'
    deliveryBaseFee: 0,
    deliveryPricePerKm: 0.50,
    deliveryFreeRadiusKm: 0,
    deliveryMinFee: 0,
    deliveryMaxFee: 0,
    deliveryZones: v2Catalog.DEFAULT_DELIVERY_ZONES,
    clickAndCollectEnabled: true,
    loyaltyEnabled: true,
    minOrder: 0,
    prepMinutesBeforeLate: 15,
    autoAcceptOrders: false,
    heroVideoUrl: '',
    heroBannerUrl: '/images/banner.jpg',
    bannerTagline: '',
    allowCashPayment: true,
    allowBankTransfer: false,
    paymentProvider: 'test', // 'test' | 'sumup' | 'bank_rib' | 'stripe'
    sumupApiKey: process.env.SUMUP_API_KEY || '',
    sumupMerchantCode: process.env.SUMUP_MERCHANT_CODE || '',
    stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
    bankHolderName: 'Original’s Metz',
    bankName: '',
    bankIban: '',
    bankBic: '',
    bankVisaPayoutNote: '',
    _v2Migrated: true,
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
      loyalty_points INTEGER DEFAULT 0,
      driver_lat DOUBLE PRECISION,
      driver_lng DOUBLE PRECISION,
      driver_loc_at TEXT,
      driver_online INTEGER DEFAULT 0,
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
      fulfillment_type TEXT DEFAULT 'delivery',
      delivery_zone_name TEXT,
      promo_code TEXT,
      promo_discount DOUBLE PRECISION DEFAULT 0,
      loyalty_reward_id TEXT,
      loyalty_points_spent INTEGER DEFAULT 0,
      loyalty_points_earned INTEGER DEFAULT 0,
      loyalty_discount DOUBLE PRECISION DEFAULT 0,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      stripe_session_id TEXT,
      status TEXT NOT NULL,
      accepted_at TEXT,
      due_at TEXT,
      is_late INTEGER DEFAULT 0,
      printed INTEGER DEFAULT 0,
      printed_at TEXT,
      driver_id TEXT,
      route_stop_index INTEGER DEFAULT 0,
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

    CREATE TABLE IF NOT EXISTS promo_codes (
      code TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      value DOUBLE PRECISION NOT NULL,
      min_order DOUBLE PRECISION DEFAULT 0,
      max_uses INTEGER DEFAULT 0,
      uses_count INTEGER DEFAULT 0,
      active INTEGER DEFAULT 1,
      expires_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS loyalty_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      order_id TEXT,
      delta INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT DEFAULT 'Ingrédients',
      unit TEXT NOT NULL DEFAULT 'kg',
      stock_qty DOUBLE PRECISION DEFAULT 0,
      min_stock DOUBLE PRECISION DEFAULT 2,
      target_stock DOUBLE PRECISION DEFAULT 10,
      unit_cost DOUBLE PRECISION DEFAULT 0,
      supplier TEXT,
      next_expiry TEXT,
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_purchases (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL,
      item_name TEXT NOT NULL,
      supplier TEXT,
      qty DOUBLE PRECISION NOT NULL,
      unit TEXT NOT NULL,
      total_cost DOUBLE PRECISION NOT NULL,
      unit_cost DOUBLE PRECISION NOT NULL,
      expiry_date TEXT,
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menu_recipes (
      id TEXT PRIMARY KEY,
      menu_item_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      qty_per_dish DOUBLE PRECISION NOT NULL,
      UNIQUE(menu_item_id, item_id)
    );

    CREATE TABLE IF NOT EXISTS inventory_losses (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL,
      item_name TEXT NOT NULL,
      qty DOUBLE PRECISION NOT NULL,
      unit TEXT NOT NULL,
      unit_cost DOUBLE PRECISION NOT NULL,
      loss_value DOUBLE PRECISION NOT NULL,
      reason TEXT NOT NULL,
      kind TEXT DEFAULT 'declared',
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_inv_purchases_created ON inventory_purchases(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_inv_losses_created ON inventory_losses(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_menu_recipes_dish ON menu_recipes(menu_item_id);

    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(payment_status, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, payment_status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_stripe ON orders(stripe_session_id);
    CREATE INDEX IF NOT EXISTS idx_messages_order ON order_messages(order_id, timestamp ASC);
    CREATE INDEX IF NOT EXISTS idx_reviews_item ON reviews(menu_item_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_admin_notif_created ON admin_notifications(is_read, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_loyalty_user ON loyalty_history(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_driver ON orders(driver_id, status);
    CREATE INDEX IF NOT EXISTS idx_poll_votes_poll ON poll_votes(poll_id, option_index);
  `);

  // Migrations douces V2 + RLS sur PostgreSQL/Supabase
  if (db.mode === 'postgres') {
    await db.exec('ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions_json TEXT;');
    await db.exec('ALTER TABLE users ADD COLUMN IF NOT EXISTS loyalty_points INTEGER DEFAULT 0;');
    await db.exec('ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_lat DOUBLE PRECISION;');
    await db.exec('ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_lng DOUBLE PRECISION;');
    await db.exec('ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_loc_at TEXT;');
    await db.exec('ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_online INTEGER DEFAULT 0;');
    await db.exec("ALTER TABLE orders ADD COLUMN IF NOT EXISTS fulfillment_type TEXT DEFAULT 'delivery';");
    await db.exec('ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_zone_name TEXT;');
    await db.exec('ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_code TEXT;');
    await db.exec('ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_discount DOUBLE PRECISION DEFAULT 0;');
    await db.exec('ALTER TABLE orders ADD COLUMN IF NOT EXISTS loyalty_reward_id TEXT;');
    await db.exec('ALTER TABLE orders ADD COLUMN IF NOT EXISTS loyalty_points_spent INTEGER DEFAULT 0;');
    await db.exec('ALTER TABLE orders ADD COLUMN IF NOT EXISTS loyalty_points_earned INTEGER DEFAULT 0;');
    await db.exec('ALTER TABLE orders ADD COLUMN IF NOT EXISTS loyalty_discount DOUBLE PRECISION DEFAULT 0;');
    await db.exec('ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_id TEXT;');
    await db.exec('ALTER TABLE orders ADD COLUMN IF NOT EXISTS route_stop_index INTEGER DEFAULT 0;');
    await db.exec('ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS video_url TEXT;');
    await db.exec("ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS media_anim TEXT DEFAULT 'none';");
    await db.exec('ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancel_requested INTEGER DEFAULT 0;');
    await db.exec('ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancel_reason TEXT;');
    await db.exec('ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancel_requested_at TEXT;');
    await db.exec("ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancel_status TEXT DEFAULT 'NONE';");
    await db.exec('ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancel_admin_note TEXT;');
    await db.exec("ALTER TABLE orders ADD COLUMN IF NOT EXISTS refund_status TEXT DEFAULT 'NONE';");
    const tables = [
      'store_settings', 'users', 'sessions', 'menu_items', 'orders', 'order_messages',
      'reviews', 'polls', 'poll_votes', 'admin_notifications', 'media_assets', 'promo_codes', 'loyalty_history',
      'inventory_items', 'inventory_purchases', 'menu_recipes', 'inventory_losses'
    ];
    for (const t of tables) {
      await db.exec(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY;`).catch(() => {});
    }
  } else {
    const userCols = await db.all('PRAGMA table_info(users)');
    if (!userCols.some(c => c.name === 'permissions_json')) await db.exec('ALTER TABLE users ADD COLUMN permissions_json TEXT;');
    if (!userCols.some(c => c.name === 'loyalty_points')) await db.exec('ALTER TABLE users ADD COLUMN loyalty_points INTEGER DEFAULT 0;');
    if (!userCols.some(c => c.name === 'driver_lat')) await db.exec('ALTER TABLE users ADD COLUMN driver_lat DOUBLE PRECISION;');
    if (!userCols.some(c => c.name === 'driver_lng')) await db.exec('ALTER TABLE users ADD COLUMN driver_lng DOUBLE PRECISION;');
    if (!userCols.some(c => c.name === 'driver_loc_at')) await db.exec('ALTER TABLE users ADD COLUMN driver_loc_at TEXT;');
    if (!userCols.some(c => c.name === 'driver_online')) await db.exec('ALTER TABLE users ADD COLUMN driver_online INTEGER DEFAULT 0;');
    const ordCols = await db.all('PRAGMA table_info(orders)');
    const addOrdCol = async (name, def) => { if (!ordCols.some(c => c.name === name)) await db.exec(`ALTER TABLE orders ADD COLUMN ${name} ${def};`); };
    await addOrdCol('fulfillment_type', "TEXT DEFAULT 'delivery'");
    await addOrdCol('delivery_zone_name', 'TEXT');
    await addOrdCol('promo_code', 'TEXT');
    await addOrdCol('promo_discount', 'DOUBLE PRECISION DEFAULT 0');
    await addOrdCol('loyalty_reward_id', 'TEXT');
    await addOrdCol('loyalty_points_spent', 'INTEGER DEFAULT 0');
    await addOrdCol('loyalty_points_earned', 'INTEGER DEFAULT 0');
    await addOrdCol('loyalty_discount', 'DOUBLE PRECISION DEFAULT 0');
    await addOrdCol('driver_id', 'TEXT');
    await addOrdCol('route_stop_index', 'INTEGER DEFAULT 0');
    await addOrdCol('cancel_requested', 'INTEGER DEFAULT 0');
    await addOrdCol('cancel_reason', 'TEXT');
    await addOrdCol('cancel_requested_at', 'TEXT');
    await addOrdCol('cancel_status', "TEXT DEFAULT 'NONE'");
    await addOrdCol('cancel_admin_note', 'TEXT');
    await addOrdCol('refund_status', "TEXT DEFAULT 'NONE'");
    const menuCols = await db.all('PRAGMA table_info(menu_items)');
    if (!menuCols.some(c => c.name === 'video_url')) await db.exec('ALTER TABLE menu_items ADD COLUMN video_url TEXT;');
    if (!menuCols.some(c => c.name === 'media_anim')) await db.exec("ALTER TABLE menu_items ADD COLUMN media_anim TEXT DEFAULT 'none';");
  }

  // Codes promo V2 d'exemple (éditables / supprimables par ADMINSHOP)
  const promoCnt = await db.get('SELECT COUNT(*) as c FROM promo_codes');
  if (Number(promoCnt?.c || 0) === 0) {
    const now = new Date().toISOString();
    await db.run('INSERT INTO promo_codes (code, type, value, min_order, max_uses, uses_count, active, created_at) VALUES (?, ?, ?, ?, ?, 0, 1, ?)', ['BIENVENUE10', 'percent', 10, 10, 0, now]);
    await db.run('INSERT INTO promo_codes (code, type, value, min_order, max_uses, uses_count, active, created_at) VALUES (?, ?, ?, ?, ?, 0, 1, ?)', ['LIVRAISON0', 'free_delivery', 0, 15, 0, now]);
  }

  const cfgRow = await db.get('SELECT value FROM store_settings WHERE key = ?', ['config']);
  if (!cfgRow) {
    await db.run('INSERT INTO store_settings (key, value) VALUES (?, ?)', ['config', JSON.stringify(encryptStoreForPersistence(defaultStoreConfig()))]);
  } else {
    try {
      const parsed = JSON.parse(cfgRow.value);
      let changed = false;
      if (parsed.paymentProvider === 'revolut_me' || parsed.paymentProvider === 'revolut_merchant' || parsed.revolutMeTag) {
        parsed.paymentProvider = 'test';
        parsed.revolutMeTag = '';
        parsed.revolutSecretKey = '';
        parsed.revolutIban = '';
        changed = true;
      }
      if (!parsed._v2Migrated) {
        parsed.autoAcceptOrders = false;
        parsed.deliveryFee = 0;
        parsed.deliveryZones = v2Catalog.DEFAULT_DELIVERY_ZONES;
        parsed.clickAndCollectEnabled = true;
        parsed.loyaltyEnabled = true;
        parsed._v2Migrated = true;
        changed = true;
      }
      if (changed) {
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
        await hashPassword(password), new Date().toISOString()
      ]);
    }
  };
  await ensureSystemAccount('ADMINSHOP', 'Kaderlefou', 'admin', 'Original’s — Gérant', '0699658594');
  await ensureSystemAccount('Livreur', 'Lefoukader', 'driver', 'Livreur Original’s', '0699658594');

  // Initialise le compteur atomique séparé 'order_counter' (sans jamais toucher ni réécrire les réglages bancaires)
  const existingCounter = await db.get('SELECT value FROM store_settings WHERE key = ?', ['order_counter']);
  if (!existingCounter) {
    let seedCounter = 100;
    try {
      const cfgNow = await getStore();
      seedCounter = Math.max(seedCounter, parseInt(cfgNow.orderCounter, 10) || 100);
    } catch {}
    try {
      const recentNums = await db.all('SELECT order_number FROM orders ORDER BY created_at DESC LIMIT 80');
      for (const r of recentNums) {
        const m = String(r.order_number || '').match(/(\d+)$/);
        if (m) seedCounter = Math.max(seedCounter, parseInt(m[1], 10) || 0);
      }
    } catch {}
    await db.run(
      'INSERT INTO store_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING',
      ['order_counter', String(seedCounter)]
    );
  }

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

// --- MEDIA PERSISTANTS EN BASE + CACHE RAM LRU ---
async function saveMediaAsset(filename, mimeType, base64Data) {
  await getDb().run(`
    INSERT INTO media_assets (filename, mime_type, data_b64, created_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (filename) DO UPDATE SET mime_type = EXCLUDED.mime_type, data_b64 = EXCLUDED.data_b64
  `, [filename, mimeType, base64Data, new Date().toISOString()]);
  cache.media.delete(filename);
}

async function getMediaAsset(filename) {
  const hit = cache.media.get(filename);
  if (hit) return hit;
  const row = await getDb().get('SELECT filename, mime_type, data_b64 FROM media_assets WHERE filename = ?', [filename]);
  if (!row) return null;
  const entry = { filename: row.filename, mime_type: row.mime_type, buffer: Buffer.from(row.data_b64, 'base64') };
  let total = entry.buffer.length;
  for (const v of cache.media.values()) total += v.buffer.length;
  while ((cache.media.size >= 40 || total > 24 * 1024 * 1024) && cache.media.size) {
    const firstKey = cache.media.keys().next().value;
    total -= cache.media.get(firstKey).buffer.length;
    cache.media.delete(firstKey);
  }
  if (entry.buffer.length < 12 * 1024 * 1024) cache.media.set(filename, entry);
  return entry;
}

// --- STORE CONFIG (DONNÉES BANCAIRES CHIFFRÉES AES-256-GCM AU REPOS) ---
function encryptStoreForPersistence(storeObj) {
  return {
    ...storeObj,
    sumupApiKey: vault.encryptSecret(storeObj.sumupApiKey),
    stripeSecretKey: vault.encryptSecret(storeObj.stripeSecretKey),
    bankIban: vault.encryptSecret(storeObj.bankIban),
    bankBic: vault.encryptSecret(storeObj.bankBic),
    notifications: {
      ...(storeObj.notifications || {}),
      discordWebhook: vault.encryptSecret(storeObj.notifications?.discordWebhook),
      telegramBotToken: vault.encryptSecret(storeObj.notifications?.telegramBotToken)
    }
  };
}

async function getStore(runner = null) {
  if (!runner && cache.store && (Date.now() - cache.storeAt) < 10000) {
    return cache.store;
  }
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
  merged.sumupApiKey = vault.decryptSecret(merged.sumupApiKey);
  merged.stripeSecretKey = vault.decryptSecret(merged.stripeSecretKey);
  merged.bankIban = vault.decryptSecret(merged.bankIban);
  merged.bankBic = vault.decryptSecret(merged.bankBic);
  if (merged.notifications) {
    merged.notifications.discordWebhook = vault.decryptSecret(merged.notifications.discordWebhook);
    merged.notifications.telegramBotToken = vault.decryptSecret(merged.notifications.telegramBotToken);
  }
  if (!runner) {
    cache.store = merged;
    cache.storeAt = Date.now();
  }
  return merged;
}

function maskSecret(key) {
  if (!key || key.length < 10) return '';
  return key.slice(0, 8) + '••••••••' + key.slice(-4);
}

async function getPublicStore() {
  if (cache.publicStore && cache.store && (Date.now() - cache.storeAt) < 10000) {
    return cache.publicStore;
  }
  const { sumupApiKey, stripeSecretKey, revolutSecretKey, revolutIban, bankIban, bankBic, notifications, ...pub } = await getStore();
  const hasBankRib = Boolean(bankIban && bankIban.trim().length >= 14);
  const result = {
    ...pub,
    allowBankTransfer: Boolean(pub.allowBankTransfer && hasBankRib),
    sumupConfigured: Boolean(sumupApiKey && sumupApiKey.length >= 12 && pub.sumupMerchantCode && pub.sumupMerchantCode.trim().length >= 4),
    stripeConfigured: Boolean(stripeSecretKey && stripeSecretKey.startsWith('sk_')),
    bankRibConfigured: hasBankRib,
    bankIbanMasked: vault.maskIban(bankIban)
  };
  cache.publicStore = result;
  return result;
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
    'isOpen', 'scheduledOpenAt', 'deliveryFee', 'deliveryPricingMode',
    'deliveryBaseFee', 'deliveryPricePerKm', 'deliveryFreeRadiusKm', 'deliveryMinFee', 'deliveryMaxFee',
    'deliveryZones', 'clickAndCollectEnabled', 'loyaltyEnabled',
    'prepMinutesBeforeLate', 'autoAcceptOrders', 'allowCashPayment', 'allowBankTransfer', 'paymentProvider',
    'sumupMerchantCode', 'bankHolderName', 'bankName', 'bankVisaPayoutNote', 'baseUrl', 'orderCounter', 'serviceStartedAt'
  ];
  if (patch.heroVideoUrl !== undefined) {
    const hv = String(patch.heroVideoUrl || '').trim();
    next.heroVideoUrl = (hv === '' || hv.startsWith('/uploads/') || hv.startsWith('https://')) ? hv.slice(0, 300) : current.heroVideoUrl;
  }
  if (patch.heroBannerUrl !== undefined) {
    const hb = String(patch.heroBannerUrl || '').trim();
    next.heroBannerUrl = (hb === '' || hb.startsWith('/uploads/') || hb.startsWith('/images/') || hb.startsWith('https://')) ? (hb || '/images/banner.jpg').slice(0, 300) : current.heroBannerUrl;
  }
  if (patch.bannerTagline !== undefined) {
    next.bannerTagline = clip(patch.bannerTagline, 120);
  }
  for (const k of allowed) {
    if (patch[k] !== undefined) next[k] = patch[k];
  }
  if (patch.deliveryPricingMode !== undefined) {
    next.deliveryPricingMode = patch.deliveryPricingMode === 'per_km' ? 'per_km' : 'zones';
  }
  for (const nk of ['deliveryBaseFee', 'deliveryPricePerKm', 'deliveryFreeRadiusKm', 'deliveryMinFee', 'deliveryMaxFee']) {
    if (patch[nk] !== undefined) {
      const v = Number(patch[nk]);
      next[nk] = Number.isFinite(v) && v >= 0 ? Number(Math.min(100, v).toFixed(2)) : 0;
    }
  }
  if (patch.lat !== undefined) {
    const la = Number(patch.lat);
    if (Number.isFinite(la) && la >= -90 && la <= 90) next.lat = Number(la.toFixed(6));
  }
  if (patch.lng !== undefined) {
    const lo = Number(patch.lng);
    if (Number.isFinite(lo) && lo >= -180 && lo <= 180) next.lng = Number(lo.toFixed(6));
  }
  if (Array.isArray(patch.deliveryZones) && patch.deliveryZones.length) {
    next.deliveryZones = patch.deliveryZones
      .slice(0, 5)
      .map((z, idx) => ({
        id: clip(z.id || `z${idx + 1}`, 16),
        name: clip(z.name || `Zone ${idx + 1}`, 80),
        maxKm: Math.max(0.5, Math.min(80, Number(Number(z.maxKm).toFixed(2)) || (idx + 1) * 3)),
        fee: Math.max(0, Math.min(50, Number(Number(z.fee).toFixed(2)) || 0))
      }))
      .sort((a, b) => a.maxKm - b.maxKm);
  }
  if (next.bankHolderName !== undefined) next.bankHolderName = clip(next.bankHolderName, 90);
  if (next.bankName !== undefined) next.bankName = clip(next.bankName, 80);
  if (next.bankVisaPayoutNote !== undefined) next.bankVisaPayoutNote = clip(next.bankVisaPayoutNote, 120);
  if (next.sumupMerchantCode !== undefined) {
    next.sumupMerchantCode = String(next.sumupMerchantCode || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  }

  // Validation ISO 13616 MOD-97 pour RIB / IBAN bancaire & BIC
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

  if (patch.clearSumupKey) next.sumupApiKey = '';
  else if (patch.sumupApiKey && String(patch.sumupApiKey).trim().length >= 12) next.sumupApiKey = String(patch.sumupApiKey).trim();

  if (patch.clearStripeKey) next.stripeSecretKey = '';
  else if (patch.stripeSecretKey && String(patch.stripeSecretKey).startsWith('sk_')) next.stripeSecretKey = String(patch.stripeSecretKey).trim();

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

  await getDb().run(`
    INSERT INTO store_settings (key, value) VALUES (?, ?)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
  `, ['config', JSON.stringify(encryptStoreForPersistence(next))]);
  invalidateStoreCache();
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
    loyaltyPoints: Number(row.loyalty_points || 0),
    driverLat: row.driver_lat != null ? Number(row.driver_lat) : null,
    driverLng: row.driver_lng != null ? Number(row.driver_lng) : null,
    driverLocAt: row.driver_loc_at || null,
    driverOnline: Boolean(row.driver_online),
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
    await hashPassword(password), now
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

  if (!row || !(await verifyPassword(password, row.password_hash))) {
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
  const cached = cache.sessions.get(token);
  if (cached && cached.exp > Date.now()) return cached.user;
  const row = await getDb().get(`
    SELECT u.*, s.created_at as sess_created FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?
  `, [token]);
  if (!row) {
    cache.sessions.delete(token);
    return null;
  }
  if (Date.now() - new Date(row.sess_created).getTime() > 7 * 24 * 60 * 60 * 1000) {
    await logoutToken(token);
    return null;
  }
  const mapped = mapUser(row);
  if (cache.sessions.size >= 2000) {
    const firstKey = cache.sessions.keys().next().value;
    if (firstKey) cache.sessions.delete(firstKey);
  }
  cache.sessions.set(token, { user: mapped, exp: Date.now() + 15000 });
  return mapped;
}

async function logoutToken(token) {
  if (token) {
    cache.sessions.delete(token);
    await getDb().run('DELETE FROM sessions WHERE token = ?', [token]);
  }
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
  invalidateSessionForUser(userId);
  return mapUser(await db.get('SELECT * FROM users WHERE id = ?', [userId]));
}

async function getAllUsersWithStats() {
  const rows = await getDb().all(`
    SELECT u.*,
      COUNT(CASE WHEN o.payment_status IN ('PAID', 'AWAITING_TRANSFER', 'CASH_ON_DELIVERY') AND o.status != 'CANCELLED' THEN 1 END) as orders_count,
      COALESCE(SUM(CASE WHEN o.payment_status IN ('PAID', 'CASH_ON_DELIVERY') AND o.status != 'CANCELLED' THEN o.total ELSE 0 END), 0) as total_spent,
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
  invalidateSessionForUser(userId);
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
  invalidateSessionForUser(userId);
  return mapUser(await db.get('SELECT * FROM users WHERE id = ?', [userId]));
}

// --- MENU (CACHÉ EN RAM, INVALIDATION IMMÉDIATE SUR MODIFICATION) ---
async function getMenuMap() {
  if (cache.menuMap) return cache.menuMap;
  const items = await getDb().all('SELECT * FROM menu_items ORDER BY sort_order ASC, name ASC');
  cache.menuMap = new Map(items.map(r => [r.id, r]));
  return cache.menuMap;
}

async function getMenuWithRatings(includeRatings = false) {
  if (!includeRatings && cache.menuPublic) return cache.menuPublic;
  if (includeRatings && cache.menuRated) return cache.menuRated;
  const db = getDb();
  const items = await db.all('SELECT * FROM menu_items ORDER BY sort_order ASC, name ASC');
  cache.menuMap = new Map(items.map(r => [r.id, r]));
  let statsMap = new Map();
  if (includeRatings) {
    const statsRows = await db.all(`
      SELECT menu_item_id, COUNT(*) as count, AVG(rating) as avg_rating
      FROM reviews WHERE menu_item_id IS NOT NULL GROUP BY menu_item_id
    `);
    statsMap = new Map(statsRows.map(r => [r.menu_item_id, { count: Number(r.count), avg: Number(Number(r.avg_rating).toFixed(1)) }]));
  }
  const mapped = items.map(r => {
    const st = statsMap.get(r.id) || { count: 0, avg: 0 };
    return {
      id: r.id, category: r.category, name: r.name, price: Number(r.price),
      desc: r.desc || '', img: r.img || '', popular: Boolean(r.popular),
      videoUrl: r.video_url || '', mediaAnim: r.media_anim || 'none',
      customizable: Boolean(r.customizable), available: Boolean(r.available),
      ratingAvg: st.avg, ratingCount: st.count
    };
  });
  if (includeRatings) cache.menuRated = mapped;
  else cache.menuPublic = mapped;
  return mapped;
}

async function toggleMenuItemAvailability(itemId, available) {
  const res = await getDb().run('UPDATE menu_items SET available = ? WHERE id = ?', [available ? 1 : 0, itemId]);
  if (!res.changes) return null;
  invalidateMenuCache();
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
  invalidateMenuCache();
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
  const ANIMS = ['none', 'ken_burns', 'float_glow', 'steam_sizzle', 'spotlight_3d'];
  const nextVideo = data.videoUrl !== undefined
    ? ((String(data.videoUrl).startsWith('/uploads/') || String(data.videoUrl).startsWith('https://')) ? String(data.videoUrl).slice(0, 300) : '')
    : (cur.video_url || '');
  const nextAnim = data.mediaAnim !== undefined && ANIMS.includes(data.mediaAnim) ? data.mediaAnim : (cur.media_anim || 'none');
  await db.run('UPDATE menu_items SET video_url = ?, media_anim = ? WHERE id = ?', [nextVideo, nextAnim, itemId]);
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
  invalidateMenuCache();
  const menu = await getMenuWithRatings(true);
  return menu.find(m => m.id === itemId);
}

async function deleteMenuItem(itemId) {
  const res = await getDb().run('DELETE FROM menu_items WHERE id = ?', [itemId]);
  invalidateMenuCache();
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
  cache.menuRated = null;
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
  cache.menuRated = null;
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
  let baseList = (!includeInactive && cache.pollsPublic) ? cache.pollsPublic : null;
  if (!baseList) {
    const [polls, allVotes] = await Promise.all([
      includeInactive
        ? db.all('SELECT * FROM polls ORDER BY created_at DESC')
        : db.all('SELECT * FROM polls WHERE active = 1 ORDER BY created_at DESC'),
      db.all('SELECT poll_id, option_index, COUNT(*) as c FROM poll_votes GROUP BY poll_id, option_index')
    ]);
    const voteMap = new Map();
    for (const v of allVotes) {
      let m = voteMap.get(v.poll_id);
      if (!m) { m = new Map(); voteMap.set(v.poll_id, m); }
      m.set(Number(v.option_index), Number(v.c || 0));
    }
    baseList = polls.map(p => {
      const options = JSON.parse(p.options_json || '[]');
      const pm = voteMap.get(p.id);
      const counts = options.map((_, i) => pm?.get(i) || 0);
      const totalVotes = counts.reduce((a, b) => a + b, 0);
      return {
        id: p.id, question: p.question,
        options: options.map((label, idx) => ({
          index: idx, label, votes: counts[idx],
          percent: totalVotes > 0 ? Math.round((counts[idx] / totalVotes) * 100) : 0
        })),
        totalVotes, userVote: null, active: Boolean(p.active), createdAt: p.created_at
      };
    });
    if (!includeInactive) cache.pollsPublic = baseList;
  }

  if (!userId || !baseList.length) return baseList;
  const userVotes = await db.all('SELECT poll_id, option_index FROM poll_votes WHERE user_id = ?', [userId]);
  const uvMap = new Map(userVotes.map(u => [u.poll_id, Number(u.option_index)]));
  return baseList.map(p => ({ ...p, userVote: uvMap.has(p.id) ? uvMap.get(p.id) : null }));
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
  invalidatePollsCache();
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
  invalidatePollsCache();
  const all = await getPolls(null, true);
  return all.find(p => p.id === id);
}

async function deletePoll(pollId) {
  const db = getDb();
  await db.run('DELETE FROM poll_votes WHERE poll_id = ?', [pollId]);
  await db.run('DELETE FROM polls WHERE id = ?', [pollId]);
  invalidatePollsCache();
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

// --- CODES PROMO V2 ---
async function getPromoCodes() {
  const rows = await getDb().all('SELECT * FROM promo_codes ORDER BY created_at DESC');
  return rows.map(r => ({
    code: r.code, type: r.type, value: Number(r.value),
    minOrder: Number(r.min_order || 0), maxUses: Number(r.max_uses || 0),
    usesCount: Number(r.uses_count || 0), active: Boolean(r.active),
    expiresAt: r.expires_at || null, createdAt: r.created_at
  }));
}

async function validatePromoCode(code, subtotal, deliveryFee, runner = null) {
  const clean = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!clean) return { valid: false, code: null, discount: 0, freeDelivery: false, message: '' };
  const db = runner || getDb();
  const row = await db.get('SELECT * FROM promo_codes WHERE code = ?', [clean]);
  if (!row || !row.active) return { valid: false, code: clean, discount: 0, freeDelivery: false, message: 'Code promo invalide ou inactif.' };
  if (row.expires_at && Date.now() > new Date(row.expires_at).getTime()) {
    return { valid: false, code: clean, discount: 0, freeDelivery: false, message: 'Ce code promo est expiré.' };
  }
  if (Number(row.max_uses) > 0 && Number(row.uses_count) >= Number(row.max_uses)) {
    return { valid: false, code: clean, discount: 0, freeDelivery: false, message: 'Ce code promo a atteint sa limite.' };
  }
  const minOrd = Number(row.min_order || 0);
  if (subtotal < minOrd) {
    return { valid: false, code: clean, discount: 0, freeDelivery: false, message: `Minimum ${minOrd.toFixed(2).replace('.', ',')} € requis pour ce code.` };
  }
  if (row.type === 'percent') {
    const pct = Math.max(1, Math.min(80, Number(row.value) || 0));
    const discount = Number(((subtotal * pct) / 100).toFixed(2));
    return { valid: true, code: clean, discount, freeDelivery: false, message: `Code ${clean} appliqué (-${pct} %)` };
  }
  if (row.type === 'fixed') {
    const discount = Number(Math.min(subtotal, Math.max(0, Number(row.value) || 0)).toFixed(2));
    return { valid: true, code: clean, discount, freeDelivery: false, message: `Code ${clean} appliqué (-${discount.toFixed(2).replace('.', ',')} €)` };
  }
  if (row.type === 'free_delivery') {
    const discount = Number(Math.max(0, deliveryFee).toFixed(2));
    return { valid: true, code: clean, discount, freeDelivery: true, message: `Code ${clean} appliqué (livraison offerte)` };
  }
  return { valid: false, code: clean, discount: 0, freeDelivery: false, message: 'Type de code invalide.' };
}

async function upsertPromoCode(data) {
  const code = String(data.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  if (code.length < 3) throw new Error('Le code doit contenir au moins 3 caractères (lettres/chiffres).');
  const type = ['percent', 'fixed', 'free_delivery'].includes(data.type) ? data.type : 'percent';
  const value = type === 'free_delivery' ? 0 : Math.max(0, Number(data.value) || 0);
  const minOrder = Math.max(0, Number(data.minOrder) || 0);
  const maxUses = Math.max(0, parseInt(data.maxUses, 10) || 0);
  const expiresAt = data.expiresAt || null;
  await getDb().run(`
    INSERT INTO promo_codes (code, type, value, min_order, max_uses, uses_count, active, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?)
    ON CONFLICT (code) DO UPDATE SET type = EXCLUDED.type, value = EXCLUDED.value, min_order = EXCLUDED.min_order, max_uses = EXCLUDED.max_uses, expires_at = EXCLUDED.expires_at, active = 1
  `, [code, type, value, minOrder, maxUses, expiresAt, new Date().toISOString()]);
  return getPromoCodes();
}

async function togglePromoCode(code, active) {
  await getDb().run('UPDATE promo_codes SET active = ? WHERE code = ?', [active ? 1 : 0, String(code || '').toUpperCase()]);
  return getPromoCodes();
}

async function deletePromoCode(code) {
  await getDb().run('DELETE FROM promo_codes WHERE code = ?', [String(code || '').toUpperCase()]);
  return getPromoCodes();
}

// --- PROGRAMME FIDÉLITÉ V2 ---
async function getUserLoyalty(userId) {
  const db = getDb();
  const u = await db.get('SELECT loyalty_points FROM users WHERE id = ?', [userId]);
  const history = await db.all('SELECT * FROM loyalty_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 30', [userId]);
  return {
    points: Number(u?.loyalty_points || 0),
    pointsPerEuro: v2Catalog.LOYALTY_POINTS_PER_EURO,
    rewards: v2Catalog.LOYALTY_REWARDS,
    history: history.map(h => ({ id: h.id, orderId: h.order_id, delta: Number(h.delta), reason: h.reason, createdAt: h.created_at }))
  };
}

async function adjustUserLoyaltyPoints(userId, delta, reason = 'Ajustement administrateur', orderId = null, runner = null) {
  const db = runner || getDb();
  const d = parseInt(delta, 10) || 0;
  if (!d) return;
  const u = await db.get('SELECT loyalty_points FROM users WHERE id = ?', [userId]);
  const nextPts = Math.max(0, Number(u?.loyalty_points || 0) + d);
  await db.run('UPDATE users SET loyalty_points = ? WHERE id = ?', [nextPts, userId]);
  await db.run(`
    INSERT INTO loyalty_history (id, user_id, order_id, delta, reason, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `, ['loy-' + uuidv4().slice(0, 8), userId, orderId, d, clip(reason, 120), new Date().toISOString()]);
  invalidateSessionForUser(userId);
  return nextPts;
}

// --- DEVIS PANIER TEMPS RÉEL (100 % SERVEUR ANTI-CHEAT, LECTURE MENU DEPUIS CACHE RAM) ---
async function quoteOrder({ user, items, fulfillmentType = 'delivery', promoCode = '', loyaltyRewardId = '', lat = null, lng = null }) {
  const db = getDb();
  const [store, menuMap] = await Promise.all([getStore(), getMenuMap()]);
  const resolvedItems = [];
  for (const reqItem of (Array.isArray(items) ? items : []).slice(0, 40)) {
    const m = menuMap.get(reqItem.id);
    if (!m || !m.available) continue;
    const qty = Math.max(1, Math.min(30, parseInt(reqItem.qty, 10) || 1));
    const opt = v2Catalog.resolveItemOptions(m, reqItem);
    resolvedItems.push({ id: m.id, name: m.name, price: opt.unitPrice, qty, isMenu: opt.isMenu, instructions: opt.instructions });
  }
  const subtotal = Number(resolvedItems.reduce((s, it) => s + it.price * it.qty, 0).toFixed(2));
  const usePickup = fulfillmentType === 'pickup' && store.clickAndCollectEnabled !== false;
  const delQuote = v2Catalog.computeDeliveryQuote({
    fulfillmentType: usePickup ? 'pickup' : 'delivery',
    lat: lat ?? user?.lat ?? null,
    lng: lng ?? user?.lng ?? null,
    store
  });
  let deliveryFee = delQuote.fee;

  const promo = await validatePromoCode(promoCode, subtotal, deliveryFee);
  let promoDiscount = 0;
  if (promo.valid) {
    if (promo.freeDelivery) { promoDiscount = deliveryFee; deliveryFee = 0; }
    else promoDiscount = promo.discount;
  }

  let loyaltyDiscount = 0;
  let loyaltyPointsSpent = 0;
  let loyaltyMessage = '';
  if (loyaltyRewardId && user && store.loyaltyEnabled !== false) {
    const rew = v2Catalog.LOYALTY_REWARDS.find(r => r.id === loyaltyRewardId);
    const uRow = await db.get('SELECT loyalty_points FROM users WHERE id = ?', [user.id]);
    const availPts = Number(uRow?.loyalty_points || 0);
    if (rew && availPts >= rew.pointsCost) {
      loyaltyPointsSpent = rew.pointsCost;
      if (rew.type === 'free_delivery') {
        loyaltyDiscount = deliveryFee;
        deliveryFee = 0;
      } else {
        loyaltyDiscount = Number(Math.min(Math.max(0, subtotal - (promo.freeDelivery ? 0 : promoDiscount)), rew.value).toFixed(2));
      }
      loyaltyMessage = `${rew.name} (-${rew.pointsCost} pts)`;
    }
  }

  const productAfterDiscount = Math.max(0, subtotal - (promo.freeDelivery ? 0 : promoDiscount) - (loyaltyRewardId === 'rew_free_del' ? 0 : loyaltyDiscount));
  const total = Number((productAfterDiscount + deliveryFee).toFixed(2));
  const pointsToEarn = store.loyaltyEnabled !== false ? Math.floor(total * v2Catalog.LOYALTY_POINTS_PER_EURO) : 0;

  return {
    items: resolvedItems,
    subtotal,
    deliveryFee,
    originalDeliveryFee: delQuote.fee,
    fulfillmentType: delQuote.fulfillmentType,
    deliveryZoneName: delQuote.zoneName,
    distanceKm: delQuote.distanceKm,
    outOfZone: delQuote.outOfZone,
    promoCode: promo.valid ? promo.code : null,
    promoValid: promo.valid,
    promoMessage: promo.message,
    promoDiscount,
    loyaltyRewardId: loyaltyPointsSpent > 0 ? loyaltyRewardId : null,
    loyaltyPointsSpent,
    loyaltyDiscount,
    loyaltyMessage,
    total,
    pointsToEarn
  };
}

// --- COMMANDES V2 ---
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
    fulfillmentType: row.fulfillment_type || 'delivery',
    deliveryZoneName: row.delivery_zone_name || '',
    promoCode: row.promo_code || null,
    promoDiscount: Number(row.promo_discount || 0),
    loyaltyRewardId: row.loyalty_reward_id || null,
    loyaltyPointsSpent: Number(row.loyalty_points_spent || 0),
    loyaltyPointsEarned: Number(row.loyalty_points_earned || 0),
    loyaltyDiscount: Number(row.loyalty_discount || 0),
    subtotal: Number(row.subtotal), deliveryFee: Number(row.delivery_fee), total: Number(row.total),
    paymentMethod: row.payment_method, paymentStatus: row.payment_status,
    stripeSessionId: row.stripe_session_id, status: row.status,
    acceptedAt: row.accepted_at, dueAt: row.due_at,
    isLate: Boolean(row.is_late), printed: Boolean(row.printed), printedAt: row.printed_at,
    driverId: row.driver_id || null,
    routeStopIndex: Number(row.route_stop_index || 0),
    driver: JSON.parse(row.driver_json || '{}'),
    cancelRequested: Boolean(row.cancel_requested),
    cancelReason: row.cancel_reason || '',
    cancelRequestedAt: row.cancel_requested_at || null,
    cancelStatus: row.cancel_status || 'NONE',
    cancelAdminNote: row.cancel_admin_note || '',
    refundStatus: row.refund_status || 'NONE',
    messages: msgs.map(m => ({ id: m.id, sender: m.sender, senderName: m.sender_name, text: m.text, timestamp: m.timestamp })),
    createdAt: row.created_at, deliveredAt: row.delivered_at
  };
}

async function createOrder({
  user, items, generalNotes, scheduledFor, fulfillmentType = 'delivery',
  promoCode = '', loyaltyRewardId = '',
  paymentMethod, paymentStatus, stripeSessionId, clientLat, clientLng
}) {
  if (!Array.isArray(items) || items.length === 0) throw new Error('Votre panier est vide.');

  const id = await getDb().transaction(async (tx) => {
    const store = await getStore(tx);
    const verifiedItems = [];
    for (const reqItem of items.slice(0, 40)) {
      const m = await tx.get('SELECT * FROM menu_items WHERE id = ?', [reqItem.id]);
      if (!m) throw new Error('Article introuvable.');
      if (!m.available) throw new Error(`"${m.name}" est actuellement en rupture de stock.`);
      const qty = Math.max(1, Math.min(30, parseInt(reqItem.qty, 10) || 1));
      const opt = v2Catalog.resolveItemOptions(m, reqItem);
      verifiedItems.push({
        id: m.id, name: m.name, price: opt.unitPrice, qty,
        isMenu: opt.isMenu, instructions: opt.instructions
      });
    }

    const subtotal = Number(verifiedItems.reduce((s, it) => s + it.price * it.qty, 0).toFixed(2));
    const usePickup = fulfillmentType === 'pickup' && store.clickAndCollectEnabled !== false;
    const delQuote = v2Catalog.computeDeliveryQuote({
      fulfillmentType: usePickup ? 'pickup' : 'delivery',
      lat: clientLat ?? user.lat ?? null,
      lng: clientLng ?? user.lng ?? null,
      store
    });
    if (delQuote.outOfZone) {
      throw new Error(`Adresse hors zone de livraison (${delQuote.distanceKm} km — max ${delQuote.maxKm} km). Choisissez le Click & Collect sur place !`);
    }

    let deliveryFee = delQuote.fee;
    let appliedPromoCode = null;
    let promoDiscount = 0;
    const promo = await validatePromoCode(promoCode, subtotal, deliveryFee, tx);
    if (promo.valid) {
      appliedPromoCode = promo.code;
      if (promo.freeDelivery) { promoDiscount = deliveryFee; deliveryFee = 0; }
      else promoDiscount = promo.discount;
    }

    let appliedRewardId = null;
    let loyaltyPointsSpent = 0;
    let loyaltyDiscount = 0;
    if (loyaltyRewardId && store.loyaltyEnabled !== false) {
      const rew = v2Catalog.LOYALTY_REWARDS.find(r => r.id === loyaltyRewardId);
      const uRow = await tx.get('SELECT loyalty_points FROM users WHERE id = ?', [user.id]);
      if (rew && Number(uRow?.loyalty_points || 0) >= rew.pointsCost) {
        appliedRewardId = rew.id;
        loyaltyPointsSpent = rew.pointsCost;
        if (rew.type === 'free_delivery') {
          loyaltyDiscount = deliveryFee;
          deliveryFee = 0;
        } else {
          loyaltyDiscount = Number(Math.min(Math.max(0, subtotal - (promo.freeDelivery ? 0 : promoDiscount)), rew.value).toFixed(2));
        }
      }
    }

    const productAfterDiscount = Math.max(0, subtotal - (promo.freeDelivery ? 0 : promoDiscount) - (appliedRewardId === 'rew_free_del' ? 0 : loyaltyDiscount));
    const total = Number((productAfterDiscount + deliveryFee).toFixed(2));

    // Compteur atomique dédié (ne touche JAMAIS ni ne verrouille la ligne 'config' des comptes bancaires !)
    let nextCounter;
    if (tx.mode === 'postgres') {
      const cRow = await tx.get(`
        INSERT INTO store_settings (key, value) VALUES ('order_counter', '101')
        ON CONFLICT (key) DO UPDATE SET value = (CAST(store_settings.value AS INTEGER) + 1)::TEXT
        RETURNING CAST(value AS INTEGER) AS next_val
      `);
      nextCounter = Number(cRow?.next_val || 101);
    } else {
      await tx.run("INSERT OR IGNORE INTO store_settings (key, value) VALUES ('order_counter', '100')");
      await tx.run("UPDATE store_settings SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'order_counter'");
      const cRow = await tx.get("SELECT CAST(value AS INTEGER) AS next_val FROM store_settings WHERE key = 'order_counter'");
      nextCounter = Number(cRow?.next_val || 101);
    }
    const orderNumber = `WS-${String(nextCounter).padStart(4, '0')}`;

    const now = Date.now();
    const prepMs = (Number(store.prepMinutesBeforeLate) || 15) * 60 * 1000;
    const schedMs = scheduledFor ? new Date(scheduledFor).getTime() : null;
    const isFutureScheduled = schedMs && schedMs > now + prepMs;
    const targetDue = schedMs ? Math.max(now + prepMs, schedMs) : now + prepMs;

    const newId = uuidv4();
    const isConfirmedForKitchen = ['PAID', 'CASH_ON_DELIVERY'].includes(paymentStatus || 'PAID');
    const autoAccept = Boolean(store.autoAcceptOrders);
    const initialStatus = !isConfirmedForKitchen
      ? 'PENDING_PAYMENT'
      : (!autoAccept ? 'AWAITING_ACCEPTANCE' : (isFutureScheduled ? 'SCHEDULED' : 'PREPARING'));
    const isAcceptedNow = isConfirmedForKitchen && autoAccept;
    const nowIso = new Date().toISOString();
    const pointsEarned = (isConfirmedForKitchen && store.loyaltyEnabled !== false)
      ? Math.floor(total * v2Catalog.LOYALTY_POINTS_PER_EURO)
      : 0;

    await tx.run(`
      INSERT INTO orders (
        id, order_number, ticket_qr_token, client_qr_token, user_id,
        customer_name, customer_phone, address, address_details, client_lat, client_lng,
        restaurant_name, restaurant_phone, items_json, general_notes, scheduled_for,
        subtotal, delivery_fee, total,
        fulfillment_type, delivery_zone_name, promo_code, promo_discount,
        loyalty_reward_id, loyalty_points_spent, loyalty_points_earned, loyalty_discount,
        payment_method, payment_status, stripe_session_id,
        status, accepted_at, due_at, is_late, printed, driver_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, '{}', ?)
    `, [
      newId, orderNumber, uuidv4(), uuidv4(), user.id,
      user.fullName, user.phone,
      usePickup ? 'Click & Collect — Retrait au comptoir (Original’s Metz)' : user.address,
      usePickup ? '' : (user.addressDetails || ''),
      usePickup ? store.lat : (clientLat ?? user.lat ?? null),
      usePickup ? store.lng : (clientLng ?? user.lng ?? null),
      store.restaurantName, store.phone, JSON.stringify(verifiedItems),
      clip(generalNotes, 250), scheduledFor || null,
      subtotal, deliveryFee, total,
      delQuote.fulfillmentType, delQuote.zoneName, appliedPromoCode, promoDiscount,
      appliedRewardId, loyaltyPointsSpent, pointsEarned, loyaltyDiscount,
      paymentMethod || 'apple_pay', paymentStatus || 'PAID', stripeSessionId || null,
      initialStatus, isAcceptedNow ? nowIso : null,
      new Date(targetDue).toISOString(), nowIso
    ]);

    if (isConfirmedForKitchen && appliedPromoCode) {
      await tx.run('UPDATE promo_codes SET uses_count = uses_count + 1 WHERE code = ?', [appliedPromoCode]);
    }
    if (isConfirmedForKitchen && loyaltyPointsSpent > 0) {
      await adjustUserLoyaltyPoints(user.id, -loyaltyPointsSpent, `Récompense utilisée sur ${orderNumber}`, newId, tx);
    }
    if (pointsEarned > 0) {
      await adjustUserLoyaltyPoints(user.id, pointsEarned, `Points gagnés sur ${orderNumber}`, newId, tx);
    }

    return newId;
  });

  invalidateStatsCache();
  return getOrderById(id);
}

async function markOrderPaidAtomic(orderId, targetStatus) {
  const nowIso = new Date().toISOString();
  const acceptedAt = targetStatus === 'AWAITING_ACCEPTANCE' ? null : nowIso;
  const res = await getDb().run(`
    UPDATE orders SET payment_status = 'PAID', status = ?, accepted_at = ?
    WHERE id = ? AND payment_status != 'PAID'
  `, [targetStatus, acceptedAt, orderId]);
  if (res.changes === 0) return null;
  invalidateStatsCache();
  const ord = await getOrderById(orderId);
  const store = await getStore();
  if (ord && ord.promoCode) {
    await getDb().run('UPDATE promo_codes SET uses_count = uses_count + 1 WHERE code = ?', [ord.promoCode]);
  }
  if (ord && ord.loyaltyPointsSpent > 0) {
    await adjustUserLoyaltyPoints(ord.userId, -ord.loyaltyPointsSpent, `Récompense utilisée sur ${ord.orderNumber}`, ord.id);
  }
  if (ord && ord.loyaltyPointsEarned === 0 && store.loyaltyEnabled !== false) {
    const pts = Math.floor(ord.total * v2Catalog.LOYALTY_POINTS_PER_EURO);
    if (pts > 0) {
      await getDb().run('UPDATE orders SET loyalty_points_earned = ? WHERE id = ?', [pts, ord.id]);
      await adjustUserLoyaltyPoints(ord.userId, pts, `Points gagnés sur ${ord.orderNumber}`, ord.id);
    }
  }
  return getOrderById(orderId);
}

async function acceptOrderAtomic(orderId, targetStatus, dueAtIso) {
  const nowIso = new Date().toISOString();
  const res = await getDb().run(`
    UPDATE orders SET status = ?, accepted_at = ?, due_at = ?, is_late = 0
    WHERE id = ? AND status = 'AWAITING_ACCEPTANCE' AND payment_status IN ('PAID', 'CASH_ON_DELIVERY')
  `, [targetStatus, nowIso, dueAtIso, orderId]);
  if (res.changes > 0) invalidateStatsCache();
  return res.changes > 0 ? getOrderById(orderId) : null;
}

async function rejectOrderAtomic(orderId) {
  const ord = await getOrderById(orderId);
  if (!ord || !['AWAITING_ACCEPTANCE', 'PENDING_PAYMENT'].includes(ord.status)) return null;
  const res = await getDb().run(`
    UPDATE orders SET status = 'CANCELLED', is_late = 0
    WHERE id = ? AND status IN ('AWAITING_ACCEPTANCE', 'PENDING_PAYMENT')
  `, [orderId]);
  if (res.changes === 0) return null;
  invalidateStatsCache();
  // Rembourse les points dépensés et retire les points gagnés si la commande était confirmée puis refusée
  if (['PAID', 'CASH_ON_DELIVERY'].includes(ord.paymentStatus)) {
    if (ord.loyaltyPointsSpent > 0) {
      await adjustUserLoyaltyPoints(ord.userId, ord.loyaltyPointsSpent, `Remboursement points (commande refusée ${ord.orderNumber})`, ord.id);
    }
    if (ord.loyaltyPointsEarned > 0) {
      await adjustUserLoyaltyPoints(ord.userId, -ord.loyaltyPointsEarned, `Annulation points (commande refusée ${ord.orderNumber})`, ord.id);
    }
  }
  return getOrderById(orderId);
}

async function requestOrderCancelAtomic(orderId, userId, reason) {
  const ord = await getOrderById(orderId);
  if (!ord) throw new Error('Commande introuvable.');
  if (ord.userId !== userId) throw new Error('Vous ne pouvez annuler que vos propres commandes.');
  if (ord.status === 'DELIVERED' || ord.status === 'CANCELLED') {
    throw new Error('Cette commande ne peut plus être annulée.');
  }
  if (ord.cancelRequested) {
    throw new Error('Vous avez déjà utilisé votre unique demande d’annulation pour cette commande.');
  }
  const cleanReason = clip(reason || 'Demande client', 220);
  const nowIso = new Date().toISOString();
  const res = await getDb().run(`
    UPDATE orders
    SET cancel_requested = 1, cancel_reason = ?, cancel_requested_at = ?, cancel_status = 'PENDING'
    WHERE id = ? AND COALESCE(cancel_requested, 0) = 0 AND status NOT IN ('DELIVERED', 'CANCELLED')
  `, [cleanReason, nowIso, orderId]);
  if (res.changes === 0) throw new Error('Demande d’annulation déjà enregistrée.');
  return getOrderById(orderId);
}

async function resolveOrderCancelAtomic(orderId, { decision, note = '', refundStatus = 'NONE' }) {
  const ord = await getOrderById(orderId);
  if (!ord) throw new Error('Commande introuvable.');
  if (!ord.cancelRequested || ord.cancelStatus !== 'PENDING') {
    throw new Error('Aucune demande d’annulation en attente sur cette commande.');
  }
  const cleanNote = clip(note, 220);
  if (decision === 'approve') {
    await getDb().run(`
      UPDATE orders
      SET status = 'CANCELLED', cancel_status = 'APPROVED', cancel_admin_note = ?, refund_status = ?, is_late = 0
      WHERE id = ?
    `, [cleanNote, refundStatus || 'NONE', orderId]);
    invalidateStatsCache();
  } else {
    await getDb().run(`
      UPDATE orders
      SET cancel_status = 'REJECTED', cancel_admin_note = ?
      WHERE id = ?
    `, [cleanNote, orderId]);
  }
  return getOrderById(orderId);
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
    driverId: 'driver_id',
    routeStopIndex: 'route_stop_index',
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
  if (patch.status !== undefined || patch.isLate !== undefined) invalidateStatsCache();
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

// --- GESTION DE FLOTTE & LIVREURS MULTI-COMMANDES ---
async function createDriverAccount({ fullName, username, phone, password }) {
  const db = getDb();
  const cleanUser = clip(String(username || '').replace(/\s+/g, ''), 40);
  const cleanPhone = normalizePhone(phone || '');
  if (!fullName || !cleanUser || !password || String(password).length < 4) {
    throw new Error('Nom, identifiant et mot de passe (4 caractères min.) sont requis.');
  }
  const exists = await db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [cleanUser]);
  if (exists) throw new Error('Cet identifiant livreur existe déjà.');
  const id = 'drv-' + uuidv4().slice(0, 8);
  const now = new Date().toISOString();
  await db.run(`
    INSERT INTO users (id, username, role, full_name, phone, address, address_details, lat, lng, password_hash, driver_online, created_at)
    VALUES (?, ?, 'driver', ?, ?, 'Original’s Metz', '', 49.1315, 6.1710, ?, 0, ?)
  `, [id, cleanUser, clip(fullName, 80), cleanPhone, await hashPassword(password), now]);
  return mapUser(await db.get('SELECT * FROM users WHERE id = ?', [id]));
}

async function getDriversFleet() {
  const rows = await getDb().all(`
    SELECT * FROM users
    WHERE role = 'driver' OR (role != 'admin' AND permissions_json IS NOT NULL AND permissions_json LIKE '%"canDeliver":true%')
    ORDER BY created_at ASC
  `);
  return rows
    .map(mapUser)
    .filter(u => u && !u.permissions?.isBlocked && (u.role === 'driver' || (u.permissions?.canDeliver && u.role !== 'admin')));
}

async function getUserById(userId) {
  return mapUser(await getDb().get('SELECT * FROM users WHERE id = ?', [userId]));
}

async function updateDriverPresence(userId, { lat, lng, online = true }) {
  const nowIso = new Date().toISOString();
  const hasCoords = lat != null && lng != null && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
  if (hasCoords) {
    await getDb().run(
      'UPDATE users SET driver_lat = ?, driver_lng = ?, driver_loc_at = ?, driver_online = ? WHERE id = ?',
      [Number(lat), Number(lng), nowIso, online ? 1 : 0, userId]
    );
  } else {
    await getDb().run('UPDATE users SET driver_online = ? WHERE id = ?', [online ? 1 : 0, userId]);
  }
  invalidateSessionForUser(userId);
  return getUserById(userId);
}

async function getDriverCarriedOrders(driverId) {
  const rows = await getDb().all(`
    SELECT * FROM orders
    WHERE payment_status IN ('PAID', 'CASH_ON_DELIVERY')
      AND COALESCE(fulfillment_type, 'delivery') = 'delivery'
      AND status IN ('PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY')
      AND driver_id = ?
    ORDER BY route_stop_index ASC, created_at ASC
  `, [driverId]);
  return Promise.all(rows.map(r => mapOrder(r, false)));
}

async function getOrderById(id) { return mapOrder(await getDb().get('SELECT * FROM orders WHERE id = ?', [id])); }
async function getOrderByTicketToken(t) { return mapOrder(await getDb().get('SELECT * FROM orders WHERE ticket_qr_token = ?', [t])); }
async function getOrderByClientToken(t) { return mapOrder(await getDb().get('SELECT * FROM orders WHERE client_qr_token = ?', [t])); }
async function getOrderByStripeSession(sid) { return mapOrder(await getDb().get('SELECT * FROM orders WHERE stripe_session_id = ?', [sid])); }

async function getUserOrders(userId, limit = 30) {
  const rows = await getDb().all("SELECT * FROM orders WHERE user_id = ? AND payment_status IN ('PAID', 'AWAITING_TRANSFER', 'AWAITING_REVOLUT', 'CASH_ON_DELIVERY') ORDER BY created_at DESC LIMIT ?", [userId, limit]);
  return Promise.all(rows.map(r => mapOrder(r, false)));
}
async function getRecentPaidOrders(limit = 100) {
  const rows = await getDb().all("SELECT * FROM orders WHERE payment_status IN ('PAID', 'AWAITING_TRANSFER', 'AWAITING_REVOLUT', 'CASH_ON_DELIVERY') ORDER BY created_at DESC LIMIT ?", [limit]);
  return Promise.all(rows.map(r => mapOrder(r, false)));
}
async function getActiveKitchenAndScheduledOrders() {
  const rows = await getDb().all("SELECT * FROM orders WHERE payment_status IN ('PAID', 'CASH_ON_DELIVERY') AND status IN ('PREPARING', 'SCHEDULED')");
  return Promise.all(rows.map(r => mapOrder(r, false)));
}
async function getPendingAcceptanceOrders() {
  const rows = await getDb().all("SELECT * FROM orders WHERE payment_status IN ('PAID', 'CASH_ON_DELIVERY') AND status = 'AWAITING_ACCEPTANCE' ORDER BY created_at ASC LIMIT 50");
  return Promise.all(rows.map(r => mapOrder(r, false)));
}
async function getDriverActiveOrders() {
  const rows = await getDb().all("SELECT * FROM orders WHERE payment_status IN ('PAID', 'CASH_ON_DELIVERY') AND COALESCE(fulfillment_type, 'delivery') = 'delivery' AND status IN ('PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY') ORDER BY created_at DESC LIMIT 50");
  return Promise.all(rows.map(r => mapOrder(r, false)));
}

function resolveActiveServiceStart(store) {
  if (store?.serviceStartedAt) {
    const t = new Date(store.serviceStartedAt).getTime();
    if (!Number.isNaN(t) && t <= Date.now()) return new Date(t).toISOString();
  }
  // Shift intelligent pour un resto ouvert 17h00 -> 04h30 (heure de Metz / Paris)
  try {
    const now = new Date();
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Paris',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', hour12: false
      }).formatToParts(now).map(p => [p.type, p.value])
    );
    const parisHour = parseInt(parts.hour, 10) || 0;
    const baseDate = new Date(`${parts.year}-${parts.month}-${parts.day}T10:00:00.000Z`);
    if (parisHour < 6) baseDate.setUTCDate(baseDate.getUTCDate() - 1);
    return baseDate.toISOString();
  } catch {
    return new Date(Date.now() - 16 * 60 * 60 * 1000).toISOString();
  }
}

async function startNewServiceShift() {
  const nowIso = new Date().toISOString();
  await updateStore({ serviceStartedAt: nowIso });
  invalidateStatsCache();
  return { serviceStartedAt: nowIso };
}

function classifyPaymentChannel(o) {
  const pm = String(o.paymentMethod || '').toLowerCase();
  if (o.paymentStatus === 'CASH_ON_DELIVERY' || pm.includes('esp') || pm === 'cash') return 'cash';
  if (pm.includes('rib') || pm.includes('virement') || pm.includes('bank')) return 'rib';
  return 'online';
}

async function getOrdersInWindow(period = 30, includeCancelled = false) {
  const db = getDb();
  const store = await getStore();
  const p = String(period ?? '30').trim().toLowerCase();
  const statusFilter = includeCancelled ? '' : " AND status != 'CANCELLED'";
  let sinceIso = null;
  let serviceStartedAt = resolveActiveServiceStart(store);

  if (p === 'service') {
    sinceIso = serviceStartedAt;
  } else {
    const d = parseInt(p, 10);
    if (Number.isFinite(d) && d > 0) {
      sinceIso = new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString();
    }
  }

  let rows;
  if (sinceIso) {
    rows = await db.all(
      `SELECT * FROM orders WHERE payment_status IN ('PAID', 'CASH_ON_DELIVERY')${statusFilter} AND created_at >= ? ORDER BY created_at DESC`,
      [sinceIso]
    );
  } else {
    rows = await db.all(
      `SELECT * FROM orders WHERE payment_status IN ('PAID', 'CASH_ON_DELIVERY')${statusFilter} ORDER BY created_at DESC LIMIT 2000`
    );
  }
  const orders = await Promise.all(rows.map(r => mapOrder(r, false)));
  return { orders, sinceIso, serviceStartedAt, period: p };
}

async function getTodayStats() {
  if (cache.todayStats && (Date.now() - cache.todayStatsAt) < 3000) {
    return cache.todayStats;
  }
  const { orders: allShift, serviceStartedAt } = await getOrdersInWindow('service', true);
  const valid = allShift.filter(o => o.status !== 'CANCELLED');
  const cancelledCount = allShift.length - valid.length;
  const pendingCount = valid.filter(o => o.status === 'AWAITING_ACCEPTANCE').length;

  let withDelivery = 0;
  let withoutDelivery = 0;
  let deliveryFees = 0;
  let subtotalGross = 0;
  let discounts = 0;
  let cashRevenue = 0, cashCount = 0;
  let onlineRevenue = 0, onlineCount = 0;
  let ribRevenue = 0, ribCount = 0;
  let deliveryCount = 0, pickupCount = 0;
  let lateCount = 0;

  for (const o of valid) {
    const tot = Number(o.total || 0);
    const fee = Number(o.deliveryFee || 0);
    const netProd = Math.max(0, tot - fee);
    withDelivery += tot;
    withoutDelivery += netProd;
    deliveryFees += fee;
    subtotalGross += Number(o.subtotal || 0);
    discounts += Number(o.promoDiscount || 0) + Number(o.loyaltyDiscount || 0);
    if (o.fulfillmentType === 'pickup') pickupCount++;
    else deliveryCount++;
    if (o.isLate) lateCount++;

    const ch = classifyPaymentChannel(o);
    if (ch === 'cash') { cashCount++; cashRevenue += tot; }
    else if (ch === 'rib') { ribCount++; ribRevenue += tot; }
    else { onlineCount++; onlineRevenue += tot; }
  }

  const count = valid.length;
  const totalWithCancelled = allShift.length;
  const res = {
    todayCount: count,
    todayRevenue: Number(withDelivery.toFixed(2)),
    avgBasket: count > 0 ? Number((withDelivery / count).toFixed(2)) : 0,
    serviceStartedAt,
    serviceOrdersCount: count,
    servicePendingCount: pendingCount,
    serviceCancelledCount: cancelledCount,
    serviceAcceptanceRate: totalWithCancelled > 0 ? Math.round((count / totalWithCancelled) * 100) : 100,
    serviceOnTimeRate: count > 0 ? Math.round(((count - lateCount) / count) * 100) : 100,
    serviceTotalWithDelivery: Number(withDelivery.toFixed(2)),
    serviceTotalWithoutDelivery: Number(withoutDelivery.toFixed(2)),
    serviceDeliveryFees: Number(deliveryFees.toFixed(2)),
    serviceSubtotalGross: Number(subtotalGross.toFixed(2)),
    serviceDiscounts: Number(discounts.toFixed(2)),
    serviceAvgWithDelivery: count > 0 ? Number((withDelivery / count).toFixed(2)) : 0,
    serviceAvgWithoutDelivery: count > 0 ? Number((withoutDelivery / count).toFixed(2)) : 0,
    serviceCashRevenue: Number(cashRevenue.toFixed(2)),
    serviceCashCount: cashCount,
    serviceOnlineRevenue: Number(onlineRevenue.toFixed(2)),
    serviceOnlineCount: onlineCount,
    serviceRibRevenue: Number(ribRevenue.toFixed(2)),
    serviceRibCount: ribCount,
    serviceDeliveryCount: deliveryCount,
    servicePickupCount: pickupCount,
    serviceUberSaved30: Number((withoutDelivery * 0.30).toFixed(2))
  };
  cache.todayStats = res;
  cache.todayStatsAt = Date.now();
  return res;
}

// --- STATISTIQUES AVANCÉES, CAISSE UBER EATS MANAGER & EXPORT COMPTABILITÉ V2 ---
async function getOrdersForExport(days = 30) {
  const { orders } = await getOrdersInWindow(days, false);
  return orders;
}

async function getAdvancedAnalytics(period = 'service') {
  const { orders: allInWindow, serviceStartedAt, period: p } = await getOrdersInWindow(period, true);
  const orders = allInWindow.filter(o => o.status !== 'CANCELLED');
  const cancelledCount = allInWindow.length - orders.length;

  let totalRevenue = 0;
  let netProductRevenue = 0;
  let grossSubtotal = 0;
  let totalDiscounts = 0;
  let totalPromoDiscounts = 0;
  let totalLoyaltyDiscounts = 0;
  let totalDeliveryFees = 0;
  let deliveryCount = 0;
  let deliveryRevenue = 0;
  let pickupCount = 0;
  let pickupRevenue = 0;
  let cashCount = 0, cashRevenue = 0;
  let onlineCount = 0, onlineRevenue = 0;
  let ribCount = 0, ribRevenue = 0;
  let lateCount = 0;

  const dailyMap = new Map();
  const hourlyMap = new Map();
  const prodMap = new Map();
  const driverMap = new Map();

  for (const o of orders) {
    const tot = Number(o.total || 0);
    const fee = Number(o.deliveryFee || 0);
    const netProd = Math.max(0, tot - fee);
    totalRevenue += tot;
    netProductRevenue += netProd;
    grossSubtotal += Number(o.subtotal || 0);
    totalPromoDiscounts += Number(o.promoDiscount || 0);
    totalLoyaltyDiscounts += Number(o.loyaltyDiscount || 0);
    totalDiscounts += Number(o.promoDiscount || 0) + Number(o.loyaltyDiscount || 0);
    totalDeliveryFees += fee;
    if (o.isLate) lateCount++;

    if (o.fulfillmentType === 'pickup') {
      pickupCount++;
      pickupRevenue += tot;
    } else {
      deliveryCount++;
      deliveryRevenue += tot;
    }

    const ch = classifyPaymentChannel(o);
    if (ch === 'cash') { cashCount++; cashRevenue += tot; }
    else if (ch === 'rib') { ribCount++; ribRevenue += tot; }
    else { onlineCount++; onlineRevenue += tot; }

    // Réconciliation caisse par livreur (très utile en fin de service)
    if (o.fulfillmentType !== 'pickup' && (o.driverId || o.driver?.name)) {
      const dKey = o.driverId || o.driver?.name;
      const dName = o.driver?.name || 'Livreur';
      const prevD = driverMap.get(dKey) || {
        driverId: o.driverId || null,
        driverName: dName,
        deliveriesCount: 0,
        deliveredCount: 0,
        totalCollected: 0,
        cashToHandIn: 0,
        onlineCollected: 0,
        deliveryFeesGenerated: 0
      };
      prevD.deliveriesCount += 1;
      if (o.status === 'DELIVERED') prevD.deliveredCount += 1;
      prevD.totalCollected = Number((prevD.totalCollected + tot).toFixed(2));
      if (ch === 'cash') prevD.cashToHandIn = Number((prevD.cashToHandIn + tot).toFixed(2));
      else prevD.onlineCollected = Number((prevD.onlineCollected + tot).toFixed(2));
      prevD.deliveryFeesGenerated = Number((prevD.deliveryFeesGenerated + fee).toFixed(2));
      driverMap.set(dKey, prevD);
    }

    const dayKey = String(o.createdAt || '').slice(0, 10);
    if (dayKey) {
      const prev = dailyMap.get(dayKey) || { date: dayKey, orders: 0, revenue: 0, netProducts: 0, deliveryFees: 0 };
      prev.orders += 1;
      prev.revenue = Number((prev.revenue + tot).toFixed(2));
      prev.netProducts = Number((prev.netProducts + netProd).toFixed(2));
      prev.deliveryFees = Number((prev.deliveryFees + fee).toFixed(2));
      dailyMap.set(dayKey, prev);
    }

    if (o.createdAt) {
      try {
        const hh = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(new Date(o.createdAt)).replace(/\D/g, '').padStart(2, '0');
        const hPrev = hourlyMap.get(hh) || { hour: `${hh}h`, hourNum: parseInt(hh, 10), orders: 0, revenue: 0 };
        hPrev.orders += 1;
        hPrev.revenue = Number((hPrev.revenue + tot).toFixed(2));
        hourlyMap.set(hh, hPrev);
      } catch {}
    }

    for (const it of (o.items || [])) {
      const lineRev = Number(it.price || 0) * Number(it.qty || 1);
      const pv = prodMap.get(it.name) || { name: it.name, qty: 0, revenue: 0 };
      pv.qty += Number(it.qty || 1);
      pv.revenue = Number((pv.revenue + lineRev).toFixed(2));
      prodMap.set(it.name, pv);
    }
  }

  const daily = [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-14);
  const hourly = [...hourlyMap.values()].sort((a, b) => a.hourNum - b.hourNum);
  const topProducts = [...prodMap.values()]
    .sort((a, b) => b.revenue - a.revenue || b.qty - a.qty)
    .slice(0, 10)
    .map(pr => ({
      ...pr,
      sharePct: grossSubtotal > 0 ? Math.round((pr.revenue / grossSubtotal) * 100) : 0
    }));
  const driverBreakdown = [...driverMap.values()].sort((a, b) => b.deliveriesCount - a.deliveriesCount);

  const periodLabels = {
    service: 'Service en cours',
    '1': 'Dernières 24h',
    '7': '7 derniers jours',
    '30': '30 derniers jours',
    '0': 'Tout l’historique'
  };
  const totalCount = orders.length;
  const totalAll = allInWindow.length;

  return {
    period: p,
    days: p === 'service' ? -1 : (parseInt(p, 10) || 0),
    periodLabel: periodLabels[p] || `${p} jours`,
    serviceStartedAt,
    ordersCount: totalCount,
    cancelledCount,
    acceptanceRate: totalAll > 0 ? Math.round((totalCount / totalAll) * 100) : 100,
    onTimeRate: totalCount > 0 ? Math.round(((totalCount - lateCount) / totalCount) * 100) : 100,
    totalRevenue: Number(totalRevenue.toFixed(2)),
    netProductRevenue: Number(netProductRevenue.toFixed(2)),
    grossSubtotal: Number(grossSubtotal.toFixed(2)),
    avgBasket: totalCount ? Number((totalRevenue / totalCount).toFixed(2)) : 0,
    avgBasketWithoutDelivery: totalCount ? Number((netProductRevenue / totalCount).toFixed(2)) : 0,
    totalDiscounts: Number(totalDiscounts.toFixed(2)),
    totalPromoDiscounts: Number(totalPromoDiscounts.toFixed(2)),
    totalLoyaltyDiscounts: Number(totalLoyaltyDiscounts.toFixed(2)),
    totalDeliveryFees: Number(totalDeliveryFees.toFixed(2)),
    deliveryCount,
    deliveryRevenue: Number(deliveryRevenue.toFixed(2)),
    pickupCount,
    pickupRevenue: Number(pickupRevenue.toFixed(2)),
    cashCount,
    cashRevenue: Number(cashRevenue.toFixed(2)),
    onlineCount,
    onlineRevenue: Number(onlineRevenue.toFixed(2)),
    ribCount,
    ribRevenue: Number(ribRevenue.toFixed(2)),
    uberEatsSaved30: Number((netProductRevenue * 0.30).toFixed(2)),
    revenueHT10: Number((totalRevenue / 1.10).toFixed(2)),
    vat10Amount: Number((totalRevenue - totalRevenue / 1.10).toFixed(2)),
    driverBreakdown,
    hourly,
    daily,
    topProducts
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
  getPromoCodes, validatePromoCode, upsertPromoCode, togglePromoCode, deletePromoCode,
  getUserLoyalty, adjustUserLoyaltyPoints, quoteOrder,
  createOrder, markOrderPaidAtomic, acceptOrderAtomic, rejectOrderAtomic,
  requestOrderCancelAtomic, resolveOrderCancelAtomic, updateOrderFields, addOrderMessage,
  createDriverAccount, getDriversFleet, getUserById, updateDriverPresence, getDriverCarriedOrders,
  getOrderById, getOrderByTicketToken, getOrderByClientToken, getOrderByStripeSession,
  getUserOrders, getRecentPaidOrders, getActiveKitchenAndScheduledOrders, getPendingAcceptanceOrders, getDriverActiveOrders,
  getTodayStats, startNewServiceShift, getOrdersForExport, getAdvancedAnalytics
};
