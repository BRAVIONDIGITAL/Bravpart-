import { useState } from 'react';
import { Menu, Moon, Sun, X, ShieldCheck } from 'lucide-react';
import type { AppRoute, User } from '../types.ts';

interface NavbarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  user: User | null;
  isDark: boolean;
  onToggleTheme: () => void;
}

const NAV_ITEMS: { route: AppRoute; label: string }[] = [
  { route: 'home', label: 'Home' },
  { route: 'orders', label: 'My Orders' },
  { route: 'sell', label: 'Sell Products' },
  { route: 'my-products', label: 'My Products' },
  { route: 'dashboard', label: 'My Dashboard' },
  { route: 'payment', label: 'Payment' },
  { route: 'profile', label: 'Profile' },
];

export function Navbar({
  currentRoute,
  onNavigate,
  user,
  isDark,
  onToggleTheme,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (route: AppRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-zinc-200 bg-white/95 backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-950/95">
      <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-display text-xl font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 cursor-pointer dark:text-zinc-50"
        >
          BravPart
        </button>

        {/* Zone 2: Primary Single-Line Navigation */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-5 xl:gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const active =
              currentRoute === item.route ||
              (item.route === 'home' && currentRoute === 'product');
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[19px] h-0.5 bg-blue-600 dark:bg-blue-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme Switch & Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 transition-colors hover:bg-zinc-100 cursor-pointer dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                currentRoute === 'admin'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-zinc-200 text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNav(user ? 'sell' : 'profile')}
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-700 cursor-pointer dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            {user ? 'Publish Asset' : 'Sign In'}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 lg:hidden cursor-pointer dark:border-zinc-800 dark:text-zinc-300"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-b border-zinc-200 bg-white px-4 py-4 shadow-lg lg:hidden dark:border-zinc-800 dark:bg-zinc-950">
          <div className="grid grid-cols-2 gap-2">
            {NAV_ITEMS.map((item) => {
              const active = currentRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleNav(item.route)}
                  className={`flex min-h-[44px] items-center rounded-lg px-3.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className="flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 text-left text-sm font-medium text-zinc-700 hover:bg-zinc-100 cursor-pointer dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Admin Panel
            </button>
          )}
          </div>
          {!user && (
            <button
              type="button"
              onClick={() => handleNav('profile')}
              className="mt-3 w-full min-h-[44px] rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
            >
              Sign In / Create Account
            </button>
          )}
        </div>
      )}
    </header>
  );
}
