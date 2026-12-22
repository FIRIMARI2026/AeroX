import { useEffect, useState, useCallback } from 'react';
import { RefreshCw, ShieldCheck, AlertCircle, Lock, KeyRound, Eye, EyeOff, Loader2, Copy, Check, ExternalLink, LogOut } from 'lucide-react';
import {
  formatNum,
  formatUzs,
  type LedgerEntry,
  type PaymentMethod,
  type PaymentOrder,
  type PaymentSettings,
  type PublicUser,
  type TokenPackage,
} from '../shared/catalog';
import { apiFetch, ApiError } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { APP_IMAGES } from '../lib/visuals';
import { SafeImage } from './SafeImage';

interface LedgerViewProps {
  user: PublicUser | null;
  paymentSettings: PaymentSettings;
  tokenPackages: TokenPackage[];
  onUserUpdate: (u: PublicUser) => void;
  onOpenAuth: () => void;
  onLogout?: () => void;
}

interface IntegrityInfo {
  valid: boolean;
  checked: number;
  brokenAtSeq: number | null;
  headHash: string;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const TYPE_LABELS: Record<LedgerEntry['type'], string> = {
  REGISTER: 'Ro‘yxatdan o‘tish',
  TOKEN_PURCHASE: 'Parolli token xaridi',
  AI_USAGE: 'AI ishlatish',
  WITHDRAW_REQUEST: 'Yechish so‘rovi',
  WITHDRAW_APPROVE: 'Yechish tasdiqlandi',
  WITHDRAW_REJECT_REFUND: 'Yechish qaytarildi',
  VAULT_LOCK: 'G‘aznaga qulflandi',
  VAULT_REFUND: 'G‘aznadan qaytarildi',
  FRAUD_STATUS_CHANGE: 'Holat yangilandi',
  COMPETITION_PRIZE: 'TOP-5 mukofoti',
  ADMIN_GRANT: 'Admin amali',
};

const FRAUD_LABEL: Record<PublicUser['fraud_status'], { text: string; cls: string }> = {
  NORMAL: { text: 'NORMAL', cls: 'text-emerald-700' },
  CLEARED: { text: 'CLEARED (tozalangan)', cls: 'text-blue-700' },
  UNDER_REVIEW: { text: 'UNDER_REVIEW (tekshiruvda)', cls: 'text-amber-700' },
  CONFIRMED_FRAUD: { text: 'CONFIRMED_FRAUD (bloklangan)', cls: 'text-red-700' },
};

export function LedgerView({ user, paymentSettings, tokenPackages, onUserUpdate, onOpenAuth, onLogout }: LedgerViewProps) {
  const { t } = useI18n();
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [integrity, setIntegrity] = useState<IntegrityInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [tokenPassword, setTokenPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [refundBusy, setRefundBusy] = useState(false);
  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [orderTokens, setOrderTokens] = useState('50');
  const [orderMethod, setOrderMethod] = useState<PaymentMethod>('CLICK');
  const [payerRef, setPayerRef] = useState('');
  const [orderBusy, setOrderBusy] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadLedger = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [ldg, pay] = await Promise.all([
        apiFetch<{ entries: LedgerEntry[]; integrity: IntegrityInfo }>('/api/ledger/me'),
        apiFetch<{ orders: PaymentOrder[] }>('/api/payments/me'),
      ]);
      setEntries(ldg.entries);
      setIntegrity(ldg.integrity);
      setOrders(pay.orders);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Ledgerni yuklashda xatolik.',
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  const selectedPackage = tokenPackages.find((p) => p.id === selectedPackageId) ?? null;
  const displayOrderUzs = selectedPackage
    ? selectedPackage.price_uzs
    : Math.max(0, Math.floor(Number(orderTokens) || 0)) * 1250;

  async function handleCopyPersonalId() {
    if (!user?.public_id) return;
    try {
      await navigator.clipboard.writeText(user.public_id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1600);
    } catch {
      // ignore
    }
  }

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    const tokens = selectedPackage ? selectedPackage.tokens : Math.floor(Number(orderTokens) || 0);
    if (tokens < 1) {
      setFeedback({ kind: 'err', text: 'Kamida 1 token kiriting.' });
      return;
    }
    setOrderBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ order: PaymentOrder }>('/api/payments/orders', {
        method: 'POST',
        body: {
          tokens,
          package_id: selectedPackage?.id || undefined,
          method: orderMethod,
          payer_reference: payerRef.trim(),
          delivery_mode: 'DIRECT_CREDIT',
        },
      });
      setPayerRef('');
      setFeedback({
        kind: 'ok',
        text: `Buyurtma yaratildi (${res.order.order_no}): ${formatNum(res.order.tokens)} tok · ${formatNum(res.order.amount_uzs)} UZS. To‘lov tasdiqlangach balansingizga tushadi.`,
      });
      await loadLedger();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Buyurtma yaratishda xatolik.',
      });
    } finally {
      setOrderBusy(false);
    }
  }

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = tokenPassword.trim();
    if (!cleaned) {
      setFeedback({ kind: 'err', text: 'Iltimos, parolli token kodini kiriting.' });
      return;
    }
    setRedeemBusy(true);
    setFeedback(null);
    try {
      const data = await apiFetch<{
        user: PublicUser;
        redeemed: { serial: string; tokens: number; price_uzs: number };
      }>('/api/tokens/redeem', {
        method: 'POST',
        body: { password: cleaned },
      });
      onUserUpdate(data.user);
      setTokenPassword('');
      setFeedback({
        kind: 'ok',
        text: `${data.redeemed.serial} muvaffaqiyatli faollashtirildi: +${formatNum(data.redeemed.tokens)} token (${formatUzs(data.redeemed.tokens)}).`,
      });
      await loadLedger();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Token parolini faollashtirishda xatolik.',
      });
    } finally {
      setRedeemBusy(false);
    }
  }

  async function handleVaultRefund() {
    setRefundBusy(true);
    setFeedback(null);
    try {
      const data = await apiFetch<{ user: PublicUser; refunded_tokens: number }>('/api/vault/refund', {
        method: 'POST',
      });
      onUserUpdate(data.user);
      setFeedback({
        kind: 'ok',
        text: `G‘aznadan +${formatNum(data.refunded_tokens)} token active_tokens hisobiga qaytarildi.`,
      });
      await loadLedger();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Qaytarish rad etildi.',
      });
    } finally {
      setRefundBusy(false);
    }
  }

  if (!user) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">{t('ldg_guest_title')}</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">{t('ldg_guest_desc')}</p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {t('btn_login_register')}
        </button>
      </div>
    );
  }

  const now = Date.now();
  const statusInfo = FRAUD_LABEL[user.fraud_status];
  const quarantineRemainingDays =
    user.banned_until && user.banned_until > now
      ? Math.ceil((user.banned_until - now) / (24 * 60 * 60 * 1000))
      : 0;
  const canRefund =
    user.vault_locked_tokens > 0 &&
    user.vault_owner_id === user.id &&
    user.fraud_status === 'CLEARED' &&
    user.banned_until !== null &&
    now >= user.banned_until;

  return (
    <div className="space-y-6">
      {/* Vibrant Vault Banner & Personal ID */}
      <section className="relative rounded-2xl overflow-hidden border border-slate-200 min-h-[148px] flex flex-col justify-end bg-slate-900">
        <div className="absolute inset-0">
          <SafeImage
            src={APP_IMAGES.vaultShield}
            alt={t('ldg_hero_badge')}
            fallbackGradient="from-slate-900 via-emerald-900 to-teal-700"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-900/70 to-emerald-950/45" />
        </div>
        <div className="relative p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-white">
          <div className="space-y-1">
            <p className="text-xs font-medium text-emerald-300">{t('ldg_hero_badge')}</p>
            <p className="text-xs text-slate-300">{t('ldg_personal_id')}</p>
            <p className="text-2xl font-mono font-bold tabular-nums tracking-wider">{user.public_id}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyPersonalId}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedId ? t('ldg_copied_id') : t('ldg_copy_id')}
            </button>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="lg:hidden min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t('btn_logout')}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Three separate colorful user accounts */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
        <div className="p-5 sm:p-6 rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50 to-cyan-50 space-y-1">
          <p className="text-xs font-semibold text-blue-700">{t('ldg_active_bal')}</p>
          <p className="text-2xl font-mono font-bold text-slate-900 tabular-nums">
            {formatNum(user.active_tokens)} tok
          </p>
          <p className="text-xs font-mono text-slate-600 tabular-nums">{formatUzs(user.active_tokens)}</p>
        </div>
        <div className="p-5 sm:p-6 rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 to-teal-50 space-y-1">
          <p className="text-xs font-semibold text-emerald-700">{t('ldg_withdraw_bal')}</p>
          <p className="text-2xl font-mono font-bold text-slate-900 tabular-nums">
            {formatNum(user.withdrawable_tokens)} tok
          </p>
          <p className="text-xs font-mono text-slate-600 tabular-nums">
            {formatUzs(user.withdrawable_tokens)} · min 1,000 tok
          </p>
        </div>
        <div className="p-5 sm:p-6 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-orange-50 space-y-1">
          <p className="text-xs font-semibold text-amber-700">{t('ldg_vault_bal')}</p>
          <p className="text-2xl font-mono font-bold text-slate-900 tabular-nums">
            {formatNum(user.vault_locked_tokens)} tok
          </p>
          <p className="text-xs text-slate-600 font-mono tabular-nums">
            {t('ldg_owner')}: {user.vault_owner_id ?? t('ldg_none')}
          </p>
        </div>
      </section>

      {/* Account Compliance & Vault Refund Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="text-slate-500">{t('ldg_status_label')}</span>
            <span className={`font-semibold ${statusInfo.cls}`}>{user.fraud_status}</span>
            {user.banned_until && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="text-slate-600 tabular-nums">
                  {t('ldg_quarantine_until')}: {new Date(user.banned_until).toLocaleDateString()}{' '}
                  {quarantineRemainingDays > 0 ? t('ldg_days_left', { n: quarantineRemainingDays }) : t('ldg_expired')}
                </span>
              </>
            )}
          </div>
          <p className="text-xs text-slate-500">{t('ldg_refund_rule')}</p>
        </div>

        {user.vault_locked_tokens > 0 && (
          <button
            type="button"
            disabled={refundBusy}
            onClick={handleVaultRefund}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              canRefund
                ? 'bg-slate-900 text-white hover:bg-slate-800'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {refundBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
            {t('ldg_check_refund')}
          </button>
        )}
      </section>

      {feedback && (
        <div
          className={`flex items-start gap-2.5 p-3.5 border rounded-lg text-sm ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.kind === 'ok' ? (
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Paid Token Password Redemption */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900">{t('ldg_redeem_title')}</h2>
          <p className="text-xs text-slate-500">{t('ldg_redeem_desc')}</p>
        </div>

        <form onSubmit={handleRedeem} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type={showPassword ? 'text' : 'password'}
              value={tokenPassword}
              onChange={(e) => setTokenPassword(e.target.value)}
              placeholder={t('ldg_redeem_ph')}
              autoComplete="off"
              className="w-full pl-9 pr-10 py-2.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label="toggle"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <button
            type="submit"
            disabled={redeemBusy}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {redeemBusy && <Loader2 className="w-4 h-4 animate-spin" />}
            {t('ldg_redeem_btn')}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 space-y-3">
          <p className="text-xs font-medium text-slate-500">{t('ldg_packages_title')}</p>
          {tokenPackages.length === 0 ? (
            <p className="text-xs text-slate-500">{t('ldg_packages_empty')}</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {tokenPackages.map((pkg) => {
                const isSelected = selectedPackageId === pkg.id;
                return (
                  <div
                    key={pkg.id}
                    className={`p-4 border rounded-lg flex flex-col justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-slate-900 border-slate-900 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold truncate">{pkg.name}</p>
                        <p className="text-sm font-mono font-semibold tabular-nums whitespace-nowrap">
                          {formatNum(pkg.tokens)} tok
                        </p>
                      </div>
                      <p className={`text-xs font-mono tabular-nums ${isSelected ? 'text-slate-200' : 'text-slate-700'}`}>
                        {formatNum(pkg.price_uzs)} UZS
                      </p>
                      {pkg.description && (
                        <p className={`text-xs leading-snug ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                          {pkg.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/30">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPackageId(pkg.id);
                          setOrderTokens(String(pkg.tokens));
                        }}
                        className={`text-xs font-medium cursor-pointer hover:underline ${
                          isSelected ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {isSelected ? t('ldg_pkg_selected') : t('ldg_pkg_select')}
                      </button>
                      {pkg.buy_url && isSafeHttpUrl(pkg.buy_url) && (
                        <a
                          href={pkg.buy_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-1 text-xs font-medium hover:underline ${
                            isSelected ? 'text-blue-200' : 'text-blue-700'
                          }`}
                        >
                          {t('ldg_pkg_pay')}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Real UZS Payment Order Checkout */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">{t('ldg_order_title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('ldg_order_desc')}</p>
        </div>

        <div className="p-6 space-y-5">
          {(paymentSettings.card_number || paymentSettings.click_url || paymentSettings.payme_url || paymentSettings.support_contact) && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <p className="text-slate-500">{t('ldg_receiver')}</p>
                <p className="font-semibold text-slate-900 mt-0.5">{paymentSettings.receiver_name || 'AeroX'}</p>
              </div>
              {paymentSettings.card_number && (
                <div>
                  <p className="text-slate-500">{t('ldg_card')}</p>
                  <p className="font-mono font-semibold text-slate-900 mt-0.5">{paymentSettings.card_number}</p>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                {paymentSettings.click_url && (
                  <a
                    href={paymentSettings.click_url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-blue-700 hover:underline"
                  >
                    {t('ldg_pay_click')}
                  </a>
                )}
                {paymentSettings.payme_url && (
                  <a
                    href={paymentSettings.payme_url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-blue-700 hover:underline"
                  >
                    {t('ldg_pay_payme')}
                  </a>
                )}
                {paymentSettings.support_contact && (
                  <span className="text-slate-600">{paymentSettings.support_contact}</span>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleCreateOrder} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-3 space-y-1">
              <label htmlFor="ord-tok" className="text-xs font-medium text-slate-700">
                {t('ldg_tok_amount')}
              </label>
              <input
                id="ord-tok"
                type="number"
                min={1}
                max={100000}
                required
                value={orderTokens}
                onChange={(e) => {
                  setOrderTokens(e.target.value);
                  setSelectedPackageId('');
                }}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div className="sm:col-span-3 space-y-1">
              <label htmlFor="ord-method" className="text-xs font-medium text-slate-700">
                {t('ldg_pay_method')}
              </label>
              <select
                id="ord-method"
                value={orderMethod}
                onChange={(e) => setOrderMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="CLICK">Click</option>
                <option value="PAYME">Payme</option>
                <option value="UZCARD_HUMO">Uzcard / Humo</option>
                <option value="BANK_CASH">Bank / Cash</option>
              </select>
            </div>
            <div className="sm:col-span-4 space-y-1">
              <label htmlFor="ord-ref" className="text-xs font-medium text-slate-700">
                {t('ldg_ref_note')}
              </label>
              <input
                id="ord-ref"
                type="text"
                required
                value={payerRef}
                onChange={(e) => setPayerRef(e.target.value)}
                placeholder={t('ldg_ref_ph')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={orderBusy}
                className="w-full py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {orderBusy ? '...' : t('ldg_order_btn')}
              </button>
            </div>
          </form>

          <p className="text-xs font-mono text-slate-500 tabular-nums">
            {t('ldg_to_pay')}: {formatNum(displayOrderUzs)} UZS
            {selectedPackage ? ` · ${t('ldg_pkg_label')}: ${selectedPackage.name}` : ''}
          </p>
        </div>

        {orders.length > 0 && (
          <div className="border-t border-slate-200 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">{t('ldg_col_order')}</th>
                  <th className="py-2.5 px-4">{t('ldg_col_method')}</th>
                  <th className="py-2.5 px-4 text-right">{t('ldg_col_token')}</th>
                  <th className="py-2.5 px-4 text-right">{t('ldg_col_sum')}</th>
                  <th className="py-2.5 px-4">{t('ldg_col_note')}</th>
                  <th className="py-2.5 px-4 text-right">{t('ldg_col_status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 px-4 font-mono font-medium text-slate-900">{o.order_no}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-600">{o.method}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatNum(o.tokens)}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatNum(o.amount_uzs)} UZS</td>
                    <td className="py-2.5 px-4 text-slate-600 truncate max-w-[180px]">{o.payer_reference}</td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono font-medium ${
                        o.status === 'PAID'
                          ? 'text-emerald-700'
                          : o.status === 'PENDING'
                            ? 'text-amber-700'
                            : 'text-red-700'
                      }`}
                    >
                      {o.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Append-Only Ledger Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{t('ldg_ledger_title')}</h2>
            {integrity && (
              <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                {t('ldg_chain_status')}{' '}
                <span className={integrity.valid ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                  {integrity.valid ? t('ldg_chain_ok') : t('ldg_chain_broken', { seq: integrity.brokenAtSeq ?? 0 })}
                </span>{' '}
                · {t('ldg_records', { n: integrity.checked })} · head {integrity.headHash.slice(0, 10)}...
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={loadLedger}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {t('btn_refresh')}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4 whitespace-nowrap">#</th>
                <th className="py-2.5 px-4 whitespace-nowrap">{t('ldg_col_action')}</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Active</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Withdrawable</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Vault</th>
                <th className="py-2.5 px-4">Audit log</th>
                <th className="py-2.5 px-4 whitespace-nowrap">SHA-256 hash</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">{t('ldg_col_time')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 px-4 text-center text-slate-500">
                    {t('ldg_empty')}
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {entry.seq}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {TYPE_LABELS[entry.type]}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-mono tabular-nums text-right whitespace-nowrap ${
                        entry.delta_active > 0
                          ? 'text-emerald-700'
                          : entry.delta_active < 0
                            ? 'text-red-700'
                            : 'text-slate-400'
                      }`}
                    >
                      {entry.delta_active > 0 ? `+${entry.delta_active}` : entry.delta_active}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-mono tabular-nums text-right whitespace-nowrap ${
                        entry.delta_withdrawable > 0
                          ? 'text-emerald-700'
                          : entry.delta_withdrawable < 0
                            ? 'text-red-700'
                            : 'text-slate-400'
                      }`}
                    >
                      {entry.delta_withdrawable > 0
                        ? `+${entry.delta_withdrawable}`
                        : entry.delta_withdrawable}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-mono tabular-nums text-right whitespace-nowrap ${
                        entry.delta_vault > 0
                          ? 'text-amber-700'
                          : entry.delta_vault < 0
                            ? 'text-blue-700'
                            : 'text-slate-400'
                      }`}
                    >
                      {entry.delta_vault > 0 ? `+${entry.delta_vault}` : entry.delta_vault}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 max-w-xs truncate" title={entry.audit_log}>
                      {entry.audit_log}
                    </td>
                    <td
                      className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap"
                      title={entry.hash}
                    >
                      {entry.hash.slice(0, 12)}...
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-500 text-right tabular-nums whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleString('uz-UZ', {
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
