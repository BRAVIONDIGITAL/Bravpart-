import { FormEvent, useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  Building2,
  CheckCircle2,
  DatabaseBackup,
  Eye,
  KeyRound,
  Lock,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, getAuthToken } from '../lib/api.ts';
import { formatDate, formatINR } from '../lib/format.ts';
import type { PayoutRecord, User } from '../types.ts';

interface AdminPanelPageProps {
  user: User | null;
  onAuthSuccess: (token: string, user: User) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

type AdminTab =
  | 'overview'
  | 'users'
  | 'products'
  | 'orders'
  | 'banks'
  | 'settings'
  | 'audit';

export function AdminPanelPage({ user, onAuthSuccess, onToast }: AdminPanelPageProps) {
  const [bootstrapRequired, setBootstrapRequired] = useState<boolean | null>(null);
  const [envConfigured, setEnvConfigured] = useState(false);

  // Admin auth forms
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<any>(null);
  const [chartSeries, setChartSeries] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [userDetail, setUserDetail] = useState<any>(null);
  const [productsList, setProductsList] = useState<any[]>([]);
  const [ordersList, setOrdersList] = useState<any[]>([]);
  const [banksList, setBanksList] = useState<any[]>([]);
  const [payoutsList, setPayoutsList] = useState<PayoutRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Payment API settings
  const [rzpKeyId, setRzpKeyId] = useState('');
  const [rzpKeySecret, setRzpKeySecret] = useState('');
  const [rzpWebhookSecret, setRzpWebhookSecret] = useState('');
  const [hasKeySecret, setHasKeySecret] = useState(false);
  const [hasWebhookSecret, setHasWebhookSecret] = useState(false);
  const [gatewayStatus, setGatewayStatus] = useState('test');
  const [commissionPct, setCommissionPct] = useState('10');
  const [autoApproveProducts, setAutoApproveProducts] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    apiFetch<{ bootstrapRequired: boolean; envConfigured: boolean }>('/api/admin/bootstrap-status')
      .then((res) => {
        setBootstrapRequired(res.bootstrapRequired);
        setEnvConfigured(res.envConfigured);
      })
      .catch(() => setBootstrapRequired(false));
  }, [user?.id, user?.role]);

  const loadTabData = async (activeTab: AdminTab) => {
    try {
      if (activeTab === 'overview') {
        const res = await apiFetch<{ summary: any; chartSeries: any[] }>('/api/admin/overview');
        setOverview(res.summary);
        setChartSeries(res.chartSeries);
      } else if (activeTab === 'users') {
        const res = await apiFetch<{ users: any[] }>('/api/admin/users');
        setUsersList(res.users);
      } else if (activeTab === 'products') {
        const res = await apiFetch<{ products: any[] }>('/api/admin/products');
        setProductsList(res.products);
      } else if (activeTab === 'orders') {
        const res = await apiFetch<{ orders: any[] }>('/api/admin/orders');
        setOrdersList(res.orders);
      } else if (activeTab === 'banks') {
        const res = await apiFetch<{ banks: any[]; payouts: PayoutRecord[] }>('/api/admin/banks');
        setBanksList(res.banks);
        setPayoutsList(res.payouts);
      } else if (activeTab === 'settings') {
        const res = await apiFetch<any>('/api/admin/settings');
        setRzpKeyId(res.razorpayKeyId || '');
        setHasKeySecret(Boolean(res.hasKeySecret));
        setHasWebhookSecret(Boolean(res.hasWebhookSecret));
        setGatewayStatus(res.gatewayStatus || 'test');
        setCommissionPct(String(res.commissionPct ?? 10));
        setAutoApproveProducts(Boolean(res.autoApproveProducts));
      } else if (activeTab === 'audit') {
        const res = await apiFetch<{ logs: any[] }>('/api/admin/audit-logs');
        setAuditLogs(res.logs);
      }
    } catch (err: any) {
      onToast(err.message || 'Failed to load admin data', 'error');
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      loadTabData(tab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role, tab]);

  const handleBootstrap = async (e: FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/admin/bootstrap', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, confirmPassword }),
      });
      setBootstrapRequired(false);
      onAuthSuccess(res.token, res.user);
      onToast('Administrator account created and locked.', 'success');
    } catch (err: any) {
      onToast(err.message || 'Bootstrap failed', 'error');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      onAuthSuccess(res.token, res.user);
      onToast('Authenticated as Platform Administrator.', 'success');
    } catch (err: any) {
      onToast(err.message || 'Admin sign in failed', 'error');
    } finally {
      setAuthBusy(false);
    }
  };

  // Non-admin gate
  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <div className="rounded-xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              Restricted Governance Console
            </span>
          </div>

          {bootstrapRequired ? (
            <>
              <h1 className="mt-3 font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                First-Run Administrator Setup
              </h1>
              <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                No administrator password is set yet. Claim the one-time root administrator account below. This setup locks permanently once claimed.
              </p>

              <form onSubmit={handleBootstrap} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Administrator Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Platform Admin"
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Administrator Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@bravpart.com"
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Password (min 8 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  {authBusy ? 'Initializing Admin...' : 'Claim Administrator Access'}
                </button>
              </form>
            </>
          ) : (
            <>
              <h1 className="mt-3 font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                Administrator Sign In
              </h1>
              <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                {envConfigured
                  ? 'Sign in with the configured server ADMIN_EMAIL and ADMIN_PASSWORD.'
                  : 'Sign in with your claimed administrator credentials.'}
              </p>

              <form onSubmit={handleAdminLogin} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Admin Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Admin Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-lg bg-zinc-900 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 cursor-pointer dark:bg-zinc-100 dark:text-zinc-900"
                >
                  {authBusy ? 'Verifying...' : 'Sign In to Admin Console'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  const handleDownloadBackup = async () => {
    try {
      const token = getAuthToken();
      const res = await fetch('/api/admin/backup', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Backup download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bravpart-backup-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onToast('Database backup exported.', 'success');
    } catch (err: any) {
      onToast(err.message || 'Backup failed', 'error');
    }
  };

  const handleViewUser = async (userId: number) => {
    try {
      const res = await apiFetch<any>(`/api/admin/users/${userId}`);
      setUserDetail(res);
    } catch (err: any) {
      onToast(err.message || 'Could not load user', 'error');
    }
  };

  const handleToggleUserStatus = async (u: any) => {
    const nextStatus = u.status === 'active' ? 'suspended' : 'active';
    try {
      await apiFetch(`/api/admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      onToast(`User ${u.name} is now ${nextStatus}.`, 'success');
      loadTabData('users');
    } catch (err: any) {
      onToast(err.message || 'Failed to update status', 'error');
    }
  };

  const handleToggleUserRole = async (u: any) => {
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    try {
      await apiFetch(`/api/admin/users/${u.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      onToast(`${u.name} role updated to ${nextRole}.`, 'success');
      loadTabData('users');
    } catch (err: any) {
      onToast(err.message || 'Failed to update role', 'error');
    }
  };

  const handleModerateProduct = async (productId: number, status: string) => {
    try {
      await apiFetch(`/api/admin/products/${productId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onToast(`Product status updated to ${status}.`, 'success');
      loadTabData('products');
    } catch (err: any) {
      onToast(err.message || 'Moderation failed', 'error');
    }
  };

  const handleRefundOrder = async (orderId: number) => {
    try {
      await apiFetch(`/api/admin/orders/${orderId}/refund`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Administrator approved refund' }),
      });
      onToast('Order refunded and seller balance adjusted.', 'success');
      loadTabData('orders');
    } catch (err: any) {
      onToast(err.message || 'Refund failed', 'error');
    }
  };

  const handlePayoutStatus = async (payoutId: number, status: string) => {
    try {
      await apiFetch(`/api/admin/payouts/${payoutId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onToast(`Payout marked ${status}.`, 'success');
      loadTabData('banks');
    } catch (err: any) {
      onToast(err.message || 'Update failed', 'error');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          razorpayKeyId: rzpKeyId,
          razorpayKeySecret: rzpKeySecret || undefined,
          razorpayWebhookSecret: rzpWebhookSecret || undefined,
          gatewayStatus,
          commissionPct: Number(commissionPct),
          autoApproveProducts,
        }),
      });
      setRzpKeySecret('');
      setRzpWebhookSecret('');
      onToast('Payment API & marketplace settings saved securely.', 'success');
      loadTabData('settings');
    } catch (err: any) {
      onToast(err.message || 'Failed to save settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const tabs: { id: AdminTab; label: string; Icon: any }[] = [
    { id: 'overview', label: 'Admin Home', Icon: Activity },
    { id: 'users', label: 'User Management', Icon: Users },
    { id: 'products', label: 'Moderation', Icon: PackageCheck },
    { id: 'orders', label: 'Orders & Refunds', Icon: RefreshCw },
    { id: 'banks', label: 'User Banks & Payouts', Icon: Building2 },
    { id: 'settings', label: 'Payment API Settings', Icon: KeyRound },
    { id: 'audit', label: 'Audit Logs', Icon: Lock },
  ];

  const maxRev = Math.max(100, ...chartSeries.map((c) => c.gross_inr));

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-6 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
        <div>
          <p className="text-xs font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
            BravPart Governance
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Administrator Dashboard
          </h1>
        </div>

        <button
          type="button"
          onClick={handleDownloadBackup}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <DatabaseBackup className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          Export Database Backup
        </button>
      </div>

      {/* Admin Sub-Navigation */}
      <div className="mt-5 flex flex-wrap gap-1.5 border-b border-zinc-200 pb-4 dark:border-zinc-800">
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              tab === id
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: ADMIN HOME */}
      {tab === 'overview' && overview && (
        <div className="mt-6 space-y-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: 'Total Registered Users', value: overview.registered_users },
              { label: 'Total Sellers', value: overview.total_sellers },
              { label: 'Total Buyers', value: overview.total_buyers },
              { label: 'Published Products', value: overview.published_products },
              { label: 'Total Orders', value: overview.total_orders },
              { label: 'Successful Payments', value: overview.successful_payments },
              { label: 'Platform Revenue (Fees)', value: formatINR(overview.platform_revenue_inr) },
              { label: 'Total Seller Earnings', value: formatINR(overview.total_seller_earnings_inr) },
              { label: 'Pending Payouts', value: formatINR(overview.pending_payouts_inr) },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{item.label}</p>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">
              Platform Volume vs. Fee Revenue
            </h2>
            {chartSeries.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
                Chart metrics populate once paid orders are processed.
              </p>
            ) : (
              <div className="mt-6 flex h-52 items-end gap-3 overflow-x-auto border-b border-zinc-200 pb-3 dark:border-zinc-800">
                {chartSeries.map((pt) => (
                  <div key={pt.day} className="flex min-w-[60px] flex-1 flex-col items-center gap-2">
                    <div className="flex h-36 w-full items-end justify-center gap-1.5">
                      <div
                        title={`Gross: ${formatINR(pt.gross_inr)}`}
                        style={{ height: `${Math.max(8, Math.round((pt.gross_inr / maxRev) * 100))}%` }}
                        className="w-4 rounded-t bg-zinc-300 dark:bg-zinc-700"
                      />
                      <div
                        title={`Platform Fee: ${formatINR(pt.revenue_inr)}`}
                        style={{ height: `${Math.max(6, Math.round((pt.revenue_inr / maxRev) * 100))}%` }}
                        className="w-4 rounded-t bg-blue-600 dark:bg-blue-500"
                      />
                    </div>
                    <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {pt.day.slice(5)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: USER MANAGEMENT */}
      {tab === 'users' && (
        <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full min-w-[840px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <th className="px-5 py-3.5">User</th>
                <th className="px-4 py-3.5">Registered</th>
                <th className="px-4 py-3.5">Activity</th>
                <th className="px-4 py-3.5">Role</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {usersList.map((u) => (
                <tr key={u.id}>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-100 text-xs font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                        {u.avatar_url ? (
                          <img src={u.avatar_url} alt={u.name} className="h-full w-full object-cover" />
                        ) : (
                          u.name.slice(0, 1).toUpperCase()
                        )}
                      </div>
                      <div>
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">{u.name}</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    {formatDate(u.created_at)}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-zinc-700 dark:text-zinc-300">
                    {u.product_count > 0 ? 'Seller' : 'Buyer'} · {u.product_count} products / {u.purchase_count} orders
                  </td>
                  <td className="px-4 py-3.5 text-xs font-semibold capitalize text-zinc-800 dark:text-zinc-200">
                    {u.role}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`text-xs font-semibold capitalize ${
                        u.status === 'active'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {u.status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleViewUser(u.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:text-zinc-300"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleUserStatus(u)}
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:text-zinc-300"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleUserRole(u)}
                        className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:text-zinc-300"
                      >
                        {u.role === 'admin' ? 'Make User' : 'Make Admin'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: PRODUCT MODERATION */}
      {tab === 'products' && (
        <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <th className="px-5 py-3.5">Product</th>
                <th className="px-4 py-3.5">Seller</th>
                <th className="px-4 py-3.5">Price</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Moderation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {productsList.map((p) => (
                <tr key={p.id}>
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100">{p.title}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{p.category_name}</p>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-zinc-700 dark:text-zinc-300">
                    {p.seller_name}
                  </td>
                  <td className="px-4 py-3.5 font-mono font-semibold tabular-nums">
                    {formatINR(p.price_inr)}
                  </td>
                  <td className="px-4 py-3.5 text-xs font-semibold capitalize">
                    {p.status}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex gap-1.5">
                      {['approved', 'rejected', 'suspended'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleModerateProduct(p.id, st)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-semibold capitalize cursor-pointer ${
                            p.status === st
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-zinc-200 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: ORDERS & REFUNDS */}
      {tab === 'orders' && (
        <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <th className="px-5 py-3.5">Order ID</th>
                <th className="px-4 py-3.5">Product</th>
                <th className="px-4 py-3.5">Buyer</th>
                <th className="px-4 py-3.5 text-right">Total</th>
                <th className="px-4 py-3.5 text-right">Fee</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {ordersList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-sm text-zinc-500">
                    No marketplace orders recorded yet.
                  </td>
                </tr>
              ) : (
                ordersList.map((o) => (
                  <tr key={o.id}>
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold">{o.order_number}</td>
                    <td className="px-4 py-3.5 text-zinc-800 dark:text-zinc-200">{o.product_title}</td>
                    <td className="px-4 py-3.5 text-xs text-zinc-600 dark:text-zinc-400">{o.buyer_name}</td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums">
                      {formatINR(o.total_inr)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-zinc-500">
                      {formatINR(o.platform_fee_inr)}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold capitalize">{o.status}</td>
                    <td className="px-5 py-3.5 text-right">
                      {o.status === 'paid' && (
                        <button
                          type="button"
                          onClick={() => handleRefundOrder(o.id)}
                          className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer dark:border-red-900 dark:text-red-400"
                        >
                          Issue Refund
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 5: USER BANKS & PAYOUTS */}
      {tab === 'banks' && (
        <div className="mt-6 space-y-8">
          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <div className="border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
              <h2 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">
                Seller Bank Accounts (Encrypted at Rest — Masked View)
              </h2>
            </div>
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                  <th className="px-5 py-3">Seller</th>
                  <th className="px-4 py-3">Bank Name</th>
                  <th className="px-4 py-3">Account Holder</th>
                  <th className="px-4 py-3">Masked Account</th>
                  <th className="px-4 py-3">IFSC Code</th>
                  <th className="px-5 py-3 text-right">Available Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {banksList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-xs text-zinc-500">
                      No sellers have connected bank accounts yet.
                    </td>
                  </tr>
                ) : (
                  banksList.map((b) => (
                    <tr key={b.id}>
                      <td className="px-5 py-3.5 font-medium">{b.seller_name}</td>
                      <td className="px-4 py-3.5">{b.bank_name}</td>
                      <td className="px-4 py-3.5">{b.account_holder_name}</td>
                      <td className="px-4 py-3.5 font-mono">{b.masked_account_number}</td>
                      <td className="px-4 py-3.5 font-mono">{b.ifsc_code}</td>
                      <td className="px-5 py-3.5 text-right font-mono font-semibold tabular-nums">
                        {formatINR(b.available_balance_inr)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <div className="border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
              <h2 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">
                Seller Payout Requests
              </h2>
            </div>
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-4 py-3">Seller</th>
                  <th className="px-4 py-3">Destination</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {payoutsList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-xs text-zinc-500">
                      No payout requests pending.
                    </td>
                  </tr>
                ) : (
                  payoutsList.map((po) => (
                    <tr key={po.id}>
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold">{po.reference_id}</td>
                      <td className="px-4 py-3.5">{po.seller_name}</td>
                      <td className="px-4 py-3.5 font-mono text-xs">
                        {po.bank_name} ••••{po.account_last4}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums">
                        {formatINR(po.amount_inr)}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold capitalize">{po.status}</td>
                      <td className="px-5 py-3.5 text-right">
                        {po.status === 'pending' && (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handlePayoutStatus(po.id, 'completed')}
                              className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                            >
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePayoutStatus(po.id, 'rejected')}
                              className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 cursor-pointer dark:border-red-900 dark:text-red-400"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: PAYMENT API SETTINGS */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="mt-6 max-w-2xl space-y-5 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div>
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-50">
              Razorpay Payment API Settings
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Secrets are encrypted on the server and never exposed in HTML, JS bundles, or API responses.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Razorpay Key ID
            </label>
            <input
              type="text"
              value={rzpKeyId}
              onChange={(e) => setRzpKeyId(e.target.value)}
              placeholder="rzp_test_... or rzp_live_..."
              className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Razorpay Key Secret {hasKeySecret && '(Configured — enter new value to rotate)'}
            </label>
            <input
              type="password"
              value={rzpKeySecret}
              onChange={(e) => setRzpKeySecret(e.target.value)}
              placeholder={hasKeySecret ? '••••••••••••••••••••' : 'Enter Razorpay Key Secret'}
              className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Razorpay Webhook Secret {hasWebhookSecret && '(Configured — enter new value to rotate)'}
            </label>
            <input
              type="password"
              value={rzpWebhookSecret}
              onChange={(e) => setRzpWebhookSecret(e.target.value)}
              placeholder={hasWebhookSecret ? '••••••••••••••••••••' : 'Enter Webhook Secret'}
              className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Payment Gateway Status
              </label>
              <select
                value={gatewayStatus}
                onChange={(e) => setGatewayStatus(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                <option value="test">Test / Sandbox Mode</option>
                <option value="live">Live Production Mode</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Platform Commission (%)
              </label>
              <input
                type="number"
                min={0}
                max={40}
                step="0.5"
                value={commissionPct}
                onChange={(e) => setCommissionPct(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={autoApproveProducts}
              onChange={(e) => setAutoApproveProducts(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300"
            />
            Publish seller uploads immediately (unchecked requires admin pre-approval)
          </label>

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            {savingSettings ? 'Saving Encrypted Config...' : 'Save Payment Settings'}
          </button>
        </form>
      )}

      {/* TAB 7: AUDIT LOGS */}
      {tab === 'audit' && (
        <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full min-w-[740px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-4 py-3">Administrator</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-5 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-5 py-3 font-mono text-xs text-zinc-500">{formatDate(log.created_at)}</td>
                  <td className="px-4 py-3 text-xs font-medium">{log.admin_name}</td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{log.action}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {log.target_type} #{log.target_id}
                  </td>
                  <td className="px-5 py-3 text-xs text-zinc-600 dark:text-zinc-400">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* User Detail Modal */}
      {userDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-50">
                  {userDetail.user.name}
                </h2>
                <p className="text-xs text-zinc-500">{userDetail.user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setUserDetail(null)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-5 text-sm">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Published Products ({userDetail.products.length})
                </h3>
                {userDetail.products.length === 0 ? (
                  <p className="mt-1 text-xs text-zinc-500">No products published.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-xs">
                    {userDetail.products.map((p: any) => (
                      <li key={p.id} className="flex justify-between border-b border-zinc-100 py-1.5 dark:border-zinc-800">
                        <span>{p.title}</span>
                        <span className="font-mono">{formatINR(p.price_inr)} · {p.status}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Order History ({userDetail.orders.length})
                </h3>
                {userDetail.orders.length === 0 ? (
                  <p className="mt-1 text-xs text-zinc-500">No orders placed.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-xs">
                    {userDetail.orders.map((o: any) => (
                      <li key={o.id} className="flex justify-between border-b border-zinc-100 py-1.5 dark:border-zinc-800">
                        <span>{o.order_number} — {o.product_title}</span>
                        <span className="font-mono">{formatINR(o.total_inr)} · {o.status}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
