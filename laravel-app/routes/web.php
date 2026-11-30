<?php

use App\Http\Controllers\OrderPaymentController;
use App\Http\Controllers\SellerBankController;
use Illuminate\Support\Facades\Route;

// Public Storefront & Product Details
Route::view('/', 'marketplace.home')->name('home');
Route::view('/product/{slug}', 'marketplace.show')->name('products.show');
Route::view('/terms', 'pages.terms')->name('terms');
Route::view('/privacy', 'pages.privacy')->name('privacy');
Route::view('/contact', 'pages.contact')->name('contact');
Route::view('/faq', 'pages.faq')->name('faq');

// Authenticated User & Seller Routes
Route::middleware(['auth', 'throttle:60,1'])->group(function () {
    Route::view('/orders', 'orders.index')->name('orders.index');
    Route::view('/sell', 'products.create')->name('products.create');
    Route::view('/my-products', 'products.mine')->name('products.mine');
    Route::view('/dashboard', 'seller.dashboard')->name('seller.dashboard');
    Route::view('/payment', 'seller.payment')->name('seller.payment');
    Route::view('/profile', 'profile.show')->name('profile.show');

    Route::post('/orders/create/{product}', [OrderPaymentController::class, 'createOrder'])->name('orders.create');
    Route::post('/payments/verify', [OrderPaymentController::class, 'verifyPayment'])->name('payments.verify');
    Route::get('/orders/{order}/download/{product}', [OrderPaymentController::class, 'download'])->name('orders.download');
    Route::post('/seller/bank', [SellerBankController::class, 'store'])->name('seller.bank.store');
});

// Razorpay Webhook (CSRF-exempt in bootstrap/app.php, verified via X-Razorpay-Signature HMAC)
Route::post('/webhooks/razorpay', [OrderPaymentController::class, 'webhook'])->name('webhooks.razorpay');

// Restricted Admin Console Routes
Route::prefix('admin')->middleware(['auth', 'role:admin'])->group(function () {
    Route::view('/', 'admin.dashboard')->name('admin.dashboard');
    Route::view('/users', 'admin.users')->name('admin.users');
    Route::view('/banks', 'admin.banks')->name('admin.banks');
    Route::view('/payment-settings', 'admin.settings')->name('admin.settings');
});
