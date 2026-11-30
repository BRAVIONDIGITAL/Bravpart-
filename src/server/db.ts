import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const STORAGE_PRIVATE_DIR = path.resolve(process.cwd(), 'storage/private_products');
export const STORAGE_MEDIA_DIR = path.resolve(process.cwd(), 'storage/public_media');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(STORAGE_PRIVATE_DIR, { recursive: true });
fs.mkdirSync(STORAGE_MEDIA_DIR, { recursive: true });

export const db = new Database(path.join(DATA_DIR, 'bravpart.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user', 'admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'suspended')),
      avatar_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      seller_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      price_inr REAL NOT NULL CHECK(price_inr >= 1),
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected', 'suspended')),
      file_path TEXT NOT NULL,
      file_original_name TEXT NOT NULL,
      file_mime TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      download_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);
    CREATE INDEX IF NOT EXISTS idx_products_seller ON products(seller_id);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);

    CREATE TABLE IF NOT EXISTS product_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      image_url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      buyer_id INTEGER NOT NULL,
      total_inr REAL NOT NULL,
      platform_fee_inr REAL NOT NULL,
      seller_net_inr REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'paid', 'failed', 'refunded')),
      razorpay_order_id TEXT UNIQUE,
      checkout_challenge TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders(buyer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      seller_id INTEGER NOT NULL,
      price_inr REAL NOT NULL,
      platform_fee_inr REAL NOT NULL,
      seller_net_inr REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      razorpay_order_id TEXT NOT NULL,
      razorpay_payment_id TEXT UNIQUE,
      razorpay_signature TEXT,
      amount_paise INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      status TEXT NOT NULL DEFAULT 'created' CHECK(status IN ('created', 'captured', 'failed', 'refunded')),
      method TEXT,
      raw_payload TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(product_id, user_id),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS seller_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      total_earned_inr REAL NOT NULL DEFAULT 0,
      pending_earnings_inr REAL NOT NULL DEFAULT 0,
      available_balance_inr REAL NOT NULL DEFAULT 0,
      total_withdrawn_inr REAL NOT NULL DEFAULT 0,
      razorpay_route_account_id TEXT,
      payout_mode TEXT NOT NULL DEFAULT 'manual_settlement',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS bank_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      bank_name TEXT NOT NULL,
      account_holder_name TEXT NOT NULL,
      account_number_encrypted TEXT NOT NULL,
      account_last4 TEXT NOT NULL,
      ifsc_code TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      seller_id INTEGER NOT NULL,
      bank_account_id INTEGER NOT NULL,
      amount_inr REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'processing', 'completed', 'rejected')),
      reference_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      order_id INTEGER,
      type TEXT NOT NULL CHECK(type IN ('sale_credit', 'platform_fee', 'refund_debit', 'payout_debit')),
      amount_inr REAL NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS admin_settings (
      key TEXT PRIMARY KEY,
      value_stored TEXT NOT NULL,
      is_secret INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      details TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  seedInitialCatalog();
}

function createMinimalValidPdf(title: string, subtitle: string, bodyLines: string[]): Buffer {
  const safeText = (s: string) => s.replace(/[()\\]/g, '');
  const streamLines = [
    'BT',
    '/F1 18 Tf',
    '54 740 Td',
    `(${safeText(title)}) Tj`,
    '/F1 11 Tf',
    '0 -26 Td',
    `(${safeText(subtitle)}) Tj`,
    '0 -28 Td',
    ...bodyLines.flatMap((line) => [`(${safeText(line)}) Tj`, '0 -18 Td']),
    'ET',
  ].join('\n');

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(streamLines, 'utf8')} >> stream\n${streamLines}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, 'utf8');
}

function seedInitialCatalog(): void {
  const catCount = (db.prepare('SELECT COUNT(*) as c FROM categories').get() as { c: number }).c;
  if (catCount === 0) {
    const insertCat = db.prepare('INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)');
    const categories = [
      ['UI & Design Systems', 'ui-design-systems', 'Production Figma libraries, tokens, and editorial grid kits'],
      ['Code & Starter Kits', 'code-starter-kits', 'Full-stack boilerplates, Laravel modules, and API toolkits'],
      ['3D & CAD Engineering', 'cad-engineering', 'Precision STEP assemblies, mechanical parts, and technical blueprints'],
      ['E-Books & Playbooks', 'ebooks-playbooks', 'In-depth engineering manuals, design specs, and architecture guides'],
      ['Audio & Sound Packs', 'audio-sound-packs', 'Royalty-free UI audio packs, modular synth stems, and foley libraries'],
    ];
    for (const c of categories) {
      insertCat.run(...c);
    }
  }

  // Ensure default platform settings exist
  const settingCheck = db.prepare('SELECT COUNT(*) as c FROM admin_settings').get() as { c: number };
  if (settingCheck.c === 0) {
    const insertSetting = db.prepare('INSERT OR IGNORE INTO admin_settings (key, value_stored, is_secret) VALUES (?, ?, ?)');
    insertSetting.run('gateway_status', 'test', 0);
    insertSetting.run('platform_commission_pct', '10', 0);
  }

  const productCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c;
  if (productCount > 0) return;

  // Seed showcase creators (with disabled login hash so no hardcoded password exists in source)
  const insertCreator = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, status, created_at)
    VALUES (?, ?, 'SEED_CREATOR_NO_LOGIN', 'user', 'active', datetime('now', ?))
  `);

  const c1 = insertCreator.run('Aarav Mehta', 'aarav.studio@bravpart.local', '-45 days').lastInsertRowid as number;
  const c2 = insertCreator.run('Neha Kulkarni', 'neha.craft@bravpart.local', '-30 days').lastInsertRowid as number;
  const c3 = insertCreator.run('Rohan Verma', 'rohan.cad@bravpart.local', '-21 days').lastInsertRowid as number;

  const insertSellerAcc = db.prepare(`
    INSERT OR IGNORE INTO seller_accounts (user_id, total_earned_inr, pending_earnings_inr, available_balance_inr, payout_mode)
    VALUES (?, ?, ?, ?, 'razorpay_route_eligible')
  `);
  insertSellerAcc.run(c1, 24300, 0, 24300);
  insertSellerAcc.run(c2, 16110, 0, 16110);
  insertSellerAcc.run(c3, 19800, 0, 19800);

  const cats = db.prepare('SELECT id, slug FROM categories').all() as { id: number; slug: string }[];
  const catMap = Object.fromEntries(cats.map((c) => [c.slug, c.id]));

  const showcaseProducts = [
    {
      sellerId: c1,
      categoryId: catMap['ui-design-systems'],
      title: 'Monolith UI Design System & Token Kit',
      slug: 'monolith-ui-design-system-token-kit',
      description:
        'A precision 420-component multi-brand UI system built with semantic CSS tokens, light/dark surface pairs, accessible form controls, and responsive dashboard templates. Includes Figma variable sheets, JSON token exports, and production React/Bootstrap reference guides.',
      priceInr: 1499,
      image: '/src/assets/images/product_ui_design_system_1796030078459.jpg',
      fileName: 'monolith-ui-system-v2.pdf',
      pdfTitle: 'Monolith UI Design System - Master Specification',
      pdfSub: 'BravPart Verified Digital Asset | License: Commercial Single Team',
      pdfLines: [
        '1. Semantic Token Architecture: 60-30-10 Neutral & Cobalt Scale',
        '2. Typography Hierarchy: Plus Jakarta Sans + JetBrains Mono Tabular',
        '3. Component Matrix: 420 Accessible Inputs, Tables, Modals & Cards',
        '4. Light & Dark Optical Compensation Guidelines',
        'Thank you for purchasing on BravPart.',
      ],
    },
    {
      sellerId: c3,
      categoryId: catMap['cad-engineering'],
      title: 'Precision Planetary Gear & Bracket CAD Pack',
      slug: 'precision-planetary-gear-bracket-cad-pack',
      description:
        'Production-verified parametric mechanical assemblies featuring helical gear reductions, CNC-ready aluminum mounting brackets, tolerance callouts in millimeters, and exploded technical drafting sheets ready for Fusion 360, SolidWorks, and FreeCAD.',
      priceInr: 2199,
      image: '/src/assets/images/product_cad_engineering_pack_1796030078598.jpg',
      fileName: 'planetary-gear-cad-drawings.pdf',
      pdfTitle: 'Planetary Gear & Bracket Assembly - Rev A',
      pdfSub: 'BravPart Engineering Asset | ISO 2768-mK Tolerance Standard',
      pdfLines: [
        'Assembly Ratio: 4.25:1 Helical Reduction Stage',
        'Material Spec: 6061-T6 Anodized Aluminum & Hardened 4140 Steel',
        'Bore & Keyway Dimensions: 12mm H7 Bore, 4mm DIN 6885 Key',
        'Includes BOM, Fastener Torque Table, and 2D Orthographic Drawings.',
      ],
    },
    {
      sellerId: c1,
      categoryId: catMap['code-starter-kits'],
      title: 'BravStack Full-Stack SaaS & Billing Boilerplate',
      slug: 'bravstack-fullstack-saas-billing-boilerplate',
      description:
        'Ship commercial web applications faster with clean role-based authentication, Razorpay INR checkout webhooks, invoice PDF generators, rate-limited API controllers, and audit log scaffolding. Clean modular code with comprehensive setup documentation.',
      priceInr: 2499,
      image: '/src/assets/images/product_code_starter_kit_1796030079228.jpg',
      fileName: 'bravstack-architecture-manual.pdf',
      pdfTitle: 'BravStack Full-Stack SaaS Boilerplate Guide',
      pdfSub: 'BravPart Developer Edition | Production Security Checklist Included',
      pdfLines: [
        'Module 1: Password Hashing, CSRF & Bearer Session Architecture',
        'Module 2: Razorpay Orders, HMAC Verification & Webhook Idempotency',
        'Module 3: Encrypted Payout Vault & Ledger Reconciliation',
        'Module 4: Zero-Downtime Deployment & Database Backup Scripts.',
      ],
    },
    {
      sellerId: c2,
      categoryId: catMap['ebooks-playbooks'],
      title: 'Grid: Technical Design Principles (240-Page Manual)',
      slug: 'grid-technical-design-principles-manual',
      description:
        'An authoritative digital monograph covering Swiss typographic grids, spatial math, optical alignment, data-dense dashboard choreography, and editorial layouts for product designers and frontend engineers. Delivered as a crisp high-DPI DRM-free PDF.',
      priceInr: 799,
      image: '/src/assets/images/product_editorial_ebook_1796030080441.jpg',
      fileName: 'grid-technical-design-principles.pdf',
      pdfTitle: 'GRID: Technical Design Principles (Full Edition)',
      pdfSub: 'Author: Neha Kulkarni | Published via BravPart Digital Press',
      pdfLines: [
        'Chapter 1: Baseline Grids & Vertical Rhythm',
        'Chapter 2: Nested Radius Math & Elevation Discipline',
        'Chapter 3: Tabular Numerals in Financial Interfaces',
        'Chapter 4: Accessible Contrast in Dual-Theme Systems.',
      ],
    },
    {
      sellerId: c2,
      categoryId: catMap['audio-sound-packs'],
      title: 'Obsidian Analog UI & Product Foley Sound Pack',
      slug: 'obsidian-analog-ui-product-foley-sound-pack',
      description:
        '180 meticulously mastered 24-bit/96kHz tactile clicks, mechanical switches, harmonic confirmations, and warm analog synth transitions designed specifically for mobile apps, hardware interfaces, and SaaS interactions.',
      priceInr: 1199,
      image: '/src/assets/images/product_audio_sound_pack_1796030081803.jpg',
      fileName: 'obsidian-audio-manifest-and-license.pdf',
      pdfTitle: 'Obsidian Analog Sound Pack - Asset Catalog & License',
      pdfSub: '24-Bit / 96kHz Royalty-Free Commercial Audio Library',
      pdfLines: [
        'Pack Contents: 60 Tactile Switches, 45 Confirmations, 40 Alerts, 35 Transitions',
        'Loudness Normalized: -16 LUFS Integrated for Web & Mobile Playback',
        'Royalty-Free Worldwide Commercial & Client Project License.',
      ],
    },
  ];

  const insertProduct = db.prepare(`
    INSERT INTO products (seller_id, category_id, title, slug, description, price_inr, status, file_path, file_original_name, file_mime, file_size, download_count)
    VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, ?, 'application/pdf', ?, ?)
  `);
  const insertImg = db.prepare(`INSERT INTO product_images (product_id, image_url, sort_order) VALUES (?, ?, 0)`);
  const insertReview = db.prepare(`INSERT INTO reviews (product_id, user_id, rating, comment) VALUES (?, ?, ?, ?)`);

  showcaseProducts.forEach((p, idx) => {
    const fileDiskName = `seed-${p.fileName}`;
    const absPath = path.join(STORAGE_PRIVATE_DIR, fileDiskName);
    const pdfBuf = createMinimalValidPdf(p.pdfTitle, p.pdfSub, p.pdfLines);
    fs.writeFileSync(absPath, pdfBuf);

    const prodId = insertProduct.run(
      p.sellerId,
      p.categoryId,
      p.title,
      p.slug,
      p.description,
      p.priceInr,
      fileDiskName,
      p.fileName,
      pdfBuf.length,
      14 + idx * 7
    ).lastInsertRowid as number;

    insertImg.run(prodId, p.image);

    // Add authentic initial creator peer reviews from other creators
    const reviewerId = p.sellerId === c1 ? c2 : c1;
    insertReview.run(
      prodId,
      reviewerId,
      5,
      'Cleanly structured files, accurate documentation, and ready for immediate commercial integration.'
    );
  });
}
