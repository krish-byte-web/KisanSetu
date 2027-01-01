import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { DATA_DIR, DB_PATH, UPLOADS_DIR } from './config.mjs';

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lgd_code TEXT UNIQUE NOT NULL,
      state TEXT NOT NULL,
      district TEXT NOT NULL,
      taluka TEXT NOT NULL,
      village TEXT NOT NULL,
      lat REAL,
      lng REAL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      name_en TEXT NOT NULL,
      name_hi TEXT NOT NULL,
      name_mr TEXT NOT NULL,
      base_unit TEXT NOT NULL DEFAULT 'kg',
      default_expiry_days INTEGER NOT NULL DEFAULT 14,
      synonyms TEXT NOT NULL DEFAULT '',
      image_url TEXT DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      mobile TEXT UNIQUE NOT NULL,
      email TEXT,
      password_hash TEXT,
      role TEXT NOT NULL CHECK(role IN ('farmer','buyer','admin')),
      buyer_type TEXT CHECK(buyer_type IN ('company','wholesaler','retailer','individual') OR buyer_type IS NULL),
      preferred_language TEXT NOT NULL DEFAULT 'en' CHECK(preferred_language IN ('en','hi','mr')),
      location_id INTEGER REFERENCES locations(id),
      state TEXT NOT NULL DEFAULT 'Maharashtra',
      district TEXT NOT NULL DEFAULT '',
      taluka TEXT NOT NULL DEFAULT '',
      pincode TEXT NOT NULL DEFAULT '',
      village TEXT NOT NULL DEFAULT '',
      avatar_url TEXT DEFAULT '',
      verification_tier TEXT NOT NULL DEFAULT 'phone_verified' CHECK(verification_tier IN ('unverified','phone_verified','community_verified','business_verified')),
      is_verified INTEGER NOT NULL DEFAULT 1,
      is_suspended INTEGER NOT NULL DEFAULT 0,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      rating_avg REAL NOT NULL DEFAULT 0,
      rating_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mobile TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      consumed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS farmer_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      farming_type TEXT NOT NULL DEFAULT 'Mixed',
      experience_years INTEGER NOT NULL DEFAULT 5,
      main_crops TEXT NOT NULL DEFAULT '',
      farm_size_acres REAL,
      bio TEXT NOT NULL DEFAULT '',
      upi_ready INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS buyer_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      business_name TEXT NOT NULL DEFAULT '',
      business_type TEXT NOT NULL DEFAULT '',
      gst_status TEXT NOT NULL DEFAULT 'not_provided',
      address TEXT NOT NULL DEFAULT '',
      contact_person TEXT NOT NULL DEFAULT '',
      product_interests TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS farms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      farm_name TEXT NOT NULL,
      state TEXT NOT NULL,
      district TEXT NOT NULL,
      taluka TEXT NOT NULL,
      pincode TEXT NOT NULL DEFAULT '',
      village TEXT NOT NULL,
      area_acres REAL,
      soil_type TEXT DEFAULT '',
      irrigation_type TEXT DEFAULT '',
      farming_method TEXT DEFAULT 'Conventional',
      season TEXT DEFAULT 'Rabi',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS crops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL,
      category_id INTEGER REFERENCES categories(id),
      crop_name TEXT NOT NULL,
      variety TEXT NOT NULL DEFAULT '',
      planting_date TEXT,
      expected_harvest_date TEXT,
      estimated_qty REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'quintal',
      current_stage TEXT NOT NULL DEFAULT 'growing' CHECK(current_stage IN ('plantation','growing','flowering','fruit_development','harvest_ready','harvested')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL,
      crop_id INTEGER REFERENCES crops(id) ON DELETE SET NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      title TEXT NOT NULL,
      title_hi TEXT NOT NULL DEFAULT '',
      title_mr TEXT NOT NULL DEFAULT '',
      variety TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      search_keywords TEXT NOT NULL DEFAULT '',
      listing_type TEXT NOT NULL DEFAULT 'harvest_ready' CHECK(listing_type IN ('harvest_ready','future_harvest')),
      unit TEXT NOT NULL DEFAULT 'quintal',
      base_unit TEXT NOT NULL DEFAULT 'kg',
      estimated_qty REAL,
      available_qty REAL NOT NULL,
      reserved_qty REAL NOT NULL DEFAULT 0,
      sold_qty REAL NOT NULL DEFAULT 0,
      min_order_qty REAL NOT NULL DEFAULT 1,
      expected_price REAL NOT NULL,
      price_per_base_unit REAL NOT NULL,
      negotiable INTEGER NOT NULL DEFAULT 1,
      quality_grade TEXT NOT NULL DEFAULT 'Grade A',
      packaging TEXT NOT NULL DEFAULT 'Sack / Crate',
      organic_claim INTEGER NOT NULL DEFAULT 0,
      organic_verified INTEGER NOT NULL DEFAULT 0,
      freshness_note TEXT NOT NULL DEFAULT 'Fresh harvest',
      harvest_status TEXT NOT NULL DEFAULT 'Harvested & Ready',
      state TEXT NOT NULL,
      district TEXT NOT NULL,
      taluka TEXT NOT NULL,
      pincode TEXT NOT NULL DEFAULT '',
      village TEXT NOT NULL,
      pickup_location TEXT NOT NULL DEFAULT '',
      available_from TEXT,
      expected_harvest_date TEXT,
      expires_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('draft','pending','active','sold','expired','archived')),
      views_count INTEGER NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 0,
      last_updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      caption TEXT DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS crop_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      crop_id INTEGER REFERENCES crops(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      stage TEXT NOT NULL CHECK(stage IN ('plantation','growing','flowering','fruit_development','harvest_ready')),
      note TEXT NOT NULL DEFAULT '',
      image_url TEXT DEFAULT '',
      recorded_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS wishlists (
      buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (buyer_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS buyer_requirements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category_id INTEGER REFERENCES categories(id),
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      quantity REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT 'quintal',
      target_price REAL,
      state TEXT NOT NULL,
      district TEXT NOT NULL,
      taluka TEXT NOT NULL DEFAULT '',
      needed_by TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','fulfilled','closed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      last_message_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS enquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER REFERENCES conversations(id) ON DELETE SET NULL,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      requested_qty REAL NOT NULL,
      unit TEXT NOT NULL,
      target_price REAL,
      message TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','negotiating','ordered','closed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message_type TEXT NOT NULL DEFAULT 'text' CHECK(message_type IN ('text','image','product_card','offer','system')),
      body TEXT NOT NULL DEFAULT '',
      attachment_url TEXT DEFAULT '',
      meta_json TEXT DEFAULT '{}',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS price_offers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      proposed_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      price_per_unit REAL NOT NULL,
      delivery_mode TEXT NOT NULL DEFAULT 'pickup_by_buyer',
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected','countered','converted')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      responded_at TEXT
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT UNIQUE NOT NULL,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      offer_id INTEGER REFERENCES price_offers(id) ON DELETE SET NULL,
      farmer_id INTEGER NOT NULL REFERENCES users(id),
      buyer_id INTEGER NOT NULL REFERENCES users(id),
      snapshot_title TEXT NOT NULL,
      snapshot_variety TEXT NOT NULL DEFAULT '',
      snapshot_grade TEXT NOT NULL DEFAULT '',
      snapshot_image TEXT NOT NULL DEFAULT '',
      snapshot_unit TEXT NOT NULL,
      snapshot_base_unit TEXT NOT NULL,
      snapshot_price_per_unit REAL NOT NULL,
      snapshot_location TEXT NOT NULL DEFAULT '',
      quantity REAL NOT NULL,
      base_quantity REAL NOT NULL,
      accepted_quantity REAL,
      subtotal REAL NOT NULL,
      transport_fee REAL NOT NULL DEFAULT 0,
      platform_fee REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      amount_paid REAL NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending','partial','processing','paid','failed','refunded')),
      status TEXT NOT NULL DEFAULT 'pending_confirmation' CHECK(status IN ('pending_confirmation','accepted','partially_accepted','rejected','in_progress','ready_for_pickup','dispatched','completed','cancelled','disputed','expired')),
      cancellation_rule TEXT NOT NULL DEFAULT 'Free cancellation before dispatch. After dispatch, mutual agreement or admin review applies.',
      buyer_note TEXT NOT NULL DEFAULT '',
      farmer_note TEXT NOT NULL DEFAULT '',
      dispute_reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      from_status TEXT,
      to_status TEXT NOT NULL,
      changed_by INTEGER REFERENCES users(id),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      payer_id INTEGER NOT NULL REFERENCES users(id),
      payment_type TEXT NOT NULL DEFAULT 'full' CHECK(payment_type IN ('advance','remaining','full','refund')),
      amount REAL NOT NULL,
      method TEXT NOT NULL DEFAULT 'upi_demo',
      transaction_ref TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','paid','failed','refunded')),
      verified_by_server INTEGER NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      mode TEXT NOT NULL DEFAULT 'pickup_by_buyer' CHECK(mode IN ('pickup_by_buyer','farmer_delivery','transport_request')),
      who_pays TEXT NOT NULL DEFAULT 'buyer' CHECK(who_pays IN ('buyer','farmer','shared')),
      pickup_location TEXT NOT NULL DEFAULT '',
      delivery_location TEXT NOT NULL DEFAULT '',
      estimated_date TEXT,
      transport_cost REAL NOT NULL DEFAULT 0,
      transporter_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','packed','in_transit','delivered','cancelled')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      reviewer_id INTEGER NOT NULL REFERENCES users(id),
      reviewee_id INTEGER NOT NULL REFERENCES users(id),
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(order_id, reviewer_id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL DEFAULT 'info',
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      link TEXT NOT NULL DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS market_prices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER REFERENCES categories(id),
      crop_name TEXT NOT NULL,
      market_name TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'Maharashtra',
      unit TEXT NOT NULL DEFAULT 'quintal',
      min_price REAL NOT NULL,
      max_price REAL NOT NULL,
      modal_price REAL NOT NULL,
      trend_json TEXT NOT NULL DEFAULT '[]',
      source TEXT NOT NULL DEFAULT 'Demo mandi reference (verify locally)',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_blocks (
      blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (blocker_id, blocked_id)
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id INTEGER NOT NULL REFERENCES users(id),
      target_type TEXT NOT NULL CHECK(target_type IN ('user','product','message','order')),
      target_id INTEGER NOT NULL,
      reason TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewing','resolved','dismissed')),
      resolution_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      topic TEXT NOT NULL,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','resolved')),
      admin_reply TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER NOT NULL REFERENCES users(id),
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_products_status_expires ON products(status, expires_at);
    CREATE INDEX IF NOT EXISTS idx_products_location ON products(state, district, taluka);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_orders_parties ON orders(farmer_id, buyer_id, status);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
  `);

  // Safe schema migrations for existing SQLite databases
  const ensureColumn = (table, column, def) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def};`);
    }
  };
  ensureColumn('users', 'pincode', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('farms', 'pincode', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('products', 'pincode', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('products', 'title_hi', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('products', 'title_mr', "TEXT NOT NULL DEFAULT ''");
}

let txDepth = 0;
export function withTransaction(fn) {
  if (txDepth > 0) {
    return fn();
  }
  db.exec('BEGIN IMMEDIATE;');
  txDepth += 1;
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback errors
    }
    throw err;
  } finally {
    txDepth -= 1;
  }
}

export function expireOutdatedListings() {
  const nowIso = new Date().toISOString();
  const stmt = db.prepare(`
    SELECT id, farmer_id, title
    FROM products
    WHERE status = 'active' AND datetime(expires_at) <= datetime(?)
  `);
  const expiring = stmt.all(nowIso);
  if (expiring.length === 0) return 0;

  const updateProduct = db.prepare(`UPDATE products SET status = 'expired', last_updated_at = datetime('now') WHERE id = ?`);
  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, kind, title, body, link)
    VALUES (?, 'expiry', 'Listing expired automatically', ?, '/dashboard?tab=listings')
  `);

  withTransaction(() => {
    for (const item of expiring) {
      updateProduct.run(item.id);
      insertNotif.run(item.farmer_id, `"${item.title}" reached its availability date and moved to Expired. Edit & extend anytime.`);
    }
  });
  return expiring.length;
}

export function createNotification(userId, kind, title, body, link = '') {
  db.prepare(`
    INSERT INTO notifications (user_id, kind, title, body, link)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId, kind, title, body, link);
}

export function logAdminAudit(adminId, action, entityType, entityId, details = '') {
  db.prepare(`
    INSERT INTO admin_audit_logs (admin_id, action, entity_type, entity_id, details)
    VALUES (?, ?, ?, ?, ?)
  `).run(adminId, action, entityType, entityId ?? null, String(details || ''));
}

export function recalcUserRating(userId) {
  const row = db.prepare(`
    SELECT COALESCE(AVG(rating), 0) AS avg_rating, COUNT(*) AS cnt
    FROM reviews WHERE reviewee_id = ?
  `).get(userId);
  db.prepare(`UPDATE users SET rating_avg = ?, rating_count = ? WHERE id = ?`).run(
    Number((row?.avg_rating || 0).toFixed(2)),
    row?.cnt || 0,
    userId
  );
}
