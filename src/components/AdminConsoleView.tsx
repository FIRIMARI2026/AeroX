import { useEffect, useState } from 'react';
import {
  Shield,
  Users,
  TrendingUp,
  Briefcase,
  History,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  ShoppingBag,
  Trash2,
  EyeOff,
  Lock,
  Receipt,
  Vault,
} from 'lucide-react';
import {
  ADMIN_RESERVE_DEFAULT_TOKENS,
  TOKEN_PRICE_UZS,
  formatCardDigits,
  formatExpiryInput,
  formatNum,
  isValidCardExpiry,
  type AdminAuditLog,
  type AdminDbMasterLock,
  type AdminPayoutSettings,
  type AiMetricRecord,
  type CustomOrderRecord,
  type CustomOrderStatus,
  type FirestorePaymentOrder,
  type PaymentReceiptRecord,
  type PayoutRequestRecord,
  type PrivateUserAccount,
  type SiteGateRecord,
  type TokenCatalogPackage,
  type VaultTransferRecord,
} from '../shared/catalog';
import { validateRealCard } from '../shared/cardValidation';
import {
  adminGrantTokens,
  createTokenCatalogPackage,
  decideFirestorePaymentOrder,
  decidePayoutRequest,
  deleteTokenCatalogPackage,
  fetchAdminAuditLogs,
  fetchAdminDbMasterLock,
  fetchAdminPayoutSettings,
  fetchAiMetricsForAdmin,
  fetchAllUsersForAdmin,
  fetchCustomOrders,
  fetchFirestorePaymentOrders,
  fetchPaymentReceipts,
  fetchPayoutRequests,
  fetchTokenCatalogPackages,
  fetchVaultTransfers,
  saveAdminPayoutSettings,
  seedDefaultTokenPackages,
  updateCustomOrderStatus,
} from '../lib/firebase';
import { verifySecretPbkdf2 } from '../lib/security';
import { AdminSecurityPanel } from './AdminSecurityPanel';
import { ReceiptModal } from './ReceiptModal';
import { RevenueVaultPanel } from './RevenueVaultPanel';

interface AdminConsoleViewProps {
  account: PrivateUserAccount;
  onRefreshAccount: () => void;
  onGatesChanged?: (gates: Record<string, SiteGateRecord>) => void;
}

const ORDER_STATUSES: CustomOrderStatus[] = [
  'SUBMITTED',
  'SCOPING',
  'ESCROW_LOCKED',
  'IN_PROGRESS',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
];

export function AdminConsoleView({
  account,
  onRefreshAccount,
  onGatesChanged,
}: AdminConsoleViewProps) {
  const [users, setUsers] = useState<PrivateUserAccount[]>([]);
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [metrics, setMetrics] = useState<AiMetricRecord[]>([]);
  const [orders, setOrders] = useState<CustomOrderRecord[]>([]);
  const [payOrders, setPayOrders] = useState<FirestorePaymentOrder[]>([]);
  const [payoutReqs, setPayoutReqs] = useState<PayoutRequestRecord[]>([]);
  const [vaultTransfers, setVaultTransfers] = useState<VaultTransferRecord[]>([]);
  const [receipts, setReceipts] = useState<PaymentReceiptRecord[]>([]);
  const [activeReceipt, setActiveReceipt] = useState<PaymentReceiptRecord | null>(null);
  const [packages, setPackages] = useState<TokenCatalogPackage[]>([]);
  const [payoutCfg, setPayoutCfg] = useState<AdminPayoutSettings | null>(null);
  const [dbLock, setDbLock] = useState<AdminDbMasterLock | null>(null);
  const [dbUnlocked, setDbUnlocked] = useState(false);
  const [dbUnlockInput, setDbUnlockInput] = useState('');
  const [dbUnlockErr, setDbUnlockErr] = useState<string | null>(null);
  const [dbUnlocking, setDbUnlocking] = useState(false);
  const [activePane, setActivePane] = useState<'finance' | 'vault' | 'security'>('finance');

  // Hidden card binding state
  const [receiverName, setReceiverName] = useState('');
  const [bankName, setBankName] = useState('');
  const [cardInput, setCardInput] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [autoRouteEnabled, setAutoRouteEnabled] = useState(true);
  const [savingCard, setSavingCard] = useState(false);

  // New package state
  const [pkgName, setPkgName] = useState('');
  const [pkgTokens, setPkgTokens] = useState(100);
  const [pkgBonus, setPkgBonus] = useState(15);
  const [pkgPrice, setPkgPrice] = useState(125000);
  const [pkgDesc, setPkgDesc] = useState('');

  // Limited grant state
  const [targetUid, setTargetUid] = useState('');
  const [amount, setAmount] = useState(50);
  const [bucket, setBucket] = useState<'PROMO' | 'PAID'>('PROMO');
  const [note, setNote] = useState('Limited admin grant');
  const [granting, setGranting] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function loadAll() {
    try {
      const [u, l, m, o, po, pr, rc, vt, pkgs, cfg, lock] = await Promise.all([
        fetchAllUsersForAdmin(),
        fetchAdminAuditLogs(),
        fetchAiMetricsForAdmin(),
        fetchCustomOrders(account.uid, true),
        fetchFirestorePaymentOrders(account.uid, true),
        fetchPayoutRequests(account.uid, true),
        fetchPaymentReceipts(account.uid, true).catch(() => []),
        fetchVaultTransfers().catch(() => []),
        fetchTokenCatalogPackages(false),
        fetchAdminPayoutSettings(),
        fetchAdminDbMasterLock().catch(() => null),
      ]);
      setUsers(u);
      setLogs(l);
      setMetrics(m);
      setOrders(o);
      setPayOrders(po);
      setPayoutReqs(pr);
      setReceipts(rc);
      setVaultTransfers(vt);
      setPackages(pkgs);
      setPayoutCfg(cfg);
      setDbLock(lock);
      if (!lock?.enabled) setDbUnlocked(true);
      if (cfg) {
        setReceiverName(cfg.receiverName);
        setBankName(cfg.bankName);
        setCardExpiry(cfg.cardExpiry);
        setAutoRouteEnabled(cfg.autoRouteEnabled);
      }
      if (!targetUid && u.length > 0) setTargetUid(u[0].uid);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Admin ma’lumotlarini yuklashda xatolik.');
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleUnlockDb(e: React.FormEvent) {
    e.preventDefault();
    if (!dbLock) return;
    setDbUnlockErr(null);
    setDbUnlocking(true);
    try {
      const ok = await verifySecretPbkdf2(dbUnlockInput, dbLock.salt, dbLock.hash);
      if (ok) {
        setDbUnlocked(true);
        setDbUnlockInput('');
      } else {
        setDbUnlockErr('Baza Master paroli noto‘g‘ri.');
      }
    } finally {
      setDbUnlocking(false);
    }
  }

  const totalGranted = logs.reduce((s, l) => s + Math.max(0, l.deltaTokens), 0);
  const reserveRemaining = Math.max(0, ADMIN_RESERVE_DEFAULT_TOKENS - totalGranted);
  const totalRevenueUzs = metrics.reduce((s, m) => s + m.revenueUzs, 0);
  const totalCostUsd = metrics.reduce((s, m) => s + m.estCostUsd, 0);
  const totalMarginUzs = metrics.reduce((s, m) => s + m.marginUzs, 0);

  const approvedOrdersUzs = payOrders
    .filter((o) => o.status === 'APPROVED')
    .reduce((s, o) => s + o.amountUzs, 0);
  const pendingOrdersUzs = payOrders
    .filter((o) => o.status === 'PENDING')
    .reduce((s, o) => s + o.amountUzs, 0);
  const approvedPayoutsUzs = payoutReqs
    .filter((r) => r.status === 'APPROVED')
    .reduce((s, r) => s + r.amountUzs, 0);
  const netCashUzs = approvedOrdersUzs - approvedPayoutsUzs;

  async function handleSaveHiddenCard(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    let last4 = payoutCfg?.cardLast4 ?? '';
    let masked = payoutCfg?.cardMasked ?? '';
    let detectedBank = bankName.trim();
    if (cardInput.trim()) {
      const check = validateRealCard(cardInput, cardExpiry);
      if (!check.valid) {
        setErr(check.error || 'Bunday karta topilmadi!');
        return;
      }
      last4 = check.last4;
      masked = check.masked;
      if (!detectedBank && check.bankHint) detectedBank = check.bankHint;
    }
    if (!last4) {
      setErr('Iltimos, qabul qiluvchi karta raqamini kiriting.');
      return;
    }
    if (!isValidCardExpiry(cardExpiry)) {
      setErr('Muddat MM/YY ko‘rinishida bo‘lishi kerak (masalan: 08/28).');
      return;
    }

    setSavingCard(true);
    try {
      const saved = await saveAdminPayoutSettings({
        receiverName: receiverName.trim() || account.name,
        bankName: detectedBank,
        cardLast4: last4,
        cardMasked: masked,
        cardExpiry: cardExpiry.trim(),
        autoRouteEnabled,
      });
      setPayoutCfg(saved);
      setCardInput('');
      setMsg(
        `Yashirin qabul kartasi saqlandi (${saved.cardMasked}, ${saved.cardExpiry}). Foydalanuvchilarga bu karta ko‘rinmaydi.`
      );
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Kartani saqlashda xatolik.');
    } finally {
      setSavingCard(false);
    }
  }

  async function handleCreatePackage(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const created = await createTokenCatalogPackage({
        name: pkgName,
        tokens: pkgTokens,
        bonusPromoTokens: pkgBonus,
        priceUzs: pkgPrice,
        description: pkgDesc,
        popular: false,
      });
      setPackages((prev) => [...prev, created].sort((a, b) => a.tokens - b.tokens));
      setPkgName('');
      setPkgDesc('');
      setMsg(`"${created.name}" paketi Token do‘koniga qo‘shildi.`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Paket qo‘shishda xatolik.');
    }
  }

  async function handleGrant(e: React.FormEvent) {
    e.preventDefault();
    const target = users.find((x) => x.uid === targetUid || x.publicId === targetUid);
    if (!target) {
      setErr('Foydalanuvchi topilmadi.');
      return;
    }
    setGranting(true);
    setMsg(null);
    setErr(null);
    try {
      await adminGrantTokens({
        adminUid: account.uid,
        target,
        amount: Number(amount),
        bucket,
        note: note.trim() || 'Admin grant',
      });
      setMsg(`${target.name} (${target.publicId}) hisobiga +${amount} ${bucket} yuborildi.`);
      onRefreshAccount();
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Grant amalga oshmadi.');
    } finally {
      setGranting(false);
    }
  }

  if (dbLock?.enabled && !dbUnlocked) {
    return (
      <div className="bg-white border border-indigo-200 rounded-2xl p-6 max-w-md mx-auto text-center space-y-4 shadow-sm">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-700 text-white flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-slate-900">Baza & Admin Panel qulflangan</h2>
          <p className="text-xs text-slate-500">
            Ma’lumotlar bazasi va moliyaviy boshqaruvni ochish uchun o‘rnatgan Master parolingizni kiriting.
          </p>
        </div>
        <form onSubmit={handleUnlockDb} className="space-y-3 text-left">
          <input
            type="password"
            required
            value={dbUnlockInput}
            onChange={(e) => setDbUnlockInput(e.target.value)}
            placeholder="Baza Master paroli"
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl"
          />
          {dbUnlockErr && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {dbUnlockErr}
            </div>
          )}
          <button
            type="submit"
            disabled={dbUnlocking}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-50 cursor-pointer"
          >
            {dbUnlocking && <Loader2 className="w-4 h-4 animate-spin" />}
            Bazani ochish
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation switcher */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setActivePane('finance')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activePane === 'finance'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Moliya & Buyurtmalar
          </button>
          <button
            type="button"
            onClick={() => setActivePane('vault')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activePane === 'vault'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Vault className="w-3.5 h-3.5" />
            Pul Seyfi (Kartaga o‘tkazish)
          </button>
          <button
            type="button"
            onClick={() => setActivePane('security')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activePane === 'security'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            Xavfsizlik, Karta Seyfi & Parollar
          </button>
        </div>
        {dbLock?.enabled && (
          <button
            type="button"
            onClick={() => setDbUnlocked(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            Bazani qulflash
          </button>
        )}
      </div>

      {activePane === 'vault' && (
        <RevenueVaultPanel
          account={account}
          payOrders={payOrders}
          transfers={vaultTransfers}
          payoutCfg={payoutCfg}
          receipts={receipts}
          onTransferred={(tr, rc) => {
            setVaultTransfers((prev) => [tr, ...prev]);
            setReceipts((prev) => [rc, ...prev]);
          }}
          onOpenReceipt={setActiveReceipt}
        />
      )}

      {activePane === 'security' && (
        <AdminSecurityPanel
          account={account}
          onGatesChanged={onGatesChanged}
          onVaultSaved={loadAll}
        />
      )}

      {activePane === 'finance' && (
      <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-50 via-blue-50 to-violet-50 border border-indigo-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-indigo-700">
            <Shield className="w-4 h-4" />
            Firebase Firestore — Yashirin Karta, Buyurtmalar & Pul Aylanmasi
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            500,000 Token Zaxira & Moliyaviy Nazorat
          </h2>
          <p className="text-xs text-slate-600">
            Nominal qiymat: {formatNum(ADMIN_RESERVE_DEFAULT_TOKENS * TOKEN_PRICE_UZS)} UZS
          </p>
        </div>
        <div className="text-right font-mono tabular-nums">
          <div className="text-[11px] text-slate-500">Qolgan zaxira</div>
          <div className="text-xl font-bold text-indigo-700">{formatNum(reserveRemaining)} tok</div>
        </div>
      </div>

      {/* Unified Cash Turnover KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-xs">
          <div className="text-[11px] text-emerald-700 font-medium">Tasdiqlangan tushum</div>
          <div className="text-lg font-mono font-bold text-emerald-700 tabular-nums mt-1">
            {formatNum(approvedOrdersUzs)} UZS
          </div>
        </div>
        <div className="bg-white border border-amber-200 rounded-xl p-4 shadow-xs">
          <div className="text-[11px] text-amber-700 font-medium">Kutilayotgan buyurtma</div>
          <div className="text-lg font-mono font-bold text-amber-600 tabular-nums mt-1">
            {formatNum(pendingOrdersUzs)} UZS
          </div>
        </div>
        <div className="bg-white border border-rose-200 rounded-xl p-4 shadow-xs">
          <div className="text-[11px] text-rose-700 font-medium">Yechib berilgan (chiqim)</div>
          <div className="text-lg font-mono font-bold text-rose-600 tabular-nums mt-1">
            {formatNum(approvedPayoutsUzs)} UZS
          </div>
        </div>
        <div className="bg-white border border-blue-200 rounded-xl p-4 shadow-xs">
          <div className="text-[11px] text-blue-700 font-medium">Sof pul aylanmasi</div>
          <div className="text-lg font-mono font-bold text-blue-700 tabular-nums mt-1">
            {formatNum(netCashUzs)} UZS
          </div>
        </div>
      </div>

      {msg && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          {msg}
        </div>
      )}
      {err && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          {err}
        </div>
      )}

      {/* Hidden Admin Receiver Card Binding */}
      <form
        onSubmit={handleSaveHiddenCard}
        className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <EyeOff className="w-4 h-4 text-indigo-600" />
              Yashirin qabul kartasi (foydalanuvchilarga ko‘rinmaydi)
            </h3>
            <p className="text-xs text-slate-500">
              Barcha sayt buyurtmalari va pul aylanmalari shu ulanishga biriktiriladi. Faqat oxirgi 4 raqami + muddati (MM/YY) admin-only Firestore bo‘limida saqlanadi.
            </p>
          </div>
          {payoutCfg && (
            <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg shrink-0">
              Ulangan: {payoutCfg.cardMasked} ({payoutCfg.cardExpiry})
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            value={receiverName}
            onChange={(e) => setReceiverName(e.target.value)}
            placeholder="Karta egasi ismi"
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
          />
          <input
            type="text"
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            placeholder="Bank (masalan: Kapitalbank)"
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
          />
          <input
            type="text"
            inputMode="numeric"
            value={cardInput}
            onChange={(e) => setCardInput(formatCardDigits(e.target.value))}
            placeholder={payoutCfg ? `O‘zgartirish (${payoutCfg.cardMasked})` : '8600 0000 0000 0000'}
            className="px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
          />
          <input
            type="text"
            inputMode="numeric"
            value={cardExpiry}
            onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
            placeholder="MM/YY"
            className="px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
          />
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRouteEnabled}
              onChange={(e) => setAutoRouteEnabled(e.target.checked)}
              className="accent-indigo-600 w-4 h-4"
            />
            Barcha buyurtmalarni avtomatik shu kartaga yo‘naltirish
          </label>
          <button
            type="submit"
            disabled={savingCard}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-50 cursor-pointer"
          >
            {savingCard && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Kartani yashirin ulash
          </button>
        </div>
      </form>

      {/* Incoming Token Purchase Orders */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <ShoppingBag className="w-4 h-4 text-emerald-600" />
          Token sotib olish buyurtmalari ({payOrders.length})
        </h3>
        {payOrders.length === 0 ? (
          <p className="text-xs text-slate-500">Hozircha buyurtmalar yo‘q.</p>
        ) : (
          <div className="space-y-2.5">
            {payOrders.map((o) => (
              <div
                key={o.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 text-xs space-y-0.5">
                  <div className="font-bold text-slate-900">
                    {o.ownerName} · {o.packageName} ({formatNum(o.tokens)} tok) —{' '}
                    <span className="text-blue-700 font-mono">{formatNum(o.amountUzs)} UZS</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {o.method} · {o.payerCardMasked} ({o.payerCardExpiry}) · {o.referenceNote}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {receipts.find((rc) => rc.orderId === o.id) && (
                    <button
                      type="button"
                      onClick={() => setActiveReceipt(receipts.find((rc) => rc.orderId === o.id) ?? null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg cursor-pointer"
                    >
                      <Receipt className="w-3 h-3" />
                      Chek
                    </button>
                  )}
                  {o.status === 'PENDING' ? (
                    <>
                      <button
                        type="button"
                        disabled={busyOrderId === o.id}
                        onClick={async () => {
                          setBusyOrderId(o.id);
                          setMsg(null);
                          setErr(null);
                          try {
                            const res = await decideFirestorePaymentOrder({
                              adminUid: account.uid,
                              order: o,
                              decision: 'APPROVED',
                              adminNote: 'Tasdiqlandi',
                            });
                            if (res.alreadyProcessed) {
                              setErr('Bu buyurtma allaqachon qayta ishlangan.');
                            } else {
                              setMsg(
                                `${o.ownerName} hisobiga +${formatNum(res.addedPaid)} paid${
                                  res.addedPromo > 0 ? ` (+${formatNum(res.addedPromo)} promo)` : ''
                                } tok DARHOL tushirildi! Yangi balans: ${formatNum(
                                  res.nextPaid ?? 0
                                )} paid / ${formatNum(res.nextPromo ?? 0)} promo.`
                              );
                            }
                            onRefreshAccount();
                            await loadAll();
                          } catch (error) {
                            setErr(
                              error instanceof Error
                                ? error.message
                                : 'Buyurtmani tasdiqlashda xatolik yuz berdi.'
                            );
                          } finally {
                            setBusyOrderId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg cursor-pointer"
                      >
                        {busyOrderId === o.id && <Loader2 className="w-3 h-3 animate-spin" />}
                        Tasdiqlash
                      </button>
                      <button
                        type="button"
                        disabled={busyOrderId === o.id}
                        onClick={async () => {
                          setBusyOrderId(o.id);
                          setMsg(null);
                          setErr(null);
                          try {
                            await decideFirestorePaymentOrder({
                              adminUid: account.uid,
                              order: o,
                              decision: 'REJECTED',
                              adminNote: 'Rad etildi',
                            });
                            setMsg(`${o.ownerName} buyurtmasi rad etildi.`);
                            await loadAll();
                          } catch (error) {
                            setErr(
                              error instanceof Error
                                ? error.message
                                : 'Buyurtmani rad etishda xatolik yuz berdi.'
                            );
                          } finally {
                            setBusyOrderId(null);
                          }
                        }}
                        className="px-3 py-1.5 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 disabled:opacity-50 rounded-lg cursor-pointer"
                      >
                        Rad etish
                      </button>
                    </>
                  ) : (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                      {o.status}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Incoming Card + Expiry Withdrawal Requests */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-rose-600" />
          Kartaga pul yechish so‘rovlari ({payoutReqs.length})
        </h3>
        {payoutReqs.length === 0 ? (
          <p className="text-xs text-slate-500">Hozircha pul yechish so‘rovlari yo‘q.</p>
        ) : (
          <div className="space-y-2.5">
            {payoutReqs.map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="text-xs space-y-0.5">
                  <div className="font-bold text-slate-900">
                    {r.ownerName} —{' '}
                    <span className="font-mono text-rose-700">
                      {formatNum(r.amountTokens)} tok ({formatNum(r.amountUzs)} UZS)
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    Karta: {r.cardMasked} · Muddati: {r.cardExpiry}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {receipts.find((rc) => rc.orderId === r.id) && (
                    <button
                      type="button"
                      onClick={() => setActiveReceipt(receipts.find((rc) => rc.orderId === r.id) ?? null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg cursor-pointer"
                    >
                      <Receipt className="w-3 h-3" />
                      Chek
                    </button>
                  )}
                  {r.status === 'PENDING' ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await decidePayoutRequest({
                            adminUid: account.uid,
                            req: r,
                            decision: 'APPROVED',
                            adminNote: 'To‘lab berildi',
                          });
                          setMsg(`${r.ownerName} ga to‘lov tasdiqlandi va yakuniy chek chiqarildi.`);
                          await loadAll();
                        }}
                        className="px-3 py-1.5 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                      >
                        To‘ladim
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await decidePayoutRequest({
                            adminUid: account.uid,
                            req: r,
                            decision: 'REJECTED',
                            adminNote: 'Rad etildi (qaytarildi)',
                          });
                          await loadAll();
                        }}
                        className="px-3 py-1.5 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer"
                      >
                        Rad / Qaytarish
                      </button>
                    </>
                  ) : (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                      {r.status}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Token Store Package Manager */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm font-bold text-slate-900">Token do‘koni paketlari ({packages.length})</h3>
          {packages.length === 0 && (
            <button
              type="button"
              onClick={async () => {
                await seedDefaultTokenPackages();
                await loadAll();
                setMsg('3 ta standart token paketi joylandi.');
              }}
              className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg cursor-pointer"
            >
              Standart 3 paketni yuklash
            </button>
          )}
        </div>

        <form onSubmit={handleCreatePackage} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          <input
            type="text"
            required
            value={pkgName}
            onChange={(e) => setPkgName(e.target.value)}
            placeholder="Paket nomi"
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
          />
          <input
            type="number"
            required
            min={1}
            value={pkgTokens}
            onChange={(e) => setPkgTokens(Number(e.target.value))}
            placeholder="Token"
            className="px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
          />
          <input
            type="number"
            min={0}
            value={pkgBonus}
            onChange={(e) => setPkgBonus(Number(e.target.value))}
            placeholder="Bonus promo"
            className="px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
          />
          <input
            type="number"
            required
            min={1000}
            value={pkgPrice}
            onChange={(e) => setPkgPrice(Number(e.target.value))}
            placeholder="Narx (UZS)"
            className="px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer"
          >
            Paket qo‘shish
          </button>
        </form>

        {packages.length > 0 && (
          <div className="space-y-1.5">
            {packages.map((p) => (
              <div
                key={p.id}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
              >
                <span className="font-medium text-slate-800">
                  {p.name} — {formatNum(p.tokens)} tok (+{p.bonusPromoTokens} promo) · {formatNum(p.priceUzs)} UZS
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteTokenCatalogPackage(p.id);
                    setPackages((prev) => prev.filter((x) => x.id !== p.id));
                  }}
                  className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* AI Economics Mini Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" /> Foydalanuvchilar
          </div>
          <div className="text-lg font-mono font-bold text-slate-900 tabular-nums mt-1">
            {users.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-blue-600" /> AI Tushum
          </div>
          <div className="text-lg font-mono font-bold text-blue-700 tabular-nums mt-1">
            {formatNum(Math.round(totalRevenueUzs))} UZS
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-[11px] text-slate-500">API Tannarx</div>
          <div className="text-lg font-mono font-bold text-amber-600 tabular-nums mt-1">
            ${totalCostUsd.toFixed(4)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-[11px] text-slate-500">Sof AI Marja</div>
          <div className="text-lg font-mono font-bold text-emerald-700 tabular-nums mt-1">
            +{formatNum(Math.round(totalMarginUzs))} UZS
          </div>
        </div>
      </div>

      {/* Limited Grant Form */}
      <form
        onSubmit={handleGrant}
        className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs"
      >
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Send className="w-4 h-4 text-blue-600" />
          Limitli token grant (admin_audit_logs)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            value={targetUid}
            onChange={(e) => setTargetUid(e.target.value)}
            className="sm:col-span-2 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
          >
            {users.map((u) => (
              <option key={u.uid} value={u.uid}>
                #{u.publicId} · {u.name} ({u.promoTokens}p / {u.paidTokens}r)
              </option>
            ))}
          </select>
          <select
            value={bucket}
            onChange={(e) => setBucket(e.target.value as 'PROMO' | 'PAID')}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
          >
            <option value="PROMO">PROMO (bonus)</option>
            <option value="PAID">PAID (real)</option>
          </select>
          <input
            type="number"
            min={1}
            max={50000}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Audit izohi..."
            className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
          />
          <button
            type="submit"
            disabled={granting}
            className="inline-flex items-center justify-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-50 cursor-pointer"
          >
            {granting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Grant yuborish
          </button>
        </div>
      </form>

      {/* B2B Custom AI Orders */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-blue-600" />
          B2B AI yaratish buyurtmalari ({orders.length})
        </h3>
        {orders.length === 0 ? (
          <p className="text-xs text-slate-500">Hozircha buyurtmalar yo‘q.</p>
        ) : (
          <div className="space-y-2.5">
            {orders.map((o) => (
              <div
                key={o.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {o.projectTitle} — {formatNum(o.budgetUzs)} UZS
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {o.ownerName} · {o.deadline} · {o.contact || 'kontakt yo‘q'}
                  </div>
                </div>
                <select
                  value={o.status}
                  onChange={async (e) => {
                    const next = e.target.value as CustomOrderStatus;
                    await updateCustomOrderStatus(o.id, next);
                    setOrders((prev) =>
                      prev.map((x) => (x.id === o.id ? { ...x, status: next } : x))
                    );
                  }}
                  className="px-2.5 py-1.5 text-[11px] font-mono bg-white border border-slate-200 rounded-lg text-slate-800"
                >
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit Logs */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <History className="w-4 h-4 text-slate-500" />
          Admin Audit Logs ({logs.length})
        </h3>
        {logs.length === 0 ? (
          <p className="text-xs text-slate-500">Hozircha yozuv yo‘q.</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {logs.map((l) => (
              <div
                key={l.id}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-blue-700">{l.action}</span>
                  <span className="text-slate-400 mx-2">·</span>
                  <span className="text-slate-700">{l.note}</span>
                </div>
                <span className="font-mono font-semibold text-emerald-700 shrink-0">
                  {l.deltaTokens >= 0 ? '+' : ''}
                  {l.deltaTokens} {l.bucket}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
      )}

      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
