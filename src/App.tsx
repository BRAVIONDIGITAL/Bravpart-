import { useCallback, useEffect, useState } from 'react';
import { apiFetch, setAuthToken } from './lib/api.ts';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { RazorpayCheckoutModal } from './components/RazorpayCheckoutModal.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { MyOrdersPage } from './pages/MyOrdersPage.tsx';
import { SellProductPage } from './pages/SellProductPage.tsx';
import { MyProductsPage } from './pages/MyProductsPage.tsx';
import { SellerDashboardPage } from './pages/SellerDashboardPage.tsx';
import { PaymentPayoutPage } from './pages/PaymentPayoutPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { AdminPanelPage } from './pages/AdminPanelPage.tsx';
import { InfoPages } from './pages/InfoPages.tsx';
import type { AppRoute, CheckoutOrderPayload, Product, User } from './types.ts';

function parseLocation(): { route: AppRoute; slug: string } {
  const path = window.location.pathname;
  if (path.startsWith('/product/')) {
    return { route: 'product', slug: decodeURIComponent(path.slice('/product/'.length)) };
  }
  const map: Record<string, AppRoute> = {
    '/': 'home',
    '/orders': 'orders',
    '/sell': 'sell',
    '/my-products': 'my-products',
    '/dashboard': 'dashboard',
    '/payment': 'payment',
    '/profile': 'profile',
    '/admin': 'admin',
    '/terms': 'terms',
    '/privacy': 'privacy',
    '/contact': 'contact',
    '/faq': 'faq',
  };
  return { route: map[path] || 'home', slug: '' };
}

function routeToPath(route: AppRoute, slug?: string): string {
  if (route === 'product' && slug) return `/product/${encodeURIComponent(slug)}`;
  const map: Record<AppRoute, string> = {
    home: '/',
    product: '/',
    orders: '/orders',
    sell: '/sell',
    'my-products': '/my-products',
    dashboard: '/dashboard',
    payment: '/payment',
    profile: '/profile',
    admin: '/admin',
    terms: '/terms',
    privacy: '/privacy',
    contact: '/contact',
    faq: '/faq',
  };
  return map[route];
}

export default function App() {
  const initial = parseLocation();
  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [productSlug, setProductSlug] = useState<string>(initial.slug);
  const [user, setUser] = useState<User | null>(null);
  const [isDark, setIsDark] = useState<boolean>(false);
  const [checkoutOrder, setCheckoutOrder] = useState<CheckoutOrderPayload | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' | 'info' } | null>(
    null
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseLocation();
      setRoute(parsed.route);
      setProductSlug(parsed.slug);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const showToast = useCallback((msg: string, tone: 'success' | 'error' | 'info' = 'info') => {
    setToast({ msg, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3800);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute, slug?: string) => {
    const targetPath = routeToPath(nextRoute, slug);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setRoute(nextRoute);
    if (slug) setProductSlug(slug);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleAuthSuccess = useCallback((token: string, authedUser: User) => {
    setAuthToken(token);
    setUser(authedUser);
  }, []);

  const handleLogout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setUser(null);
    showToast('Signed out securely.', 'info');
    navigate('home');
  }, [navigate, showToast]);

  const handleBuyNow = useCallback(
    async (product: Product) => {
      if (!user) {
        showToast('Please sign in or register to purchase this product.', 'info');
        navigate('profile');
        return;
      }
      if (product.seller_id === user.id) {
        showToast('You cannot purchase your own product.', 'error');
        return;
      }

      try {
        const res = await apiFetch<{ order: CheckoutOrderPayload }>('/api/orders/create', {
          method: 'POST',
          body: JSON.stringify({ productId: product.id }),
        });
        setCheckoutOrder(res.order);
      } catch (err: any) {
        showToast(err.message || 'Unable to start checkout', 'error');
      }
    },
    [user, navigate, showToast]
  );

  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Navbar
        currentRoute={route}
        onNavigate={(r) => navigate(r)}
        user={user}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
      />

      {/* Toast Feedback Banner */}
      {toast && (
        <div
          role="status"
          className={`fixed right-4 bottom-5 z-50 max-w-sm rounded-lg border px-4 py-3 text-xs font-semibold shadow-lg ${
            toast.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
              : toast.tone === 'error'
                ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200'
                : 'border-zinc-200 bg-white text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100'
          }`}
        >
          {toast.msg}
        </div>
      )}

      <main className="flex-1">
        {route === 'home' && (
          <HomePage
            onOpenProduct={(slug) => navigate('product', slug)}
            onBuyNow={handleBuyNow}
            onNavigateSell={() => navigate('sell')}
            onToast={showToast}
          />
        )}

        {route === 'product' && (
          <ProductDetailPage
            slug={productSlug}
            user={user}
            onBack={() => navigate('home')}
            onBuyNow={handleBuyNow}
            onRequireLogin={() => navigate('profile')}
            onToast={showToast}
          />
        )}

        {route === 'orders' && (
          <MyOrdersPage
            user={user}
            onOpenProduct={(slug) => navigate('product', slug)}
            onRequireLogin={() => navigate('profile')}
            onBrowseCatalog={() => navigate('home')}
            onToast={showToast}
          />
        )}

        {route === 'sell' && (
          <SellProductPage
            user={user}
            onRequireLogin={() => navigate('profile')}
            onOpenProduct={(slug) => navigate('product', slug)}
            onGoMyProducts={() => navigate('my-products')}
            onToast={showToast}
          />
        )}

        {route === 'my-products' && (
          <MyProductsPage
            user={user}
            onRequireLogin={() => navigate('profile')}
            onNavigateSell={() => navigate('sell')}
            onOpenProduct={(slug) => navigate('product', slug)}
            onToast={showToast}
          />
        )}

        {route === 'dashboard' && (
          <SellerDashboardPage
            user={user}
            onRequireLogin={() => navigate('profile')}
            onGoPayment={() => navigate('payment')}
            onToast={showToast}
          />
        )}

        {route === 'payment' && (
          <PaymentPayoutPage
            user={user}
            onRequireLogin={() => navigate('profile')}
            onToast={showToast}
          />
        )}

        {route === 'profile' && (
          <ProfilePage
            user={user}
            onAuthSuccess={handleAuthSuccess}
            onUserUpdated={setUser}
            onLogout={handleLogout}
            onGoAdmin={() => navigate('admin')}
            onToast={showToast}
          />
        )}

        {route === 'admin' && (
          <AdminPanelPage
            user={user}
            onAuthSuccess={handleAuthSuccess}
            onToast={showToast}
          />
        )}

        {(route === 'terms' ||
          route === 'privacy' ||
          route === 'contact' ||
          route === 'faq') && <InfoPages page={route} onToast={showToast} />}
      </main>

      <Footer onNavigate={(r) => navigate(r)} />

      <RazorpayCheckoutModal
        order={checkoutOrder}
        onClose={() => setCheckoutOrder(null)}
        onSuccess={(orderNumber) => {
          setCheckoutOrder(null);
          showToast(`Order ${orderNumber} confirmed! Unlocked in My Orders.`, 'success');
          navigate('orders');
        }}
        onFailure={(msg) => {
          setCheckoutOrder(null);
          showToast(msg, 'error');
        }}
      />
    </div>
  );
}
