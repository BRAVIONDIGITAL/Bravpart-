import 'dotenv/config';
import crypto from 'crypto';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  db,
  initDatabase,
  STORAGE_MEDIA_DIR,
  STORAGE_PRIVATE_DIR,
} from './src/server/db.ts';
import {
  decryptSecret,
  encryptSecret,
  generateSessionToken,
  hashPassword,
  hashToken,
  hmacSha256Hex,
  safeCompareHex,
  verifyPassword,
} from './src/server/crypto.ts';

initDatabase();

const SERVER_CHALLENGE_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: 'user' | 'admin';
  status: 'active' | 'suspended';
  avatar_url: string | null;
  created_at: string;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

// Lightweight sliding-window rate limiter
const rateBuckets = new Map<string, number[]>();
function createRateLimiter(windowMs: number, maxRequests: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (hits.length >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
}

const authLimiter = createRateLimiter(60_000, 30);
const checkoutLimiter = createRateLimiter(60_000, 25);
const uploadLimiter = createRateLimiter(60_000, 15);

function getSetting(key: string): string | null {
  const row = db
    .prepare('SELECT value_stored, is_secret FROM admin_settings WHERE key = ?')
    .get(key) as { value_stored: string; is_secret: number } | undefined;
  if (!row) return null;
  if (row.is_secret) {
    return decryptSecret(row.value_stored);
  }
  return row.value_stored;
}

function setSetting(key: string, value: string, isSecret = false): void {
  const stored = isSecret ? encryptSecret(value) : value;
  db.prepare(`
    INSERT INTO admin_settings (key, value_stored, is_secret, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value_stored = excluded.value_stored, is_secret = excluded.is_secret, updated_at = datetime('now')
  `).run(key, stored, isSecret ? 1 : 0);
}

function getRazorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || getSetting('razorpay_key_id') || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || getSetting('razorpay_key_secret') || '';
  const webhookSecret =
    process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || getSetting('razorpay_webhook_secret') || '';
  const gatewayStatus = getSetting('gateway_status') || 'test';
  const commissionPct = Math.min(40, Math.max(0, Number(getSetting('platform_commission_pct') || '10')));
  const autoApprove = getSetting('auto_approve_products') !== '0';
  return { keyId, keySecret, webhookSecret, gatewayStatus, commissionPct, autoApprove };
}

function createSessionForUser(userId: number): string {
  const rawToken = generateSessionToken();
  const tokenHash = hashToken(rawToken);
  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at)
    VALUES (?, ?, datetime('now', '+7 days'))
  `).run(tokenHash, userId);
  return rawToken;
}

function resolveUserFromReq(req: Request): AuthUser | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const rawToken = auth.slice(7).trim();
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(`
      SELECT u.id, u.name, u.email, u.role, u.status, u.avatar_url, u.created_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > datetime('now')
    `)
    .get(tokenHash) as AuthUser | undefined;
  return row || null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = resolveUserFromReq(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  if (user.status !== 'active') {
    return res.status(403).json({ error: 'Your account is currently suspended. Contact support.' });
  }
  req.user = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = resolveUserFromReq(req);
  if (!user) {
    return res.status(401).json({ error: 'Administrator authentication required.' });
  }
  if (user.status !== 'active') {
    return res.status(403).json({ error: 'Account suspended.' });
  }
  if (user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden: Administrator privileges required.' });
  }
  req.user = user;
  next();
}

function logAudit(
  adminId: number,
  action: string,
  targetType: string,
  targetId: string | number | null,
  details: string,
  ip?: string
) {
  db.prepare(`
    INSERT INTO audit_logs (admin_id, action, target_type, target_id, details, ip_address)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(adminId, action, targetType, targetId !== null ? String(targetId) : null, details, ip || null);
}

function notifyUser(userId: number, title: string, message: string, type = 'info') {
  db.prepare(`
    INSERT INTO notifications (user_id, title, message, type)
    VALUES (?, ?, ?, ?)
  `).run(userId, title, message, type);
}

function notifyAdmins(title: string, message: string, type = 'info') {
  const admins = db.prepare("SELECT id FROM users WHERE role = 'admin' AND status = 'active'").all() as {
    id: number;
  }[];
  for (const a of admins) {
    notifyUser(a.id, title, message, type);
  }
}

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${base || 'product'}-${crypto.randomBytes(3).toString('hex')}`;
}

function safeDownloadFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

// Configure Multer storages
const ALLOWED_DIGITAL_EXTS = new Set([
  '.pdf',
  '.zip',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.docx',
  '.doc',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.step',
  '.stp',
  '.stl',
  '.wav',
  '.mp3',
  '.fig',
]);

const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const uploadProductMiddleware = multer({
  storage: multer.diskStorage({
    destination: (_req, file, cb) => {
      if (file.fieldname === 'productFile') {
        cb(null, STORAGE_PRIVATE_DIR);
      } else {
        cb(null, STORAGE_MEDIA_DIR);
      }
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const prefix = file.fieldname === 'productFile' ? 'asset' : 'cover';
      cb(null, `${prefix}-${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB max
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'productFile') {
      if (!ALLOWED_DIGITAL_EXTS.has(ext)) {
        return cb(new Error(`Unsupported digital file type (${ext}). Allowed: PDF, ZIP, images, documents, CAD, audio.`));
      }
      return cb(null, true);
    }
    if (file.fieldname === 'coverPhotos') {
      if (!ALLOWED_IMAGE_EXTS.has(ext)) {
        return cb(new Error('Cover photos must be JPG, PNG, or WebP images.'));
      }
      return cb(null, true);
    }
    cb(new Error('Unexpected upload field.'));
  },
});

const uploadAvatarMiddleware = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, STORAGE_MEDIA_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `avatar-${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_IMAGE_EXTS.has(ext)) {
      return cb(new Error('Profile photo must be JPG, PNG, or WebP.'));
    }
    cb(null, true);
  },
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Raw body capture for Razorpay webhook signature verification
  app.use(
    '/api/webhooks/razorpay',
    express.raw({ type: 'application/json' }),
    (req: Request, res: Response) => {
      const { webhookSecret } = getRazorpayConfig();
      const signature = String(req.headers['x-razorpay-signature'] || '');
      const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body);

      if (!webhookSecret) {
        return res.status(400).json({ error: 'Webhook secret not configured on server.' });
      }
      const expected = hmacSha256Hex(rawBody, webhookSecret);
      if (!safeCompareHex(expected, signature)) {
        return res.status(401).json({ error: 'Invalid Razorpay webhook signature.' });
      }

      try {
        const event = JSON.parse(rawBody);
        const eventType = event.event;
        const paymentEntity = event.payload?.payment?.entity;
        if (!paymentEntity) {
          return res.json({ received: true });
        }

        const rzpOrderId = paymentEntity.order_id;
        const rzpPaymentId = paymentEntity.id;
        const order = db
          .prepare('SELECT * FROM orders WHERE razorpay_order_id = ?')
          .get(rzpOrderId) as any;

        if (!order) {
          return res.json({ received: true, note: 'Order not matched locally' });
        }

        if (eventType === 'payment.captured' && order.status !== 'paid') {
          finalizePaidOrder(order.id, rzpOrderId, rzpPaymentId, signature, paymentEntity.method || 'razorpay', rawBody);
        } else if (eventType === 'payment.failed' && order.status === 'pending') {
          db.prepare("UPDATE orders SET status = 'failed', updated_at = datetime('now') WHERE id = ?").run(order.id);
          db.prepare(`
            INSERT INTO payments (order_id, razorpay_order_id, razorpay_payment_id, amount_paise, status, method, raw_payload)
            VALUES (?, ?, ?, ?, 'failed', ?, ?)
          `).run(order.id, rzpOrderId, rzpPaymentId, Math.round(order.total_inr * 100), paymentEntity.method || 'razorpay', rawBody);
        } else if (eventType === 'refund.processed' && order.status === 'paid') {
          processOrderRefund(order.id, order.buyer_id, 'Razorpay webhook refund processed');
        }

        return res.json({ received: true });
      } catch (err: any) {
        return res.status(400).json({ error: err.message || 'Invalid webhook payload' });
      }
    }
  );

  app.use(express.json({ limit: '2mb' }));

  // Safe public media route with strict path traversal confinement
  app.get('/media/:filename', (req, res) => {
    const filename = path.basename(req.params.filename || '');
    if (!filename) return res.status(404).end();
    const resolved = path.resolve(STORAGE_MEDIA_DIR, filename);
    if (!resolved.startsWith(STORAGE_MEDIA_DIR + path.sep) || !fs.existsSync(resolved)) {
      return res.status(404).end();
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolved);
  });

  // =========================================================================
  // AUTHENTICATION & PROFILE ROUTES
  // =========================================================================

  app.post('/api/auth/register', authLimiter, (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (name.length < 2 || name.length > 80) {
      return res.status(400).json({ error: 'Full Name must be between 2 and 80 characters.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = hashPassword(password);
    // Security: Always assign standard 'user' role on public registration — never grant admin arbitrarily
    const result = db
      .prepare(`
        INSERT INTO users (name, email, password_hash, role, status)
        VALUES (?, ?, ?, 'user', 'active')
      `)
      .run(name, email, passwordHash);

    const userId = result.lastInsertRowid as number;
    db.prepare(`INSERT OR IGNORE INTO seller_accounts (user_id) VALUES (?)`).run(userId);
    notifyUser(
      userId,
      'Welcome to BravPart',
      'Your account is ready. Browse digital assets or publish your own products.',
      'success'
    );

    const user = db
      .prepare('SELECT id, name, email, role, status, avatar_url, created_at FROM users WHERE id = ?')
      .get(userId) as AuthUser;
    const token = createSessionForUser(userId);

    res.status(201).json({ token, user });
  });

  app.post('/api/auth/login', authLimiter, (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    const userRow = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email) as (AuthUser & { password_hash: string }) | undefined;

    if (!userRow || userRow.password_hash === 'SEED_CREATOR_NO_LOGIN') {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (!verifyPassword(password, userRow.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (userRow.status !== 'active') {
      return res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
    }

    const token = createSessionForUser(userRow.id);
    const { password_hash: _ignored, ...safeUser } = userRow;
    res.json({ token, user: safeUser });
  });

  app.post('/api/auth/logout', (req, res) => {
    const auth = req.headers.authorization;
    if (auth && auth.startsWith('Bearer ')) {
      const tokenHash = hashToken(auth.slice(7).trim());
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    }
    res.json({ success: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  app.put('/api/auth/password', requireAuth, authLimiter, (req: AuthedRequest, res) => {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New passwords do not match.' });
    }

    const row = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(req.user!.id) as { password_hash: string };

    if (!verifyPassword(currentPassword, row.password_hash)) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const nextHash = hashPassword(newPassword);
    db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(
      nextHash,
      req.user!.id
    );
    res.json({ success: true, message: 'Password updated successfully.' });
  });

  app.post(
    '/api/auth/avatar',
    requireAuth,
    uploadLimiter,
    (req: AuthedRequest, res: Response) => {
      uploadAvatarMiddleware.single('avatar')(req, res, (err) => {
        if (err) {
          return res.status(400).json({ error: err.message });
        }
        if (!req.file) {
          return res.status(400).json({ error: 'Please select an image file.' });
        }
        const avatarUrl = `/media/${req.file.filename}`;
        db.prepare("UPDATE users SET avatar_url = ?, updated_at = datetime('now') WHERE id = ?").run(
          avatarUrl,
          req.user!.id
        );
        const updated = db
          .prepare('SELECT id, name, email, role, status, avatar_url, created_at FROM users WHERE id = ?')
          .get(req.user!.id);
        res.json({ user: updated });
      });
    }
  );

  // =========================================================================
  // ONE-TIME ADMIN BOOTSTRAP & ADMIN LOGIN
  // =========================================================================

  app.get('/api/admin/bootstrap-status', (_req, res) => {
    const envAdminPassword = process.env.ADMIN_PASSWORD?.trim();
    const adminRow = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
    const bootstrapRequired = !envAdminPassword && !adminRow;
    res.json({
      bootstrapRequired,
      envConfigured: Boolean(envAdminPassword),
    });
  });

  app.post('/api/admin/bootstrap', authLimiter, (req, res) => {
    const envAdminPassword = process.env.ADMIN_PASSWORD?.trim();
    const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();

    if (envAdminPassword || existingAdmin) {
      return res.status(403).json({
        error: 'Administrator setup is already locked. Sign in with administrator credentials.',
      });
    }

    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (name.length < 2) {
      return res.status(400).json({ error: 'Administrator name is required.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Valid administrator email is required.' });
    }
    if (password.length < 8 || password !== confirmPassword) {
      return res.status(400).json({ error: 'Password must be at least 8 characters and match confirmation.' });
    }

    const passwordHash = hashPassword(password);
    const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as
      | { id: number }
      | undefined;

    let adminId: number;
    if (existingUser) {
      db.prepare(
        "UPDATE users SET name = ?, password_hash = ?, role = 'admin', status = 'active', updated_at = datetime('now') WHERE id = ?"
      ).run(name, passwordHash, existingUser.id);
      adminId = existingUser.id;
    } else {
      adminId = db
        .prepare("INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')")
        .run(name, email, passwordHash).lastInsertRowid as number;
      db.prepare('INSERT OR IGNORE INTO seller_accounts (user_id) VALUES (?)').run(adminId);
    }

    logAudit(adminId, 'ADMIN_BOOTSTRAP', 'user', adminId, 'One-time administrator account claimed', req.ip);
    const token = createSessionForUser(adminId);
    const user = db
      .prepare('SELECT id, name, email, role, status, avatar_url, created_at FROM users WHERE id = ?')
      .get(adminId);
    res.status(201).json({ token, user });
  });

  app.post('/api/admin/login', authLimiter, (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    const envAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const envAdminPassword = (process.env.ADMIN_PASSWORD || '').trim();

    if (envAdminPassword) {
      const expectedEmail = envAdminEmail || email;
      const pwMatches = safeCompareHex(
        crypto.createHash('sha256').update(password).digest('hex'),
        crypto.createHash('sha256').update(envAdminPassword).digest('hex')
      );
      if (!email || email !== expectedEmail || !pwMatches) {
        return res.status(401).json({ error: 'Invalid administrator credentials.' });
      }
      let adminUser = db
        .prepare('SELECT id, name, email, role, status, avatar_url, created_at FROM users WHERE email = ?')
        .get(email) as AuthUser | undefined;
      if (!adminUser) {
        const id = db
          .prepare("INSERT INTO users (name, email, password_hash, role, status) VALUES ('Platform Administrator', ?, ?, 'admin', 'active')")
          .run(email, hashPassword(envAdminPassword)).lastInsertRowid as number;
        db.prepare('INSERT OR IGNORE INTO seller_accounts (user_id) VALUES (?)').run(id);
        adminUser = db
          .prepare('SELECT id, name, email, role, status, avatar_url, created_at FROM users WHERE id = ?')
          .get(id) as AuthUser;
      } else if (adminUser.role !== 'admin') {
        db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(adminUser.id);
        adminUser.role = 'admin';
      }
      const token = createSessionForUser(adminUser.id);
      logAudit(adminUser.id, 'ADMIN_LOGIN', 'session', adminUser.id, 'Env-verified admin login', req.ip);
      return res.json({ token, user: adminUser });
    }

    const adminRow = db
      .prepare("SELECT * FROM users WHERE email = ? AND role = 'admin'")
      .get(email) as (AuthUser & { password_hash: string }) | undefined;

    if (!adminRow || !verifyPassword(password, adminRow.password_hash)) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }
    if (adminRow.status !== 'active') {
      return res.status(403).json({ error: 'Administrator account is suspended.' });
    }

    const token = createSessionForUser(adminRow.id);
    logAudit(adminRow.id, 'ADMIN_LOGIN', 'session', adminRow.id, 'Admin authenticated', req.ip);
    const { password_hash: _ignored, ...safeUser } = adminRow;
    res.json({ token, user: safeUser });
  });

  // =========================================================================
  // PUBLIC CATALOG, PRODUCT DETAILS & REVIEWS
  // =========================================================================

  app.get('/api/categories', (_req, res) => {
    const categories = db.prepare('SELECT id, name, slug, description FROM categories ORDER BY id ASC').all();
    res.json({ categories });
  });

  app.get('/api/products', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim();
    const sort = String(req.query.sort || 'newest');

    let sql = `
      SELECT
        p.id, p.seller_id, p.category_id, p.title, p.slug, p.description, p.price_inr,
        p.status, p.file_original_name, p.file_mime, p.file_size, p.download_count, p.created_at,
        u.name AS seller_name, u.avatar_url AS seller_avatar,
        c.name AS category_name, c.slug AS category_slug,
        COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.product_id = p.id), 0) AS avg_rating,
        (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) AS review_count,
        (SELECT COUNT(*) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.status = 'paid') AS sales_count
      FROM products p
      JOIN users u ON u.id = p.seller_id
      JOIN categories c ON c.id = p.category_id
      WHERE p.status = 'approved' AND u.status = 'active'
    `;
    const params: any[] = [];

    if (q) {
      sql += ` AND (LOWER(p.title) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(u.name) LIKE ?)`;
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (category && category !== 'all') {
      sql += ` AND c.slug = ?`;
      params.push(category);
    }

    if (sort === 'price_asc') sql += ' ORDER BY p.price_inr ASC';
    else if (sort === 'price_desc') sql += ' ORDER BY p.price_inr DESC';
    else if (sort === 'rating') sql += ' ORDER BY avg_rating DESC, review_count DESC';
    else if (sort === 'popular') sql += ' ORDER BY sales_count DESC, p.download_count DESC';
    else sql += ' ORDER BY p.id DESC';

    const rows = db.prepare(sql).all(...params) as any[];
    const imgStmt = db.prepare('SELECT id, image_url, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order ASC');
    const products = rows.map((r) => ({
      ...r,
      images: imgStmt.all(r.id),
    }));

    res.json({ products });
  });

  app.get('/api/products/:slug', (req, res) => {
    const slug = String(req.params.slug || '');
    const product = db
      .prepare(`
        SELECT
          p.id, p.seller_id, p.category_id, p.title, p.slug, p.description, p.price_inr,
          p.status, p.file_original_name, p.file_mime, p.file_size, p.download_count, p.created_at,
          u.name AS seller_name, u.avatar_url AS seller_avatar, u.created_at AS seller_joined_at,
          c.name AS category_name, c.slug AS category_slug,
          COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.product_id = p.id), 0) AS avg_rating,
          (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) AS review_count,
          (SELECT COUNT(*) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.status = 'paid') AS sales_count
        FROM products p
        JOIN users u ON u.id = p.seller_id
        JOIN categories c ON c.id = p.category_id
        WHERE p.slug = ?
      `)
      .get(slug) as any;

    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const viewer = resolveUserFromReq(req);
    if (
      product.status !== 'approved' &&
      viewer?.id !== product.seller_id &&
      viewer?.role !== 'admin'
    ) {
      return res.status(404).json({ error: 'Product is not publicly available.' });
    }

    const images = db
      .prepare('SELECT id, image_url, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order ASC')
      .all(product.id);

    const reviews = db
      .prepare(`
        SELECT r.id, r.rating, r.comment, r.created_at, u.name AS user_name, u.avatar_url AS user_avatar,
          EXISTS(
            SELECT 1 FROM order_items oi JOIN orders o ON o.id = oi.order_id
            WHERE oi.product_id = r.product_id AND o.buyer_id = r.user_id AND o.status = 'paid'
          ) AS verified_purchase
        FROM reviews r
        JOIN users u ON u.id = r.user_id
        WHERE r.product_id = ?
        ORDER BY r.created_at DESC
      `)
      .all(product.id);

    let hasPurchased = false;
    let purchasedOrderId: number | null = null;
    if (viewer) {
      const ord = db
        .prepare(`
          SELECT o.id FROM orders o
          JOIN order_items oi ON oi.order_id = o.id
          WHERE o.buyer_id = ? AND oi.product_id = ? AND o.status = 'paid'
          LIMIT 1
        `)
        .get(viewer.id, product.id) as { id: number } | undefined;
      if (ord) {
        hasPurchased = true;
        purchasedOrderId = ord.id;
      }
    }

    res.json({
      product: { ...product, images },
      reviews,
      hasPurchased,
      purchasedOrderId,
    });
  });

  app.post('/api/products/:id/reviews', requireAuth, (req: AuthedRequest, res) => {
    const productId = Number(req.params.id);
    const rating = Number(req.body?.rating);
    const comment = String(req.body?.comment || '').trim();

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
    }
    if (comment.length < 3 || comment.length > 1000) {
      return res.status(400).json({ error: 'Review comment must be between 3 and 1000 characters.' });
    }

    const product = db.prepare('SELECT id, seller_id FROM products WHERE id = ?').get(productId) as
      | { id: number; seller_id: number }
      | undefined;
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    if (product.seller_id === req.user!.id) {
      return res.status(400).json({ error: 'Sellers cannot review their own product.' });
    }

    db.prepare(`
      INSERT INTO reviews (product_id, user_id, rating, comment)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(product_id, user_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment, created_at = datetime('now')
    `).run(productId, req.user!.id, rating, comment);

    res.status(201).json({ success: true });
  });

  // =========================================================================
  // SELLER: PUBLISH, MANAGE PRODUCTS, DASHBOARD, BANK & PAYOUTS
  // =========================================================================

  app.post('/api/products', requireAuth, uploadLimiter, (req: AuthedRequest, res: Response) => {
    const uploader = uploadProductMiddleware.fields([
      { name: 'productFile', maxCount: 1 },
      { name: 'coverPhotos', maxCount: 2 },
    ]);

    uploader(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: err.message });
      }

      const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
      const productFile = files?.productFile?.[0];
      const coverPhotos = files?.coverPhotos || [];

      if (!productFile) {
        return res.status(400).json({ error: 'Digital product file is required.' });
      }
      if (coverPhotos.length < 1 || coverPhotos.length > 2) {
        return res.status(400).json({ error: 'Please upload 1 or 2 product cover photos.' });
      }

      const title = String(req.body?.title || '').trim();
      const description = String(req.body?.description || '').trim();
      const priceInr = Number(req.body?.price_inr);
      const categoryId = Number(req.body?.category_id);

      if (title.length < 3 || title.length > 140) {
        return res.status(400).json({ error: 'Product title must be between 3 and 140 characters.' });
      }
      if (description.length < 15 || description.length > 5000) {
        return res.status(400).json({ error: 'Product description must be at least 15 characters.' });
      }
      if (!Number.isFinite(priceInr) || priceInr < 1 || priceInr > 1000000) {
        return res.status(400).json({ error: 'Product price must be between ₹1 and ₹10,00,000.' });
      }

      const catExists = db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId);
      if (!catExists) {
        return res.status(400).json({ error: 'Invalid product category.' });
      }

      const { autoApprove } = getRazorpayConfig();
      const initialStatus = autoApprove ? 'approved' : 'pending';
      const slug = slugify(title);

      const insertProd = db.prepare(`
        INSERT INTO products (
          seller_id, category_id, title, slug, description, price_inr, status,
          file_path, file_original_name, file_mime, file_size
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const info = insertProd.run(
        req.user!.id,
        categoryId,
        title,
        slug,
        description,
        Math.round(priceInr * 100) / 100,
        initialStatus,
        productFile.filename,
        productFile.originalname,
        productFile.mimetype || 'application/octet-stream',
        productFile.size
      );

      const productId = info.lastInsertRowid as number;
      const insertImg = db.prepare(
        'INSERT INTO product_images (product_id, image_url, sort_order) VALUES (?, ?, ?)'
      );
      coverPhotos.forEach((photo, idx) => {
        insertImg.run(productId, `/media/${photo.filename}`, idx);
      });

      db.prepare('INSERT OR IGNORE INTO seller_accounts (user_id) VALUES (?)').run(req.user!.id);
      notifyAdmins(
        'New Product Published',
        `${req.user!.name} published "${title}" (${initialStatus}).`,
        'info'
      );

      const created = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
      const images = db
        .prepare('SELECT id, image_url, sort_order FROM product_images WHERE product_id = ?')
        .all(productId);

      res.status(201).json({ product: { ...(created as object), images } });
    });
  });

  app.get('/api/seller/products', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(`
        SELECT
          p.id, p.title, p.slug, p.description, p.price_inr, p.status, p.category_id,
          p.file_original_name, p.file_size, p.download_count, p.created_at,
          c.name AS category_name,
          (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY sort_order ASC LIMIT 1) AS cover_image,
          (SELECT COUNT(*) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.status = 'paid') AS total_orders,
          COALESCE((SELECT SUM(oi.price_inr) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.status = 'paid'), 0) AS total_sales_inr,
          COALESCE((SELECT SUM(oi.seller_net_inr) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.status = 'paid'), 0) AS total_net_inr
        FROM products p
        JOIN categories c ON c.id = p.category_id
        WHERE p.seller_id = ?
        ORDER BY p.id DESC
      `)
      .all(req.user!.id);

    res.json({ products: rows });
  });

  app.put('/api/seller/products/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: 'Product not found.' });
    if (existing.seller_id !== req.user!.id && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'You do not have permission to edit this product.' });
    }

    const title = String(req.body?.title || existing.title).trim();
    const description = String(req.body?.description || existing.description).trim();
    const priceInr = Number(req.body?.price_inr ?? existing.price_inr);
    const categoryId = Number(req.body?.category_id ?? existing.category_id);

    if (title.length < 3 || description.length < 15 || !Number.isFinite(priceInr) || priceInr < 1) {
      return res.status(400).json({ error: 'Invalid product title, description, or price.' });
    }

    db.prepare(`
      UPDATE products
      SET title = ?, description = ?, price_inr = ?, category_id = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(title, description, Math.round(priceInr * 100) / 100, categoryId, id);

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    res.json({ product: updated });
  });

  app.delete('/api/seller/products/:id', requireAuth, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: 'Product not found.' });
    if (existing.seller_id !== req.user!.id && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'You do not have permission to delete this product.' });
    }

    const paidOrders = db
      .prepare(`
        SELECT COUNT(*) as c FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE oi.product_id = ? AND o.status = 'paid'
      `)
      .get(id) as { c: number };

    if (paidOrders.c > 0) {
      // Preserve order history integrity by suspending/archiving instead of deleting purchased records
      db.prepare("UPDATE products SET status = 'suspended', updated_at = datetime('now') WHERE id = ?").run(id);
      return res.json({
        success: true,
        archived: true,
        message: 'Product had prior customer purchases so it was archived from the storefront while preserving buyer order access.',
      });
    }

    db.prepare('DELETE FROM products WHERE id = ?').run(id);
    res.json({ success: true, archived: false, message: 'Product deleted.' });
  });

  app.get('/api/seller/dashboard', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    db.prepare('INSERT OR IGNORE INTO seller_accounts (user_id) VALUES (?)').run(userId);

    const account = db
      .prepare('SELECT * FROM seller_accounts WHERE user_id = ?')
      .get(userId) as any;

    const stats = db
      .prepare(`
        SELECT
          (SELECT COUNT(*) FROM products WHERE seller_id = ? AND status = 'approved') AS published_products,
          (SELECT COUNT(*) FROM products WHERE seller_id = ?) AS total_products,
          COUNT(DISTINCT oi.order_id) AS total_orders,
          COALESCE(SUM(oi.price_inr), 0) AS total_gross_sales_inr,
          COALESCE(SUM(oi.platform_fee_inr), 0) AS total_platform_fees_inr,
          COALESCE(SUM(oi.seller_net_inr), 0) AS total_net_earnings_inr
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE oi.seller_id = ? AND o.status = 'paid'
      `)
      .get(userId, userId, userId) as any;

    const refundStats = db
      .prepare(`
        SELECT COALESCE(SUM(oi.seller_net_inr), 0) AS refunded_inr
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE oi.seller_id = ? AND o.status = 'refunded'
      `)
      .get(userId) as { refunded_inr: number };

    const recentTransactions = db
      .prepare(`
        SELECT t.*, o.order_number
        FROM transactions t
        LEFT JOIN orders o ON o.id = t.order_id
        WHERE t.user_id = ?
        ORDER BY t.id DESC
        LIMIT 15
      `)
      .all(userId);

    const chartRows = db
      .prepare(`
        SELECT date(o.created_at) AS day,
          COALESCE(SUM(oi.price_inr), 0) AS gross_inr,
          COALESCE(SUM(oi.seller_net_inr), 0) AS net_inr,
          COUNT(*) AS orders
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE oi.seller_id = ? AND o.status = 'paid'
        GROUP BY date(o.created_at)
        ORDER BY day ASC
        LIMIT 14
      `)
      .all(userId);

    res.json({
      stats: {
        publishedProducts: stats.published_products || 0,
        totalProducts: stats.total_products || 0,
        totalOrders: stats.total_orders || 0,
        totalGrossSalesInr: stats.total_gross_sales_inr || 0,
        totalPlatformFeesInr: stats.total_platform_fees_inr || 0,
        totalEarningsInr: account?.total_earned_inr ?? (stats.total_net_earnings_inr || 0),
        pendingEarningsInr: account?.pending_earnings_inr ?? 0,
        availablePayoutInr: account?.available_balance_inr ?? 0,
        totalWithdrawnInr: account?.total_withdrawn_inr ?? 0,
        refundedInr: refundStats.refunded_inr || 0,
      },
      recentTransactions,
      chartSeries: chartRows,
    });
  });

  app.get('/api/seller/bank', requireAuth, (req: AuthedRequest, res) => {
    const bank = db
      .prepare(`
        SELECT id, bank_name, account_holder_name, account_last4, ifsc_code, verified, created_at, updated_at
        FROM bank_accounts
        WHERE user_id = ?
      `)
      .get(req.user!.id) as any;

    const sellerAccount = db
      .prepare('SELECT available_balance_inr, pending_earnings_inr, total_withdrawn_inr, payout_mode, razorpay_route_account_id FROM seller_accounts WHERE user_id = ?')
      .get(req.user!.id) as any;

    const payouts = db
      .prepare('SELECT * FROM payouts WHERE seller_id = ? ORDER BY id DESC LIMIT 10')
      .all(req.user!.id);

    res.json({
      bank: bank
        ? {
            id: bank.id,
            bankName: bank.bank_name,
            accountHolderName: bank.account_holder_name,
            maskedAccountNumber: `••••••••${bank.account_last4}`,
            ifscCode: bank.ifsc_code,
            verified: Boolean(bank.verified),
            updatedAt: bank.updated_at,
          }
        : null,
      sellerAccount: sellerAccount || {
        available_balance_inr: 0,
        pending_earnings_inr: 0,
        total_withdrawn_inr: 0,
        payout_mode: 'manual_settlement',
      },
      payouts,
    });
  });

  app.post('/api/seller/bank', requireAuth, (req: AuthedRequest, res) => {
    const bankName = String(req.body?.bankName || '').trim();
    const accountHolderName = String(req.body?.accountHolderName || '').trim();
    const accountNumber = String(req.body?.accountNumber || '').replace(/\s+/g, '');
    const confirmAccountNumber = String(req.body?.confirmAccountNumber || '').replace(/\s+/g, '');
    const ifscCode = String(req.body?.ifscCode || '').trim().toUpperCase();

    if (bankName.length < 2 || accountHolderName.length < 2) {
      return res.status(400).json({ error: 'Bank Name and Account Holder Name are required.' });
    }
    if (!/^\d{9,18}$/.test(accountNumber)) {
      return res.status(400).json({ error: 'Account number must be 9 to 18 digits.' });
    }
    if (accountNumber !== confirmAccountNumber) {
      return res.status(400).json({ error: 'Account numbers do not match.' });
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode)) {
      return res.status(400).json({ error: 'Invalid IFSC code format (e.g. HDFC0001234).' });
    }

    const encrypted = encryptSecret(accountNumber);
    const last4 = accountNumber.slice(-4);

    db.prepare(`
      INSERT INTO bank_accounts (user_id, bank_name, account_holder_name, account_number_encrypted, account_last4, ifsc_code, verified)
      VALUES (?, ?, ?, ?, ?, ?, 1)
      ON CONFLICT(user_id) DO UPDATE SET
        bank_name = excluded.bank_name,
        account_holder_name = excluded.account_holder_name,
        account_number_encrypted = excluded.account_number_encrypted,
        account_last4 = excluded.account_last4,
        ifsc_code = excluded.ifsc_code,
        verified = 1,
        updated_at = datetime('now')
    `).run(req.user!.id, bankName, accountHolderName, encrypted, last4, ifscCode);

    notifyUser(
      req.user!.id,
      'Payout Bank Account Saved',
      `Your ${bankName} account ending in ${last4} has been encrypted and connected.`,
      'success'
    );

    res.json({
      success: true,
      bank: {
        bankName,
        accountHolderName,
        maskedAccountNumber: `••••••••${last4}`,
        ifscCode,
        verified: true,
      },
    });
  });

  app.post('/api/seller/payouts', requireAuth, (req: AuthedRequest, res) => {
    const amount = Number(req.body?.amountInr);
    if (!Number.isFinite(amount) || amount < 100) {
      return res.status(400).json({ error: 'Minimum payout request is ₹100.' });
    }

    const bank = db
      .prepare('SELECT id, bank_name, account_last4 FROM bank_accounts WHERE user_id = ?')
      .get(req.user!.id) as { id: number; bank_name: string; account_last4: string } | undefined;
    if (!bank) {
      return res.status(400).json({ error: 'Please save a verified bank payout account first.' });
    }

    const account = db
      .prepare('SELECT available_balance_inr FROM seller_accounts WHERE user_id = ?')
      .get(req.user!.id) as { available_balance_inr: number } | undefined;

    if (!account || account.available_balance_inr < amount) {
      return res.status(400).json({ error: 'Insufficient available payout balance.' });
    }

    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE seller_accounts
        SET available_balance_inr = available_balance_inr - ?,
            total_withdrawn_inr = total_withdrawn_inr + ?,
            updated_at = datetime('now')
        WHERE user_id = ?
      `).run(amount, amount, req.user!.id);

      const refId = `PO-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      db.prepare(`
        INSERT INTO payouts (seller_id, bank_account_id, amount_inr, status, reference_id)
        VALUES (?, ?, ?, 'pending', ?)
      `).run(req.user!.id, bank.id, amount, refId);

      db.prepare(`
        INSERT INTO transactions (user_id, type, amount_inr, description)
        VALUES (?, 'payout_debit', ?, ?)
      `).run(req.user!.id, -amount, `Payout request ${refId} to ${bank.bank_name} ••••${bank.account_last4}`);

      notifyAdmins(
        'New Seller Payout Request',
        `${req.user!.name} requested a ₹${amount.toFixed(2)} payout (${refId}).`,
        'info'
      );
      return refId;
    });

    const referenceId = tx();
    res.status(201).json({ success: true, referenceId });
  });

  // =========================================================================
  // ORDERS, RAZORPAY CHECKOUT, VERIFICATION & SECURE DOWNLOADS
  // =========================================================================

  function finalizePaidOrder(
    orderId: number,
    rzpOrderId: string,
    rzpPaymentId: string,
    signature: string,
    method: string,
    rawPayload: string
  ) {
    const tx = db.transaction(() => {
      const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
      if (!order || order.status === 'paid') return;

      const existingPayment = db
        .prepare('SELECT id FROM payments WHERE razorpay_payment_id = ?')
        .get(rzpPaymentId);
      if (existingPayment) return;

      db.prepare("UPDATE orders SET status = 'paid', updated_at = datetime('now') WHERE id = ?").run(orderId);

      db.prepare(`
        INSERT INTO payments (order_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, amount_paise, currency, status, method, raw_payload)
        VALUES (?, ?, ?, ?, ?, 'INR', 'captured', ?, ?)
      `).run(orderId, rzpOrderId, rzpPaymentId, signature, Math.round(order.total_inr * 100), method, rawPayload);

      const items = db
        .prepare(`
          SELECT oi.*, p.title
          FROM order_items oi
          JOIN products p ON p.id = oi.product_id
          WHERE oi.order_id = ?
        `)
        .all(orderId) as any[];

      for (const item of items) {
        db.prepare('INSERT OR IGNORE INTO seller_accounts (user_id) VALUES (?)').run(item.seller_id);
        db.prepare(`
          UPDATE seller_accounts
          SET total_earned_inr = total_earned_inr + ?,
              available_balance_inr = available_balance_inr + ?,
              updated_at = datetime('now')
          WHERE user_id = ?
        `).run(item.seller_net_inr, item.seller_net_inr, item.seller_id);

        db.prepare(`
          INSERT INTO transactions (user_id, order_id, type, amount_inr, description)
          VALUES (?, ?, 'sale_credit', ?, ?)
        `).run(
          item.seller_id,
          orderId,
          item.seller_net_inr,
          `Net earnings from "${item.title}" (${order.order_number})`
        );

        db.prepare(`
          INSERT INTO transactions (user_id, order_id, type, amount_inr, description)
          VALUES (?, ?, 'platform_fee', ?, ?)
        `).run(
          item.seller_id,
          orderId,
          -item.platform_fee_inr,
          `Platform fee on "${item.title}" (${order.order_number})`
        );

        notifyUser(
          item.seller_id,
          'New Sale Completed',
          `You sold "${item.title}" for ₹${item.price_inr.toFixed(2)} (Net: ₹${item.seller_net_inr.toFixed(2)}).`,
          'success'
        );
      }

      notifyUser(
        order.buyer_id,
        'Order Confirmed',
        `Payment verified for ${order.order_number}. Your digital files are ready to download in My Orders.`,
        'success'
      );
      notifyAdmins(
        'Order Paid',
        `Order ${order.order_number} (₹${order.total_inr.toFixed(2)}) completed via ${method}.`,
        'success'
      );
    });
    tx();
  }

  function processOrderRefund(orderId: number, actorId: number, reason: string) {
    const tx = db.transaction(() => {
      const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
      if (!order || order.status !== 'paid') {
        throw new Error('Only paid orders can be refunded.');
      }

      db.prepare("UPDATE orders SET status = 'refunded', updated_at = datetime('now') WHERE id = ?").run(orderId);
      db.prepare("UPDATE payments SET status = 'refunded' WHERE order_id = ?").run(orderId);

      const items = db
        .prepare('SELECT oi.*, p.title FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?')
        .all(orderId) as any[];

      for (const item of items) {
        db.prepare(`
          UPDATE seller_accounts
          SET total_earned_inr = MAX(0, total_earned_inr - ?),
              available_balance_inr = MAX(0, available_balance_inr - ?),
              updated_at = datetime('now')
          WHERE user_id = ?
        `).run(item.seller_net_inr, item.seller_net_inr, item.seller_id);

        db.prepare(`
          INSERT INTO transactions (user_id, order_id, type, amount_inr, description)
          VALUES (?, ?, 'refund_debit', ?, ?)
        `).run(
          item.seller_id,
          orderId,
          -item.seller_net_inr,
          `Refund debit for "${item.title}" (${order.order_number}): ${reason}`
        );

        notifyUser(
          item.seller_id,
          'Order Refunded',
          `Order ${order.order_number} for "${item.title}" was refunded. ₹${item.seller_net_inr.toFixed(2)} adjusted.`,
          'warning'
        );
      }

      notifyUser(
        order.buyer_id,
        'Order Refund Processed',
        `Your order ${order.order_number} (₹${order.total_inr.toFixed(2)}) has been refunded.`,
        'info'
      );
      logAudit(actorId, 'ORDER_REFUND', 'order', orderId, reason);
    });
    tx();
  }

  app.get('/api/payments/config', (_req, res) => {
    const { keyId, keySecret, gatewayStatus, commissionPct } = getRazorpayConfig();
    const liveConfigured = Boolean(keyId && keySecret && gatewayStatus !== 'disabled');
    res.json({
      keyId: keyId || null,
      gatewayStatus,
      mode: liveConfigured ? 'razorpay' : 'sandbox',
      commissionPct,
    });
  });

  app.post('/api/orders/create', requireAuth, checkoutLimiter, async (req: AuthedRequest, res) => {
    const productId = Number(req.body?.productId);
    const product = db
      .prepare("SELECT * FROM products WHERE id = ? AND status = 'approved'")
      .get(productId) as any;

    if (!product) {
      return res.status(404).json({ error: 'Product not found or unavailable.' });
    }
    if (product.seller_id === req.user!.id) {
      return res.status(400).json({ error: 'You cannot purchase your own product.' });
    }

    const alreadyBought = db
      .prepare(`
        SELECT o.id FROM orders o
        JOIN order_items oi ON oi.order_id = o.id
        WHERE o.buyer_id = ? AND oi.product_id = ? AND o.status = 'paid'
        LIMIT 1
      `)
      .get(req.user!.id, productId);
    if (alreadyBought) {
      return res.status(400).json({ error: 'You have already purchased this product. Check My Orders to download.' });
    }

    const { keyId, keySecret, gatewayStatus, commissionPct } = getRazorpayConfig();
    if (gatewayStatus === 'disabled') {
      return res.status(503).json({ error: 'Payment gateway is temporarily disabled by the administrator.' });
    }

    const totalInr = Number(product.price_inr);
    const platformFeeInr = Math.round(totalInr * (commissionPct / 100) * 100) / 100;
    const sellerNetInr = Math.round((totalInr - platformFeeInr) * 100) / 100;
    const amountPaise = Math.round(totalInr * 100);
    const orderNumber = `BP-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    let rzpOrderId = `order_sbx_${crypto.randomBytes(8).toString('hex')}`;
    let checkoutMode: 'razorpay' | 'sandbox' = 'sandbox';

    if (keyId && keySecret) {
      try {
        const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountPaise,
            currency: 'INR',
            receipt: orderNumber,
            notes: {
              product_id: String(product.id),
              buyer_id: String(req.user!.id),
            },
          }),
        });
        if (rzpRes.ok) {
          const rzpData = (await rzpRes.json()) as { id: string };
          rzpOrderId = rzpData.id;
          checkoutMode = 'razorpay';
        }
      } catch {
        // Fallback to verified sandbox order when offline/hermetic environment blocks external API
        checkoutMode = 'sandbox';
      }
    }

    const challengeToken = hmacSha256Hex(`${orderNumber}|${rzpOrderId}|${amountPaise}`, SERVER_CHALLENGE_SECRET);

    const createTx = db.transaction(() => {
      const orderId = db
        .prepare(`
          INSERT INTO orders (order_number, buyer_id, total_inr, platform_fee_inr, seller_net_inr, status, razorpay_order_id, checkout_challenge)
          VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
        `)
        .run(
          orderNumber,
          req.user!.id,
          totalInr,
          platformFeeInr,
          sellerNetInr,
          rzpOrderId,
          challengeToken
        ).lastInsertRowid as number;

      db.prepare(`
        INSERT INTO order_items (order_id, product_id, seller_id, price_inr, platform_fee_inr, seller_net_inr)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(orderId, product.id, product.seller_id, totalInr, platformFeeInr, sellerNetInr);

      return orderId;
    });

    const orderId = createTx();

    res.status(201).json({
      order: {
        id: orderId,
        orderNumber,
        amountPaise,
        totalInr,
        currency: 'INR',
        razorpayOrderId: rzpOrderId,
        checkoutMode,
        keyId: checkoutMode === 'razorpay' ? keyId : null,
        challengeToken: checkoutMode === 'sandbox' ? challengeToken : null,
        productTitle: product.title,
        buyerName: req.user!.name,
        buyerEmail: req.user!.email,
      },
    });
  });

  app.post('/api/payments/verify', requireAuth, checkoutLimiter, (req: AuthedRequest, res) => {
    const orderId = Number(req.body?.orderId);
    const rzpOrderId = String(req.body?.razorpayOrderId || '');
    const rzpPaymentId = String(req.body?.razorpayPaymentId || '');
    const rzpSignature = String(req.body?.razorpaySignature || '');
    const challengeToken = String(req.body?.challengeToken || '');
    const method = String(req.body?.method || 'upi');

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
    if (!order || order.buyer_id !== req.user!.id) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.status === 'paid') {
      return res.json({ success: true, orderNumber: order.order_number, alreadyPaid: true });
    }
    if (order.razorpay_order_id !== rzpOrderId) {
      return res.status(400).json({ error: 'Order reference mismatch.' });
    }

    const { keySecret } = getRazorpayConfig();
    const isSandboxOrder = rzpOrderId.startsWith('order_sbx_');

    if (!isSandboxOrder && keySecret) {
      const expectedSig = hmacSha256Hex(`${rzpOrderId}|${rzpPaymentId}`, keySecret);
      if (!safeCompareHex(expectedSig, rzpSignature)) {
        db.prepare("UPDATE orders SET status = 'failed', updated_at = datetime('now') WHERE id = ?").run(orderId);
        return res.status(400).json({ error: 'Razorpay payment signature verification failed.' });
      }
    } else {
      // Sandbox mode: verify server-issued HMAC challenge token + valid sandbox payment id format
      if (!rzpPaymentId.startsWith('pay_sbx_') || !order.checkout_challenge) {
        return res.status(400).json({ error: 'Invalid payment confirmation payload.' });
      }
      if (!safeCompareHex(order.checkout_challenge, challengeToken)) {
        return res.status(400).json({ error: 'Payment challenge verification failed.' });
      }
    }

    const duplicate = db
      .prepare('SELECT id FROM payments WHERE razorpay_payment_id = ?')
      .get(rzpPaymentId);
    if (duplicate) {
      return res.status(409).json({ error: 'Duplicate payment reference detected.' });
    }

    finalizePaidOrder(
      orderId,
      rzpOrderId,
      rzpPaymentId,
      rzpSignature || challengeToken,
      method,
      JSON.stringify({ verifiedAt: new Date().toISOString(), mode: isSandboxOrder ? 'sandbox' : 'razorpay', method })
    );

    res.json({ success: true, orderNumber: order.order_number });
  });

  app.post('/api/payments/fail', requireAuth, (req: AuthedRequest, res) => {
    const orderId = Number(req.body?.orderId);
    const reason = String(req.body?.reason || 'Cancelled by buyer');
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
    if (!order || order.buyer_id !== req.user!.id) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.status === 'pending') {
      db.prepare("UPDATE orders SET status = 'failed', updated_at = datetime('now') WHERE id = ?").run(orderId);
      db.prepare(`
        INSERT INTO payments (order_id, razorpay_order_id, amount_paise, status, method, raw_payload)
        VALUES (?, ?, ?, 'failed', 'cancelled', ?)
      `).run(orderId, order.razorpay_order_id, Math.round(order.total_inr * 100), JSON.stringify({ reason }));
    }
    res.json({ success: true });
  });

  app.get('/api/orders', requireAuth, (req: AuthedRequest, res) => {
    const orders = db
      .prepare(`
        SELECT
          o.id, o.order_number, o.total_inr, o.status, o.razorpay_order_id, o.created_at,
          oi.product_id, oi.price_inr,
          p.title AS product_title, p.slug AS product_slug, p.file_original_name, p.file_size, p.file_mime,
          u.name AS seller_name,
          (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY sort_order ASC LIMIT 1) AS cover_image,
          (SELECT method FROM payments WHERE order_id = o.id ORDER BY id DESC LIMIT 1) AS payment_method
        FROM orders o
        JOIN order_items oi ON oi.order_id = o.id
        JOIN products p ON p.id = oi.product_id
        JOIN users u ON u.id = oi.seller_id
        WHERE o.buyer_id = ?
        ORDER BY o.id DESC
      `)
      .all(req.user!.id);

    res.json({ orders });
  });

  app.get('/api/orders/:orderId/download/:productId', requireAuth, (req: AuthedRequest, res) => {
    const orderId = Number(req.params.orderId);
    const productId = Number(req.params.productId);

    const record = db
      .prepare(`
        SELECT o.id, o.buyer_id, o.status, p.file_path, p.file_original_name, p.file_mime
        FROM orders o
        JOIN order_items oi ON oi.order_id = o.id
        JOIN products p ON p.id = oi.product_id
        WHERE o.id = ? AND oi.product_id = ?
      `)
      .get(orderId, productId) as any;

    if (!record) {
      return res.status(404).json({ error: 'Order or digital asset not found.' });
    }
    if (record.buyer_id !== req.user!.id && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied: You have not purchased this product.' });
    }
    if (record.status !== 'paid' && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'Download unavailable: Payment has not been verified.' });
    }

    const safePath = path.resolve(STORAGE_PRIVATE_DIR, path.basename(record.file_path));
    if (!safePath.startsWith(STORAGE_PRIVATE_DIR + path.sep) || !fs.existsSync(safePath)) {
      return res.status(404).json({ error: 'Digital asset file missing on storage server.' });
    }

    db.prepare('UPDATE products SET download_count = download_count + 1 WHERE id = ?').run(productId);
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadFilename(record.file_original_name)}"`);
    res.setHeader('Content-Type', record.file_mime || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(safePath);
  });

  // =========================================================================
  // NOTIFICATIONS & CONTACT
  // =========================================================================

  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20')
      .all(req.user!.id);
    res.json({ notifications: rows });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
    res.json({ success: true });
  });

  app.post('/api/contact', authLimiter, (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim();
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 10) {
      return res.status(400).json({ error: 'Please complete all fields with a valid email and message.' });
    }
    notifyAdmins(
      `Support Inquiry: ${subject || 'General'}`,
      `From ${name} (${email}): ${message.slice(0, 300)}`,
      'info'
    );
    res.json({ success: true, message: 'Thank you. Your message has been sent to the BravPart support team.' });
  });

  // =========================================================================
  // ADMIN PANEL ROUTES (STRICT RBAC + AUDIT LOGGING)
  // =========================================================================

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const summary = db
      .prepare(`
        SELECT
          (SELECT COUNT(*) FROM users WHERE password_hash != 'SEED_CREATOR_NO_LOGIN') AS registered_users,
          (SELECT COUNT(*) FROM users) AS total_users,
          (SELECT COUNT(DISTINCT seller_id) FROM products) AS total_sellers,
          (SELECT COUNT(DISTINCT buyer_id) FROM orders WHERE status = 'paid') AS total_buyers,
          (SELECT COUNT(*) FROM products WHERE status = 'approved') AS published_products,
          (SELECT COUNT(*) FROM products WHERE status = 'pending') AS pending_products,
          (SELECT COUNT(*) FROM orders) AS total_orders,
          (SELECT COUNT(*) FROM orders WHERE status = 'paid') AS successful_payments,
          COALESCE((SELECT SUM(total_inr) FROM orders WHERE status = 'paid'), 0) AS gross_volume_inr,
          COALESCE((SELECT SUM(platform_fee_inr) FROM orders WHERE status = 'paid'), 0) AS platform_revenue_inr,
          COALESCE((SELECT SUM(seller_net_inr) FROM orders WHERE status = 'paid'), 0) AS total_seller_earnings_inr,
          COALESCE((SELECT SUM(amount_inr) FROM payouts WHERE status IN ('pending', 'processing')), 0) AS pending_payouts_inr
      `)
      .get();

    const chartSeries = db
      .prepare(`
        SELECT date(created_at) AS day,
          COALESCE(SUM(total_inr), 0) AS gross_inr,
          COALESCE(SUM(platform_fee_inr), 0) AS revenue_inr,
          COUNT(*) AS orders
        FROM orders
        WHERE status = 'paid'
        GROUP BY date(created_at)
        ORDER BY day ASC
        LIMIT 14
      `)
      .all();

    res.json({ summary, chartSeries });
  });

  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    const users = db
      .prepare(`
        SELECT
          u.id, u.name, u.email, u.role, u.status, u.avatar_url, u.created_at,
          (SELECT COUNT(*) FROM products WHERE seller_id = u.id) AS product_count,
          (SELECT COUNT(*) FROM orders WHERE buyer_id = u.id AND status = 'paid') AS purchase_count
        FROM users u
        ORDER BY u.id DESC
      `)
      .all();
    res.json({ users });
  });

  app.get('/api/admin/users/:id', requireAdmin, (req, res) => {
    const userId = Number(req.params.id);
    const user = db
      .prepare('SELECT id, name, email, role, status, avatar_url, created_at FROM users WHERE id = ?')
      .get(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const products = db
      .prepare('SELECT id, title, slug, price_inr, status, created_at FROM products WHERE seller_id = ? ORDER BY id DESC')
      .all(userId);
    const orders = db
      .prepare(`
        SELECT o.id, o.order_number, o.total_inr, o.status, o.created_at, p.title AS product_title
        FROM orders o
        JOIN order_items oi ON oi.order_id = o.id
        JOIN products p ON p.id = oi.product_id
        WHERE o.buyer_id = ?
        ORDER BY o.id DESC
      `)
      .all(userId);

    res.json({ user, products, orders });
  });

  app.patch('/api/admin/users/:id/status', requireAdmin, (req: AuthedRequest, res) => {
    const userId = Number(req.params.id);
    const status = String(req.body?.status || '');
    if (status !== 'active' && status !== 'suspended') {
      return res.status(400).json({ error: 'Invalid status.' });
    }
    if (userId === req.user!.id && status === 'suspended') {
      return res.status(400).json({ error: 'You cannot suspend your own active admin account.' });
    }
    db.prepare("UPDATE users SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, userId);
    if (status === 'suspended') {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    }
    logAudit(req.user!.id, `USER_${status.toUpperCase()}`, 'user', userId, `Account set to ${status}`, req.ip);
    res.json({ success: true });
  });

  app.patch('/api/admin/users/:id/role', requireAdmin, (req: AuthedRequest, res) => {
    const userId = Number(req.params.id);
    const role = String(req.body?.role || '');
    if (role !== 'user' && role !== 'admin') {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    if (userId === req.user!.id && role !== 'admin') {
      return res.status(400).json({ error: 'You cannot remove your own admin privileges.' });
    }
    db.prepare("UPDATE users SET role = ?, updated_at = datetime('now') WHERE id = ?").run(role, userId);
    logAudit(req.user!.id, 'USER_ROLE_CHANGE', 'user', userId, `Role changed to ${role}`, req.ip);
    res.json({ success: true });
  });

  app.get('/api/admin/products', requireAdmin, (_req, res) => {
    const products = db
      .prepare(`
        SELECT p.id, p.title, p.slug, p.price_inr, p.status, p.created_at, p.download_count,
          u.name AS seller_name, u.email AS seller_email, c.name AS category_name,
          (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY sort_order ASC LIMIT 1) AS cover_image
        FROM products p
        JOIN users u ON u.id = p.seller_id
        JOIN categories c ON c.id = p.category_id
        ORDER BY p.id DESC
      `)
      .all();
    res.json({ products });
  });

  app.patch('/api/admin/products/:id/status', requireAdmin, (req: AuthedRequest, res) => {
    const productId = Number(req.params.id);
    const status = String(req.body?.status || '');
    if (!['pending', 'approved', 'rejected', 'suspended'].includes(status)) {
      return res.status(400).json({ error: 'Invalid moderation status.' });
    }
    const product = db.prepare('SELECT id, seller_id, title FROM products WHERE id = ?').get(productId) as any;
    if (!product) return res.status(404).json({ error: 'Product not found.' });

    db.prepare("UPDATE products SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, productId);
    notifyUser(
      product.seller_id,
      'Product Moderation Update',
      `Your product "${product.title}" status is now: ${status}.`,
      status === 'approved' ? 'success' : 'warning'
    );
    logAudit(req.user!.id, 'PRODUCT_MODERATION', 'product', productId, `Product "${product.title}" set to ${status}`, req.ip);
    res.json({ success: true });
  });

  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    const orders = db
      .prepare(`
        SELECT o.id, o.order_number, o.total_inr, o.platform_fee_inr, o.seller_net_inr, o.status, o.razorpay_order_id, o.created_at,
          b.name AS buyer_name, b.email AS buyer_email,
          p.title AS product_title, s.name AS seller_name
        FROM orders o
        JOIN users b ON b.id = o.buyer_id
        JOIN order_items oi ON oi.order_id = o.id
        JOIN products p ON p.id = oi.product_id
        JOIN users s ON s.id = oi.seller_id
        ORDER BY o.id DESC
      `)
      .all();
    res.json({ orders });
  });

  app.post('/api/admin/orders/:id/refund', requireAdmin, (req: AuthedRequest, res) => {
    const orderId = Number(req.params.id);
    const reason = String(req.body?.reason || 'Refund approved by administrator').trim();
    try {
      processOrderRefund(orderId, req.user!.id, reason);
      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/admin/banks', requireAdmin, (_req, res) => {
    const banks = db
      .prepare(`
        SELECT b.id, b.bank_name, b.account_holder_name, b.account_last4, b.ifsc_code, b.verified, b.updated_at,
          u.id AS seller_id, u.name AS seller_name, u.email AS seller_email,
          sa.available_balance_inr
        FROM bank_accounts b
        JOIN users u ON u.id = b.user_id
        LEFT JOIN seller_accounts sa ON sa.user_id = b.user_id
        ORDER BY b.updated_at DESC
      `)
      .all();

    const payouts = db
      .prepare(`
        SELECT po.*, u.name AS seller_name, b.bank_name, b.account_last4
        FROM payouts po
        JOIN users u ON u.id = po.seller_id
        JOIN bank_accounts b ON b.id = po.bank_account_id
        ORDER BY po.id DESC
      `)
      .all();

    res.json({
      banks: banks.map((b: any) => ({
        ...b,
        masked_account_number: `••••••••${b.account_last4}`,
      })),
      payouts,
    });
  });

  app.patch('/api/admin/payouts/:id', requireAdmin, (req: AuthedRequest, res) => {
    const payoutId = Number(req.params.id);
    const status = String(req.body?.status || '');
    if (!['processing', 'completed', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid payout status.' });
    }
    const payout = db.prepare('SELECT * FROM payouts WHERE id = ?').get(payoutId) as any;
    if (!payout) return res.status(404).json({ error: 'Payout not found.' });

    db.transaction(() => {
      db.prepare('UPDATE payouts SET status = ? WHERE id = ?').run(status, payoutId);
      if (status === 'rejected' && payout.status !== 'rejected') {
        db.prepare(`
          UPDATE seller_accounts
          SET available_balance_inr = available_balance_inr + ?,
              total_withdrawn_inr = MAX(0, total_withdrawn_inr - ?)
          WHERE user_id = ?
        `).run(payout.amount_inr, payout.amount_inr, payout.seller_id);
      }
      notifyUser(
        payout.seller_id,
        'Payout Status Updated',
        `Your payout (${payout.reference_id}) of ₹${payout.amount_inr.toFixed(2)} is now ${status}.`,
        status === 'completed' ? 'success' : 'info'
      );
      logAudit(req.user!.id, 'PAYOUT_STATUS', 'payout', payoutId, `Payout ${payout.reference_id} -> ${status}`, req.ip);
    })();

    res.json({ success: true });
  });

  app.get('/api/admin/settings', requireAdmin, (_req, res) => {
    const { keyId, keySecret, webhookSecret, gatewayStatus, commissionPct, autoApprove } =
      getRazorpayConfig();
    res.json({
      razorpayKeyId: keyId,
      hasKeySecret: Boolean(keySecret),
      hasWebhookSecret: Boolean(webhookSecret),
      gatewayStatus,
      commissionPct,
      autoApproveProducts: autoApprove,
    });
  });

  app.put('/api/admin/settings', requireAdmin, (req: AuthedRequest, res) => {
    const razorpayKeyId = String(req.body?.razorpayKeyId ?? '').trim();
    const razorpayKeySecret = String(req.body?.razorpayKeySecret ?? '').trim();
    const razorpayWebhookSecret = String(req.body?.razorpayWebhookSecret ?? '').trim();
    const gatewayStatus = String(req.body?.gatewayStatus || 'test');
    const commissionPct = Number(req.body?.commissionPct ?? 10);
    const autoApproveProducts = Boolean(req.body?.autoApproveProducts ?? true);

    if (!['test', 'live', 'disabled'].includes(gatewayStatus)) {
      return res.status(400).json({ error: 'Invalid gateway status.' });
    }
    if (!Number.isFinite(commissionPct) || commissionPct < 0 || commissionPct > 40) {
      return res.status(400).json({ error: 'Platform commission must be between 0% and 40%.' });
    }

    setSetting('razorpay_key_id', razorpayKeyId, false);
    if (razorpayKeySecret) {
      setSetting('razorpay_key_secret', razorpayKeySecret, true);
    }
    if (razorpayWebhookSecret) {
      setSetting('razorpay_webhook_secret', razorpayWebhookSecret, true);
    }
    setSetting('gateway_status', gatewayStatus, false);
    setSetting('platform_commission_pct', String(commissionPct), false);
    setSetting('auto_approve_products', autoApproveProducts ? '1' : '0', false);

    logAudit(
      req.user!.id,
      'PAYMENT_SETTINGS_UPDATED',
      'admin_settings',
      'razorpay',
      `Gateway=${gatewayStatus}, Commission=${commissionPct}%, AutoApprove=${autoApproveProducts}`,
      req.ip
    );

    res.json({ success: true });
  });

  app.get('/api/admin/audit-logs', requireAdmin, (_req, res) => {
    const logs = db
      .prepare(`
        SELECT a.*, u.name AS admin_name, u.email AS admin_email
        FROM audit_logs a
        JOIN users u ON u.id = a.admin_id
        ORDER BY a.id DESC
        LIMIT 100
      `)
      .all();
    res.json({ logs });
  });

  app.get('/api/admin/backup', requireAdmin, (req: AuthedRequest, res) => {
    logAudit(req.user!.id, 'DATABASE_BACKUP_EXPORT', 'database', 'bravpart.db', 'Exported JSON database snapshot', req.ip);
    const snapshot = {
      exportedAt: new Date().toISOString(),
      categories: db.prepare('SELECT * FROM categories').all(),
      users: db.prepare('SELECT id, name, email, role, status, created_at FROM users').all(),
      products: db.prepare('SELECT * FROM products').all(),
      orders: db.prepare('SELECT id, order_number, buyer_id, total_inr, platform_fee_inr, seller_net_inr, status, razorpay_order_id, created_at FROM orders').all(),
      order_items: db.prepare('SELECT * FROM order_items').all(),
      payments: db.prepare('SELECT id, order_id, razorpay_order_id, razorpay_payment_id, amount_paise, currency, status, method, created_at FROM payments').all(),
      reviews: db.prepare('SELECT * FROM reviews').all(),
      payouts: db.prepare('SELECT * FROM payouts').all(),
      transactions: db.prepare('SELECT * FROM transactions').all(),
      audit_logs: db.prepare('SELECT * FROM audit_logs').all(),
    };
    res.setHeader('Content-Disposition', `attachment; filename="bravpart-backup-${Date.now()}.json"`);
    res.json(snapshot);
  });

  // =========================================================================
  // VITE MIDDLEWARE & SPA FALLBACK
  // =========================================================================

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BravPart marketplace running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
