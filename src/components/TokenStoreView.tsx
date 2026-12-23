import { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Sparkles,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Lock,
  ArrowRight,
  Clock,
  ShieldCheck,
  Receipt,
} from 'lucide-react';
import {
  CREATION_CATALOG,
  DEFAULT_STORE_PACKAGES,
  TOKEN_PRICE_UZS,
  formatCardDigits,
  formatExpiryInput,
  formatNum,
  type CreationCatalogItem,
  type FirestorePaymentOrder,
  type OrderGatewayMethod,
  type PaymentReceiptRecord,
  type PrivateUserAccount,
  type TokenCatalogPackage,
} from '../shared/catalog';
import { detectCardNetwork, validateRealCard } from '../shared/cardValidation';
import {
  createFirestorePaymentOrder,
  createPaymentReceipt,
  fetchFirestorePaymentOrders,
  fetchPaymentReceipts,
  fetchTokenCatalogPackages,
} from '../lib/firebase';
import { ReceiptModal } from './ReceiptModal';

interface TokenStoreViewProps {
  account: PrivateUserAccount | null;
  onOpenAuth: () => void;
  onLaunchCreation: (item: CreationCatalogItem) => void;
}

const METHODS: Array<{ id: OrderGatewayMethod; label: string }> = [
  { id: 'UZCARD_HUMO', label: 'Uzcard / Humo' },
  { id: 'CLICK', label: 'Click' },
  { id: 'PAYME', label: 'Payme' },
  { id: 'STRIPE', label: 'Stripe (Visa/MC)' },
];

export function TokenStoreView({
  account,
  onOpenAuth,
  onLaunchCreation,
}: TokenStoreViewProps) {
  const [packages, setPackages] = useState<TokenCatalogPackage[]>([]);
  const [orders, setOrders] = useState<FirestorePaymentOrder[]>([]);
  const [receipts, setReceipts] = useState<PaymentReceiptRecord[]>([]);
  const [activeReceipt, setActiveReceipt] = useState<PaymentReceiptRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPkg, setSelectedPkg] = useState<{
    id: string;
    name: string;
    tokens: number;
    bonusPromoTokens: number;
    priceUzs: number;
  } | null>(null);
  const [customTokens, setCustomTokens] = useState(100);
  const [method, setMethod] = useState<OrderGatewayMethod>('UZCARD_HUMO');
  const [cardInput, setCardInput] = useState('');
  const [expiryInput, setExpiryInput] = useState('');
  const [refNote, setRefNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    fetchTokenCatalogPackages(true)
      .then((list) => setPackages(list))
      .catch(() => setPackages([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!account) {
      setOrders([]);
      setReceipts([]);
      return;
    }
    fetchFirestorePaymentOrders(account.uid, account.role === 'ADMIN')
      .then(setOrders)
      .catch(() => {});
    fetchPaymentReceipts(account.uid, account.role === 'ADMIN')
      .then(setReceipts)
      .catch(() => {});
  }, [account?.uid, account?.role]);

  const displayedPackages =
    packages.length > 0
      ? packages
      : DEFAULT_STORE_PACKAGES.map((p, idx) => ({
          id: `default-${idx}`,
          ...p,
          enabled: true,
          createdAtMs: 0,
          updatedAtMs: 0,
        }));

  async function handleSubmitOrder(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    if (!account) {
      onOpenAuth();
      return;
    }
    if (!selectedPkg) return;

    const localCheck = validateRealCard(cardInput, expiryInput);
    if (!localCheck.valid) {
      setErr(localCheck.error || 'Bunday karta topilmadi!');
      return;
    }

    setSubmitting(true);
    try {
      // Server-side verification & gateway initiation check
      const verifyResp = await fetch('/api/payments/verify-card', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ card_number: cardInput, expiry: expiryInput.trim() }),
      });
      const verifyData = await verifyResp.json();
      if (!verifyResp.ok || !verifyData?.valid) {
        setErr(verifyData?.error || 'Bunday karta topilmadi!');
        return;
      }

      const cardLabel = verifyData.bankHint
        ? `${verifyData.network} · ${verifyData.bankHint}`
        : verifyData.network;

      // Attempt real gateway charge bridge (fail-closed if merchant keys are unset)
      let gatewayNote = `Karta tekshirildi (${cardLabel}). `;
      let liveRedirectUrl = '';
      try {
        const chargeResp = await fetch('/api/payments/charge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            card_number: cardInput,
            expiry: expiryInput.trim(),
            method,
            amount_uzs: selectedPkg.priceUzs,
            order_ref: `AX-${account.publicId}-${Date.now()}`,
          }),
        });
        const chargeData = await chargeResp.json();
        if (chargeResp.status === 400) {
          setErr(chargeData?.error || 'Bunday karta topilmadi!');
          return;
        }
        if (chargeResp.ok && chargeData?.mode === 'LIVE_REDIRECT' && chargeData?.checkoutUrl) {
          liveRedirectUrl = String(chargeData.checkoutUrl);
          gatewayNote += `${chargeData.gateway} rasmiy to‘lov sahifasi tayyorlandi.`;
        } else {
          gatewayNote +=
            'Avtomatik bank yechish uchun merchant kalitlari sozlanmagan; buyurtma admin tasdig‘i uchun yuborildi.';
        }
      } catch {
        gatewayNote += 'Buyurtma admin tasdig‘i uchun saqlandi.';
      }

      const created = await createFirestorePaymentOrder({
        account,
        packageId: selectedPkg.id,
        packageName: selectedPkg.name,
        tokens: selectedPkg.tokens,
        bonusPromoTokens: selectedPkg.bonusPromoTokens,
        amountUzs: selectedPkg.priceUzs,
        method,
        payerCardMasked: verifyData.masked,
        payerCardExpiry: verifyData.expiry,
        referenceNote: `${refNote.trim() || method} | ${cardLabel}`,
      });
      setOrders((prev) => [created, ...prev]);
      const issued = await createPaymentReceipt({
        orderId: created.id,
        orderType: 'TOKEN_PURCHASE',
        ownerId: account.uid,
        ownerName: account.name,
        itemTitle: `${created.packageName} (${created.tokens} paid tok)`,
        tokens: created.tokens,
        bonusPromoTokens: created.bonusPromoTokens,
        amountUzs: created.amountUzs,
        paymentMethod: created.method,
        cardMasked: created.payerCardMasked,
        cardExpiry: created.payerCardExpiry,
        status: 'ISSUED_PENDING',
        note: gatewayNote,
      }).catch(() => null);
      if (issued) {
        setReceipts((prev) => [issued, ...prev]);
        setActiveReceipt(issued);
      }
      setSelectedPkg(null);
      setCardInput('');
      setExpiryInput('');
      setRefNote('');
      setMsg(
        liveRedirectUrl
          ? `Karta tasdiqlandi (${cardLabel})! Rasmiy to‘lov havolasi yaratildi: ${liveRedirectUrl}`
          : `Karta tasdiqlandi (${cardLabel} ${verifyData.masked}). Buyurtma va SHA-256 elektron chek shakllantirildi.`
      );
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Buyurtma yuborishda xatolik.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Token Store Header */}
      <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200/80 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700">
            <ShoppingBag className="w-4 h-4" />
            Token do‘koni & AI yaratish katalogi
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Token sotib olish va barcha narsa yaratish katalogi
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            1 token = {formatNum(TOKEN_PRICE_UZS)} UZS · Barcha to‘lov buyurtmalari yashirin himoyalangan qabul kartasiga yo‘naltiriladi va Firestore da saqlanadi.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-emerald-200 text-xs font-semibold text-emerald-700 shrink-0 shadow-xs">
          <ShieldCheck className="w-4 h-4" />
          CVV saqlanmaydi · Himoyalangan oqim
        </div>
      </div>

      {msg && (
        <div className="flex items-start gap-2 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="flex items-start gap-2 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
          <span>{err}</span>
        </div>
      )}

      {/* Token Packages Catalog */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-base font-bold text-slate-900">1. Token paketlari katalogi</h2>
          <span className="text-xs font-mono text-slate-500">
            {loading ? 'Yuklanmoqda...' : `${displayedPackages.length} ta tayyor paket`}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {displayedPackages.map((pkg) => (
            <div
              key={pkg.id}
              className={`bg-white rounded-2xl p-5 flex flex-col justify-between gap-4 border transition-all shadow-xs ${
                pkg.popular
                  ? 'border-blue-500 ring-2 ring-blue-500/10'
                  : 'border-slate-200/90 hover:border-blue-300'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">{pkg.name}</h3>
                  {pkg.popular && (
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-blue-600 text-white">
                      Ommabop
                    </span>
                  )}
                </div>
                <div className="text-2xl font-mono font-bold text-slate-900 tabular-nums">
                  {formatNum(pkg.tokens)} <span className="text-sm font-medium text-slate-500">paid tok</span>
                </div>
                {pkg.bonusPromoTokens > 0 && (
                  <div className="text-xs font-semibold text-emerald-700">
                    +{formatNum(pkg.bonusPromoTokens)} promo_tokens sovg‘a
                  </div>
                )}
                <p className="text-xs text-slate-500">{pkg.description}</p>
                <div className="pt-2 border-t border-slate-100 text-sm font-mono font-bold text-blue-700 tabular-nums">
                  {formatNum(pkg.priceUzs)} UZS
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  account
                    ? setSelectedPkg({
                        id: pkg.id,
                        name: pkg.name,
                        tokens: pkg.tokens,
                        bonusPromoTokens: pkg.bonusPromoTokens,
                        priceUzs: pkg.priceUzs,
                      })
                    : onOpenAuth()
                }
                className={`w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  pkg.popular
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                {account ? 'Sotib olish' : 'Kirish va sotib olish'}
              </button>
            </div>
          ))}
        </div>

        {/* Custom Token Amount Row */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-slate-900">Ixtiyoriy token miqdori</h3>
            <p className="text-xs text-slate-500 tabular-nums">
              Summa: <strong className="text-blue-700">{formatNum(customTokens * TOKEN_PRICE_UZS)} UZS</strong>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={10}
              max={100000}
              step={10}
              value={customTokens}
              onChange={(e) => setCustomTokens(Math.max(10, Number(e.target.value) || 10))}
              className="w-28 px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
            />
            <button
              type="button"
              onClick={() =>
                account
                  ? setSelectedPkg({
                      id: 'custom',
                      name: `Custom ${customTokens} token`,
                      tokens: customTokens,
                      bonusPromoTokens: customTokens >= 500 ? 50 : 0,
                      priceUzs: customTokens * TOKEN_PRICE_UZS,
                    })
                  : onOpenAuth()
              }
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer whitespace-nowrap"
            >
              Buyurtma berish
            </button>
          </div>
        </div>
      </section>

      {/* Checkout Modal (Masked Card + Expiry MM/YY — Never stores CVV or raw full PAN) */}
      {selectedPkg && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitOrder}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900">
                To‘lov buyurtmasi: {selectedPkg.name}
              </h3>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {formatNum(selectedPkg.tokens)} paid tok
                {selectedPkg.bonusPromoTokens > 0
                  ? ` + ${formatNum(selectedPkg.bonusPromoTokens)} promo`
                  : ''}{' '}
                · <strong className="text-blue-700">{formatNum(selectedPkg.priceUzs)} UZS</strong>
              </p>
            </div>

            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-[11px] text-blue-800 flex items-start gap-2">
              <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                To‘lovingiz administratorning yashirin qabul kartasiga yo‘naltiriladi. Xavfsizlik uchun karta raqamingiz avtomatik maskalanadi (<code>•••• 1234</code>) va CVV so‘ralmaydi.
              </span>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">To‘lov usuli</label>
              <div className="grid grid-cols-2 gap-2">
                {METHODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id)}
                    className={`py-2 text-xs font-semibold rounded-xl border cursor-pointer ${
                      method === m.id
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700">Karta raqami (16 raqam)</label>
                  {cardInput.replace(/\D/g, '').length >= 4 && (() => {
                    const info = detectCardNetwork(cardInput.replace(/\D/g, ''));
                    return info.network !== 'UNKNOWN' ? (
                      <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                        {info.bankHint || info.network}
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono font-bold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                        Noma’lum
                      </span>
                    );
                  })()}
                </div>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  value={cardInput}
                  onChange={(e) => {
                    setErr(null);
                    setCardInput(formatCardDigits(e.target.value));
                  }}
                  placeholder="8600 0000 0000 0000"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Muddati</label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  value={expiryInput}
                  onChange={(e) => {
                    setErr(null);
                    setExpiryInput(formatExpiryInput(e.target.value));
                  }}
                  placeholder="MM/YY"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
                />
              </div>
            </div>

            {err && (
              <div className="flex items-start gap-2 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                <span>{err}</span>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Izoh / chek raqami (ixtiyoriy)</label>
              <input
                type="text"
                value={refNote}
                onChange={(e) => setRefNote(e.target.value)}
                placeholder="Chek raqami yoki Telegram @username"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedPkg(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Buyurtmani yuborish
              </button>
            </div>
          </form>
        </div>
      )}

      {/* User Persistent Order History */}
      {account && orders.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Clock className="w-4 h-4 text-blue-600" />
            Mening to‘lov buyurtmalarim ({orders.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2">Paket</th>
                  <th className="px-3 py-2">Usul</th>
                  <th className="px-3 py-2">Karta</th>
                  <th className="px-3 py-2">Summa</th>
                  <th className="px-3 py-2">Holat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-3 py-2.5 font-medium text-slate-900">
                      {o.packageName} ({formatNum(o.tokens)} tok)
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-600">{o.method}</td>
                    <td className="px-3 py-2.5 font-mono text-slate-500">
                      {o.payerCardMasked || '—'} {o.payerCardExpiry ? `(${o.payerCardExpiry})` : ''}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-blue-700 tabular-nums">
                      {formatNum(o.amountUzs)} UZS
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border ${
                          o.status === 'APPROVED'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : o.status === 'REJECTED'
                              ? 'bg-red-50 border-red-200 text-red-700'
                              : 'bg-amber-50 border-amber-200 text-amber-700'
                        }`}
                      >
                        {o.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* User Persistent Receipts */}
      {account && receipts.length > 0 && (
        <section className="bg-white border border-emerald-200/80 rounded-2xl p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Receipt className="w-4 h-4 text-emerald-600" />
            Mening elektron cheklarim ({receipts.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {receipts.slice(0, 12).map((rc) => (
              <div
                key={rc.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-mono font-bold text-slate-900 truncate">
                    {rc.receiptNumber}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {rc.itemTitle} · {formatNum(rc.amountUzs)} UZS
                  </div>
                  <span
                    className={`inline-block text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${
                      rc.status === 'PAID_CONFIRMED' || rc.status === 'PAYOUT_COMPLETED'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : rc.status === 'REJECTED'
                          ? 'bg-red-50 border-red-200 text-red-700'
                          : 'bg-amber-50 border-amber-200 text-amber-700'
                    }`}
                  >
                    {rc.status}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveReceipt(rc)}
                  className="px-3 py-1.5 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg shrink-0 cursor-pointer"
                >
                  Chekni ko‘rish
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Create Everything Catalog */}
      <section className="space-y-4">
        <div className="space-y-0.5">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            2. Barcha narsa yaratish katalogi (AeroX Studio)
          </h2>
          <p className="text-xs text-slate-500">
            Istalgan yo‘nalishni tanlang — AeroX Studio tayyor prompt va sozlamalar bilan darhol ochiladi.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {CREATION_CATALOG.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onLaunchCreation(item)}
              className="text-left bg-white border border-slate-200/90 hover:border-indigo-400 rounded-2xl p-4 flex flex-col justify-between gap-3 transition-all shadow-xs cursor-pointer group"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700">
                    {item.category}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">{item.tier}</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                  {item.titleUz}
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">{item.descriptionUz}</p>
              </div>
              <div className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">
                Yaratish <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          ))}
        </div>
      </section>

      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
