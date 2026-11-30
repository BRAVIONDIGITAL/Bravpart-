<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\BankAccount;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Payment;
use App\Models\Product;
use App\Models\SellerAccount;
use App\Models\Transaction;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class OrderPaymentController extends Controller
{
    public function createOrder(Request $request, Product $product)
    {
        abort_if($product->status !== 'approved', 404);
        abort_if($product->seller_id === $request->user()->id, 400, 'Cannot purchase your own product.');

        $feePct = (float) config('services.bravpart.platform_fee_pct', 10);
        $totalInr = (float) $product->price_inr;
        $feeInr = round($totalInr * ($feePct / 100), 2);
        $netInr = round($totalInr - $feeInr, 2);
        $orderNumber = 'BP-' . strtoupper(Str::random(8));

        $rzpResponse = Http::withBasicAuth(
            config('services.razorpay.key_id'),
            config('services.razorpay.key_secret')
        )->post('https://api.razorpay.com/v1/orders', [
            'amount' => (int) round($totalInr * 100),
            'currency' => 'INR',
            'receipt' => $orderNumber,
        ])->throw()->json();

        $order = DB::transaction(function () use ($request, $product, $orderNumber, $totalInr, $feeInr, $netInr, $rzpResponse) {
            $order = Order::create([
                'order_number' => $orderNumber,
                'buyer_id' => $request->user()->id,
                'total_inr' => $totalInr,
                'platform_fee_inr' => $feeInr,
                'seller_net_inr' => $netInr,
                'status' => 'pending',
                'razorpay_order_id' => $rzpResponse['id'],
            ]);

            OrderItem::create([
                'order_id' => $order->id,
                'product_id' => $product->id,
                'seller_id' => $product->seller_id,
                'price_inr' => $totalInr,
                'platform_fee_inr' => $feeInr,
                'seller_net_inr' => $netInr,
            ]);

            return $order;
        });

        return response()->json([
            'order_id' => $order->id,
            'razorpay_order_id' => $order->razorpay_order_id,
            'amount_paise' => (int) round($totalInr * 100),
            'key_id' => config('services.razorpay.key_id'),
        ]);
    }

    public function verifyPayment(Request $request)
    {
        $validated = $request->validate([
            'razorpay_order_id' => 'required|string',
            'razorpay_payment_id' => 'required|string',
            'razorpay_signature' => 'required|string',
        ]);

        $expectedSignature = hash_hmac(
            'sha256',
            $validated['razorpay_order_id'] . '|' . $validated['razorpay_payment_id'],
            config('services.razorpay.key_secret')
        );

        abort_unless(hash_equals($expectedSignature, $validated['razorpay_signature']), 403, 'Invalid signature.');

        $order = Order::where('razorpay_order_id', $validated['razorpay_order_id'])->firstOrFail();
        if ($order->status === 'paid') {
            return response()->json(['status' => 'paid']);
        }

        DB::transaction(function () use ($order, $validated) {
            $order->update(['status' => 'paid']);

            Payment::create([
                'order_id' => $order->id,
                'razorpay_order_id' => $validated['razorpay_order_id'],
                'razorpay_payment_id' => $validated['razorpay_payment_id'],
                'razorpay_signature' => $validated['razorpay_signature'],
                'amount_paise' => (int) round($order->total_inr * 100),
                'currency' => 'INR',
                'status' => 'captured',
            ]);

            foreach ($order->items as $item) {
                $account = SellerAccount::firstOrCreate(['user_id' => $item->seller_id]);
                $account->increment('total_earned_inr', $item->seller_net_inr);
                $account->increment('available_balance_inr', $item->seller_net_inr);

                Transaction::create([
                    'user_id' => $item->seller_id,
                    'order_id' => $order->id,
                    'type' => 'sale_credit',
                    'amount_inr' => $item->seller_net_inr,
                    'description' => "Net sale credit for Order {$order->order_number}",
                ]);
            }
        });

        return response()->json(['status' => 'paid']);
    }

    public function download(Request $request, Order $order, Product $product)
    {
        abort_unless($order->buyer_id === $request->user()->id || $request->user()->role === 'admin', 403);
        abort_unless($order->status === 'paid', 403, 'Order not verified as paid.');
        abort_unless($order->items()->where('product_id', $product->id)->exists(), 404);

        $product->increment('download_count');
        return Storage::disk('private')->download($product->private_file_path, $product->file_original_name);
    }
}

class SellerBankController extends Controller
{
    public function store(Request $request)
    {
        $data = $request->validate([
            'bank_name' => 'required|string|max:120',
            'account_holder_name' => 'required|string|max:120',
            'account_number' => 'required|digits_between:9,18|confirmed',
            'ifsc_code' => ['required', 'regex:/^[A-Z]{4}0[A-Z0-9]{6}$/'],
        ]);

        BankAccount::updateOrCreate(
            ['user_id' => $request->user()->id],
            [
                'bank_name' => $data['bank_name'],
                'account_holder_name' => $data['account_holder_name'],
                'account_number_encrypted' => Crypt::encryptString($data['account_number']),
                'account_last4' => substr($data['account_number'], -4),
                'ifsc_code' => strtoupper($data['ifsc_code']),
                'verified' => true,
            ]
        );

        return back()->with('status', 'Bank payout account encrypted and saved.');
    }
}
