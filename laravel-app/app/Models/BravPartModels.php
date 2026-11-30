<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    use Notifiable;

    protected $fillable = ['name', 'email', 'password', 'role', 'status', 'avatar_path'];
    protected $hidden = ['password', 'remember_token'];

    public function products(): HasMany { return $this->hasMany(Product::class, 'seller_id'); }
    public function orders(): HasMany { return $this->hasMany(Order::class, 'buyer_id'); }
    public function sellerAccount(): HasOne { return $this->hasOne(SellerAccount::class); }
    public function bankAccount(): HasOne { return $this->hasOne(BankAccount::class); }
    public function payouts(): HasMany { return $this->hasMany(Payout::class, 'seller_id'); }
    public function transactions(): HasMany { return $this->hasMany(Transaction::class); }
    public function auditLogs(): HasMany { return $this->hasMany(AuditLog::class, 'admin_id'); }
}

class Category extends Model
{
    protected $fillable = ['name', 'slug', 'description'];
    public function products(): HasMany { return $this->hasMany(Product::class); }
}

class Product extends Model
{
    protected $fillable = [
        'seller_id', 'category_id', 'title', 'slug', 'description', 'price_inr',
        'status', 'private_file_path', 'file_original_name', 'file_mime', 'file_size', 'download_count'
    ];

    public function seller(): BelongsTo { return $this->belongsTo(User::class, 'seller_id'); }
    public function category(): BelongsTo { return $this->belongsTo(Category::class); }
    public function images(): HasMany { return $this->hasMany(ProductImage::class)->orderBy('sort_order'); }
    public function reviews(): HasMany { return $this->hasMany(Review::class); }
    public function orderItems(): HasMany { return $this->hasMany(OrderItem::class); }
}

class ProductImage extends Model
{
    protected $fillable = ['product_id', 'image_path', 'sort_order'];
    public function product(): BelongsTo { return $this->belongsTo(Product::class); }
}

class Order extends Model
{
    protected $fillable = [
        'order_number', 'buyer_id', 'total_inr', 'platform_fee_inr',
        'seller_net_inr', 'status', 'razorpay_order_id'
    ];

    public function buyer(): BelongsTo { return $this->belongsTo(User::class, 'buyer_id'); }
    public function items(): HasMany { return $this->hasMany(OrderItem::class); }
    public function payment(): HasOne { return $this->hasOne(Payment::class); }
}

class OrderItem extends Model
{
    protected $fillable = ['order_id', 'product_id', 'seller_id', 'price_inr', 'platform_fee_inr', 'seller_net_inr'];
    public function order(): BelongsTo { return $this->belongsTo(Order::class); }
    public function product(): BelongsTo { return $this->belongsTo(Product::class); }
    public function seller(): BelongsTo { return $this->belongsTo(User::class, 'seller_id'); }
}

class Payment extends Model
{
    protected $fillable = [
        'order_id', 'razorpay_order_id', 'razorpay_payment_id', 'razorpay_signature',
        'amount_paise', 'currency', 'status', 'method', 'raw_payload'
    ];
    protected $casts = ['raw_payload' => 'array'];
    public function order(): BelongsTo { return $this->belongsTo(Order::class); }
}

class Review extends Model
{
    protected $fillable = ['product_id', 'user_id', 'rating', 'comment'];
    public function product(): BelongsTo { return $this->belongsTo(Product::class); }
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
}

class SellerAccount extends Model
{
    protected $fillable = [
        'user_id', 'total_earned_inr', 'pending_earnings_inr', 'available_balance_inr',
        'total_withdrawn_inr', 'razorpay_route_account_id', 'payout_mode'
    ];
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
}

class BankAccount extends Model
{
    protected $fillable = [
        'user_id', 'bank_name', 'account_holder_name', 'account_number_encrypted',
        'account_last4', 'ifsc_code', 'verified'
    ];
    protected $hidden = ['account_number_encrypted'];
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
}

class Payout extends Model
{
    protected $fillable = ['seller_id', 'bank_account_id', 'amount_inr', 'status', 'reference_id'];
    public function seller(): BelongsTo { return $this->belongsTo(User::class, 'seller_id'); }
    public function bankAccount(): BelongsTo { return $this->belongsTo(BankAccount::class); }
}

class Transaction extends Model
{
    protected $fillable = ['user_id', 'order_id', 'type', 'amount_inr', 'description'];
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
    public function order(): BelongsTo { return $this->belongsTo(Order::class); }
}

class AdminSetting extends Model
{
    protected $primaryKey = 'key';
    public $incrementing = false;
    protected $keyType = 'string';
    protected $fillable = ['key', 'value_encrypted', 'is_secret'];
}

class AuditLog extends Model
{
    protected $fillable = ['admin_id', 'action', 'target_type', 'target_id', 'details', 'ip_address'];
    public function admin(): BelongsTo { return $this->belongsTo(User::class, 'admin_id'); }
}
