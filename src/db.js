const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { INITIAL_MENU } = require('./menuData');
const { createAdapter } = require('./sqlAdapter');
const v2Catalog = require('./v2Catalog');
const vault = require('./cryptoVault');

const MAX_RESTAURANTS = 5;
const DEFAULT_RESTAURANT_ID = 'rest-originals';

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

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase().slice(0, 140);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
}

function clip(str, max = 300) {
  return String(str || '').trim().slice(0, max);
}

function slugify(str) {
  const s = String(str || 'restaurant')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s || 'resto';
}

function safeImageUrl(url, fallback = '/images/ws-banner.jpg') {
  const s = String(url || '').trim();
  if (!s) return fallback;
  return (s.startsWith('https://') || s.startsWith('http://') || s.startsWith('/')) ? s : fallback;
}

function defaultStoreConfig() {
  return {
    brandLabel: 'WS',
    appName: 'WS',
    appTagline: 'Vos adresses sélectionnées, commandées en direct — sans commission.',
    restaurantName: 'Original’s',
    address: '55 Avenue De Thionville, 57050 Metz',
    lat: 49.1315,
    lng: 6.1710,
    phone: '06 99 65 85 94',
    hoursText: '17:00 – 04:30',
    isOpen: true,
    scheduledOpenAt: null,
    deliveryFee: 0,
    deliveryPricingMode: 'per_km',
    deliveryBaseFee: 0,
    deliveryPricePerKm: 0.50,
    deliveryFreeRadiusKm: 0,
    deliveryMinFee: 0,
    deliveryMaxFee: 0,
    deliveryZones: v2Catalog.DEFAULT_DELIVERY_ZONES,
    clickAndCollectEnabled: true,
    loyaltyEnabled: true,
    requireEmailVerification: true,
    maxRestaurants: MAX_RESTAURANTS,
    minOrder: 0,
    prepMinutesBeforeLate: 15,
    autoAcceptOrders: false,
    allowCashPayment: true,
    allowBankTransfer: false,
    paymentProvider: 'test',
    sumupApiKey: process.env.SUMUP_API_KEY || '',
    sumupMerchantCode: process.env.SUMUP_MERCHANT_CODE || '',
    stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
    bankHolderName: 'WS — Original’s Metz',
    bankName: '',
    bankIban: '',
    bankBic: '',
    bankVisaPayoutNote: '',
    emailConfig: {
      smtpHost: process.env.SMTP_HOST || '',
      smtpPort: Number(process.env.SMTP_PORT || 587),
      smtpUser: process.env.SMTP_USER || '',
      smtpPass: process.env.SMTP_PASS || '',
      resendApiKey: process.env.RESEND_API_KEY || '',
      fromEmail: process.env.SMTP_FROM || '',
      fromName: 'WS — Commande directe'
    },
    _v3Migrated: true,
    baseUrl: process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:3100',
    orderCounter: 100,
    commonTicketCounter: 1,
    cashHandoverCounter: 0,
    printer: {
      mode: 'browser_auto',
      host: '192.168.1.100',
      port: 9100,
      windowsPrinterName: 'POS-80',
      autoPrint: true,
      paperWidth: 42
    },
    notifications: {
      ringtone: 'ws_pro',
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

    CREATE TABLE IF NOT EXISTS restaurants (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      tagline TEXT,
      cuisine TEXT DEFAULT 'Burgers & Street Food',
      banner_img TEXT,
      logo_img TEXT,
      address TEXT NOT NULL,
      lat DOUBLE PRECISION DEFAULT 49.1315,
      lng DOUBLE PRECISION DEFAULT 6.1710,
      phone TEXT,
      hours_text TEXT DEFAULT '17:00 – 04:30',
      prep_minutes INTEGER DEFAULT 15,
      is_open INTEGER DEFAULT 1,
      scheduled_open_at TEXT,
      delivery_pricing_mode TEXT DEFAULT 'per_km',
      delivery_fee DOUBLE PRECISION DEFAULT 0,
      delivery_base_fee DOUBLE PRECISION DEFAULT 0,
      delivery_price_per_km DOUBLE PRECISION DEFAULT 0.5,
      delivery_free_radius_km DOUBLE PRECISION DEFAULT 0,
      delivery_min_fee DOUBLE PRECISION DEFAULT 0,
      delivery_max_fee DOUBLE PRECISION DEFAULT 0,
      delivery_zones_json TEXT,
      click_collect_enabled INTEGER DEFAULT 1,
      service_started_at TEXT,
      active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE,
      email TEXT,
      email_verified INTEGER DEFAULT 0,
      email_code_hash TEXT,
      email_code_expires_at TEXT,
      email_code_attempts INTEGER DEFAULT 0,
      email_code_sent_at TEXT,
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
      driver_cash_float DOUBLE PRECISION DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT DEFAULT 'rest-originals',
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
      restaurant_id TEXT DEFAULT 'rest-originals',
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
      cash_expected DOUBLE PRECISION DEFAULT 0,
      cash_client_bill DOUBLE PRECISION DEFAULT 0,
      cash_change_to_prepare DOUBLE PRECISION DEFAULT 0,
      cash_confirm_code TEXT,
      cash_qr_seal TEXT,
      cash_collected DOUBLE PRECISION DEFAULT 0,
      cash_received_from_client DOUBLE PRECISION DEFAULT 0,
      cash_change_returned DOUBLE PRECISION DEFAULT 0,
      cash_collected_at TEXT,
      cash_collected_by_id TEXT,
      cash_collected_by_name TEXT,
      cash_cert_hash TEXT,
      cash_settled INTEGER DEFAULT 0,
      cash_handover_id TEXT,
      created_at TEXT NOT NULL,
      delivered_at TEXT
    );

    CREATE TABLE IF NOT EXISTS driver_cash_handovers (
      id TEXT PRIMARY KEY,
      receipt_number TEXT UNIQUE NOT NULL,
      driver_id TEXT NOT NULL,
      driver_name TEXT NOT NULL,
      expected_amount DOUBLE PRECISION NOT NULL,
      handed_amount DOUBLE PRECISION NOT NULL,
      discrepancy DOUBLE PRECISION NOT NULL,
      float_before DOUBLE PRECISION DEFAULT 0,
      float_after DOUBLE PRECISION DEFAULT 0,
      orders_count INTEGER DEFAULT 0,
      order_ids_json TEXT NOT NULL,
      order_numbers_json TEXT NOT NULL,
      status TEXT NOT NULL,
      cert_hash TEXT NOT NULL,
      notes TEXT,
      verified_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS common_tickets (
      id TEXT PRIMARY KEY,
      ticket_number TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      period_label TEXT,
      restaurant_ids_json TEXT NOT NULL,
      restaurant_breakdown_json TEXT NOT NULL,
      extra_lines_json TEXT,
      orders_count INTEGER DEFAULT 0,
      net_products DOUBLE PRECISION DEFAULT 0,
      delivery_fees DOUBLE PRECISION DEFAULT 0,
      discounts DOUBLE PRECISION DEFAULT 0,
      total_ttc DOUBLE PRECISION DEFAULT 0,
      cash_total DOUBLE PRECISION DEFAULT 0,
      online_total DOUBLE PRECISION DEFAULT 0,
      rib_total DOUBLE PRECISION DEFAULT 0,
      vat_rate DOUBLE PRECISION DEFAULT 10,
      vat_amount DOUBLE PRECISION DEFAULT 0,
      notes TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL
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
      restaurant_id TEXT DEFAULT 'rest-originals',
      menu_item_id TEXT,
      user_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS polls (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT DEFAULT 'all',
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
      restaurant_id TEXT DEFAULT 'all',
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

    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(payment_status, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_rest ON orders(restaurant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, payment_status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_stripe ON orders(stripe_session_id);
    CREATE INDEX IF NOT EXISTS idx_menu_rest ON menu_items(restaurant_id, sort_order ASC);
    CREATE INDEX IF NOT EXISTS idx_messages_order ON order_messages(order_id, timestamp ASC);
    CREATE INDEX IF NOT EXISTS idx_reviews_item ON reviews(menu_item_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_admin_notif_created ON admin_notifications(is_read, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_loyalty_user ON loyalty_history(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_cash_handovers_drv ON driver_cash_handovers(driver_id, created_at DESC);
  `);

  // Migrations douces V2 -> V3 (PostgreSQL & SQLite)
  if (db.mode === 'postgres') {
    const pgAlters = [
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified INTEGER DEFAULT 1;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS email_code_hash TEXT;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS email_code_expires_at TEXT;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS email_code_attempts INTEGER DEFAULT 0;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS email_code_sent_at TEXT;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions_json TEXT;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS loyalty_points INTEGER DEFAULT 0;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_lat DOUBLE PRECISION;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_lng DOUBLE PRECISION;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_loc_at TEXT;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_online INTEGER DEFAULT 0;',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_cash_float DOUBLE PRECISION DEFAULT 0;',
      "ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS restaurant_id TEXT DEFAULT 'rest-originals';",
      "ALTER TABLE orders ADD COLUMN IF NOT EXISTS restaurant_id TEXT DEFAULT 'rest-originals';",
      "ALTER TABLE orders ADD COLUMN IF NOT EXISTS fulfillment_type TEXT DEFAULT 'delivery';",
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_zone_name TEXT;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_code TEXT;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_discount DOUBLE PRECISION DEFAULT 0;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS loyalty_reward_id TEXT;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS loyalty_points_spent INTEGER DEFAULT 0;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS loyalty_points_earned INTEGER DEFAULT 0;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS loyalty_discount DOUBLE PRECISION DEFAULT 0;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_id TEXT;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS route_stop_index INTEGER DEFAULT 0;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_expected DOUBLE PRECISION DEFAULT 0;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_client_bill DOUBLE PRECISION DEFAULT 0;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_change_to_prepare DOUBLE PRECISION DEFAULT 0;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_confirm_code TEXT;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_qr_seal TEXT;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_collected DOUBLE PRECISION DEFAULT 0;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_received_from_client DOUBLE PRECISION DEFAULT 0;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_change_returned DOUBLE PRECISION DEFAULT 0;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_collected_at TEXT;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_collected_by_id TEXT;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_collected_by_name TEXT;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_cert_hash TEXT;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_settled INTEGER DEFAULT 0;',
      'ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_handover_id TEXT;',
      "ALTER TABLE reviews ADD COLUMN IF NOT EXISTS restaurant_id TEXT DEFAULT 'rest-originals';",
      "ALTER TABLE polls ADD COLUMN IF NOT EXISTS restaurant_id TEXT DEFAULT 'all';",
      "ALTER TABLE promo_codes ADD COLUMN IF NOT EXISTS restaurant_id TEXT DEFAULT 'all';"
    ];
    for (const sql of pgAlters) await db.exec(sql).catch(() => {});
    const tables = [
      'store_settings', 'restaurants', 'users', 'sessions', 'menu_items', 'orders',
      'common_tickets', 'driver_cash_handovers', 'order_messages', 'reviews', 'polls', 'poll_votes',
      'admin_notifications', 'media_assets', 'promo_codes', 'loyalty_history'
    ];
    for (const t of tables) await db.exec(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY;`).catch(() => {});
  } else {
    const ensureCol = async (table, col, def) => {
      const cols = await db.all(`PRAGMA table_info(${table})`);
      if (!cols.some(c => c.name === col)) await db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`);
    };
    await ensureCol('users', 'email', 'TEXT');
    await ensureCol('users', 'email_verified', 'INTEGER DEFAULT 1');
    await ensureCol('users', 'email_code_hash', 'TEXT');
    await ensureCol('users', 'email_code_expires_at', 'TEXT');
    await ensureCol('users', 'email_code_attempts', 'INTEGER DEFAULT 0');
    await ensureCol('users', 'email_code_sent_at', 'TEXT');
    await ensureCol('users', 'permissions_json', 'TEXT');
    await ensureCol('users', 'loyalty_points', 'INTEGER DEFAULT 0');
    await ensureCol('users', 'driver_lat', 'DOUBLE PRECISION');
    await ensureCol('users', 'driver_lng', 'DOUBLE PRECISION');
    await ensureCol('users', 'driver_loc_at', 'TEXT');
    await ensureCol('users', 'driver_online', 'INTEGER DEFAULT 0');
    await ensureCol('users', 'driver_cash_float', 'DOUBLE PRECISION DEFAULT 0');
    await ensureCol('menu_items', 'restaurant_id', "TEXT DEFAULT 'rest-originals'");
    await ensureCol('orders', 'restaurant_id', "TEXT DEFAULT 'rest-originals'");
    await ensureCol('orders', 'fulfillment_type', "TEXT DEFAULT 'delivery'");
    await ensureCol('orders', 'delivery_zone_name', 'TEXT');
    await ensureCol('orders', 'promo_code', 'TEXT');
    await ensureCol('orders', 'promo_discount', 'DOUBLE PRECISION DEFAULT 0');
    await ensureCol('orders', 'loyalty_reward_id', 'TEXT');
    await ensureCol('orders', 'loyalty_points_spent', 'INTEGER DEFAULT 0');
    await ensureCol('orders', 'loyalty_points_earned', 'INTEGER DEFAULT 0');
    await ensureCol('orders', 'loyalty_discount', 'DOUBLE PRECISION DEFAULT 0');
    await ensureCol('orders', 'driver_id', 'TEXT');
    await ensureCol('orders', 'route_stop_index', 'INTEGER DEFAULT 0');
    await ensureCol('orders', 'cash_expected', 'DOUBLE PRECISION DEFAULT 0');
    await ensureCol('orders', 'cash_client_bill', 'DOUBLE PRECISION DEFAULT 0');
    await ensureCol('orders', 'cash_change_to_prepare', 'DOUBLE PRECISION DEFAULT 0');
    await ensureCol('orders', 'cash_confirm_code', 'TEXT');
    await ensureCol('orders', 'cash_qr_seal', 'TEXT');
    await ensureCol('orders', 'cash_collected', 'DOUBLE PRECISION DEFAULT 0');
    await ensureCol('orders', 'cash_received_from_client', 'DOUBLE PRECISION DEFAULT 0');
    await ensureCol('orders', 'cash_change_returned', 'DOUBLE PRECISION DEFAULT 0');
    await ensureCol('orders', 'cash_collected_at', 'TEXT');
    await ensureCol('orders', 'cash_collected_by_id', 'TEXT');
    await ensureCol('orders', 'cash_collected_by_name', 'TEXT');
    await ensureCol('orders', 'cash_cert_hash', 'TEXT');
    await ensureCol('orders', 'cash_settled', 'INTEGER DEFAULT 0');
    await ensureCol('orders', 'cash_handover_id', 'TEXT');
    await ensureCol('reviews', 'restaurant_id', "TEXT DEFAULT 'rest-originals'");
    await ensureCol('polls', 'restaurant_id', "TEXT DEFAULT 'all'");
    await ensureCol('promo_codes', 'restaurant_id', "TEXT DEFAULT 'all'");
  }

  // Configuration globale WS
  const cfgRow = await db.get('SELECT value FROM store_settings WHERE key = ?', ['config']);
  if (!cfgRow) {
    await db.run('INSERT INTO store_settings (key, value) VALUES (?, ?)', ['config', JSON.stringify(encryptStoreForPersistence(defaultStoreConfig()))]);
  }

  // Restaurant principal pré-configuré (#1 sur 5 max) : Original's Metz
  const restCnt = await db.get('SELECT COUNT(*) as c FROM restaurants');
  if (Number(restCnt?.c || 0) === 0) {
    const st = await getStore();
    await db.run(`
      INSERT INTO restaurants (
        id, slug, name, tagline, cuisine, banner_img, logo_img, address, lat, lng, phone, hours_text,
        prep_minutes, is_open, delivery_pricing_mode, delivery_fee, delivery_base_fee, delivery_price_per_km,
        delivery_free_radius_km, delivery_min_fee, delivery_max_fee, delivery_zones_json, click_collect_enabled,
        active, sort_order, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)
    `, [
      DEFAULT_RESTAURANT_ID, 'originals-metz', 'Original’s',
      'Burgers smash, toastys & bowls faits minute à Metz',
      'Burgers & Street Food', '/images/banner.jpg', '/images/ws-logo.jpg',
      st.address || '55 Avenue De Thionville, 57050 Metz',
      Number(st.lat) || 49.1315, Number(st.lng) || 6.1710,
      st.phone || '06 99 65 85 94', st.hoursText || '17:00 – 04:30',
      Number(st.prepMinutesBeforeLate) || 15, st.isOpen !== false ? 1 : 0,
      st.deliveryPricingMode || 'per_km', Number(st.deliveryFee || 0),
      Number(st.deliveryBaseFee || 0), Number(st.deliveryPricePerKm ?? 0.5),
      Number(st.deliveryFreeRadiusKm || 0), Number(st.deliveryMinFee || 0), Number(st.deliveryMaxFee || 0),
      JSON.stringify(st.deliveryZones || v2Catalog.DEFAULT_DELIVERY_ZONES),
      st.clickAndCollectEnabled !== false ? 1 : 0,
      new Date().toISOString()
    ]);
  }

  // S'assure que les anciens articles/commandes sans restaurant_id sont bien rattachés à Original's
  await db.run("UPDATE menu_items SET restaurant_id = ? WHERE restaurant_id IS NULL OR restaurant_id = ''", [DEFAULT_RESTAURANT_ID]);
  await db.run("UPDATE orders SET restaurant_id = ? WHERE restaurant_id IS NULL OR restaurant_id = ''", [DEFAULT_RESTAURANT_ID]);

  // Codes promo d'exemple
  const promoCnt = await db.get('SELECT COUNT(*) as c FROM promo_codes');
  if (Number(promoCnt?.c || 0) === 0) {
    const now = new Date().toISOString();
    await db.run('INSERT INTO promo_codes (code, restaurant_id, type, value, min_order, max_uses, uses_count, active, created_at) VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?)', ['BIENVENUE10', 'all', 'percent', 10, 10, null, now]);
    await db.run('INSERT INTO promo_codes (code, restaurant_id, type, value, min_order, max_uses, uses_count, active, created_at) VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?)', ['LIVRAISON0', 'all', 'free_delivery', 0, 15, null, now]);
  }

  // Comptes système pré-vérifiés
  const ensureSystemAccount = async (username, password, role, fullName, phone, email) => {
    const existing = await db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [username]);
    if (!existing) {
      await db.run(`
        INSERT INTO users (id, username, email, email_verified, role, full_name, phone, address, address_details, lat, lng, password_hash, created_at)
        VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        `sys-${role}`, username, email, role, fullName, phone,
        '55 Avenue De Thionville, 57050 Metz', '', 49.1315, 6.1710,
        hashPassword(password), new Date().toISOString()
      ]);
    } else {
      await db.run('UPDATE users SET email_verified = 1 WHERE id = ?', [existing.id]);
    }
  };
  await ensureSystemAccount('ADMINSHOP', 'Kaderlefou', 'admin', 'WS — Direction', '0699658594', 'admin@ws-metz.fr');
  await ensureSystemAccount('Livreur', 'Lefoukader', 'driver', 'Livreur WS', '0699658594', 'livreur@ws-metz.fr');

  // Menu initial Original's
  const menuCountRow = await db.get('SELECT COUNT(*) as c FROM menu_items');
  if (Number(menuCountRow?.c || 0) === 0) {
    for (let idx = 0; idx < INITIAL_MENU.length; idx++) {
      const m = INITIAL_MENU[idx];
      await db.run(`
        INSERT INTO menu_items (id, restaurant_id, category, name, price, "desc", img, popular, customizable, available, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [m.id, DEFAULT_RESTAURANT_ID, m.category, m.name, m.price, m.desc || '', m.img || '', m.popular ? 1 : 0, m.customizable ? 1 : 0, m.available ? 1 : 0, idx]);
    }
  }

  const pollCountRow = await db.get('SELECT COUNT(*) as c FROM polls');
  if (Number(pollCountRow?.c || 0) === 0) {
    const now = new Date().toISOString();
    await db.run('INSERT INTO polls (id, restaurant_id, question, options_json, active, created_at) VALUES (?, ?, ?, ?, 1, ?)', [
      'poll-1', DEFAULT_RESTAURANT_ID,
      'Quelle nouvelle création souhaitez-vous sur la carte WS ?',
      JSON.stringify(['Smash Truffe & Cheddar', 'Crispy Avocat Mango', 'Double Raclette Montagnard', 'Tenders Jalapeño']),
      now
    ]);
  }

  return db;
}

// --- MEDIA PERSISTANTS EN BASE ---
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

// --- STORE CONFIG (DONNÉES BANCAIRES + SMTP CHIFFRÉES AES-256-GCM) ---
function encryptStoreForPersistence(storeObj) {
  return {
    ...storeObj,
    sumupApiKey: vault.encryptSecret(storeObj.sumupApiKey),
    stripeSecretKey: vault.encryptSecret(storeObj.stripeSecretKey),
    bankIban: vault.encryptSecret(storeObj.bankIban),
    bankBic: vault.encryptSecret(storeObj.bankBic),
    emailConfig: {
      ...(storeObj.emailConfig || {}),
      smtpPass: vault.encryptSecret(storeObj.emailConfig?.smtpPass),
      resendApiKey: vault.encryptSecret(storeObj.emailConfig?.resendApiKey)
    },
    notifications: {
      ...(storeObj.notifications || {}),
      discordWebhook: vault.encryptSecret(storeObj.notifications?.discordWebhook),
      telegramBotToken: vault.encryptSecret(storeObj.notifications?.telegramBotToken)
    }
  };
}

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
    notifications: { ...def.notifications, ...(parsed.notifications || {}) },
    emailConfig: { ...def.emailConfig, ...(parsed.emailConfig || {}) }
  };
  merged.sumupApiKey = vault.decryptSecret(merged.sumupApiKey);
  merged.stripeSecretKey = vault.decryptSecret(merged.stripeSecretKey);
  merged.bankIban = vault.decryptSecret(merged.bankIban);
  merged.bankBic = vault.decryptSecret(merged.bankBic);
  if (merged.emailConfig) {
    merged.emailConfig.smtpPass = vault.decryptSecret(merged.emailConfig.smtpPass);
    merged.emailConfig.resendApiKey = vault.decryptSecret(merged.emailConfig.resendApiKey);
  }
  if (merged.notifications) {
    merged.notifications.discordWebhook = vault.decryptSecret(merged.notifications.discordWebhook);
    merged.notifications.telegramBotToken = vault.decryptSecret(merged.notifications.telegramBotToken);
  }
  return merged;
}

function maskSecret(key) {
  if (!key || key.length < 8) return '';
  return key.slice(0, 6) + '••••••••' + key.slice(-3);
}

async function getPublicStore() {
  const { sumupApiKey, stripeSecretKey, bankIban, bankBic, notifications, emailConfig, ...pub } = await getStore();
  const hasBankRib = Boolean(bankIban && bankIban.trim().length >= 14);
  const ec = emailConfig || {};
  const emailConfigured = Boolean((ec.resendApiKey && ec.resendApiKey.startsWith('re_')) || (ec.smtpHost && ec.smtpUser && ec.smtpPass));
  return {
    ...pub,
    maxRestaurants: MAX_RESTAURANTS,
    emailDeliveryConfigured: emailConfigured,
    allowBankTransfer: Boolean(pub.allowBankTransfer && hasBankRib),
    sumupConfigured: Boolean(sumupApiKey && sumupApiKey.length >= 12 && pub.sumupMerchantCode && pub.sumupMerchantCode.trim().length >= 4),
    stripeConfigured: Boolean(stripeSecretKey && stripeSecretKey.startsWith('sk_')),
    bankRibConfigured: hasBankRib,
    bankIbanMasked: vault.maskIban(bankIban)
  };
}

async function getSafeAdminStore() {
  const { sumupApiKey, stripeSecretKey, bankIban, bankBic, notifications, emailConfig, ...rest } = await getStore();
  const n = notifications || {};
  const ec = emailConfig || {};
  return {
    ...rest,
    maxRestaurants: MAX_RESTAURANTS,
    sumupConfigured: Boolean(sumupApiKey && sumupApiKey.length >= 12 && rest.sumupMerchantCode && rest.sumupMerchantCode.trim().length >= 4),
    sumupKeyMasked: maskSecret(sumupApiKey),
    stripeConfigured: Boolean(stripeSecretKey && stripeSecretKey.startsWith('sk_')),
    stripeKeyMasked: maskSecret(stripeSecretKey),
    bankRibConfigured: Boolean(bankIban && bankIban.trim().length >= 14),
    bankIbanMasked: vault.maskIban(bankIban),
    bankBic: bankBic || '',
    emailConfig: {
      smtpHost: ec.smtpHost || '',
      smtpPort: Number(ec.smtpPort || 587),
      smtpUser: ec.smtpUser || '',
      smtpConfigured: Boolean(ec.smtpHost && ec.smtpUser && ec.smtpPass),
      resendConfigured: Boolean(ec.resendApiKey && ec.resendApiKey.startsWith('re_')),
      resendMasked: maskSecret(ec.resendApiKey),
      fromEmail: ec.fromEmail || '',
      fromName: ec.fromName || 'WS — Commande directe'
    },
    notifications: {
      ringtone: n.ringtone || 'ws_pro',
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
    'appName', 'appTagline', 'restaurantName', 'address', 'lat', 'lng', 'phone', 'hoursText',
    'isOpen', 'scheduledOpenAt', 'deliveryFee', 'deliveryPricingMode',
    'deliveryBaseFee', 'deliveryPricePerKm', 'deliveryFreeRadiusKm', 'deliveryMinFee', 'deliveryMaxFee',
    'deliveryZones', 'clickAndCollectEnabled', 'loyaltyEnabled', 'requireEmailVerification',
    'prepMinutesBeforeLate', 'autoAcceptOrders', 'allowCashPayment', 'allowBankTransfer', 'paymentProvider',
    'sumupMerchantCode', 'bankHolderName', 'bankName', 'bankVisaPayoutNote', 'baseUrl', 'orderCounter', 'serviceStartedAt'
  ];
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
    next.deliveryZones = patch.deliveryZones.slice(0, 5).map((z, idx) => ({
      id: clip(z.id || `z${idx + 1}`, 16),
      name: clip(z.name || `Zone ${idx + 1}`, 80),
      maxKm: Math.max(0.5, Math.min(80, Number(Number(z.maxKm).toFixed(2)) || (idx + 1) * 3)),
      fee: Math.max(0, Math.min(50, Number(Number(z.fee).toFixed(2)) || 0))
    })).sort((a, b) => a.maxKm - b.maxKm);
  }
  if (next.bankHolderName !== undefined) next.bankHolderName = clip(next.bankHolderName, 90);
  if (next.bankName !== undefined) next.bankName = clip(next.bankName, 80);
  if (next.bankVisaPayoutNote !== undefined) next.bankVisaPayoutNote = clip(next.bankVisaPayoutNote, 120);
  if (next.sumupMerchantCode !== undefined) {
    next.sumupMerchantCode = String(next.sumupMerchantCode || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  }

  if (patch.clearBankIban) next.bankIban = '';
  else if (patch.bankIban && String(patch.bankIban).trim()) {
    const cleanIban = vault.normalizeIban(patch.bankIban);
    if (!vault.isValidIban(cleanIban)) throw new Error('IBAN / RIB invalide : vérifiez les chiffres (ex : FR76...).');
    next.bankIban = vault.formatIban(cleanIban);
  }
  if (patch.bankBic !== undefined) {
    const cleanBic = String(patch.bankBic || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanBic && !vault.isValidBic(cleanBic)) throw new Error('Code BIC / SWIFT invalide (8 ou 11 caractères).');
    next.bankBic = cleanBic;
  }

  if (patch.clearSumupKey) next.sumupApiKey = '';
  else if (patch.sumupApiKey && String(patch.sumupApiKey).trim().length >= 12) next.sumupApiKey = String(patch.sumupApiKey).trim();

  if (patch.clearStripeKey) next.stripeSecretKey = '';
  else if (patch.stripeSecretKey && String(patch.stripeSecretKey).startsWith('sk_')) next.stripeSecretKey = String(patch.stripeSecretKey).trim();

  if (patch.emailConfig && typeof patch.emailConfig === 'object') {
    const curE = current.emailConfig || {};
    const pE = patch.emailConfig;
    const updE = { ...curE };
    if (pE.smtpHost !== undefined) updE.smtpHost = clip(pE.smtpHost, 120);
    if (pE.smtpPort !== undefined) updE.smtpPort = Math.max(1, Math.min(65535, parseInt(pE.smtpPort, 10) || 587));
    if (pE.smtpUser !== undefined) updE.smtpUser = clip(pE.smtpUser, 140);
    if (pE.clearSmtpPass) updE.smtpPass = '';
    else if (pE.smtpPass && String(pE.smtpPass).trim()) updE.smtpPass = String(pE.smtpPass).trim();
    if (pE.clearResendKey) updE.resendApiKey = '';
    else if (pE.resendApiKey && String(pE.resendApiKey).startsWith('re_')) updE.resendApiKey = String(pE.resendApiKey).trim();
    if (pE.fromEmail !== undefined) updE.fromEmail = clip(pE.fromEmail, 140);
    if (pE.fromName !== undefined) updE.fromName = clip(pE.fromName, 80);
    next.emailConfig = updE;
  }

  if (patch.printer) next.printer = { ...current.printer, ...patch.printer };

  if (patch.notifications && typeof patch.notifications === 'object') {
    const curN = current.notifications || {};
    const pN = patch.notifications;
    const updatedN = { ...curN };
    if (['ws_pro', 'uber_pro', 'bell_service', 'rush_alert'].includes(pN.ringtone)) updatedN.ringtone = pN.ringtone;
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
  return next;
}

// --- MULTI-RESTAURANTS (MAX 5) ---
function mapRestaurant(r) {
  if (!r) return null;
  let zones = v2Catalog.DEFAULT_DELIVERY_ZONES;
  try {
    const parsed = JSON.parse(r.delivery_zones_json || '[]');
    if (Array.isArray(parsed) && parsed.length) zones = parsed;
  } catch {}
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    tagline: r.tagline || '',
    cuisine: r.cuisine || 'Restauration',
    bannerImg: r.banner_img || '/images/ws-banner.jpg',
    logoImg: r.logo_img || '/images/ws-logo.jpg',
    address: r.address,
    lat: Number(r.lat ?? 49.1315),
    lng: Number(r.lng ?? 6.1710),
    phone: r.phone || '',
    hoursText: r.hours_text || '17:00 – 04:30',
    prepMinutes: Number(r.prep_minutes || 15),
    isOpen: Boolean(r.is_open),
    scheduledOpenAt: r.scheduled_open_at || null,
    deliveryPricingMode: r.delivery_pricing_mode || 'per_km',
    deliveryFee: Number(r.delivery_fee ?? 0),
    deliveryBaseFee: Number(r.delivery_base_fee ?? 0),
    deliveryPricePerKm: Number(r.delivery_price_per_km ?? 0.5),
    deliveryFreeRadiusKm: Number(r.delivery_free_radius_km ?? 0),
    deliveryMinFee: Number(r.delivery_min_fee ?? 0),
    deliveryMaxFee: Number(r.delivery_max_fee ?? 0),
    deliveryZones: zones,
    clickAndCollectEnabled: Boolean(r.click_collect_enabled !== 0),
    serviceStartedAt: r.service_started_at || null,
    active: Boolean(r.active !== 0),
    sortOrder: Number(r.sort_order || 0),
    menuCount: r.menu_count != null ? Number(r.menu_count) : undefined,
    createdAt: r.created_at
  };
}

async function getRestaurants(includeInactive = false) {
  const db = getDb();
  const where = includeInactive ? '' : 'WHERE r.active = 1';
  const rows = await db.all(`
    SELECT r.*,
      (SELECT COUNT(*) FROM menu_items m WHERE m.restaurant_id = r.id AND m.available = 1) as menu_count
    FROM restaurants r
    ${where}
    ORDER BY r.sort_order ASC, r.created_at ASC
  `);
  return rows.map(mapRestaurant);
}

async function getRestaurantById(id, runner = null) {
  const db = runner || getDb();
  let row = id ? await db.get('SELECT * FROM restaurants WHERE id = ?', [id]) : null;
  if (!row) row = await db.get('SELECT * FROM restaurants ORDER BY sort_order ASC, created_at ASC LIMIT 1');
  return mapRestaurant(row);
}

async function createRestaurant(data) {
  const db = getDb();
  const countRow = await db.get('SELECT COUNT(*) as c FROM restaurants');
  if (Number(countRow?.c || 0) >= MAX_RESTAURANTS) {
    throw new Error(`Limite atteinte : vous pouvez créer jusqu’à ${MAX_RESTAURANTS} restaurants maximum.`);
  }
  const name = clip(data.name, 80);
  if (!name || name.length < 2) throw new Error('Le nom du restaurant est requis.');
  const id = 'rest-' + uuidv4().slice(0, 8);
  const slug = `${slugify(name)}-${id.slice(-4)}`;
  const now = new Date().toISOString();
  const zones = Array.isArray(data.deliveryZones) && data.deliveryZones.length
    ? data.deliveryZones
    : v2Catalog.DEFAULT_DELIVERY_ZONES;

  await db.run(`
    INSERT INTO restaurants (
      id, slug, name, tagline, cuisine, banner_img, logo_img, address, lat, lng, phone, hours_text,
      prep_minutes, is_open, delivery_pricing_mode, delivery_fee, delivery_base_fee, delivery_price_per_km,
      delivery_free_radius_km, delivery_min_fee, delivery_max_fee, delivery_zones_json, click_collect_enabled,
      active, sort_order, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `, [
    id, slug, name,
    clip(data.tagline || 'Cuisine fraîche préparée à la commande', 140),
    clip(data.cuisine || 'Street Food', 50),
    safeImageUrl(data.bannerImg, '/images/ws-banner.jpg'),
    safeImageUrl(data.logoImg, '/images/ws-logo.jpg'),
    clip(data.address || '55 Avenue De Thionville, 57050 Metz', 180),
    Number.isFinite(Number(data.lat)) ? Number(Number(data.lat).toFixed(6)) : 49.1315,
    Number.isFinite(Number(data.lng)) ? Number(Number(data.lng).toFixed(6)) : 6.1710,
    clip(data.phone || '06 99 65 85 94', 30),
    clip(data.hoursText || '11:30 – 23:30', 60),
    Math.max(5, Math.min(120, parseInt(data.prepMinutes, 10) || 15)),
    data.isOpen === false ? 0 : 1,
    data.deliveryPricingMode === 'zones' ? 'zones' : 'per_km',
    Math.max(0, Number(data.deliveryFee || 0)),
    Math.max(0, Number(data.deliveryBaseFee || 0)),
    Math.max(0, Number(data.deliveryPricePerKm ?? 0.5)),
    Math.max(0, Number(data.deliveryFreeRadiusKm || 0)),
    Math.max(0, Number(data.deliveryMinFee || 0)),
    Math.max(0, Number(data.deliveryMaxFee || 0)),
    JSON.stringify(zones),
    data.clickAndCollectEnabled === false ? 0 : 1,
    Number(countRow?.c || 0),
    now
  ]);
  return getRestaurantById(id);
}

async function updateRestaurant(id, patch) {
  const db = getDb();
  const cur = await getRestaurantById(id);
  if (!cur) throw new Error('Restaurant introuvable.');
  const nextZones = Array.isArray(patch.deliveryZones) && patch.deliveryZones.length
    ? patch.deliveryZones.slice(0, 5).map((z, idx) => ({
        id: clip(z.id || `z${idx + 1}`, 16),
        name: clip(z.name || `Zone ${idx + 1}`, 80),
        maxKm: Math.max(0.5, Math.min(80, Number(Number(z.maxKm).toFixed(2)) || (idx + 1) * 3)),
        fee: Math.max(0, Math.min(50, Number(Number(z.fee).toFixed(2)) || 0))
      })).sort((a, b) => a.maxKm - b.maxKm)
    : cur.deliveryZones;

  const numOr = (val, fb) => {
    if (val === undefined) return fb;
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(2)) : fb;
  };

  await db.run(`
    UPDATE restaurants SET
      name = ?, tagline = ?, cuisine = ?, banner_img = ?, logo_img = ?, address = ?, lat = ?, lng = ?,
      phone = ?, hours_text = ?, prep_minutes = ?, is_open = ?, scheduled_open_at = ?,
      delivery_pricing_mode = ?, delivery_fee = ?, delivery_base_fee = ?, delivery_price_per_km = ?,
      delivery_free_radius_km = ?, delivery_min_fee = ?, delivery_max_fee = ?, delivery_zones_json = ?,
      click_collect_enabled = ?, service_started_at = ?, active = ?
    WHERE id = ?
  `, [
    patch.name !== undefined ? clip(patch.name, 80) : cur.name,
    patch.tagline !== undefined ? clip(patch.tagline, 140) : cur.tagline,
    patch.cuisine !== undefined ? clip(patch.cuisine, 50) : cur.cuisine,
    patch.bannerImg !== undefined ? safeImageUrl(patch.bannerImg, cur.bannerImg) : cur.bannerImg,
    patch.logoImg !== undefined ? safeImageUrl(patch.logoImg, cur.logoImg) : cur.logoImg,
    patch.address !== undefined ? clip(patch.address, 180) : cur.address,
    patch.lat !== undefined && Number.isFinite(Number(patch.lat)) ? Number(Number(patch.lat).toFixed(6)) : cur.lat,
    patch.lng !== undefined && Number.isFinite(Number(patch.lng)) ? Number(Number(patch.lng).toFixed(6)) : cur.lng,
    patch.phone !== undefined ? clip(patch.phone, 30) : cur.phone,
    patch.hoursText !== undefined ? clip(patch.hoursText, 60) : cur.hoursText,
    patch.prepMinutes !== undefined ? Math.max(5, Math.min(120, parseInt(patch.prepMinutes, 10) || 15)) : cur.prepMinutes,
    patch.isOpen !== undefined ? (patch.isOpen ? 1 : 0) : (cur.isOpen ? 1 : 0),
    patch.scheduledOpenAt !== undefined ? patch.scheduledOpenAt : cur.scheduledOpenAt,
    patch.deliveryPricingMode !== undefined ? (patch.deliveryPricingMode === 'zones' ? 'zones' : 'per_km') : cur.deliveryPricingMode,
    numOr(patch.deliveryFee, cur.deliveryFee),
    numOr(patch.deliveryBaseFee, cur.deliveryBaseFee),
    numOr(patch.deliveryPricePerKm, cur.deliveryPricePerKm),
    numOr(patch.deliveryFreeRadiusKm, cur.deliveryFreeRadiusKm),
    numOr(patch.deliveryMinFee, cur.deliveryMinFee),
    numOr(patch.deliveryMaxFee, cur.deliveryMaxFee),
    JSON.stringify(nextZones),
    patch.clickAndCollectEnabled !== undefined ? (patch.clickAndCollectEnabled ? 1 : 0) : (cur.clickAndCollectEnabled ? 1 : 0),
    patch.serviceStartedAt !== undefined ? patch.serviceStartedAt : cur.serviceStartedAt,
    patch.active !== undefined ? (patch.active ? 1 : 0) : (cur.active ? 1 : 0),
    cur.id
  ]);

  return getRestaurantById(cur.id);
}

async function deleteRestaurant(id) {
  const db = getDb();
  const cnt = await db.get('SELECT COUNT(*) as c FROM restaurants');
  if (Number(cnt?.c || 0) <= 1) {
    throw new Error('Vous devez conserver au moins 1 restaurant actif.');
  }
  await db.run('DELETE FROM menu_items WHERE restaurant_id = ?', [id]);
  const res = await db.run('DELETE FROM restaurants WHERE id = ?', [id]);
  return res.changes > 0;
}

// --- UTILISATEURS, PERMISSIONS, EMAIL OTP 6 CHIFFRES & SESSIONS ---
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
    email: row.email || '',
    emailVerified: row.role !== 'client' ? true : Boolean(row.email_verified),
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
    driverCashFloat: Number(Number(row.driver_cash_float || 0).toFixed(2)),
    permissions: perms,
    createdAt: row.created_at
  };
}

function generateSixDigitCode() {
  return String(crypto.randomInt(100000, 999999));
}

async function registerClient({ fullName, email, phone, address, addressDetails, lat, lng, password }) {
  const db = getDb();
  const cleanPhone = normalizePhone(phone);
  const cleanEmail = normalizeEmail(email);
  if (!fullName || !cleanEmail || !cleanPhone || !address || !password) {
    throw new Error('Prénom/Nom, email, téléphone, adresse et mot de passe sont requis.');
  }
  if (!isValidEmail(cleanEmail)) {
    throw new Error('Veuillez indiquer une adresse email valide pour recevoir votre code de sécurité.');
  }
  if (String(password).length < 6) {
    throw new Error('Choisissez un mot de passe de 6 caractères minimum.');
  }
  if (['adminshop', 'livreur'].includes(cleanPhone.toLowerCase()) || ['adminshop', 'livreur'].includes(String(fullName).trim().toLowerCase())) {
    throw new Error('Identifiant réservé.');
  }
  const existingPhone = await db.get("SELECT id FROM users WHERE role = 'client' AND (phone = ? OR LOWER(username) = LOWER(?))", [cleanPhone, cleanPhone]);
  if (existingPhone) throw new Error('Un compte client existe déjà avec ce numéro. Connectez-vous !');
  const existingEmail = await db.get("SELECT id FROM users WHERE LOWER(email) = LOWER(?)", [cleanEmail]);
  if (existingEmail) throw new Error('Un compte existe déjà avec cette adresse email. Connectez-vous !');

  const id = 'usr-' + uuidv4().slice(0, 8);
  const nowIso = new Date().toISOString();
  const code = generateSixDigitCode();
  const expiresIso = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  await db.run(`
    INSERT INTO users (
      id, username, email, email_verified, email_code_hash, email_code_expires_at, email_code_attempts, email_code_sent_at,
      role, full_name, phone, address, address_details, lat, lng, password_hash, created_at
    ) VALUES (?, ?, ?, 0, ?, ?, 0, ?, 'client', ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    id, cleanPhone, cleanEmail, hashPassword(code), expiresIso, nowIso,
    clip(fullName, 80), cleanPhone,
    clip(address, 200), clip(addressDetails, 120),
    lat != null ? Number(lat) : null, lng != null ? Number(lng) : null,
    hashPassword(password), nowIso
  ]);

  const token = uuidv4() + '-' + crypto.randomBytes(12).toString('hex');
  await db.run('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)', [token, id, nowIso]);
  const created = await db.get('SELECT * FROM users WHERE id = ?', [id]);
  return { user: mapUser(created), token, verificationCode: code };
}

async function verifyUserEmailCode(userId, rawCode) {
  const db = getDb();
  const row = await db.get('SELECT * FROM users WHERE id = ?', [userId]);
  if (!row) throw new Error('Compte introuvable.');
  if (row.email_verified) return mapUser(row);
  const code = String(rawCode || '').replace(/\D/g, '').trim();
  if (code.length !== 6) throw new Error('Le code de vérification doit contenir 6 chiffres.');
  if (Number(row.email_code_attempts || 0) >= 5) {
    throw new Error('Trop de tentatives incorrectes. Demandez un nouveau code par email.');
  }
  if (!row.email_code_expires_at || Date.now() > new Date(row.email_code_expires_at).getTime()) {
    throw new Error('Ce code a expiré. Cliquez sur « Renvoyer un code ».');
  }
  const ok = verifyPassword(code, row.email_code_hash);
  if (!ok) {
    await db.run('UPDATE users SET email_code_attempts = COALESCE(email_code_attempts, 0) + 1 WHERE id = ?', [userId]);
    throw new Error('Code de vérification incorrect. Vérifiez votre email.');
  }
  await db.run(
    'UPDATE users SET email_verified = 1, email_code_hash = NULL, email_code_expires_at = NULL, email_code_attempts = 0 WHERE id = ?',
    [userId]
  );
  return mapUser(await db.get('SELECT * FROM users WHERE id = ?', [userId]));
}

async function regenerateEmailCode(userId) {
  const db = getDb();
  const row = await db.get('SELECT * FROM users WHERE id = ?', [userId]);
  if (!row) throw new Error('Compte introuvable.');
  if (row.email_verified) throw new Error('Votre email est déjà vérifié.');
  if (!row.email || !isValidEmail(row.email)) throw new Error('Aucune adresse email valide associée à ce compte.');
  if (row.email_code_sent_at && Date.now() - new Date(row.email_code_sent_at).getTime() < 25 * 1000) {
    throw new Error('Patientez 25 secondes avant de demander un nouveau code.');
  }
  const code = generateSixDigitCode();
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  await db.run(
    'UPDATE users SET email_code_hash = ?, email_code_expires_at = ?, email_code_attempts = 0, email_code_sent_at = ? WHERE id = ?',
    [hashPassword(code), expiresIso, nowIso, userId]
  );
  return { user: mapUser(await db.get('SELECT * FROM users WHERE id = ?', [userId])), verificationCode: code };
}

async function loginAccount({ identifier, password }) {
  const db = getDb();
  const raw = String(identifier || '').trim();
  const cleanPhone = normalizePhone(raw);
  const cleanEmail = normalizeEmail(raw);
  if (!raw || !password) throw new Error('Veuillez remplir vos identifiants.');

  let row = await db.get('SELECT * FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1', [raw]);
  if (!row && cleanEmail.includes('@')) {
    row = await db.get('SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1', [cleanEmail]);
  }
  if (!row && cleanPhone) {
    row = await db.get("SELECT * FROM users WHERE role = 'client' AND phone = ? LIMIT 1", [cleanPhone]);
  }

  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new Error('Identifiant, email ou mot de passe incorrect.');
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
  if (nextPerms.isBlocked) await db.run('DELETE FROM sessions WHERE user_id = ?', [userId]);
  return mapUser(await db.get('SELECT * FROM users WHERE id = ?', [userId]));
}

// --- MENU (MULTI-RESTAURANTS) ---
async function getMenuWithRatings(includeRatings = false, restaurantId = null) {
  const db = getDb();
  const items = (restaurantId && restaurantId !== 'all')
    ? await db.all('SELECT * FROM menu_items WHERE restaurant_id = ? ORDER BY sort_order ASC, name ASC', [restaurantId])
    : await db.all('SELECT * FROM menu_items ORDER BY restaurant_id ASC, sort_order ASC, name ASC');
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
      id: r.id,
      restaurantId: r.restaurant_id || DEFAULT_RESTAURANT_ID,
      category: r.category, name: r.name, price: Number(r.price),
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
  const rest = await getRestaurantById(data.restaurantId || DEFAULT_RESTAURANT_ID);
  const restId = rest ? rest.id : DEFAULT_RESTAURANT_ID;
  const id = 'item-' + uuidv4().slice(0, 8);
  const maxRow = await db.get('SELECT COALESCE(MAX(sort_order), 0) as m FROM menu_items WHERE restaurant_id = ?', [restId]);
  await db.run(`
    INSERT INTO menu_items (id, restaurant_id, category, name, price, "desc", img, popular, customizable, available, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `, [
    id, restId, clip(data.category || 'Nos Spécialités', 60), clip(data.name || 'Nouveau produit', 90),
    Math.max(0, Number(data.price) || 0), clip(data.desc || '', 300),
    safeImageUrl(data.img, 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600'),
    data.popular ? 1 : 0, data.customizable !== false ? 1 : 0, Number(maxRow?.m || 0) + 1
  ]);
  const menu = await getMenuWithRatings(true);
  return menu.find(m => m.id === id);
}

async function updateMenuItem(itemId, data) {
  const db = getDb();
  const cur = await db.get('SELECT * FROM menu_items WHERE id = ?', [itemId]);
  if (!cur) return null;
  await db.run(`
    UPDATE menu_items
    SET restaurant_id = ?, name = ?, category = ?, price = ?, "desc" = ?, img = ?, popular = ?, customizable = ?, available = ?
    WHERE id = ?
  `, [
    data.restaurantId !== undefined ? data.restaurantId : (cur.restaurant_id || DEFAULT_RESTAURANT_ID),
    data.name !== undefined ? clip(data.name, 90) : cur.name,
    data.category !== undefined ? clip(data.category, 60) : cur.category,
    data.price !== undefined ? Math.max(0, Number(data.price) || 0) : Number(cur.price),
    data.desc !== undefined ? clip(data.desc, 300) : cur.desc,
    data.img !== undefined ? safeImageUrl(data.img, cur.img) : cur.img,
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
        SELECT r.*, m.name as item_name, u.phone as author_phone, rest.name as restaurant_name
        FROM reviews r
        LEFT JOIN menu_items m ON m.id = r.menu_item_id
        LEFT JOIN users u ON u.id = r.user_id
        LEFT JOIN restaurants rest ON rest.id = r.restaurant_id
        WHERE r.menu_item_id = ?
        ORDER BY r.created_at DESC LIMIT 100
      `, [menuItemId])
    : await db.all(`
        SELECT r.*, m.name as item_name, u.phone as author_phone, rest.name as restaurant_name
        FROM reviews r
        LEFT JOIN menu_items m ON m.id = r.menu_item_id
        LEFT JOIN users u ON u.id = r.user_id
        LEFT JOIN restaurants rest ON rest.id = r.restaurant_id
        ORDER BY r.created_at DESC LIMIT 200
      `);
  return rows.map(r => ({
    id: r.id, restaurantId: r.restaurant_id || DEFAULT_RESTAURANT_ID,
    restaurantName: r.restaurant_name || 'Original’s',
    menuItemId: r.menu_item_id, itemName: r.item_name || null,
    userId: r.user_id, authorName: r.author_name, authorPhone: r.author_phone || '',
    rating: Number(r.rating), comment: r.comment, createdAt: r.created_at
  }));
}

async function deleteReview(reviewId) {
  const res = await getDb().run('DELETE FROM reviews WHERE id = ?', [reviewId]);
  return res.changes > 0;
}

async function addReview({ restaurantId, menuItemId, user, rating, comment }) {
  const db = getDb();
  const restId = restaurantId || DEFAULT_RESTAURANT_ID;
  const r = Math.max(1, Math.min(5, parseInt(rating, 10) || 5));
  const txt = clip(comment, 400);
  if (!txt) throw new Error('Écrivez un petit commentaire avec votre note.');
  const prev = menuItemId
    ? await db.get('SELECT id FROM reviews WHERE user_id = ? AND menu_item_id = ?', [user.id, menuItemId])
    : await db.get('SELECT id FROM reviews WHERE user_id = ? AND menu_item_id IS NULL AND restaurant_id = ?', [user.id, restId]);
  const now = new Date().toISOString();
  if (prev) {
    await db.run('UPDATE reviews SET rating = ?, comment = ?, created_at = ? WHERE id = ?', [r, txt, now, prev.id]);
    return { id: prev.id, restaurantId: restId, menuItemId: menuItemId || null, userId: user.id, authorName: user.fullName, rating: r, comment: txt, createdAt: now };
  }
  const id = 'rev-' + uuidv4().slice(0, 8);
  await db.run(`
    INSERT INTO reviews (id, restaurant_id, menu_item_id, user_id, author_name, rating, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [id, restId, menuItemId || null, user.id, user.fullName, r, txt, now]);
  return { id, restaurantId: restId, menuItemId: menuItemId || null, userId: user.id, authorName: user.fullName, rating: r, comment: txt, createdAt: now };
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
      id: p.id, restaurantId: p.restaurant_id || 'all', question: p.question,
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

async function createPoll({ question, options, restaurantId = 'all' }) {
  const q = clip(question, 160);
  const opts = (Array.isArray(options) ? options : []).map(o => clip(o, 80)).filter(Boolean).slice(0, 8);
  if (!q || opts.length < 2) throw new Error('Indiquez une question et au moins 2 choix.');
  const id = 'poll-' + uuidv4().slice(0, 8);
  await getDb().run('INSERT INTO polls (id, restaurant_id, question, options_json, active, created_at) VALUES (?, ?, ?, ?, 1, ?)', [
    id, restaurantId || 'all', q, JSON.stringify(opts), new Date().toISOString()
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

// --- CODES PROMO ---
async function getPromoCodes() {
  const rows = await getDb().all('SELECT * FROM promo_codes ORDER BY created_at DESC');
  return rows.map(r => ({
    code: r.code, restaurantId: r.restaurant_id || 'all', type: r.type, value: Number(r.value),
    minOrder: Number(r.min_order || 0), maxUses: Number(r.max_uses || 0),
    usesCount: Number(r.uses_count || 0), active: Boolean(r.active),
    expiresAt: r.expires_at || null, createdAt: r.created_at
  }));
}

async function validatePromoCode(code, subtotal, deliveryFee, runner = null, restaurantId = 'all') {
  const clean = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!clean) return { valid: false, code: null, discount: 0, freeDelivery: false, message: '' };
  const db = runner || getDb();
  const row = await db.get('SELECT * FROM promo_codes WHERE code = ?', [clean]);
  if (!row || !row.active) return { valid: false, code: clean, discount: 0, freeDelivery: false, message: 'Code promo invalide ou inactif.' };
  if (row.restaurant_id && row.restaurant_id !== 'all' && restaurantId && row.restaurant_id !== restaurantId) {
    return { valid: false, code: clean, discount: 0, freeDelivery: false, message: 'Ce code promo n’est pas valable sur ce restaurant.' };
  }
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
  const restId = data.restaurantId || 'all';
  const expiresAt = data.expiresAt || null;
  await getDb().run(`
    INSERT INTO promo_codes (code, restaurant_id, type, value, min_order, max_uses, uses_count, active, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, ?)
    ON CONFLICT (code) DO UPDATE SET restaurant_id = EXCLUDED.restaurant_id, type = EXCLUDED.type, value = EXCLUDED.value, min_order = EXCLUDED.min_order, max_uses = EXCLUDED.max_uses, expires_at = EXCLUDED.expires_at, active = 1
  `, [code, restId, type, value, minOrder, maxUses, expiresAt, new Date().toISOString()]);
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

// --- FIDÉLITÉ ---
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
  return nextPts;
}

// --- DEVIS PANIER TEMPS RÉEL (MULTI-RESTAURANTS, 100 % SERVEUR ANTI-CHEAT) ---
async function quoteOrder({ user, restaurantId, items, fulfillmentType = 'delivery', promoCode = '', loyaltyRewardId = '', lat = null, lng = null }) {
  const db = getDb();
  const store = await getStore();
  let resolvedRestId = restaurantId || null;

  const resolvedItems = [];
  for (const reqItem of (Array.isArray(items) ? items : []).slice(0, 40)) {
    const m = await db.get('SELECT * FROM menu_items WHERE id = ?', [reqItem.id]);
    if (!m || !m.available) continue;
    if (!resolvedRestId) resolvedRestId = m.restaurant_id || DEFAULT_RESTAURANT_ID;
    if ((m.restaurant_id || DEFAULT_RESTAURANT_ID) !== resolvedRestId) continue;
    const qty = Math.max(1, Math.min(30, parseInt(reqItem.qty, 10) || 1));
    const opt = v2Catalog.resolveItemOptions(m, reqItem);
    resolvedItems.push({ id: m.id, name: m.name, price: opt.unitPrice, qty, isMenu: opt.isMenu, instructions: opt.instructions });
  }

  const rest = await getRestaurantById(resolvedRestId || DEFAULT_RESTAURANT_ID);
  const pricingSource = rest || store;
  const subtotal = Number(resolvedItems.reduce((s, it) => s + it.price * it.qty, 0).toFixed(2));
  const usePickup = fulfillmentType === 'pickup' && pricingSource.clickAndCollectEnabled !== false;
  const delQuote = v2Catalog.computeDeliveryQuote({
    fulfillmentType: usePickup ? 'pickup' : 'delivery',
    lat: lat ?? user?.lat ?? null,
    lng: lng ?? user?.lng ?? null,
    store: pricingSource
  });
  let deliveryFee = delQuote.fee;

  const promo = await validatePromoCode(promoCode, subtotal, deliveryFee, null, rest?.id || DEFAULT_RESTAURANT_ID);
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
      if (rew.type === 'free_delivery') { loyaltyDiscount = deliveryFee; deliveryFee = 0; }
      else loyaltyDiscount = Number(Math.min(Math.max(0, subtotal - (promo.freeDelivery ? 0 : promoDiscount)), rew.value).toFixed(2));
      loyaltyMessage = `${rew.name} (-${rew.pointsCost} pts)`;
    }
  }

  const productAfterDiscount = Math.max(0, subtotal - (promo.freeDelivery ? 0 : promoDiscount) - (loyaltyRewardId === 'rew_free_del' ? 0 : loyaltyDiscount));
  const total = Number((productAfterDiscount + deliveryFee).toFixed(2));
  const pointsToEarn = store.loyaltyEnabled !== false ? Math.floor(total * v2Catalog.LOYALTY_POINTS_PER_EURO) : 0;

  return {
    restaurantId: rest?.id || DEFAULT_RESTAURANT_ID,
    restaurantName: rest?.name || store.restaurantName,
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

function computeOrderQrSeal({ orderNumber, paymentChannel, total, ticketQrToken }) {
  const ch = String(paymentChannel || 'online').toUpperCase();
  const cents = ch === 'CASH' ? Math.round(Number(total || 0) * 100) : 0;
  return vault.signQrSeal([orderNumber, ch, cents, ticketQrToken]);
}

function verifyOrderQrSeal(order, providedSeal) {
  if (!order) return false;
  const ch = String(order.paymentChannel || classifyPaymentChannel(order)).toUpperCase();
  const cents = ch === 'CASH' ? Math.round(Number(order.total || 0) * 100) : 0;
  return vault.verifyQrSeal([order.orderNumber, ch, cents, order.ticketQrToken], providedSeal);
}

// --- COMMANDES V3 (MULTI-RESTAURANTS + CERTIFICATION ESPÈCES ANTI-VOL) ---
async function mapOrder(row, includeMessages = true) {
  if (!row) return null;
  const msgs = includeMessages
    ? await getDb().all('SELECT * FROM order_messages WHERE order_id = ? ORDER BY timestamp ASC', [row.id])
    : [];
  const payChannel = classifyPaymentChannel({ paymentMethod: row.payment_method, paymentStatus: row.payment_status });
  const isCash = payChannel === 'cash';
  const totalVal = Number(row.total || 0);
  const seal = row.cash_qr_seal || computeOrderQrSeal({
    orderNumber: row.order_number,
    paymentChannel: payChannel,
    total: totalVal,
    ticketQrToken: row.ticket_qr_token
  });
  const confirmCode = isCash
    ? (row.cash_confirm_code || String((parseInt(seal.slice(0, 6), 16) % 9000) + 1000))
    : null;
  const cashExp = isCash ? Number((row.cash_expected != null && Number(row.cash_expected) > 0 ? row.cash_expected : totalVal).toFixed(2)) : 0;
  const cashBill = isCash ? Number(Number(row.cash_client_bill || 0).toFixed(2)) : 0;
  const cashChangePrep = isCash
    ? Number((row.cash_change_to_prepare != null && Number(row.cash_change_to_prepare) > 0
        ? row.cash_change_to_prepare
        : (cashBill > cashExp ? cashBill - cashExp : 0)).toFixed(2))
    : 0;
  return {
    id: row.id, orderNumber: row.order_number,
    ticketQrToken: row.ticket_qr_token, clientQrToken: row.client_qr_token,
    restaurantId: row.restaurant_id || DEFAULT_RESTAURANT_ID,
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
    subtotal: Number(row.subtotal), deliveryFee: Number(row.delivery_fee), total: totalVal,
    paymentMethod: row.payment_method, paymentStatus: row.payment_status,
    paymentChannel: payChannel,
    stripeSessionId: row.stripe_session_id, status: row.status,
    acceptedAt: row.accepted_at, dueAt: row.due_at,
    isLate: Boolean(row.is_late), printed: Boolean(row.printed), printedAt: row.printed_at,
    driverId: row.driver_id || null,
    routeStopIndex: Number(row.route_stop_index || 0),
    driver: JSON.parse(row.driver_json || '{}'),
    cashExpected: cashExp,
    cashClientBill: cashBill,
    cashChangeToPrepare: cashChangePrep,
    cashConfirmCode: confirmCode,
    cashQrSeal: seal,
    cashCollected: Number(Number(row.cash_collected || 0).toFixed(2)),
    cashReceivedFromClient: Number(Number(row.cash_received_from_client || 0).toFixed(2)),
    cashChangeReturned: Number(Number(row.cash_change_returned || 0).toFixed(2)),
    cashCollectedAt: row.cash_collected_at || null,
    cashCollectedById: row.cash_collected_by_id || null,
    cashCollectedByName: row.cash_collected_by_name || null,
    cashCertHash: row.cash_cert_hash || null,
    cashSettled: Boolean(row.cash_settled),
    cashHandoverId: row.cash_handover_id || null,
    messages: msgs.map(m => ({ id: m.id, sender: m.sender, senderName: m.sender_name, text: m.text, timestamp: m.timestamp })),
    createdAt: row.created_at, deliveredAt: row.delivered_at
  };
}

async function createOrder({
  user, restaurantId, items, generalNotes, scheduledFor, fulfillmentType = 'delivery',
  promoCode = '', loyaltyRewardId = '',
  paymentMethod, paymentStatus, stripeSessionId, clientLat, clientLng, cashClientBill = 0
}) {
  if (!Array.isArray(items) || items.length === 0) throw new Error('Votre panier est vide.');

  const id = await getDb().transaction(async (tx) => {
    const store = await getStore(tx);
    let targetRestId = restaurantId || null;
    const verifiedItems = [];

    for (const reqItem of items.slice(0, 40)) {
      const m = await tx.get('SELECT * FROM menu_items WHERE id = ?', [reqItem.id]);
      if (!m) throw new Error('Article introuvable.');
      if (!m.available) throw new Error(`"${m.name}" est actuellement en rupture de stock.`);
      const itemRest = m.restaurant_id || DEFAULT_RESTAURANT_ID;
      if (!targetRestId) targetRestId = itemRest;
      if (itemRest !== targetRestId) {
        throw new Error('Tous les articles d’une même commande doivent provenir du même restaurant.');
      }
      const qty = Math.max(1, Math.min(30, parseInt(reqItem.qty, 10) || 1));
      const opt = v2Catalog.resolveItemOptions(m, reqItem);
      verifiedItems.push({
        id: m.id, name: m.name, price: opt.unitPrice, qty,
        isMenu: opt.isMenu, instructions: opt.instructions
      });
    }

    const rest = await getRestaurantById(targetRestId || DEFAULT_RESTAURANT_ID, tx);
    if (!rest) throw new Error('Restaurant introuvable.');
    if (!rest.isOpen && !scheduledFor) {
      throw new Error(`${rest.name} est actuellement fermé pour les commandes immédiates. Planifiez votre commande en avance !`);
    }

    const subtotal = Number(verifiedItems.reduce((s, it) => s + it.price * it.qty, 0).toFixed(2));
    const usePickup = fulfillmentType === 'pickup' && rest.clickAndCollectEnabled !== false;
    const delQuote = v2Catalog.computeDeliveryQuote({
      fulfillmentType: usePickup ? 'pickup' : 'delivery',
      lat: clientLat ?? user.lat ?? null,
      lng: clientLng ?? user.lng ?? null,
      store: rest
    });
    if (delQuote.outOfZone) {
      throw new Error(`Adresse hors zone de livraison pour ${rest.name} (${delQuote.distanceKm} km — max ${delQuote.maxKm} km). Choisissez le Click & Collect !`);
    }

    let deliveryFee = delQuote.fee;
    let appliedPromoCode = null;
    let promoDiscount = 0;
    const promo = await validatePromoCode(promoCode, subtotal, deliveryFee, tx, rest.id);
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
        if (rew.type === 'free_delivery') { loyaltyDiscount = deliveryFee; deliveryFee = 0; }
        else loyaltyDiscount = Number(Math.min(Math.max(0, subtotal - (promo.freeDelivery ? 0 : promoDiscount)), rew.value).toFixed(2));
      }
    }

    const productAfterDiscount = Math.max(0, subtotal - (promo.freeDelivery ? 0 : promoDiscount) - (appliedRewardId === 'rew_free_del' ? 0 : loyaltyDiscount));
    const total = Number((productAfterDiscount + deliveryFee).toFixed(2));

    const nextCounter = (store.orderCounter || 100) + 1;
    store.orderCounter = nextCounter;
    await tx.run(`
      INSERT INTO store_settings (key, value) VALUES (?, ?)
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
    `, ['config', JSON.stringify(encryptStoreForPersistence(store))]);
    const orderNumber = `WS-${String(nextCounter).padStart(4, '0')}`;

    const now = Date.now();
    const prepMs = (Number(rest.prepMinutes || store.prepMinutesBeforeLate) || 15) * 60 * 1000;
    const schedMs = scheduledFor ? new Date(scheduledFor).getTime() : null;
    const isFutureScheduled = schedMs && schedMs > now + prepMs;
    const targetDue = schedMs ? Math.max(now + prepMs, schedMs) : now + prepMs;

    const newId = uuidv4();
    const ticketToken = uuidv4();
    const clientToken = uuidv4();
    const payMeth = paymentMethod || 'apple_pay';
    const payStat = paymentStatus || 'PAID';
    const payChannel = classifyPaymentChannel({ paymentMethod: payMeth, paymentStatus: payStat });
    const isCash = payChannel === 'cash';
    const cashExp = isCash ? total : 0;
    const rawBill = isCash ? Number(cashClientBill || 0) : 0;
    const validBill = (isCash && Number.isFinite(rawBill) && rawBill >= total && rawBill <= 500)
      ? Number(rawBill.toFixed(2))
      : 0;
    const changePrep = (isCash && validBill > total)
      ? Number(((Math.round(validBill * 100) - Math.round(total * 100)) / 100).toFixed(2))
      : 0;
    const cashConfirmCode = isCash ? String(crypto.randomInt(1000, 10000)) : null;
    const cashQrSeal = computeOrderQrSeal({ orderNumber, paymentChannel: payChannel, total, ticketQrToken: ticketToken });

    const isConfirmedForKitchen = ['PAID', 'CASH_ON_DELIVERY'].includes(payStat);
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
        id, order_number, ticket_qr_token, client_qr_token, restaurant_id, user_id,
        customer_name, customer_phone, address, address_details, client_lat, client_lng,
        restaurant_name, restaurant_phone, items_json, general_notes, scheduled_for,
        subtotal, delivery_fee, total,
        fulfillment_type, delivery_zone_name, promo_code, promo_discount,
        loyalty_reward_id, loyalty_points_spent, loyalty_points_earned, loyalty_discount,
        payment_method, payment_status, stripe_session_id,
        status, accepted_at, due_at, is_late, printed, driver_json,
        cash_expected, cash_client_bill, cash_change_to_prepare, cash_confirm_code, cash_qr_seal,
        created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, '{}', ?, ?, ?, ?, ?, ?)
    `, [
      newId, orderNumber, ticketToken, clientToken, rest.id, user.id,
      user.fullName, user.phone,
      usePickup ? `Click & Collect — Retrait au comptoir (${rest.name})` : user.address,
      usePickup ? '' : (user.addressDetails || ''),
      usePickup ? rest.lat : (clientLat ?? user.lat ?? null),
      usePickup ? rest.lng : (clientLng ?? user.lng ?? null),
      rest.name, rest.phone || store.phone, JSON.stringify(verifiedItems),
      clip(generalNotes, 250), scheduledFor || null,
      subtotal, deliveryFee, total,
      delQuote.fulfillmentType, delQuote.zoneName, appliedPromoCode, promoDiscount,
      appliedRewardId, loyaltyPointsSpent, pointsEarned, loyaltyDiscount,
      payMeth, payStat, stripeSessionId || null,
      initialStatus, isAcceptedNow ? nowIso : null,
      new Date(targetDue).toISOString(),
      cashExp, validBill, changePrep, cashConfirmCode, cashQrSeal,
      nowIso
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
    deliveredAt: 'delivered_at',
    cashCollected: 'cash_collected',
    cashReceivedFromClient: 'cash_received_from_client',
    cashChangeReturned: 'cash_change_returned',
    cashCollectedAt: 'cash_collected_at',
    cashCollectedById: 'cash_collected_by_id',
    cashCollectedByName: 'cash_collected_by_name',
    cashCertHash: 'cash_cert_hash',
    cashSettled: 'cash_settled',
    cashHandoverId: 'cash_handover_id'
  };
  for (const [k, col] of Object.entries(mapping)) {
    if (patch[k] !== undefined) {
      sets.push(`${col} = ?`);
      if (k === 'isLate' || k === 'printed' || k === 'cashSettled') vals.push(patch[k] ? 1 : 0);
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

// --- CERTIFICATION ESPÈCES ANTI-VOL & CAISSE LIVREURS AU CENTIME PRÈS ---
async function setDriverCashFloat(driverId, amount) {
  const db = getDb();
  const drv = await db.get('SELECT * FROM users WHERE id = ?', [driverId]);
  if (!drv) throw new Error('Livreur introuvable.');
  const val = Number(amount);
  if (!Number.isFinite(val) || val < 0 || val > 2000) {
    throw new Error('Fond de caisse invalide (entre 0 € et 2 000 €).');
  }
  const clean = Number((Math.round(val * 100) / 100).toFixed(2));
  await db.run('UPDATE users SET driver_cash_float = ? WHERE id = ?', [clean, driverId]);
  return mapUser(await db.get('SELECT * FROM users WHERE id = ?', [driverId]));
}

async function certifyCashDelivery({ orderId, driverUser, cashReceivedFromClient = null, cashPin = '', scannedSeal = '', allowAdminBypass = false }) {
  const order = await getOrderById(orderId);
  if (!order) throw new Error('Commande introuvable.');
  if (order.status === 'CANCELLED') throw new Error('Commande annulée.');
  const nowIso = new Date().toISOString();
  const isCash = order.paymentChannel === 'cash' || order.paymentStatus === 'CASH_ON_DELIVERY';

  const collectorId = driverUser?.id || order.driverId || 'sys-driver';
  const collectorName = driverUser?.fullName || order.driver?.name || 'Livreur WS';

  if (!isCash) {
    await updateOrderFields(order.id, {
      status: 'DELIVERED',
      isLate: false,
      routeStopIndex: 0,
      deliveredAt: nowIso,
      driverId: order.driverId || collectorId,
      driver: { ...(order.driver || {}), id: order.driverId || collectorId, name: order.driver?.name || collectorName }
    });
    return getOrderById(order.id);
  }

  // Vérification anti-vol : pour une commande ESPÈCES, exiger soit le QR Espèces scellé, soit le PIN client 4 chiffres
  const pinMatch = String(cashPin || '').replace(/\D/g, '').trim() === String(order.cashConfirmCode || '').trim();
  const sealMatch = Boolean(scannedSeal && verifyOrderQrSeal(order, scannedSeal));
  if (!pinMatch && !sealMatch && !allowAdminBypass) {
    throw new Error('Certification espèces requise : scannez le QR Espèces du client ou saisissez son code PIN à 4 chiffres.');
  }

  // Calcul strict au centime près (zéro erreur flottante)
  const expectedCents = Math.round(Number(order.total || 0) * 100);
  let receivedVal = cashReceivedFromClient != null && cashReceivedFromClient !== ''
    ? Number(cashReceivedFromClient)
    : (order.cashClientBill >= order.total ? order.cashClientBill : order.total);
  if (!Number.isFinite(receivedVal) || receivedVal < 0) receivedVal = order.total;
  const receivedCents = Math.round(receivedVal * 100);
  if (receivedCents < expectedCents) {
    throw new Error(`Somme reçue (${(receivedCents / 100).toFixed(2).replace('.', ',')} €) inférieure au total dû (${(expectedCents / 100).toFixed(2).replace('.', ',')} €).`);
  }
  const changeCents = receivedCents - expectedCents;
  const expectedEuros = Number((expectedCents / 100).toFixed(2));
  const receivedEuros = Number((receivedCents / 100).toFixed(2));
  const changeEuros = Number((changeCents / 100).toFixed(2));

  const certMethod = sealMatch ? 'QR_SEAL' : (pinMatch ? 'CLIENT_PIN' : 'ADMIN_AUDIT');
  const certHash = vault.createCashCertHash([
    order.orderNumber, collectorId, collectorName, expectedCents, receivedCents, changeCents, certMethod, nowIso
  ]);

  await updateOrderFields(order.id, {
    status: 'DELIVERED',
    isLate: false,
    routeStopIndex: 0,
    deliveredAt: nowIso,
    driverId: collectorId,
    driver: { ...(order.driver || {}), id: collectorId, name: collectorName, phone: driverUser?.phone || order.driver?.phone || '' },
    cashCollected: expectedEuros,
    cashReceivedFromClient: receivedEuros,
    cashChangeReturned: changeEuros,
    cashCollectedAt: nowIso,
    cashCollectedById: collectorId,
    cashCollectedByName: collectorName,
    cashCertHash: certHash
  });
  return getOrderById(order.id);
}

function mapCashHandover(r) {
  if (!r) return null;
  return {
    id: r.id,
    receiptNumber: r.receipt_number,
    driverId: r.driver_id,
    driverName: r.driver_name,
    expectedAmount: Number(Number(r.expected_amount || 0).toFixed(2)),
    handedAmount: Number(Number(r.handed_amount || 0).toFixed(2)),
    discrepancy: Number(Number(r.discrepancy || 0).toFixed(2)),
    floatBefore: Number(Number(r.float_before || 0).toFixed(2)),
    floatAfter: Number(Number(r.float_after || 0).toFixed(2)),
    ordersCount: Number(r.orders_count || 0),
    orderIds: JSON.parse(r.order_ids_json || '[]'),
    orderNumbers: JSON.parse(r.order_numbers_json || '[]'),
    status: r.status,
    certHash: r.cert_hash,
    notes: r.notes || '',
    verifiedBy: r.verified_by || 'ADMINSHOP',
    createdAt: r.created_at,
    dateLabel: formatParisDate(r.created_at),
    timeLabel: formatParisTime(r.created_at)
  };
}

async function getCashReconciliation({ restaurantId = 'all', limitHandovers = 50 } = {}) {
  const db = getDb();
  const [drivers, allCashRows, handoverRows] = await Promise.all([
    getDriversFleet(),
    (restaurantId && restaurantId !== 'all')
      ? db.all("SELECT * FROM orders WHERE restaurant_id = ? AND payment_status = 'CASH_ON_DELIVERY' AND status != 'CANCELLED' ORDER BY created_at DESC LIMIT 600", [restaurantId])
      : db.all("SELECT * FROM orders WHERE payment_status = 'CASH_ON_DELIVERY' AND status != 'CANCELLED' ORDER BY created_at DESC LIMIT 600"),
    db.all('SELECT * FROM driver_cash_handovers ORDER BY created_at DESC LIMIT ?', [limitHandovers])
  ]);

  const cashOrders = await Promise.all(allCashRows.map(r => mapOrder(r, false)));
  const handovers = handoverRows.map(mapCashHandover);

  const driverMap = new Map();
  for (const d of drivers) {
    driverMap.set(d.id, {
      driverId: d.id,
      driverName: d.fullName || d.username || 'Livreur WS',
      driverPhone: d.phone || '',
      driverOnline: Boolean(d.driverOnline),
      cashFloat: Number(Number(d.driverCashFloat || 0).toFixed(2)),
      inProgressCashCount: 0,
      inProgressCashToCollectCents: 0,
      inProgressChangeToPrepareCents: 0,
      unsettledCashCount: 0,
      unsettledCashCents: 0,
      settledCashCount: 0,
      settledCashCents: 0,
      shortageCents: 0,
      handoversCount: 0,
      unsettledOrders: [],
      inProgressOrders: []
    });
  }

  const ensureEntry = (id, name) => {
    const key = id || 'unassigned';
    if (!driverMap.has(key)) {
      driverMap.set(key, {
        driverId: key,
        driverName: name || (key === 'unassigned' ? 'Non attribué / Comptoir' : 'Livreur'),
        driverPhone: '',
        driverOnline: false,
        cashFloat: 0,
        inProgressCashCount: 0,
        inProgressCashToCollectCents: 0,
        inProgressChangeToPrepareCents: 0,
        unsettledCashCount: 0,
        unsettledCashCents: 0,
        settledCashCount: 0,
        settledCashCents: 0,
        shortageCents: 0,
        handoversCount: 0,
        unsettledOrders: [],
        inProgressOrders: []
      });
    }
    return driverMap.get(key);
  };

  for (const o of cashOrders) {
    const dId = o.cashCollectedById || o.driverId || o.driver?.id || (o.fulfillmentType === 'pickup' ? 'counter' : 'unassigned');
    const dName = o.cashCollectedByName || o.driver?.name || (o.fulfillmentType === 'pickup' ? 'Caisse Comptoir (Click & Collect)' : 'Non attribué');
    const rec = ensureEntry(dId, dName);
    const totalCents = Math.round(Number(o.total || 0) * 100);
    const changePrepCents = Math.round(Number(o.cashChangeToPrepare || 0) * 100);

    if (o.status === 'DELIVERED') {
      if (o.cashSettled) {
        rec.settledCashCount += 1;
        rec.settledCashCents += totalCents;
      } else {
        rec.unsettledCashCount += 1;
        rec.unsettledCashCents += totalCents;
        rec.unsettledOrders.push({
          id: o.id,
          orderNumber: o.orderNumber,
          restaurantName: o.restaurantName,
          customerName: o.customerName,
          total: o.total,
          cashReceivedFromClient: o.cashReceivedFromClient || o.total,
          cashChangeReturned: o.cashChangeReturned || 0,
          cashCertHash: o.cashCertHash || null,
          cashQrSeal: o.cashQrSeal || null,
          collectedAt: o.cashCollectedAt || o.deliveredAt || o.createdAt,
          dateLabel: formatParisDate(o.cashCollectedAt || o.deliveredAt || o.createdAt),
          timeLabel: formatParisTime(o.cashCollectedAt || o.deliveredAt || o.createdAt),
          certified: Boolean(o.cashCertHash)
        });
      }
    } else {
      rec.inProgressCashCount += 1;
      rec.inProgressCashToCollectCents += totalCents;
      rec.inProgressChangeToPrepareCents += changePrepCents;
      rec.inProgressOrders.push({
        id: o.id,
        orderNumber: o.orderNumber,
        restaurantName: o.restaurantName,
        customerName: o.customerName,
        status: o.status,
        total: o.total,
        cashClientBill: o.cashClientBill || 0,
        cashChangeToPrepare: o.cashChangeToPrepare || 0,
        cashQrSeal: o.cashQrSeal || null,
        timeLabel: formatParisTime(o.createdAt)
      });
    }
  }

  for (const h of handovers) {
    const rec = ensureEntry(h.driverId, h.driverName);
    rec.handoversCount += 1;
    const discCents = Math.round(Number(h.discrepancy || 0) * 100);
    if (discCents < 0) rec.shortageCents += discCents;
  }

  const driverSummaries = [...driverMap.values()].map(r => {
    const floatCents = Math.round(r.cashFloat * 100);
    const totalCashOnHandCents = floatCents + r.unsettledCashCents;
    return {
      driverId: r.driverId,
      driverName: r.driverName,
      driverPhone: r.driverPhone,
      driverOnline: r.driverOnline,
      cashFloat: Number((floatCents / 100).toFixed(2)),
      inProgressCashCount: r.inProgressCashCount,
      inProgressCashToCollect: Number((r.inProgressCashToCollectCents / 100).toFixed(2)),
      inProgressChangeToPrepare: Number((r.inProgressChangeToPrepareCents / 100).toFixed(2)),
      unsettledCashCount: r.unsettledCashCount,
      unsettledCashAmount: Number((r.unsettledCashCents / 100).toFixed(2)),
      settledCashCount: r.settledCashCount,
      settledCashAmount: Number((r.settledCashCents / 100).toFixed(2)),
      totalCashOnHand: Number((totalCashOnHandCents / 100).toFixed(2)),
      amountDueToRestaurant: Number((r.unsettledCashCents / 100).toFixed(2)),
      shortageTotal: Number((r.shortageCents / 100).toFixed(2)),
      handoversCount: r.handoversCount,
      floatWarning: r.inProgressChangeToPrepareCents > totalCashOnHandCents,
      unsettledOrders: r.unsettledOrders,
      inProgressOrders: r.inProgressOrders
    };
  }).sort((a, b) => b.amountDueToRestaurant - a.amountDueToRestaurant || b.inProgressCashToCollect - a.inProgressCashToCollect);

  const realDriversOnly = driverSummaries.filter(d => d.driverId !== 'unassigned' && d.driverId !== 'counter');
  const totals = {
    unsettledCashAmount: Number(driverSummaries.reduce((s, d) => s + d.amountDueToRestaurant, 0).toFixed(2)),
    inProgressCashToCollect: Number(driverSummaries.reduce((s, d) => s + d.inProgressCashToCollect, 0).toFixed(2)),
    inProgressChangeToPrepare: Number(driverSummaries.reduce((s, d) => s + d.inProgressChangeToPrepare, 0).toFixed(2)),
    totalCashOnHandDrivers: Number(realDriversOnly.reduce((s, d) => s + d.totalCashOnHand, 0).toFixed(2)),
    totalFloatDrivers: Number(realDriversOnly.reduce((s, d) => s + d.cashFloat, 0).toFixed(2)),
    settledCashAmount: Number(driverSummaries.reduce((s, d) => s + d.settledCashAmount, 0).toFixed(2)),
    shortageTotal: Number(driverSummaries.reduce((s, d) => s + d.shortageTotal, 0).toFixed(2)),
    shortagesCount: handovers.filter(h => h.status === 'SHORTAGE_ALERT').length,
    exactHandoversCount: handovers.filter(h => h.status === 'CERTIFIED_EXACT').length
  };

  return { drivers: driverSummaries, totals, handovers };
}

async function getDriverCashSummary(driverId) {
  const rec = await getCashReconciliation({ restaurantId: 'all', limitHandovers: 15 });
  const mine = rec.drivers.find(d => d.driverId === driverId) || {
    driverId, driverName: 'Livreur WS', cashFloat: 0,
    inProgressCashCount: 0, inProgressCashToCollect: 0, inProgressChangeToPrepare: 0,
    unsettledCashCount: 0, unsettledCashAmount: 0, settledCashCount: 0, settledCashAmount: 0,
    totalCashOnHand: 0, amountDueToRestaurant: 0, shortageTotal: 0, floatWarning: false,
    unsettledOrders: [], inProgressOrders: []
  };
  return mine;
}

async function recordDriverCashHandover({ driverId, handedAmount, newFloat = null, notes = '', verifiedBy = 'ADMINSHOP' }) {
  const db = getDb();
  const handedNum = Number(handedAmount);
  if (!Number.isFinite(handedNum) || handedNum < 0) {
    throw new Error('Indiquez un montant remis valide (en euros).');
  }
  const drvRow = (driverId !== 'unassigned' && driverId !== 'counter')
    ? await db.get('SELECT * FROM users WHERE id = ?', [driverId])
    : null;
  const driverName = drvRow?.full_name || (driverId === 'counter' ? 'Caisse Comptoir' : 'Non attribué');
  const floatBefore = Number(Number(drvRow?.driver_cash_float || 0).toFixed(2));

  const unsettledRows = await db.all(`
    SELECT * FROM orders
    WHERE payment_status = 'CASH_ON_DELIVERY'
      AND status = 'DELIVERED'
      AND COALESCE(cash_settled, 0) = 0
      AND (cash_collected_by_id = ? OR (cash_collected_by_id IS NULL AND driver_id = ?) OR (? = 'counter' AND fulfillment_type = 'pickup' AND driver_id IS NULL))
    ORDER BY created_at ASC
  `, [driverId, driverId, driverId]);

  if (!unsettledRows.length) {
    throw new Error('Aucune commande espèces livrée en attente de remise pour ce livreur.');
  }

  const expectedCents = unsettledRows.reduce((s, r) => s + Math.round(Number(r.total || 0) * 100), 0);
  const handedCents = Math.round(handedNum * 100);
  const discrepancyCents = handedCents - expectedCents;
  const expectedAmount = Number((expectedCents / 100).toFixed(2));
  const cleanHanded = Number((handedCents / 100).toFixed(2));
  const discrepancy = Number((discrepancyCents / 100).toFixed(2));
  const status = discrepancyCents === 0 ? 'CERTIFIED_EXACT' : (discrepancyCents < 0 ? 'SHORTAGE_ALERT' : 'OVERAGE');

  const store = await getStore();
  const nextNum = (Number(store.cashHandoverCounter) || 0) + 1;
  store.cashHandoverCounter = nextNum;
  await db.run(`
    INSERT INTO store_settings (key, value) VALUES (?, ?)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
  `, ['config', JSON.stringify(encryptStoreForPersistence(store))]);

  const id = 'csh-' + uuidv4().slice(0, 8);
  const receiptNumber = `WS-CSH-${String(nextNum).padStart(4, '0')}`;
  const nowIso = new Date().toISOString();
  const orderIds = unsettledRows.map(r => r.id);
  const orderNumbers = unsettledRows.map(r => r.order_number);
  const certHash = vault.createCashCertHash([
    receiptNumber, driverId, driverName, expectedCents, handedCents, discrepancyCents, orderNumbers.join(','), nowIso
  ]);

  let floatAfter = floatBefore;
  if (drvRow && newFloat != null && newFloat !== '' && Number.isFinite(Number(newFloat)) && Number(newFloat) >= 0) {
    floatAfter = Number((Math.round(Number(newFloat) * 100) / 100).toFixed(2));
    await db.run('UPDATE users SET driver_cash_float = ? WHERE id = ?', [floatAfter, driverId]);
  }

  await db.run(`
    INSERT INTO driver_cash_handovers (
      id, receipt_number, driver_id, driver_name, expected_amount, handed_amount, discrepancy,
      float_before, float_after, orders_count, order_ids_json, order_numbers_json,
      status, cert_hash, notes, verified_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    id, receiptNumber, driverId, driverName, expectedAmount, cleanHanded, discrepancy,
    floatBefore, floatAfter, orderIds.length, JSON.stringify(orderIds), JSON.stringify(orderNumbers),
    status, certHash, clip(notes, 300), clip(verifiedBy, 60), nowIso
  ]);

  for (const oid of orderIds) {
    await db.run('UPDATE orders SET cash_settled = 1, cash_handover_id = ? WHERE id = ?', [id, oid]);
  }

  const handover = mapCashHandover(await db.get('SELECT * FROM driver_cash_handovers WHERE id = ?', [id]));
  const reconciliation = await getCashReconciliation();
  return { handover, reconciliation };
}

// --- FLOTTE & LIVREURS ---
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
    INSERT INTO users (id, username, email, email_verified, role, full_name, phone, address, address_details, lat, lng, password_hash, driver_online, created_at)
    VALUES (?, ?, '', 1, 'driver', ?, ?, 'WS Metz', '', 49.1315, 6.1710, ?, 0, ?)
  `, [id, cleanUser, clip(fullName, 80), cleanPhone, hashPassword(password), now]);
  return mapUser(await db.get('SELECT * FROM users WHERE id = ?', [id]));
}

async function getDriversFleet() {
  const rows = await getDb().all('SELECT * FROM users ORDER BY created_at ASC');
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
  const rows = await getDb().all("SELECT * FROM orders WHERE user_id = ? AND payment_status IN ('PAID', 'AWAITING_TRANSFER', 'CASH_ON_DELIVERY') ORDER BY created_at DESC LIMIT ?", [userId, limit]);
  return Promise.all(rows.map(r => mapOrder(r, false)));
}
async function getRecentPaidOrders(limit = 150, restaurantId = 'all') {
  const rows = (restaurantId && restaurantId !== 'all')
    ? await getDb().all("SELECT * FROM orders WHERE restaurant_id = ? AND payment_status IN ('PAID', 'AWAITING_TRANSFER', 'CASH_ON_DELIVERY') ORDER BY created_at DESC LIMIT ?", [restaurantId, limit])
    : await getDb().all("SELECT * FROM orders WHERE payment_status IN ('PAID', 'AWAITING_TRANSFER', 'CASH_ON_DELIVERY') ORDER BY created_at DESC LIMIT ?", [limit]);
  return Promise.all(rows.map(r => mapOrder(r, false)));
}
async function getActiveKitchenAndScheduledOrders() {
  const rows = await getDb().all("SELECT * FROM orders WHERE payment_status IN ('PAID', 'CASH_ON_DELIVERY') AND status IN ('PREPARING', 'SCHEDULED')");
  return Promise.all(rows.map(r => mapOrder(r, false)));
}
async function getDriverActiveOrders() {
  const rows = await getDb().all("SELECT * FROM orders WHERE payment_status IN ('PAID', 'CASH_ON_DELIVERY') AND COALESCE(fulfillment_type, 'delivery') = 'delivery' AND status IN ('PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY') ORDER BY created_at DESC LIMIT 60");
  return Promise.all(rows.map(r => mapOrder(r, false)));
}

// --- COMPTABILITÉ ULTRA AVANCÉE V3, TICKET COMMUN & TICKET Z ---
function resolveActiveServiceStart(store, restaurant = null) {
  const customStart = restaurant?.serviceStartedAt || store?.serviceStartedAt;
  if (customStart) {
    const t = new Date(customStart).getTime();
    if (!Number.isNaN(t) && t <= Date.now()) return new Date(t).toISOString();
  }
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

async function startNewServiceShift(restaurantId = 'all') {
  const nowIso = new Date().toISOString();
  if (restaurantId && restaurantId !== 'all') {
    await updateRestaurant(restaurantId, { serviceStartedAt: nowIso });
  } else {
    await updateStore({ serviceStartedAt: nowIso });
    await getDb().run('UPDATE restaurants SET service_started_at = ?', [nowIso]);
  }
  return { serviceStartedAt: nowIso, restaurantId };
}

function classifyPaymentChannel(o) {
  const pm = String(o.paymentMethod || '').toLowerCase();
  if (o.paymentStatus === 'CASH_ON_DELIVERY' || pm.includes('esp') || pm === 'cash') return 'cash';
  if (pm.includes('rib') || pm.includes('virement') || pm.includes('bank')) return 'rib';
  return 'online';
}

function formatParisTime(iso) {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).format(new Date(iso));
  } catch {
    return String(iso || '').slice(11, 19);
  }
}

function formatParisDate(iso) {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric'
    }).format(new Date(iso));
  } catch {
    return String(iso || '').slice(0, 10);
  }
}

function getParisHour(iso) {
  try {
    return parseInt(
      new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false })
        .format(new Date(iso)).replace(/\D/g, ''),
      10
    ) || 0;
  } catch {
    return 0;
  }
}

async function getOrdersInWindow({ period = 'service', restaurantId = 'all', restaurantIds = null, fromDate = null, toDate = null, includeCancelled = false } = {}) {
  const db = getDb();
  const store = await getStore();
  const targetRest = (restaurantId && restaurantId !== 'all') ? await getRestaurantById(restaurantId) : null;
  const serviceStartedAt = resolveActiveServiceStart(store, targetRest);
  const p = String(period ?? 'service').trim().toLowerCase();

  const whereParts = ["payment_status IN ('PAID', 'CASH_ON_DELIVERY')"];
  const params = [];
  if (!includeCancelled) whereParts.push("status != 'CANCELLED'");

  if (Array.isArray(restaurantIds) && restaurantIds.length && !restaurantIds.includes('all')) {
    whereParts.push(`restaurant_id IN (${restaurantIds.map(() => '?').join(',')})`);
    params.push(...restaurantIds);
  } else if (restaurantId && restaurantId !== 'all') {
    whereParts.push('restaurant_id = ?');
    params.push(restaurantId);
  }

  let sinceIso = null;
  let untilIso = null;
  if (fromDate) {
    const f = new Date(fromDate);
    if (!Number.isNaN(f.getTime())) sinceIso = f.toISOString();
  }
  if (toDate) {
    const t = new Date(toDate);
    if (!Number.isNaN(t.getTime())) {
      if (String(toDate).length <= 10) t.setUTCHours(23, 59, 59, 999);
      untilIso = t.toISOString();
    }
  }
  if (!sinceIso) {
    if (p === 'service') {
      sinceIso = serviceStartedAt;
    } else if (p === 'today') {
      const todayIso = new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z';
      sinceIso = todayIso;
    } else {
      const d = parseInt(p, 10);
      if (Number.isFinite(d) && d > 0) sinceIso = new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString();
    }
  }

  if (sinceIso) { whereParts.push('created_at >= ?'); params.push(sinceIso); }
  if (untilIso) { whereParts.push('created_at <= ?'); params.push(untilIso); }

  const rows = await db.all(
    `SELECT * FROM orders WHERE ${whereParts.join(' AND ')} ORDER BY created_at DESC LIMIT 2500`,
    params
  );
  const orders = await Promise.all(rows.map(r => mapOrder(r, false)));
  return { orders, sinceIso, untilIso, serviceStartedAt, period: p };
}

async function getTodayStats(restaurantId = 'all') {
  const { orders: allShift, serviceStartedAt } = await getOrdersInWindow({ period: 'service', restaurantId, includeCancelled: true });
  const valid = allShift.filter(o => o.status !== 'CANCELLED');
  const cancelledCount = allShift.length - valid.length;
  const pendingCount = valid.filter(o => o.status === 'AWAITING_ACCEPTANCE').length;

  let withDelivery = 0, withoutDelivery = 0, deliveryFees = 0, subtotalGross = 0, discounts = 0;
  let cashRevenue = 0, cashCount = 0, onlineRevenue = 0, onlineCount = 0, ribRevenue = 0, ribCount = 0;
  let deliveryCount = 0, pickupCount = 0, lateCount = 0;

  for (const o of valid) {
    const tot = Number(o.total || 0);
    const fee = Number(o.deliveryFee || 0);
    withDelivery += tot;
    withoutDelivery += Math.max(0, tot - fee);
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
  return {
    restaurantId,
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
    servicePickupCount: pickupCount
  };
}

async function getOrdersForExport(opts = {}) {
  const norm = typeof opts === 'object' && opts !== null ? opts : { period: opts };
  const { orders } = await getOrdersInWindow({ ...norm, includeCancelled: false });
  return orders;
}

async function getAdvancedAnalytics(opts = {}) {
  const norm = typeof opts === 'object' && opts !== null ? opts : { period: opts };
  const { period = 'service', restaurantId = 'all', restaurantIds = null, fromDate = null, toDate = null } = norm;
  const [{ orders: allInWindow, serviceStartedAt, period: p }, allUsers, cashReconciliation] = await Promise.all([
    getOrdersInWindow({ period, restaurantId, restaurantIds, fromDate, toDate, includeCancelled: true }),
    getDb().all('SELECT id, email, phone, full_name, driver_cash_float FROM users'),
    getCashReconciliation({ restaurantId })
  ]);

  const userEmailMap = new Map(allUsers.map(u => [u.id, u.email || '']));
  const orders = allInWindow.filter(o => o.status !== 'CANCELLED');
  const cancelledCount = allInWindow.length - orders.length;

  let totalRevenue = 0, netProductRevenue = 0, grossSubtotal = 0;
  let totalDiscounts = 0, totalPromoDiscounts = 0, totalLoyaltyDiscounts = 0, totalDeliveryFees = 0;
  let deliveryCount = 0, deliveryRevenue = 0, pickupCount = 0, pickupRevenue = 0;
  let cashCount = 0, cashRevenue = 0, onlineCount = 0, onlineRevenue = 0, ribCount = 0, ribRevenue = 0;
  let lateCount = 0;

  const dailyMap = new Map();
  const hourlyMap = new Map();
  const prodMap = new Map();
  const driverMap = new Map();
  const restMap = new Map();
  const customerMap = new Map();
  let highestOrder = null;
  let lowestOrder = null;

  for (const o of orders) {
    const tot = Number(o.total || 0);
    const fee = Number(o.deliveryFee || 0);
    const netProd = Math.max(0, tot - fee);
    const disc = Number(o.promoDiscount || 0) + Number(o.loyaltyDiscount || 0);
    const ch = classifyPaymentChannel(o);
    const hourNum = getParisHour(o.createdAt);
    const hourStr = `${String(hourNum).padStart(2, '0')}h`;
    const timeLabel = formatParisTime(o.createdAt);
    const dateLabel = formatParisDate(o.createdAt);

    totalRevenue += tot;
    netProductRevenue += netProd;
    grossSubtotal += Number(o.subtotal || 0);
    totalPromoDiscounts += Number(o.promoDiscount || 0);
    totalLoyaltyDiscounts += Number(o.loyaltyDiscount || 0);
    totalDiscounts += disc;
    totalDeliveryFees += fee;
    if (o.isLate) lateCount++;

    if (o.fulfillmentType === 'pickup') { pickupCount++; pickupRevenue += tot; }
    else { deliveryCount++; deliveryRevenue += tot; }

    if (ch === 'cash') { cashCount++; cashRevenue += tot; }
    else if (ch === 'rib') { ribCount++; ribRevenue += tot; }
    else { onlineCount++; onlineRevenue += tot; }

    // Plus grosse & plus petite commande individuelle avec heure exacte
    const ordSnap = {
      orderId: o.id, orderNumber: o.orderNumber, restaurantName: o.restaurantName,
      customerName: o.customerName, customerPhone: o.customerPhone,
      total: tot, netProducts: Number(netProd.toFixed(2)), deliveryFee: fee,
      dateLabel, timeLabel, createdAt: o.createdAt, paymentMethod: o.paymentMethod
    };
    if (!highestOrder || tot > highestOrder.total) highestOrder = ordSnap;
    if (!lowestOrder || tot < lowestOrder.total) lowestOrder = ordSnap;

    // Ventilation par restaurant
    const rId = o.restaurantId || DEFAULT_RESTAURANT_ID;
    const prevR = restMap.get(rId) || {
      restaurantId: rId, restaurantName: o.restaurantName || 'Original’s',
      ordersCount: 0, netProductRevenue: 0, deliveryFees: 0, discounts: 0,
      totalRevenue: 0, cashRevenue: 0, onlineRevenue: 0, ribRevenue: 0
    };
    prevR.ordersCount += 1;
    prevR.netProductRevenue = Number((prevR.netProductRevenue + netProd).toFixed(2));
    prevR.deliveryFees = Number((prevR.deliveryFees + fee).toFixed(2));
    prevR.discounts = Number((prevR.discounts + disc).toFixed(2));
    prevR.totalRevenue = Number((prevR.totalRevenue + tot).toFixed(2));
    if (ch === 'cash') prevR.cashRevenue = Number((prevR.cashRevenue + tot).toFixed(2));
    else if (ch === 'rib') prevR.ribRevenue = Number((prevR.ribRevenue + tot).toFixed(2));
    else prevR.onlineRevenue = Number((prevR.onlineRevenue + tot).toFixed(2));
    restMap.set(rId, prevR);

    // Analyse clients : qui dépense le plus / le moins & à quelle heure
    const cKey = o.userId || o.customerPhone || o.customerName;
    const prevC = customerMap.get(cKey) || {
      userId: o.userId,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      customerEmail: userEmailMap.get(o.userId) || '',
      ordersCount: 0,
      totalSpent: 0,
      totalWithoutDelivery: 0,
      maxOrder: 0,
      minOrder: Infinity,
      lastOrderAt: o.createdAt,
      lastOrderDate: dateLabel,
      lastOrderTime: timeLabel,
      hoursList: [],
      restCounts: {}
    };
    prevC.ordersCount += 1;
    prevC.totalSpent = Number((prevC.totalSpent + tot).toFixed(2));
    prevC.totalWithoutDelivery = Number((prevC.totalWithoutDelivery + netProd).toFixed(2));
    if (tot > prevC.maxOrder) prevC.maxOrder = tot;
    if (tot < prevC.minOrder) prevC.minOrder = tot;
    if (new Date(o.createdAt) >= new Date(prevC.lastOrderAt)) {
      prevC.lastOrderAt = o.createdAt;
      prevC.lastOrderDate = dateLabel;
      prevC.lastOrderTime = timeLabel;
    }
    prevC.hoursList.push(hourStr);
    const rn = o.restaurantName || 'Original’s';
    prevC.restCounts[rn] = (prevC.restCounts[rn] || 0) + 1;
    customerMap.set(cKey, prevC);

    // Ventilation livreurs (incluant certification espèces & monnaie sur soi)
    if (o.fulfillmentType !== 'pickup' && (o.cashCollectedById || o.driverId || o.driver?.name)) {
      const dKey = o.cashCollectedById || o.driverId || o.driver?.name;
      const dName = o.cashCollectedByName || o.driver?.name || 'Livreur';
      const prevD = driverMap.get(dKey) || {
        driverId: o.cashCollectedById || o.driverId || null, driverName: dName,
        deliveriesCount: 0, deliveredCount: 0,
        totalCollected: 0, cashToHandIn: 0, cashSettledAmount: 0, cashUnsettledAmount: 0,
        cashInProgressAmount: 0, cashChangeToPrepare: 0,
        onlineCollected: 0, deliveryFeesGenerated: 0
      };
      prevD.deliveriesCount += 1;
      if (o.status === 'DELIVERED') prevD.deliveredCount += 1;
      prevD.totalCollected = Number((prevD.totalCollected + tot).toFixed(2));
      if (ch === 'cash') {
        prevD.cashToHandIn = Number((prevD.cashToHandIn + tot).toFixed(2));
        if (o.status === 'DELIVERED') {
          if (o.cashSettled) prevD.cashSettledAmount = Number((prevD.cashSettledAmount + tot).toFixed(2));
          else prevD.cashUnsettledAmount = Number((prevD.cashUnsettledAmount + tot).toFixed(2));
        } else {
          prevD.cashInProgressAmount = Number((prevD.cashInProgressAmount + tot).toFixed(2));
          prevD.cashChangeToPrepare = Number((prevD.cashChangeToPrepare + Number(o.cashChangeToPrepare || 0)).toFixed(2));
        }
      } else {
        prevD.onlineCollected = Number((prevD.onlineCollected + tot).toFixed(2));
      }
      prevD.deliveryFeesGenerated = Number((prevD.deliveryFeesGenerated + fee).toFixed(2));
      driverMap.set(dKey, prevD);
    }

    // Par jour
    const dayKey = String(o.createdAt || '').slice(0, 10);
    if (dayKey) {
      const prev = dailyMap.get(dayKey) || { date: dayKey, orders: 0, revenue: 0, netProducts: 0, deliveryFees: 0 };
      prev.orders += 1;
      prev.revenue = Number((prev.revenue + tot).toFixed(2));
      prev.netProducts = Number((prev.netProducts + netProd).toFixed(2));
      prev.deliveryFees = Number((prev.deliveryFees + fee).toFixed(2));
      dailyMap.set(dayKey, prev);
    }

    // Par heure
    const hKey = String(hourNum).padStart(2, '0');
    const hPrev = hourlyMap.get(hKey) || { hour: hourStr, hourNum, orders: 0, revenue: 0, netProducts: 0 };
    hPrev.orders += 1;
    hPrev.revenue = Number((hPrev.revenue + tot).toFixed(2));
    hPrev.netProducts = Number((hPrev.netProducts + netProd).toFixed(2));
    hourlyMap.set(hKey, hPrev);

    // Top produits
    for (const it of (o.items || [])) {
      const lineRev = Number(it.price || 0) * Number(it.qty || 1);
      const pKey = `${o.restaurantName}::${it.name}`;
      const pv = prodMap.get(pKey) || { name: it.name, restaurantName: o.restaurantName, qty: 0, revenue: 0 };
      pv.qty += Number(it.qty || 1);
      pv.revenue = Number((pv.revenue + lineRev).toFixed(2));
      prodMap.set(pKey, pv);
    }
  }

  const customerList = [...customerMap.values()].map(c => {
    const favRest = Object.entries(c.restCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    const hourFreq = {};
    c.hoursList.forEach(h => { hourFreq[h] = (hourFreq[h] || 0) + 1; });
    const peakHour = Object.entries(hourFreq).sort((a, b) => b[1] - a[1])[0]?.[0] || c.lastOrderTime.slice(0, 2) + 'h';
    return {
      userId: c.userId,
      customerName: c.customerName,
      customerPhone: c.customerPhone,
      customerEmail: c.customerEmail,
      ordersCount: c.ordersCount,
      totalSpent: c.totalSpent,
      totalWithoutDelivery: c.totalWithoutDelivery,
      avgSpent: c.ordersCount ? Number((c.totalSpent / c.ordersCount).toFixed(2)) : 0,
      maxOrder: Number(c.maxOrder.toFixed(2)),
      minOrder: c.minOrder === Infinity ? 0 : Number(c.minOrder.toFixed(2)),
      favoriteRestaurant: favRest,
      lastOrderAt: c.lastOrderAt,
      lastOrderDate: c.lastOrderDate,
      lastOrderTime: c.lastOrderTime,
      peakHour
    };
  });

  const topSpenders = [...customerList].sort((a, b) => b.totalSpent - a.totalSpent).slice(0, 15);
  const lowestSpenders = [...customerList].sort((a, b) => a.totalSpent - b.totalSpent).slice(0, 15);

  const restaurantBreakdown = [...restMap.values()]
    .sort((a, b) => b.totalRevenue - a.totalRevenue)
    .map(r => ({
      ...r,
      avgBasket: r.ordersCount ? Number((r.totalRevenue / r.ordersCount).toFixed(2)) : 0,
      sharePct: totalRevenue > 0 ? Math.round((r.totalRevenue / totalRevenue) * 100) : 0
    }));

  const daily = [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-14);
  const hourly = [...hourlyMap.values()].sort((a, b) => a.hourNum - b.hourNum);
  const busiestHour = hourly.length ? [...hourly].sort((a, b) => b.revenue - a.revenue || b.orders - a.orders)[0] : null;
  const quietestHour = hourly.length ? [...hourly].sort((a, b) => a.revenue - b.revenue || a.orders - b.orders)[0] : null;

  const topProducts = [...prodMap.values()]
    .sort((a, b) => b.revenue - a.revenue || b.qty - a.qty)
    .slice(0, 12)
    .map(pr => ({ ...pr, sharePct: grossSubtotal > 0 ? Math.round((pr.revenue / grossSubtotal) * 100) : 0 }));

  const cashByDrv = new Map((cashReconciliation.drivers || []).map(d => [d.driverId, d]));
  const driverBreakdown = [...driverMap.values()].map(d => {
    const live = cashByDrv.get(d.driverId);
    const cashFloat = live ? live.cashFloat : 0;
    const liveUnsettled = live ? live.amountDueToRestaurant : d.cashUnsettledAmount;
    return {
      ...d,
      cashFloat,
      totalCashOnHand: live ? live.totalCashOnHand : Number((cashFloat + liveUnsettled).toFixed(2)),
      shortageTotal: live ? live.shortageTotal : 0
    };
  }).sort((a, b) => b.deliveriesCount - a.deliveriesCount);

  const detailedLedger = orders.slice(0, 250).map(o => ({
    id: o.id,
    orderNumber: o.orderNumber,
    createdAt: o.createdAt,
    dateLabel: formatParisDate(o.createdAt),
    timeLabel: formatParisTime(o.createdAt),
    restaurantId: o.restaurantId,
    restaurantName: o.restaurantName,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    fulfillmentType: o.fulfillmentType,
    paymentMethod: o.paymentMethod,
    paymentChannel: classifyPaymentChannel(o),
    driverId: o.cashCollectedById || o.driverId || null,
    driverName: o.cashCollectedByName || o.driver?.name || '',
    cashExpected: o.cashExpected || 0,
    cashClientBill: o.cashClientBill || 0,
    cashChangeToPrepare: o.cashChangeToPrepare || 0,
    cashCollected: o.cashCollected || 0,
    cashReceivedFromClient: o.cashReceivedFromClient || 0,
    cashChangeReturned: o.cashChangeReturned || 0,
    cashCertHash: o.cashCertHash || null,
    cashSettled: Boolean(o.cashSettled),
    cashQrSeal: o.cashQrSeal || null,
    subtotal: o.subtotal,
    discounts: Number(((o.promoDiscount || 0) + (o.loyaltyDiscount || 0)).toFixed(2)),
    netProducts: Number(Math.max(0, o.total - o.deliveryFee).toFixed(2)),
    deliveryFee: o.deliveryFee,
    total: o.total,
    status: o.status
  }));

  const periodLabels = {
    service: 'Service en cours',
    today: 'Journée en cours',
    '1': 'Dernières 24h',
    '7': '7 derniers jours',
    '30': '30 derniers jours',
    '0': 'Tout l’historique'
  };
  const totalCount = orders.length;
  const totalAll = allInWindow.length;

  return {
    period: p,
    restaurantId,
    days: p === 'service' ? -1 : (parseInt(p, 10) || 0),
    periodLabel: (fromDate || toDate) ? `Du ${fromDate || '...'} au ${toDate || '...'}` : (periodLabels[p] || `${p} jours`),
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
    commissionSaved30: Number((netProductRevenue * 0.30).toFixed(2)),
    revenueHT10: Number((totalRevenue / 1.10).toFixed(2)),
    vat10Amount: Number((totalRevenue - totalRevenue / 1.10).toFixed(2)),
    restaurantBreakdown,
    customerSpending: {
      uniqueCustomers: customerList.length,
      topSpenders,
      lowestSpenders,
      highestOrder,
      lowestOrder
    },
    detailedLedger,
    driverBreakdown,
    cashReconciliation,
    hourly,
    busiestHour,
    quietestHour,
    daily,
    topProducts
  };
}

// --- TICKETS DE CAISSE COMMUNS (CONSOLIDÉS MULTI-RESTAURANTS) ---
function mapCommonTicket(r) {
  if (!r) return null;
  return {
    id: r.id,
    ticketNumber: r.ticket_number,
    title: r.title,
    periodLabel: r.period_label || '',
    restaurantIds: JSON.parse(r.restaurant_ids_json || '["all"]'),
    restaurantBreakdown: JSON.parse(r.restaurant_breakdown_json || '[]'),
    extraLines: JSON.parse(r.extra_lines_json || '[]'),
    ordersCount: Number(r.orders_count || 0),
    netProducts: Number(r.net_products || 0),
    deliveryFees: Number(r.delivery_fees || 0),
    discounts: Number(r.discounts || 0),
    totalTtc: Number(r.total_ttc || 0),
    cashTotal: Number(r.cash_total || 0),
    onlineTotal: Number(r.online_total || 0),
    ribTotal: Number(r.rib_total || 0),
    vatRate: Number(r.vat_rate ?? 10),
    vatAmount: Number(r.vat_amount || 0),
    notes: r.notes || '',
    createdBy: r.created_by || 'ADMINSHOP',
    createdAt: r.created_at
  };
}

async function createCommonTicket({ title, period = 'service', fromDate = null, toDate = null, restaurantIds = ['all'], extraLines = [], vatRate = 10, notes = '', createdBy = 'ADMINSHOP' }) {
  const db = getDb();
  const cleanRestIds = Array.isArray(restaurantIds) && restaurantIds.length ? restaurantIds : ['all'];
  const analytics = await getAdvancedAnalytics({ period, restaurantIds: cleanRestIds, fromDate, toDate });

  const cleanExtras = (Array.isArray(extraLines) ? extraLines : [])
    .map(l => ({ label: clip(l.label, 80), amount: Number(Number(l.amount || 0).toFixed(2)) }))
    .filter(l => l.label && Number.isFinite(l.amount) && l.amount !== 0)
    .slice(0, 20);
  const extrasSum = cleanExtras.reduce((s, l) => s + l.amount, 0);

  const totalTtc = Number((analytics.totalRevenue + extrasSum).toFixed(2));
  const vr = Math.max(0, Math.min(30, Number(vatRate ?? 10)));
  const vatAmount = vr > 0 ? Number((totalTtc - totalTtc / (1 + vr / 100)).toFixed(2)) : 0;

  const store = await getStore();
  const nextNum = (Number(store.commonTicketCounter) || 0) + 1;
  store.commonTicketCounter = nextNum;
  await db.run(`
    INSERT INTO store_settings (key, value) VALUES (?, ?)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
  `, ['config', JSON.stringify(encryptStoreForPersistence(store))]);

  const id = 'ctk-' + uuidv4().slice(0, 8);
  const ticketNumber = `WS-COM-${String(nextNum).padStart(4, '0')}`;
  const nowIso = new Date().toISOString();
  const cleanTitle = clip(title || `Ticket de caisse commun — ${analytics.periodLabel}`, 110);

  await db.run(`
    INSERT INTO common_tickets (
      id, ticket_number, title, period_label, restaurant_ids_json, restaurant_breakdown_json, extra_lines_json,
      orders_count, net_products, delivery_fees, discounts, total_ttc, cash_total, online_total, rib_total,
      vat_rate, vat_amount, notes, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    id, ticketNumber, cleanTitle, analytics.periodLabel,
    JSON.stringify(cleanRestIds), JSON.stringify(analytics.restaurantBreakdown || []), JSON.stringify(cleanExtras),
    analytics.ordersCount, analytics.netProductRevenue, analytics.totalDeliveryFees, analytics.totalDiscounts,
    totalTtc, analytics.cashRevenue, analytics.onlineRevenue, analytics.ribRevenue,
    vr, vatAmount, clip(notes, 300), clip(createdBy, 60), nowIso
  ]);

  return getCommonTicketById(id);
}

async function getCommonTickets(limit = 40) {
  const rows = await getDb().all('SELECT * FROM common_tickets ORDER BY created_at DESC LIMIT ?', [limit]);
  return rows.map(mapCommonTicket);
}

async function getCommonTicketById(id) {
  return mapCommonTicket(await getDb().get('SELECT * FROM common_tickets WHERE id = ?', [id]));
}

async function deleteCommonTicket(id) {
  const res = await getDb().run('DELETE FROM common_tickets WHERE id = ?', [id]);
  return res.changes > 0;
}

module.exports = {
  MAX_RESTAURANTS, DEFAULT_RESTAURANT_ID,
  init, getDb, getDbMode, saveMediaAsset, getMediaAsset,
  getStore, getPublicStore, getSafeAdminStore, updateStore,
  getRestaurants, getRestaurantById, createRestaurant, updateRestaurant, deleteRestaurant,
  registerClient, verifyUserEmailCode, regenerateEmailCode, loginAccount, getUserByToken, logoutToken, updateUserProfile,
  getAllUsersWithStats, deleteUserAccount, updateUserPermissions,
  getMenuWithRatings, toggleMenuItemAvailability, upsertMenuItem, updateMenuItem, deleteMenuItem,
  getReviews, addReview, deleteReview, getPolls, votePoll, createPoll, deletePoll,
  addAdminNotification, getAdminNotifications, getUnreadNotificationCount, markAdminNotificationsRead,
  getPromoCodes, validatePromoCode, upsertPromoCode, togglePromoCode, deletePromoCode,
  getUserLoyalty, adjustUserLoyaltyPoints, quoteOrder,
  createOrder, markOrderPaidAtomic, acceptOrderAtomic, rejectOrderAtomic, updateOrderFields, addOrderMessage,
  computeOrderQrSeal, verifyOrderQrSeal, certifyCashDelivery, setDriverCashFloat, getCashReconciliation, getDriverCashSummary, recordDriverCashHandover,
  createDriverAccount, getDriversFleet, getUserById, updateDriverPresence, getDriverCarriedOrders,
  getOrderById, getOrderByTicketToken, getOrderByClientToken, getOrderByStripeSession,
  getUserOrders, getRecentPaidOrders, getActiveKitchenAndScheduledOrders, getDriverActiveOrders,
  getTodayStats, startNewServiceShift, getOrdersForExport, getAdvancedAnalytics,
  createCommonTicket, getCommonTickets, getCommonTicketById, deleteCommonTicket
};
