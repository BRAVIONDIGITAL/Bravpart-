import { FormEvent, useEffect, useState } from 'react';
import { Check, Copy, Pencil, Plus, Trash2, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatINR, getProductShareUrl } from '../lib/format.ts';
import { MediaThumb } from '../components/MediaThumb.tsx';
import type { Category, SellerProductRow, User } from '../types.ts';

interface MyProductsPageProps {
  user: User | null;
  onRequireLogin: () => void;
  onNavigateSell: () => void;
  onOpenProduct: (slug: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function MyProductsPage({
  user,
  onRequireLogin,
  onNavigateSell,
  onOpenProduct,
  onToast,
}: MyProductsPageProps) {
  const [products, setProducts] = useState<SellerProductRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [editing, setEditing] = useState<SellerProductRow | null>(null);
  const [deleting, setDeleting] = useState<SellerProductRow | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [prodRes, catRes] = await Promise.all([
        apiFetch<{ products: SellerProductRow[] }>('/api/seller/products'),
        apiFetch<{ categories: Category[] }>('/api/categories'),
      ]);
      setProducts(prodRes.products);
      setCategories(catRes.categories);
    } catch (err: any) {
      onToast(err.message || 'Failed to load your products', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Sign in to manage My Products
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Edit listings, monitor sales volume per product, and copy shareable product links.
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

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await apiFetch(`/api/seller/products/${editing.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: editing.title,
          description: editing.description,
          price_inr: Number(editing.price_inr),
          category_id: Number(editing.category_id),
        }),
      });
      setEditing(null);
      onToast('Product updated.', 'success');
      await loadData();
    } catch (err: any) {
      onToast(err.message || 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ message: string }>(`/api/seller/products/${deleting.id}`, {
        method: 'DELETE',
      });
      setDeleting(null);
      onToast(res.message || 'Product removed.', 'success');
      await loadData();
    } catch (err: any) {
      onToast(err.message || 'Delete failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-6 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            My Products
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Track orders, gross revenue, moderation status, and share links for your published assets.
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateSell}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Publish New Product
        </button>
      </div>

      {loading ? (
        <div className="mt-6 h-48 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-900" />
      ) : products.length === 0 ? (
        <div className="mt-8 rounded-xl border border-zinc-200 bg-white px-6 py-16 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            No products published yet
          </p>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Upload your first digital asset to generate a unique BravPart storefront URL.
          </p>
          <button
            type="button"
            onClick={onNavigateSell}
            className="mt-6 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            Publish First Product
          </button>
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <th className="px-5 py-3.5">Product</th>
                <th className="px-4 py-3.5">Price</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Orders</th>
                <th className="px-4 py-3.5 text-right">Total Sales</th>
                <th className="px-4 py-3.5">Link</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {products.map((p) => {
                const url = getProductShareUrl(p.slug);
                return (
                  <tr key={p.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3.5">
                        <MediaThumb
                          src={p.cover_image}
                          alt={p.title}
                          className="h-12 w-16 shrink-0 rounded-lg border border-zinc-200 dark:border-zinc-800"
                        />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onOpenProduct(p.slug)}
                            className="block max-w-[260px] truncate font-semibold text-zinc-900 hover:text-blue-600 cursor-pointer dark:text-zinc-100 dark:hover:text-blue-400"
                          >
                            {p.title}
                          </button>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">{p.category_name}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {formatINR(p.price_inr)}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`text-xs font-semibold capitalize ${
                          p.status === 'approved'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : p.status === 'pending'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                      {p.total_orders}
                    </td>
                    <td className="px-4 py-4 text-right font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {formatINR(p.total_sales_inr)}
                    </td>
                    <td className="px-4 py-4">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(url).catch(() => {});
                          setCopiedId(p.id);
                          onToast('Product link copied.', 'success');
                          setTimeout(() => setCopiedId((c) => (c === p.id ? null : c)), 2000);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 cursor-pointer dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        {copiedId === p.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedId === p.id ? 'Copied' : 'Copy Link'}
                      </button>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditing({ ...p })}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 cursor-pointer dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-50">
                Edit Product
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Price (INR)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.01"
                    value={editing.price_inr}
                    onChange={(e) => setEditing({ ...editing, price_inr: Number(e.target.value) })}
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Category
                  </label>
                  <select
                    value={editing.category_id}
                    onChange={(e) => setEditing({ ...editing, category_id: Number(e.target.value) })}
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Description
                </label>
                <textarea
                  rows={4}
                  required
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white p-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-50">
              Delete Product?
            </h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Are you sure you want to remove <span className="font-semibold text-zinc-900 dark:text-zinc-100">{deleting.title}</span>? If buyers have already purchased this item, it will be archived from the storefront while preserving buyer downloads.
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={saving}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                {saving ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
