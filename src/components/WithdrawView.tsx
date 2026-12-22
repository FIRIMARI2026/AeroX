import { useEffect, useState, useCallback } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import {
  MIN_WITHDRAW_TOKENS,
  TOKEN_PRICE_UZS,
  formatNum,
  formatUzs,
  type PublicUser,
  type WithdrawalRecord,
} from '../shared/catalog';
import { apiFetch, ApiError } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { APP_IMAGES } from '../lib/visuals';
import { SafeImage } from './SafeImage';

interface WithdrawViewProps {
  user: PublicUser | null;
  onUserUpdate: (u: PublicUser) => void;
  onOpenAuth: () => void;
}

const STATUS_STYLE: Record<WithdrawalRecord['status'], { label: string; cls: string }> = {
  PENDING: { label: 'Kutilmoqda', cls: 'text-amber-700' },
  APPROVED: { label: 'Tasdiqlangan', cls: 'text-emerald-700' },
  REJECTED: { label: 'Rad etilgan (qaytarildi)', cls: 'text-red-700' },
};

export function WithdrawView({ user, onUserUpdate, onOpenAuth }: WithdrawViewProps) {
  const { t } = useI18n();
  const [amount, setAmount] = useState(String(MIN_WITHDRAW_TOKENS));
  const [destination, setDestination] = useState('');
  const [history, setHistory] = useState<WithdrawalRecord[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadHistory = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<{ withdrawals: WithdrawalRecord[] }>('/api/withdrawals/me');
      setHistory(data.withdrawals);
    } catch {
      // ignore cleanly
    }
  }, [user]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  if (!user) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">{t('w_guest_title')}</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">{t('w_guest_desc')}</p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
        >
          {t('btn_login_register')}
        </button>
      </div>
    );
  }

  const parsedAmount = Math.max(0, Math.floor(Number(amount) || 0));
  const quarantined =
    user.fraud_status === 'UNDER_REVIEW' ||
    user.fraud_status === 'CONFIRMED_FRAUD' ||
    (user.banned_until !== null && user.banned_until > Date.now());

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ user: PublicUser; withdrawal: WithdrawalRecord }>('/api/withdrawals', {
        method: 'POST',
        body: { amount_tokens: parsedAmount, destination: destination.trim() },
      });
      onUserUpdate(res.user);
      setDestination('');
      setFeedback({
        kind: 'ok',
        text: `So‘rov qabul qilindi: ${formatNum(res.withdrawal.amount_tokens)} tok (${formatUzs(
          res.withdrawal.amount_tokens
        )}). Admin tasdig‘ini kutmoqda.`,
      });
      await loadHistory();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'So‘rov yuborishda xatolik.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Vibrant Finance Payout Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-slate-200 min-h-[144px] flex flex-col justify-end bg-slate-900">
        <div className="absolute inset-0">
          <SafeImage
            src={APP_IMAGES.hallFinance}
            alt={t('w_hero_badge')}
            fallbackGradient="from-emerald-800 to-teal-600"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-emerald-950/90 via-emerald-900/70 to-teal-900/35" />
        </div>
        <div className="relative p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3 text-white">
          <div className="space-y-1">
            <p className="text-xs font-medium text-emerald-300">{t('w_hero_badge')}</p>
            <p className="text-2xl font-mono font-bold tabular-nums">
              {formatNum(user.withdrawable_tokens)} tok
            </p>
            <p className="text-xs font-mono text-emerald-100 tabular-nums">
              {formatUzs(user.withdrawable_tokens)} · min {formatNum(MIN_WITHDRAW_TOKENS)} tok
            </p>
          </div>
          <p className="text-xs text-white/85">{t('ldg_withdraw_bal')}</p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="w-amount" className="text-xs font-semibold text-slate-700">
                {t('w_amount_label', { min: formatNum(MIN_WITHDRAW_TOKENS) })}
              </label>
              <input
                id="w-amount"
                type="number"
                min={MIN_WITHDRAW_TOKENS}
                step={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
              <p className="text-xs font-mono text-slate-500 tabular-nums">
                {t('w_in_uzs')}: {formatNum(parsedAmount * TOKEN_PRICE_UZS)} UZS
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="w-dest" className="text-xs font-semibold text-slate-700">
                {t('w_dest_label')}
              </label>
              <input
                id="w-dest"
                type="text"
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="8600 **** **** 1234"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            {quarantined && (
              <div className="flex items-start gap-2 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
                <span>{t('w_quarantine_warn', { status: user.fraud_status })}</span>
              </div>
            )}

            {feedback && (
              <div
                className={`flex items-start gap-2 p-3.5 border rounded-xl text-xs ${
                  feedback.kind === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {feedback.kind === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-700" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || quarantined || user.withdrawable_tokens < MIN_WITHDRAW_TOKENS}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {t('w_submit')}
            </button>
          </form>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-slate-200">
            <h3 className="text-base font-bold text-slate-900">{t('w_history_title')}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{t('w_history_sub')}</p>
          </div>

          {history.length === 0 ? (
            <div className="py-12 px-5 text-center text-sm text-slate-500">{t('w_empty')}</div>
          ) : (
            <>
              {/* Mobile cards */}
              <div className="md:hidden divide-y divide-slate-100">
                {history.map((w) => {
                  const stLabel =
                    w.status === 'PENDING'
                      ? t('w_st_pending')
                      : w.status === 'APPROVED'
                        ? t('w_st_approved')
                        : t('w_st_rejected');
                  return (
                    <div key={w.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-slate-900">
                          {formatNum(w.amount_tokens)} tok · {formatNum(w.amount_uzs)} UZS
                        </p>
                        <p className="font-mono text-slate-500 mt-0.5">{w.destination_masked}</p>
                      </div>
                      <span className={`font-semibold shrink-0 ${STATUS_STYLE[w.status].cls}`}>
                        {stLabel}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4 whitespace-nowrap">ID</th>
                      <th className="py-2.5 px-4 whitespace-nowrap text-right">{t('ldg_col_token')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap text-right">UZS</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{t('w_col_account')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{t('ldg_col_status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {history.map((w) => {
                      const stLabel =
                        w.status === 'PENDING'
                          ? t('w_st_pending')
                          : w.status === 'APPROVED'
                            ? t('w_st_approved')
                            : t('w_st_rejected');
                      return (
                        <tr key={w.id}>
                          <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{w.id}</td>
                          <td className="py-3 px-4 font-mono font-semibold text-right tabular-nums whitespace-nowrap">
                            {formatNum(w.amount_tokens)}
                          </td>
                          <td className="py-3 px-4 font-mono text-right tabular-nums whitespace-nowrap text-slate-600">
                            {formatNum(w.amount_uzs)}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                            {w.destination_masked}
                          </td>
                          <td className={`py-3 px-4 font-medium whitespace-nowrap ${STATUS_STYLE[w.status].cls}`}>
                            {stLabel}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
