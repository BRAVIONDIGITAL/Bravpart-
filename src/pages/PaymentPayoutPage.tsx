import { FormEvent, useEffect, useState } from 'react';
import { Building2, CheckCircle2, Lock, ShieldAlert, Wallet } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatDate, formatINR } from '../lib/format.ts';
import type { BankAccountInfo, PayoutRecord, User } from '../types.ts';

interface PaymentPayoutPageProps {
  user: User | null;
  onRequireLogin: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function PaymentPayoutPage({
  user,
  onRequireLogin,
  onToast,
}: PaymentPayoutPageProps) {
  const [bank, setBank] = useState<BankAccountInfo | null>(null);
  const [balance, setBalance] = useState(0);
  const [withdrawn, setWithdrawn] = useState(0);
  const [payoutMode, setPayoutMode] = useState('manual_settlement');
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [bankName, setBankName] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [savingBank, setSavingBank] = useState(false);

  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [requestingPayout, setRequestingPayout] = useState(false);

  const loadPaymentData = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{
        bank: BankAccountInfo | null;
        sellerAccount: {
          available_balance_inr: number;
          total_withdrawn_inr: number;
          payout_mode: string;
        };
        payouts: PayoutRecord[];
      }>('/api/seller/bank');
      setBank(res.bank);
      setBalance(res.sellerAccount?.available_balance_inr || 0);
      setWithdrawn(res.sellerAccount?.total_withdrawn_inr || 0);
      setPayoutMode(res.sellerAccount?.payout_mode || 'manual_settlement');
      setPayouts(res.payouts);
    } catch (err: any) {
      onToast(err.message || 'Failed to load payout settings', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPaymentData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Sign in to configure Payment & Payouts
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Connect an encrypted bank payout account and withdraw your earned marketplace balance in INR.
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

  const handleSaveBank = async (e: FormEvent) => {
    e.preventDefault();
    if (accountNumber !== confirmAccountNumber) {
      onToast('Account numbers do not match.', 'error');
      return;
    }
    setSavingBank(true);
    try {
      await apiFetch('/api/seller/bank', {
        method: 'POST',
        body: JSON.stringify({
          bankName,
          accountHolderName,
          accountNumber,
          confirmAccountNumber,
          ifscCode,
        }),
      });
      setAccountNumber('');
      setConfirmAccountNumber('');
      onToast('Bank account encrypted and saved.', 'success');
      await loadPaymentData();
    } catch (err: any) {
      onToast(err.message || 'Could not save bank details', 'error');
    } finally {
      setSavingBank(false);
    }
  };

  const handleRequestPayout = async (e: FormEvent) => {
    e.preventDefault();
    setRequestingPayout(true);
    try {
      const res = await apiFetch<{ referenceId: string }>('/api/seller/payouts', {
        method: 'POST',
        body: JSON.stringify({ amountInr: Number(withdrawAmount) }),
      });
      setWithdrawAmount('');
      onToast(`Payout request ${res.referenceId} submitted.`, 'success');
      await loadPaymentData();
    } catch (err: any) {
      onToast(err.message || 'Could not request payout', 'error');
    } finally {
      setRequestingPayout(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="border-b border-zinc-200 pb-6 dark:border-zinc-800">
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Payment & Payout Settings
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Bank numbers are encrypted at rest with AES-256-GCM and masked across all interfaces.
        </p>
      </div>

      {loading ? (
        <div className="mt-6 h-56 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-900" />
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: Bank Connection Form */}
          <div className="space-y-6 lg:col-span-7">
            {bank && (
              <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {bank.bankName}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {bank.accountHolderName} · IFSC: <span className="font-mono">{bank.ifscCode}</span>
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    Connected
                  </span>
                </div>
                <p className="mt-3 font-mono text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  Account: {bank.maskedAccountNumber}
                </p>
              </div>
            )}

            <form
              onSubmit={handleSaveBank}
              className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">
                  {bank ? 'Update Payout Bank Account' : 'Connect Bank Account'}
                </h2>
                <span className="inline-flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <Lock className="h-3.5 w-3.5" /> AES-256 Encrypted
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. HDFC Bank"
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Account Holder Name
                  </label>
                  <input
                    type="text"
                    required
                    value={accountHolderName}
                    onChange={(e) => setAccountHolderName(e.target.value)}
                    placeholder="As per bank records"
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Account Number
                  </label>
                  <input
                    type="password"
                    required
                    minLength={9}
                    maxLength={18}
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="9–18 digits"
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Confirm Account Number
                  </label>
                  <input
                    type="text"
                    required
                    minLength={9}
                    maxLength={18}
                    value={confirmAccountNumber}
                    onChange={(e) => setConfirmAccountNumber(e.target.value)}
                    placeholder="Re-enter account number"
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  IFSC Code
                </label>
                <input
                  type="text"
                  required
                  value={ifscCode}
                  onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                  placeholder="e.g. HDFC0001234"
                  className="mt-1.5 h-10 w-full max-w-xs rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm uppercase dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingBank}
                  className="rounded-lg bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 cursor-pointer dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  {savingBank ? 'Encrypting & Saving...' : 'Save Encrypted Bank Details'}
                </button>
              </div>
            </form>

            {/* Razorpay Route Compliance Notice */}
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
              <div className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
                <ShieldAlert className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                Payout Settlement Architecture ({payoutMode.replace('_', ' ')})
              </div>
              <p className="mt-1.5">
                Standard Razorpay merchant keys process buyer collections only. Automated split transfers require an activated Razorpay Route / Linked Account onboarding; otherwise payouts are queued for verified NEFT/IMPS settlement by the BravPart finance team.
              </p>
            </div>
          </div>

          {/* Right: Payout Balance & History */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Available Payout Balance
                </span>
                <Wallet className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                {formatINR(balance)}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Total withdrawn to date: <span className="font-mono">{formatINR(withdrawn)}</span>
              </p>

              <form onSubmit={handleRequestPayout} className="mt-5 space-y-3 border-t border-zinc-100 pt-5 dark:border-zinc-800">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Withdraw Amount (Min ₹100)
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={100}
                    max={Math.max(100, balance)}
                    step="1"
                    required
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder="500"
                    className="h-10 flex-1 rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                  <button
                    type="submit"
                    disabled={requestingPayout || !bank || balance < 100}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    {requestingPayout ? 'Requesting...' : 'Request Payout'}
                  </button>
                </div>
                {!bank && (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    Connect a bank account on the left before requesting a withdrawal.
                  </p>
                )}
              </form>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <div className="border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
                <h2 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50">
                  Payout History
                </h2>
              </div>
              {payouts.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No payout requests submitted yet.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {payouts.map((po) => (
                    <div key={po.id} className="flex items-center justify-between px-5 py-3.5 text-xs">
                      <div>
                        <p className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                          {po.reference_id}
                        </p>
                        <p className="text-zinc-500 dark:text-zinc-400">{formatDate(po.created_at)}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                          {formatINR(po.amount_inr)}
                        </p>
                        <p className="capitalize text-zinc-500 dark:text-zinc-400">{po.status}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
