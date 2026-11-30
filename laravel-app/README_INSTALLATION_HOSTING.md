# BravPart — Laravel 11 / PHP 8.3+ Installation, MySQL Setup & Hosting Guide

## 1. Local & Production Installation
1. **Requirements**: PHP 8.3+, Composer 2.x, MySQL 8.0+, Node.js 20+, OpenSSL/Sodium PHP extensions.
2. **Initialize Laravel Project**:
   ```bash
   composer create-project laravel/laravel bravpart
   cd bravpart
   composer require razorpay/razorpay
   ```
3. **Copy BravPart Modules**:
   - Copy `.env.example` to `.env` and set `APP_URL`, `DB_*`, and `RAZORPAY_*`.
   - Generate encryption key: `php artisan key:generate`
   - Copy `database/migrations/2026_01_01_000001_create_bravpart_tables.php` into `database/migrations/`.
   - Copy `app/Models/BravPartModels.php`, `app/Http/Controllers/MarketplaceControllers.php`, and `routes/web.php`.
4. **Configure Private Digital File Disk** (`config/filesystems.php`):
   ```php
   'private' => [
       'driver' => 'local',
       'root' => storage_path('app/private_products'),
       'visibility' => 'private',
   ],
   ```
   Never place digital product files inside `public/`.

## 2. MySQL Database Setup
```sql
CREATE DATABASE bravpart CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'bravpart_user'@'localhost' IDENTIFIED BY 'STRONG_PASSWORD_HERE';
GRANT ALL PRIVILEGES ON bravpart.* TO 'bravpart_user'@'localhost';
FLUSH PRIVILEGES;
```
Run migrations:
```bash
php artisan migrate
```

## 3. Razorpay & Webhook Setup
1. Create API Keys in Razorpay Dashboard (Test or Live mode) and configure in Admin -> Payment API Settings (or `.env`).
2. Add Webhook endpoint `https://your-domain.com/webhooks/razorpay` subscribed to `payment.captured`, `payment.failed`, and `refund.processed`.
3. Exclude `/webhooks/razorpay` from CSRF verification in `bootstrap/app.php`; signature verification is enforced via `X-Razorpay-Signature`.
4. For automated seller split payouts, apply for **Razorpay Route** on your merchant account and connect Linked Account IDs (`seller_accounts.razorpay_route_account_id`).

## 4. Production Hosting (Ubuntu + Nginx + PHP-FPM)
1. Point Nginx `root` strictly to `/var/www/bravpart/public` so `storage/` and `.env` are inaccessible over HTTP.
2. Enable HTTPS with Certbot (`certbot --nginx -d your-domain.com`).
3. Cache production configs:
   ```bash
   php artisan config:cache
   php artisan route:cache
   php artisan view:cache
   ```
4. Set a daily encrypted MySQL backup cron job:
   ```bash
   0 2 * * * mysqldump -u bravpart_user -p'PASSWORD' bravpart | gzip > /var/backups/bravpart-$(date +\%F).sql.gz
   ```
