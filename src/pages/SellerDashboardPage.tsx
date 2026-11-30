import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api.ts';
import { formatDate, formatINR } from '../lib/format.ts';
import type { SellerDashboardData, User } from '../types.ts';

interface SellerDashboardPageProps {
  user: User | null;
  onRequireLogin: () => void;
  onGoPayment: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SellerDashboardPage({
  user,
  onRequireLogin,
  onGoPayment,
  onToast,
}: SellerDashboardPageProps) {
  const [data, setData] = useState<SellerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    apiFetch<SellerDashboardData>('/api/seller/dashboard')
      .then(setData)
      .catch((err) => onToast(err.message || 'Failed to load dashboard', 'error'))
      .finally(() => setLoading(false));
  }, [user, onToast]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Sign in to access My Dashboard
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          View published product counts, net earnings after platform fees, and payout balances.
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

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-64 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-900" />
      </div>
    );
  }

  const { stats, recentTransactions, chartSeries } = data;
  const maxChartVal = Math.max(100, ...chartSeries.map((c) => c.gross_inr));

  const kpis = [
    { label: 'Published Products', value: String(stats.publishedProducts), sub: `${stats.totalProducts} total listed` },
    { label: 'Total Orders', value: String(stats.totalOrders), sub: 'Verified paid orders' },
    { label: 'Total Gross Sales', value: formatINR(stats.totalGrossSalesInr), sub: `Platform fees: ${formatINR(stats.totalPlatformFeesInr)}` },
    { label: 'Total Net Earnings', value: formatINR(stats.totalEarningsInr), sub: `Refunds adjusted: ${formatINR(stats.refundedInr)}` },
    { label: 'Pending Earnings', value: formatINR(stats.pendingEarningsInr), sub: 'Clearing window' },
    { label: 'Available Payout Balance', value: formatINR(stats.availablePayoutInr), sub: `Withdrawn: ${formatINR(stats.totalWithdrawnInr)}` },
  ];

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-6 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            My Dashboard
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Real-time creator sales analytics, net earnings after platform fees, and transaction ledger.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoPayment}
          className="rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
        >
          Manage Payouts ({formatINR(stats.availablePayoutInr)})
        </button>
      </div>

      {/* KPI Grid */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{kpi.label}</p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
              {kpi.value}
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Sales & Earnings Chart */}
      <div className="mt-8 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">
              Sales & Net Earnings Trend
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Daily gross sales vs. net creator revenue (INR)
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-zinc-300 dark:bg-zinc-600" />
              Gross Sales
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-blue-600 dark:bg-blue-500" />
              Net Earnings
            </span>
          </div>
        </div>

        {chartSeries.length === 0 ? (
          <div className="mt-6 rounded-lg bg-zinc-50 px-4 py-12 text-center text-sm text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
            Sales chart data will appear here automatically once your first customer order is completed.
          </div>
        ) : (
          <div className="mt-6 flex h-56 items-end gap-3 overflow-x-auto border-b border-zinc-200 pb-3 dark:border-zinc-800">
            {chartSeries.map((pt) => {
              const grossPct = Math.max(6, Math.round((pt.gross_inr / maxChartVal) * 100));
              const netPct = Math.max(4, Math.round((pt.net_inr / maxChartVal) * 100));
              return (
                <div key={pt.day} className="flex min-w-[60px] flex-1 flex-col items-center gap-2">
                  <div className="flex h-40 w-full items-end justify-center gap-1.5">
                    <div
                      title={`Gross: ${formatINR(pt.gross_inr)}`}
                      style={{ height: `${grossPct}%` }}
                      className="w-4 rounded-t bg-zinc-300 dark:bg-zinc-700"
                    />
                    <div
                      title={`Net: ${formatINR(pt.net_inr)} (${pt.orders} orders)`}
                      style={{ height: `${netPct}%` }}
                      className="w-4 rounded-t bg-blue-600 dark:bg-blue-500"
                    />
                  </div>
                  <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {pt.day.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent Transactions */}
      <div className="mt-8 rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <h2 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">
            Recent Transactions
          </h2>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No transactions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                  <th className="px-6 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-6 py-3 text-right">Amount (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {recentTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-6 py-3.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      {formatDate(tx.created_at)}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold capitalize text-zinc-800 dark:text-zinc-200">
                      {tx.type.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3.5 text-zinc-700 dark:text-zinc-300">
                      {tx.description}
                    </td>
                    <td
                      className={`px-6 py-3.5 text-right font-mono font-semibold tabular-nums ${
                        tx.amount_inr >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {tx.amount_inr >= 0 ? `+${formatINR(tx.amount_inr)}` : formatINR(tx.amount_inr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
