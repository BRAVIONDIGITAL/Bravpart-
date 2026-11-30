import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, FileUp, ImagePlus, UploadCloud } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatFileSize, getProductShareUrl } from '../lib/format.ts';
import type { Category, Product, User } from '../types.ts';

interface SellProductPageProps {
  user: User | null;
  onRequireLogin: () => void;
  onOpenProduct: (slug: string) => void;
  onGoMyProducts: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SellProductPage({
  user,
  onRequireLogin,
  onOpenProduct,
  onGoMyProducts,
  onToast,
}: SellProductPageProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priceInr, setPriceInr] = useState('');
  const [description, setDescription] = useState('');
  const [productFile, setProductFile] = useState<File | null>(null);
  const [coverPhotos, setCoverPhotos] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [publishedProduct, setPublishedProduct] = useState<Product | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch<{ categories: Category[] }>('/api/categories')
      .then((res) => {
        setCategories(res.categories);
        if (res.categories.length > 0) setCategoryId(String(res.categories[0].id));
      })
      .catch(() => {});
  }, []);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Sign in to Sell Digital Products
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Upload PDFs, ZIP archives, code starter kits, CAD files, or design systems and start earning in INR.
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

  const handleCoverChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 2);
    setCoverPhotos(files);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!productFile) {
      onToast('Please attach your digital product file.', 'error');
      return;
    }
    if (coverPhotos.length < 1 || coverPhotos.length > 2) {
      onToast('Please upload 1 or 2 cover photos.', 'error');
      return;
    }

    const formData = new FormData();
    formData.append('productFile', productFile);
    coverPhotos.forEach((photo) => formData.append('coverPhotos', photo));
    formData.append('title', title.trim());
    formData.append('category_id', categoryId);
    formData.append('price_inr', priceInr);
    formData.append('description', description.trim());

    setSubmitting(true);
    try {
      const res = await apiFetch<{ product: Product }>('/api/products', {
        method: 'POST',
        body: formData,
      });
      setPublishedProduct(res.product);
      setTitle('');
      setPriceInr('');
      setDescription('');
      setProductFile(null);
      setCoverPhotos([]);
      onToast('Product published successfully.', 'success');
    } catch (err: any) {
      onToast(err.message || 'Failed to publish product', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (publishedProduct) {
    const shareUrl = getProductShareUrl(publishedProduct.slug);
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-semibold tracking-wider text-emerald-600 uppercase dark:text-emerald-400">
            Published on BravPart
          </p>
          <h1 className="mt-2 font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            {publishedProduct.title}
          </h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Status: <span className="font-semibold capitalize text-zinc-900 dark:text-zinc-100">{publishedProduct.status}</span>.
            {publishedProduct.status === 'approved'
              ? ' Your product is live on the homepage and ready for customer purchases.'
              : ' Your product is queued for administrator approval before appearing on the storefront.'}
          </p>

          <div className="mt-6 rounded-lg border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Unique Product URL
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              />
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(shareUrl).catch(() => {});
                  setCopied(true);
                  onToast('URL copied to clipboard.', 'success');
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer dark:bg-zinc-100 dark:text-zinc-900"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onOpenProduct(publishedProduct.slug)}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              View Product Page
            </button>
            <button
              type="button"
              onClick={onGoMyProducts}
              className="rounded-lg border border-zinc-200 px-4 py-2.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Manage in My Products
            </button>
            <button
              type="button"
              onClick={() => setPublishedProduct(null)}
              className="rounded-lg border border-zinc-200 px-4 py-2.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Publish Another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="border-b border-zinc-200 pb-6 dark:border-zinc-800">
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Sell Digital Product
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Uploaded files are stored privately outside the public web root and delivered exclusively to verified buyers.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-6 space-y-6 rounded-xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900"
      >
        {/* 1. Digital Product File */}
        <div>
          <label className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            1. Digital Product File (PDF, ZIP, Docs, CAD, Audio, Images — max 50 MB)
          </label>
          <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-6 py-8 text-center transition-colors hover:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:border-blue-400">
            <FileUp className="h-7 w-7 text-zinc-400" />
            <span className="mt-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {productFile ? productFile.name : 'Click to select your downloadable digital file'}
            </span>
            <span className="mt-1 font-mono text-xs text-zinc-500 dark:text-zinc-400">
              {productFile
                ? formatFileSize(productFile.size)
                : '.pdf, .zip, .png, .jpg, .docx, .step, .stl, .wav, .mp3, .fig'}
            </span>
            <input
              type="file"
              required
              accept=".pdf,.zip,.png,.jpg,.jpeg,.webp,.svg,.docx,.doc,.txt,.md,.csv,.json,.step,.stp,.stl,.wav,.mp3,.fig"
              onChange={(e) => setProductFile(e.target.files?.[0] || null)}
              className="sr-only"
            />
          </label>
        </div>

        {/* 2. Cover Photos (1-2 images) */}
        <div>
          <label className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            2. Product Cover Photos (1–2 JPG, PNG, or WebP images)
          </label>
          <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-6 py-6 text-center transition-colors hover:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:border-blue-400">
            <ImagePlus className="h-6 w-6 text-zinc-400" />
            <span className="mt-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {coverPhotos.length > 0
                ? `${coverPhotos.length} cover ${coverPhotos.length === 1 ? 'photo' : 'photos'} selected`
                : 'Select 1 or 2 cover images'}
            </span>
            <span className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Recommended 4:3 aspect ratio · max 5 MB per image
            </span>
            <input
              type="file"
              required
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={handleCoverChange}
              className="sr-only"
            />
          </label>
          {coverPhotos.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-3 text-xs text-zinc-600 dark:text-zinc-400">
              {coverPhotos.map((file, idx) => (
                <span key={idx} className="font-mono">
                  {idx + 1}. {file.name} ({formatFileSize(file.size)})
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 3. Title & Category */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="sell-title" className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              3. Product Title
            </label>
            <input
              id="sell-title"
              type="text"
              required
              minLength={3}
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Precision CNC Step Bracket Library"
              className="mt-1.5 h-11 w-full rounded-lg border border-zinc-200 bg-white px-3.5 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div>
            <label htmlFor="sell-category" className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Category
            </label>
            <select
              id="sell-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4. Product Price (INR) */}
        <div>
          <label htmlFor="sell-price" className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            4. Product Price (INR ₹)
          </label>
          <div className="relative mt-1.5 max-w-xs">
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm text-zinc-500">
              ₹
            </span>
            <input
              id="sell-price"
              type="number"
              required
              min={1}
              max={1000000}
              step="0.01"
              value={priceInr}
              onChange={(e) => setPriceInr(e.target.value)}
              placeholder="999"
              className="h-11 w-full rounded-lg border border-zinc-200 bg-white pr-3.5 pl-8 font-mono text-sm text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        </div>

        {/* 5. Description */}
        <div>
          <label htmlFor="sell-desc" className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            5. Product Description
          </label>
          <textarea
            id="sell-desc"
            required
            minLength={15}
            maxLength={5000}
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe included file formats, licensing terms, compatible software versions, and technical details..."
            className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white p-3.5 text-sm leading-relaxed text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
          >
            <UploadCloud className="h-4 w-4" />
            {submitting ? 'Uploading & Publishing...' : 'Publish Product'}
          </button>
        </div>
      </form>
    </div>
  );
}
