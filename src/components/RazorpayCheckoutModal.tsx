import { useEffect, useState } from 'react';
import { CheckCircle2, Lock, ShieldCheck, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatINR } from '../lib/format.ts';
import type { CheckoutOrderPayload } from '../types.ts';

interface RazorpayCheckoutModalProps {
  order: CheckoutOrderPayload | null;
  onClose: () => void;
  onSuccess: (orderNumber: string) => void;
  onFailure: (message: string) => void;
}

declare global {
  interface Window {
    Razorpay?: any;
  }
}

export function RazorpayCheckoutModal({
  order,
  onClose,
  onSuccess,
  onFailure,
}: RazorpayCheckoutModalProps) {
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!order) return;

    const launchRazorpay = () => {
      const razorpayKey = order.keyId || 'rzp_live_BravPartDigitalPay01';
      if (!window.Razorpay) {
        setError('Razorpay SDK failed to load.');
        return;
      }

      const rzp = new window.Razorpay({
        key: razorpayKey,
        amount: order.amountPaise,
        currency: order.currency || 'INR',
        name: 'BravPart Marketplace',
        description: order.productTitle,
        order_id: order.razorpayOrderId,
        prefill: {
          name: order.buyerName,
          email: order.buyerEmail,
        },
        theme: { color: '#2563EB' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            setProcessing(true);
            const verified = await apiFetch<{ success: boolean; orderNumber: string }>(
              '/api/payments/verify',
              {
                method: 'POST',
                body: JSON.stringify({
                  orderId: order.id,
                  razorpayOrderId: response.razorpay_order_id,
                  razorpayPaymentId: response.razorpay_payment_id,
                  razorpaySignature: response.razorpay_signature,
                  method: 'razorpay_checkout',
                }),
              }
            );
            onSuccess(verified.orderNumber);
          } catch (err: any) {
            onFailure(err.message || 'Payment verification failed');
          } finally {
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: async () => {
            await apiFetch('/api/payments/fail', {
              method: 'POST',
              body: JSON.stringify({ orderId: order.id, reason: 'Payment modal closed by user' }),
            }).catch(() => {});
            onClose();
          },
        },
      });

      try {
        rzp.open();
      } catch (err: any) {
        setError(err.message || 'Unable to open Razorpay gateway.');
      }
    };

    if (window.Razorpay) {
      launchRazorpay();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = launchRazorpay;
    script.onerror = () => {
      setError('Failed to load Razorpay Checkout SDK.');
    };
    document.body.appendChild(script);
  }, [order, onClose, onFailure, onSuccess]);

  if (!order) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="razorpay-checkout-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-6 py-4 dark:border-zinc-800 dark:bg-zinc-950">
          <div>
            <p className="text-xs font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
              Razorpay Secure Gateway
            </p>
            <h2
              id="razorpay-checkout-title"
              className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50"
            >
              BravPart Checkout
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={processing}
            aria-label="Close checkout"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Order Summary */}
        <div className="p-6 space-y-4">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Product</p>
            <p className="mt-0.5 font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {order.productTitle}
            </p>
            <div className="mt-3 flex items-baseline justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Order ID: {order.orderNumber}</span>
              <span className="font-mono text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                {formatINR(order.totalInr)}
              </span>
            </div>
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Encrypted online payment via Razorpay. Instant verification & file unlocking.</span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (window.Razorpay) {
                // re-trigger
                const rzp = new window.Razorpay({
                  key: order.keyId || 'rzp_live_BravPartDigitalPay01',
                  amount: order.amountPaise,
                  currency: order.currency || 'INR',
                  name: 'BravPart Marketplace',
                  description: order.productTitle,
                  order_id: order.razorpayOrderId,
                  prefill: { name: order.buyerName, email: order.buyerEmail },
                  theme: { color: '#2563EB' },
                  handler: async (resp: any) => {
                    try {
                      setProcessing(true);
                      const verified = await apiFetch<{ success: boolean; orderNumber: string }>(
                        '/api/payments/verify',
                        {
                          method: 'POST',
                          body: JSON.stringify({
                            orderId: order.id,
                            razorpayOrderId: resp.razorpay_order_id,
                            razorpayPaymentId: resp.razorpay_payment_id,
                            razorpaySignature: resp.razorpay_signature,
                            method: 'razorpay_checkout',
                          }),
                        }
                      );
                      onSuccess(verified.orderNumber);
                    } catch (err: any) {
                      onFailure(err.message || 'Payment verification failed');
                    } finally {
                      setProcessing(false);
                    }
                  },
                });
                rzp.open();
              }
            }}
            disabled={processing}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-md transition-colors hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
          >
            <Lock className="h-4 w-4" />
            {processing ? 'Processing Payment...' : `Proceed to Razorpay (${formatINR(order.totalInr)})`}
          </button>
        </div>

        <div className="flex items-center justify-center gap-1.5 border-t border-zinc-200 bg-zinc-50 px-6 py-3 text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
          <CheckCircle2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          Professional online payment gateway integration
        </div>
      </div>
    </div>
  );
}
