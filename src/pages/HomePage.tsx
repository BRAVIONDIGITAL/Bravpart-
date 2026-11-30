import { useEffect, useState } from 'react';
import { Check, Copy, Search, Share2, Star, ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatINR, getProductShareUrl } from '../lib/format.ts';
import { MediaThumb } from '../components/MediaThumb.tsx';
import type { Category, Product } from '../types.ts';

interface HomePageProps {
  onOpenProduct: (slug: string) => void;
  onBuyNow: (product: Product) => void;
  onNavigateSell: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function HomePage({
  onOpenProduct,
  onBuyNow,
  onNavigateSell,
  onToast,
}: HomePageProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sort, setSort] = useState('newest');
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    apiFetch<{ categories: Category[] }>('/api/categories')
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    if (selectedCategory !== 'all') params.set('category', selectedCategory);
    params.set('sort', sort);

    apiFetch<{ products: Product[] }>(`/api/products?${params.toString()}`)
      .then((res) => {
        if (!cancelled) setProducts(res.products);
      })
      .catch((err) => {
        if (!cancelled) onToast(err.message || 'Failed to load products', 'error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [search, selectedCategory, sort, onToast]);

  const handleCopyLink = async (product: Product) => {
    const url = getProductShareUrl(product.slug);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(product.id);
      onToast('Product link copied to clipboard.', 'success');
      setTimeout(() => setCopiedId((curr) => (curr === product.id ? null : curr)), 2000);
    } catch {
      onToast(url, 'info');
    }
  };

  const handleShare = async (product: Product) => {
    const url = getProductShareUrl(product.slug);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${product.title} — BravPart`,
          text: `Check out ${product.title} (${formatINR(product.price_inr)}) on BravPart`,
          url,
        });
        return;
      } catch {
        // Fallback to copy if user dismissed native share
      }
    }
    await handleCopyLink(product);
  };

  const scrollToCatalog = () => {
    const el = document.getElementById('bravpart-catalog');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8">
      {/* Storefront Hero */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-8 sm:p-10 lg:col-span-6 dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <p className="text-xs font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
              BravPart Digital Marketplace
            </p>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-balance text-zinc-900 sm:text-4xl lg:text-[42px] lg:leading-[1.12] dark:text-zinc-50">
              Precision digital products crafted by independent creators.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
              Buy and sell verified UI systems, code starter kits, CAD assemblies, technical guides, and studio audio packs in INR with instant protected file delivery.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={scrollToCatalog}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 cursor-pointer dark:bg-blue-500 dark:hover:bg-blue-600"
            >
              Browse Products
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNavigateSell}
              className="inline-flex items-center rounded-lg border border-zinc-200 bg-white px-5 py-3 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              Sell Your Product
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 lg:col-span-6 dark:border-zinc-800 dark:bg-zinc-900">
          <img
            src="/src/assets/images/hero_bravpart_studio_1796030078920.jpg"
            alt="BravPart creative studio workstation showcasing modular digital design grids"
            referrerPolicy="no-referrer"
            className="h-64 w-full object-cover sm:h-80 lg:h-full"
          />
        </div>
      </section>

      {/* Search & Category Workspace Toolbar */}
      <section id="bravpart-catalog" className="mt-12">
        <div className="flex flex-col gap-4 border-b border-zinc-200 pb-6 dark:border-zinc-800">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                Digital Catalog
              </h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                {products.length} {products.length === 1 ? 'verified asset' : 'verified assets'} available for instant download
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1 sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search assets, creators..."
                  aria-label="Search digital products"
                  className="h-10 w-full rounded-lg border border-zinc-200 bg-white pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
              </div>

              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                aria-label="Sort products"
                className="h-10 rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-800 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              >
                <option value="newest">Newest Arrivals</option>
                <option value="popular">Most Purchased</option>
                <option value="rating">Highest Rated</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>
          </div>

          {/* Interactive Category Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1" role="tablist" aria-label="Product categories">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === cat.slug
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="aspect-[4/3] animate-pulse bg-zinc-100 dark:bg-zinc-800" />
                <div className="space-y-3 p-5">
                  <div className="h-3 w-2/5 animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />
                  <div className="h-5 w-4/5 animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />
                  <div className="h-10 w-full animate-pulse rounded bg-zinc-100 dark:bg-zinc-800" />
                </div>
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="mt-8 rounded-xl border border-zinc-200 bg-white px-6 py-16 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <p className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              No matching digital products found
            </p>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Try clearing your search filter or publish the first asset in this category.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('all');
                }}
                className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Reset Filters
              </button>
              <button
                type="button"
                onClick={onNavigateSell}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                Sell a Product
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => {
              const cover = product.images?.[0]?.image_url;
              return (
                <article
                  key={product.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProduct(product.slug)}
                    className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-100 text-left cursor-pointer dark:bg-zinc-950"
                  >
                    <MediaThumb
                      src={cover}
                      alt={product.title}
                      className="h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </button>

                  <div className="flex flex-1 flex-col p-5">
                    {/* Clean unboxed metadata */}
                    <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="truncate font-medium text-zinc-700 dark:text-zinc-300">
                        {product.category_name}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {product.avg_rating > 0 ? product.avg_rating.toFixed(1) : 'New'}
                        {product.review_count > 0 && ` (${product.review_count})`}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenProduct(product.slug)}
                      className="mt-2 text-left font-display text-base font-semibold leading-snug text-zinc-900 hover:text-blue-600 cursor-pointer dark:text-zinc-50 dark:hover:text-blue-400"
                    >
                      {product.title}
                    </button>

                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {product.description}
                    </p>

                    <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-4 dark:border-zinc-800">
                      <div className="min-w-0">
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">Creator</p>
                        <p className="truncate text-sm font-medium text-zinc-800 dark:text-zinc-200">
                          {product.seller_name}
                        </p>
                      </div>
                      <p className="font-mono text-lg font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                        {formatINR(product.price_inr)}
                      </p>
                    </div>

                    {/* Card Action Row */}
                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(product.slug)}
                        className="flex-1 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        View Product
                      </button>
                      <button
                        type="button"
                        onClick={() => onBuyNow(product)}
                        className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 cursor-pointer dark:bg-blue-500 dark:hover:bg-blue-600"
                      >
                        Buy Now
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShare(product)}
                        title="Share product"
                        aria-label={`Share ${product.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyLink(product)}
                        title="Copy product link"
                        aria-label={`Copy link for ${product.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
                      >
                        {copiedId === product.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Marketplace Trust & Architecture Strip */}
      <section className="mt-16 grid grid-cols-1 gap-6 border-t border-zinc-200 pt-12 md:grid-cols-3 dark:border-zinc-800">
        <div>
          <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-50">
            Verified INR Checkout
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Every purchase is verified server-side through Razorpay signature validation before orders unlock digital downloads.
          </p>
        </div>
        <div>
          <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-50">
            Protected Private Storage
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Original product archives are stored outside the public directory and streamed only to verified purchasers.
          </p>
        </div>
        <div>
          <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-50">
            Transparent Creator Payouts
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Track gross sales, platform fees, refunds, and encrypted bank settlements in real time from your Seller Dashboard.
          </p>
        </div>
      </section>
    </div>
  );
}
