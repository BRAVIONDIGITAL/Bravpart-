import type { AppRoute } from '../types.ts';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="mt-20 border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-1">
            <span className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              BravPart
            </span>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Curated digital products marketplace for designers, developers, engineers, and technical authors across India.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-wider text-zinc-900 uppercase dark:text-zinc-100">
              Marketplace
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
              <li>
                <button type="button" onClick={() => onNavigate('home')} className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer">
                  Browse Catalog
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('sell')} className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer">
                  Sell Digital Products
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('orders')} className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer">
                  My Orders & Downloads
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('dashboard')} className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer">
                  Seller Analytics
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-wider text-zinc-900 uppercase dark:text-zinc-100">
              Support & Legal
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
              <li>
                <button type="button" onClick={() => onNavigate('faq')} className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer">
                  Frequently Asked Questions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('contact')} className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer">
                  Contact Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('terms')} className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer">
                  Terms & Conditions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer">
                  Privacy Policy
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-wider text-zinc-900 uppercase dark:text-zinc-100">
              Governance
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
              <li>
                <button type="button" onClick={() => onNavigate('payment')} className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer">
                  Payout Settings
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('admin')} className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer">
                  Administrator Console
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-zinc-200 pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center dark:border-zinc-800 dark:text-zinc-400">
          <p>© {new Date().getFullYear()} BravPart Digital Marketplace. All prices in INR (₹).</p>
          <p>Protected file delivery · Encrypted payout storage · Server-verified checkout</p>
        </div>
      </div>
    </footer>
  );
}
