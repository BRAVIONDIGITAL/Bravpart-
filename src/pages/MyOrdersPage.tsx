import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Download, RefreshCw, XCircle } from 'lucide-react';
import { apiFetch, downloadProtectedFile } from '../lib/api.ts';
import { formatDate, formatFileSize, formatINR } from '../lib/format.ts';
import { MediaThumb } from '../components/MediaThumb.tsx';
import type { OrderRecord, User } from '../types.ts';

interface MyOrdersPageProps {
  user: User | null;
  onOpenProduct: (slug: string) => void;
  onRequireLogin: () => void;
  onBrowseCatalog: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function MyOrdersPage({
  user,
  onOpenProduct,
  onRequireLogin,
  onBrowseCatalog,
  onToast,
}: MyOrdersPageProps) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    apiFetch<{ orders: OrderRecord[] }>('/api/orders')
      .then((res) => setOrders(res.orders))
      .catch((err) => onToast(err.message || 'Failed to load orders', 'error'))
      .finally(() => setLoading(false));
  }, [user, onToast]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Sign in to view My Orders
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Access your verified order receipts and download your purchased digital products securely.
        </p>
        <button
          type="button"
          onClick={onRequireLogin}
          className="mt-6 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const handleDownload = async (order: OrderRecord) => {
    const key = `${order.id}-${order.product_id}`;
    setDownloadingKey(key);
    try {
      await downloadProtectedFile(order.id, order.product_id, order.file_original_name);
      onToast(`Downloading ${order.file_original_name}`, 'success');
    } catch (err: any) {
      onToast(err.message || 'Download blocked', 'error');
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="border-b border-zinc-200 pb-6 dark:border-zinc-800">
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          My Orders
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          All purchased digital products with authorized private file downloads.
        </p>
      </div>

      {loading ? (
        <div className="mt-6 space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-900" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-8 rounded-xl border border-zinc-200 bg-white px-6 py-16 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            You have not placed any orders yet
          </p>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Browse the marketplace to purchase UI kits, code templates, CAD packs, or technical guides.
          </p>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="mt-6 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            Explore Catalog
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {orders.map((order) => {
            const key = `${order.id}-${order.product_id}`;
            const isPaid = order.status === 'paid';
            return (
              <div
                key={order.id}
                className="flex flex-col gap-5 rounded-xl border border-zinc-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-start gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenProduct(order.product_slug)}
                    className="h-20 w-28 shrink-0 overflow-hidden rounded-lg border border-zinc-200 cursor-pointer dark:border-zinc-800"
                  >
                    <MediaThumb
                      src={order.cover_image}
                      alt={order.product_title}
                      className="h-full w-full"
                    />
                  </button>

                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenProduct(order.product_slug)}
                      className="text-left font-display text-base font-semibold text-zinc-900 hover:text-blue-600 cursor-pointer dark:text-zinc-50 dark:hover:text-blue-400"
                    >
                      {order.product_title}
                    </button>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="font-mono">{order.order_number}</span>
                      <span aria-hidden="true">·</span>
                      <span>Purchased {formatDate(order.created_at)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Seller: {order.seller_name}</span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                        {formatINR(order.total_inr)}
                      </span>
                      <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">|</span>
                      {order.status === 'paid' && (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Paid ({order.payment_method || 'razorpay'})
                        </span>
                      )}
                      {order.status === 'pending' && (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                          <Clock className="h-3.5 w-3.5" />
                          Pending Verification
                        </span>
                      )}
                      {order.status === 'failed' && (
                        <span className="inline-flex items-center gap-1 font-medium text-red-700 dark:text-red-400">
                          <XCircle className="h-3.5 w-3.5" />
                          Payment Failed
                        </span>
                      )}
                      {order.status === 'refunded' && (
                        <span className="inline-flex items-center gap-1 font-medium text-zinc-600 dark:text-zinc-400">
                          <RefreshCw className="h-3.5 w-3.5" />
                          Refunded
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
                  {isPaid ? (
                    <button
                      type="button"
                      onClick={() => handleDownload(order)}
                      disabled={downloadingKey === key}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 cursor-pointer dark:bg-blue-500 dark:hover:bg-blue-600"
                    >
                      <Download className="h-4 w-4" />
                      {downloadingKey === key ? 'Downloading...' : 'Download File'}
                    </button>
                  ) : (
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      Download locked until payment verified
                    </span>
                  )}
                  <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {order.file_original_name} · {formatFileSize(order.file_size)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
