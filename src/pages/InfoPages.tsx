import { FormEvent, useState } from 'react';
import { apiFetch } from '../lib/api.ts';

interface InfoPagesProps {
  page: 'terms' | 'privacy' | 'contact' | 'faq';
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function InfoPages({ page, onToast }: InfoPagesProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleContact = async (e: FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, subject, message }),
      });
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      onToast(res.message, 'success');
    } catch (err: any) {
      onToast(err.message || 'Could not send message', 'error');
    } finally {
      setSending(false);
    }
  };

  if (page === 'contact') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Contact Us
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Questions about orders, payouts, or licensing? Send a message to the BravPart support desk.
        </p>

        <form
          onSubmit={handleContact}
          className="mt-6 space-y-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Your Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Subject
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Order inquiry, seller payout, or copyright report"
              className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Message
            </label>
            <textarea
              rows={5}
              required
              minLength={10}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-white p-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            {sending ? 'Sending...' : 'Send Message'}
          </button>
        </form>
      </div>
    );
  }

  if (page === 'faq') {
    const faqs = [
      {
        q: 'How are digital files delivered after payment?',
        a: 'Immediately after Razorpay payment signature verification completes on our server, your order status switches to Paid and the product appears in My Orders with a private authorized download button.',
      },
      {
        q: 'What file formats can sellers upload on BravPart?',
        a: 'Sellers can publish PDF documents, ZIP source bundles, PNG/JPG/WebP assets, STEP/STL CAD files, WAV/MP3 audio libraries, and Figma/JSON design kits up to 50 MB.',
      },
      {
        q: 'How are seller earnings and platform fees calculated?',
        a: 'BravPart deducts the configured platform fee (10% default) on each completed INR order. Refunds automatically debit the corresponding net credit from seller balances.',
      },
      {
        q: 'How is my bank account information protected?',
        a: 'Account numbers are encrypted at rest on the server using AES-256-GCM before database storage and are always displayed masked (••••••••1234).',
      },
    ];

    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Frequently Asked Questions
        </h1>
        <div className="mt-6 space-y-4">
          {faqs.map((item) => (
            <div
              key={item.q}
              className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-50">
                {item.q}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (page === 'terms') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-5">
        <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Terms and Conditions
        </h1>
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6 text-sm leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <p>
            <strong>1. Marketplace Licensing:</strong> Digital products sold on BravPart are licensed for commercial or personal use according to each product description. Redistribution or resale of raw source files as competing marketplace listings is prohibited.
          </p>
          <p>
            <strong>2. Payments & Refunds:</strong> All prices are denominated in Indian Rupees (INR ₹). Orders are finalized only upon server-side Razorpay signature verification. Refunds for defective or misrepresented digital files may be issued by administrators.
          </p>
          <p>
            <strong>3. Seller Content Moderation:</strong> Sellers affirm ownership and copyright of all uploaded files and cover photos. BravPart reserves the right to suspend or reject listings violating intellectual property or security policies.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-5">
      <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
        Privacy Policy
      </h1>
      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6 text-sm leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
        <p>
          <strong>1. Account & Identity Data:</strong> We collect your full name and email address upon registration solely to authenticate your account, generate order receipts, and manage seller attribution.
        </p>
        <p>
          <strong>2. Financial & Bank Security:</strong> Sensitive payout bank account numbers and payment gateway secrets are encrypted at rest using AES-256-GCM. Complete bank numbers and Razorpay secret keys are never transmitted to public browser bundles.
        </p>
        <p>
          <strong>3. Audit & Access Controls:</strong> Administrative actions on user accounts, product moderation, refunds, and gateway configurations are recorded in an immutable audit log.
        </p>
      </div>
    </div>
  );
}
