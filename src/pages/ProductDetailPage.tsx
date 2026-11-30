import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Share2,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { apiFetch, downloadProtectedFile } from '../lib/api.ts';
import { formatDate, formatFileSize, formatINR, getProductShareUrl } from '../lib/format.ts';
import { MediaThumb } from '../components/MediaThumb.tsx';
import type { Product, Review, User } from '../types.ts';

interface ProductDetailPageProps {
  slug: string;
  user: User | null;
  onBack: () => void;
  onBuyNow: (product: Product) => void;
  onRequireLogin: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ProductDetailPage({
  slug,
  user,
  onBack,
  onBuyNow,
  onRequireLogin,
  onToast,
}: ProductDetailPageProps) {
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [hasPurchased, setHasPurchased] = useState(false);
  const [purchasedOrderId, setPurchasedOrderId] = useState<number | null>(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const loadProduct = async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{
        product: Product;
        reviews: Review[];
        hasPurchased: boolean;
        purchasedOrderId: number | null;
      }>(`/api/products/${encodeURIComponent(slug)}`);
      setProduct(data.product);
      setReviews(data.reviews);
      setHasPurchased(data.hasPurchased);
      setPurchasedOrderId(data.purchasedOrderId);
      setActiveImageIdx(0);
    } catch (err: any) {
      onToast(err.message || 'Product not found', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProduct();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, user?.id]);

  const handleCopy = async () => {
    if (!product) return;
    const url = getProductShareUrl(product.slug);
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    onToast('Product URL copied.', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    if (!product) return;
    const url = getProductShareUrl(product.slug);
    if (navigator.share) {
      try {
        await navigator.share({
          title: product.title,
          text: `Explore ${product.title} on BravPart`,
          url,
        });
        return;
      } catch {
        // fallback
      }
    }
    await handleCopy();
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireLogin();
      return;
    }
    if (!product) return;
    setSubmittingReview(true);
    try {
      await apiFetch(`/api/products/${product.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      });
      setComment('');
      onToast('Review submitted. Thank you!', 'success');
      await loadProduct();
    } catch (err: any) {
      onToast(err.message || 'Could not post review', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDownloadPurchased = async () => {
    if (!product || !purchasedOrderId) return;
    setDownloading(true);
    try {
      await downloadProtectedFile(purchasedOrderId, product.id, product.file_original_name);
      onToast('Download started.', 'success');
    } catch (err: any) {
      onToast(err.message || 'Download failed', 'error');
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-96 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-900" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-16 text-center sm:px-6 lg:px-8">
        <p className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-100">
          Product not found
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Marketplace
        </button>
      </div>
    );
  }

  const images = product.images?.length ? product.images : [];
  const activeImgUrl = images[activeImageIdx]?.image_url || null;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Marketplace
      </button>

      {/* Contiguous Purchase Module */}
      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Cover Image Gallery */}
        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900">
            <MediaThumb
              src={activeImgUrl}
              alt={product.title}
              className="aspect-[4/3] w-full"
            />
          </div>

          {images.length > 1 && (
            <div className="mt-3 flex gap-3">
              {images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`overflow-hidden rounded-lg border-2 cursor-pointer ${
                    idx === activeImageIdx
                      ? 'border-blue-600 dark:border-blue-400'
                      : 'border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  <MediaThumb
                    src={img.image_url}
                    alt={`${product.title} preview ${idx + 1}`}
                    className="h-20 w-28"
                  />
                </button>
              ))}
            </div>
          )}

          {/* Full Product Description */}
          <div className="mt-8 border-t border-zinc-200 pt-8 dark:border-zinc-800">
            <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-50">
              Product Details & Specifications
            </h2>
            <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-zinc-700 dark:text-zinc-300">
              {product.description}
            </p>
          </div>
        </div>

        {/* Right: Sticky Purchase Module */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                {product.category_name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {product.avg_rating > 0 ? product.avg_rating.toFixed(1) : 'New'} ({product.review_count} reviews)
              </span>
            </div>

            <h1 className="mt-3 font-display text-2xl font-bold leading-snug text-zinc-900 dark:text-zinc-50">
              {product.title}
            </h1>

            <div className="mt-4 flex items-baseline justify-between border-y border-zinc-100 py-4 dark:border-zinc-800">
              <span className="text-sm text-zinc-600 dark:text-zinc-400">One-time license</span>
              <span className="font-mono text-3xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                {formatINR(product.price_inr)}
              </span>
            </div>

            {/* Seller Information */}
            <div className="mt-4 flex items-center justify-between text-sm">
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Published by</p>
                <p className="font-semibold text-zinc-900 dark:text-zinc-100">{product.seller_name}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Sales</p>
                <p className="font-mono font-medium tabular-nums text-zinc-800 dark:text-zinc-200">
                  {product.sales_count}
                </p>
              </div>
            </div>

            {/* Included File Info */}
            <div className="mt-4 flex items-center gap-3 rounded-lg bg-zinc-50 p-3 text-xs dark:bg-zinc-950">
              <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                  {product.file_original_name}
                </p>
                <p className="font-mono text-zinc-500 dark:text-zinc-400">
                  {formatFileSize(product.file_size)} · Instant authorized download
                </p>
              </div>
            </div>

            {/* Primary CTA */}
            <div className="mt-6 space-y-2.5">
              {hasPurchased ? (
                <button
                  type="button"
                  onClick={handleDownloadPurchased}
                  disabled={downloading}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  {downloading ? 'Preparing Download...' : 'Download Purchased File'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onBuyNow(product)}
                  className="w-full rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 cursor-pointer dark:bg-blue-500 dark:hover:bg-blue-600"
                >
                  Buy Now · {formatINR(product.price_inr)}
                </button>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-200 px-4 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share Product
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-200 px-4 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Link Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Link
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Protected checkout via Razorpay · Automatically added to My Orders</span>
            </div>
          </div>
        </div>
      </div>

      {/* Customer Reviews Section */}
      <section className="mt-14 border-t border-zinc-200 pt-10 dark:border-zinc-800">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-50">
              Customer Reviews
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Average rating{' '}
              <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                {product.avg_rating > 0 ? product.avg_rating.toFixed(1) : '—'} / 5.0
              </span>{' '}
              based on {product.review_count} {product.review_count === 1 ? 'review' : 'reviews'}
            </p>

            <form onSubmit={handleReviewSubmit} className="mt-6 space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Leave a Review
              </h3>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Rating
                </label>
                <div className="mt-1.5 flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      aria-label={`${n} stars`}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`h-5 w-5 ${
                          n <= rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-zinc-300 dark:text-zinc-700'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Review Comment
                </label>
                <textarea
                  rows={3}
                  required
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share your experience with the digital files and documentation..."
                  className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white p-3 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <button
                type="submit"
                disabled={submittingReview}
                className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 cursor-pointer dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                {user
                  ? submittingReview
                    ? 'Submitting...'
                    : 'Submit Review'
                  : 'Sign In to Review'}
              </button>
            </form>
          </div>

          <div className="space-y-4 lg:col-span-7">
            {reviews.length === 0 ? (
              <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                No reviews yet. Be the first buyer to review this asset.
              </div>
            ) : (
              reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {rev.user_name}
                        </span>
                        {Boolean(rev.verified_purchase) && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Verified Buyer
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {formatDate(rev.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-3.5 w-3.5 ${
                            s <= rev.rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-zinc-300 dark:text-zinc-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                    {rev.comment}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
