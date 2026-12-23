import { useState } from 'react';
import {
  Vault,
  CreditCard,
  ArrowRight,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Receipt,
  ShieldCheck,
  Clock,
  TrendingUp,
} from 'lucide-react';
import {
  formatCardDigits,
  formatExpiryInput,
  formatNum,
  type AdminPayoutSettings,
  type FirestorePaymentOrder,
  type PaymentReceiptRecord,
  type PrivateUserAccount,
  type VaultTransferRecord,
} from '../shared/catalog';
import { validateRealCard } from '../shared/cardValidation';
import { createVaultToCardTransfer } from '../lib/firebase';

interface RevenueVaultPanelProps {
  account: PrivateUserAccount;
  payOrders: FirestorePaymentOrder[];
  transfers: VaultTransferRecord[];
  payoutCfg: AdminPayoutSettings | null;
  receipts: PaymentReceiptRecord[];
  onTransferred: (transfer: VaultTransferRecord, receipt: PaymentReceiptRecord) => void;
  onOpenReceipt: (receipt: PaymentReceiptRecord) => void;
}

export function RevenueVaultPanel({
  account,
  payOrders,
  transfers,
  payoutCfg,
  receipts,
  onTransferred,
  onOpenReceipt,
}: RevenueVaultPanelProps) {
  const [useLinkedCard, setUseLinkedCard] = useState(Boolean(payoutCfg?.cardLast4));
  const [cardInput, setCardInput] = useState('');
  const [expiryInput, setExpiryInput] = useState('');
  const [receiverName, setReceiverName] = useState(payoutCfg?.receiverName || account.name);
  const [amountInput, setAmountInput] = useState<string>('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const approvedOrders = payOrders.filter((o) => o.status === 'APPROVED');
  const pendingOrders = payOrders.filter((o) => o.status === 'PENDING');
  const totalInflowUzs = approvedOrders.reduce((s, o) => s + o.amountUzs, 0);
  const totalPendingUzs = pendingOrders.reduce((s, o) => s + o.amountUzs, 0);
  const totalWithdrawnUzs = transfers.reduce((s, t) => s + t.amountUzs, 0);
  const availableVaultUzs = Math.max(0, totalInflowUzs - totalWithdrawnUzs);

  const cardPreview = !useLinkedCard && cardInput.trim()
    ? validateRealCard(cardInput, expiryInput)
    : null;

  function pickPreset(pct: number) {
    const val = Math.floor((availableVaultUzs * pct) / 100);
    setAmountInput(val >= 10000 ? String(val) : String(availableVaultUzs));
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);

    const parsedAmount = Math.round(Number(amountInput) || 0);
    if (parsedAmount < 10000) {
      setErr('Minimal o‘tkazma summasi 10,000 UZS.');
      return;
    }
    if (parsedAmount > availableVaultUzs) {
      setErr(`Seyfda yetarli mablag‘ yo‘q. Mavjud qoldiq: ${formatNum(availableVaultUzs)} UZS.`);
      return;
    }

    let cardMasked = '';
    let cardLast4 = '';
    let cardExpiry = '';
    let bankName = '';
    let finalReceiver = receiverName.trim() || account.name;

    if (useLinkedCard && payoutCfg?.cardLast4) {
      cardMasked = payoutCfg.cardMasked;
      cardLast4 = payoutCfg.cardLast4;
      cardExpiry = payoutCfg.cardExpiry;
      bankName = payoutCfg.bankName;
      finalReceiver = payoutCfg.receiverName || finalReceiver;
    } else {
      const check = validateRealCard(cardInput, expiryInput);
      if (!check.valid) {
        setErr(check.error || 'Bunday karta topilmadi!');
        return;
      }
      cardMasked = check.masked;
      cardLast4 = check.last4;
      cardExpiry = expiryInput.trim();
      bankName = check.bankHint || check.network;
    }

    setBusy(true);
    try {
      const result = await createVaultToCardTransfer({
        admin: account,
        amountUzs: parsedAmount,
        cardMasked,
        cardLast4,
        cardExpiry,
        bankName,
        receiverName: finalReceiver,
        note: note.trim() || 'Seyfdan kartaga o‘tkazma',
        availableVaultUzs,
      });
      onTransferred(result.transfer, result.receipt);
      setAmountInput('');
      setCardInput('');
      setExpiryInput('');
      setNote('');
      setMsg(
        `${formatNum(parsedAmount)} UZS seyfdan ${cardMasked} (${cardExpiry}) kartasiga o‘tkazma hujjati yaratildi va SHA-256 chek tayyorlandi.`
      );
      onOpenReceipt(result.receipt);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'O‘tkazmada xatolik.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 border border-emerald-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700">
            <Vault className="w-4 h-4" />
            Platforma Pul Seyfi (Revenue Vault)
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Sayt tushumlari seyfi & Kartaga o‘tkazish
          </h2>
          <p className="text-xs text-slate-600 max-w-xl">
            Barcha tasdiqlangan to‘lovlar shu seyfda yig‘iladi. Xohlagan vaqtda yashirin kartangizga yoki boshqa haqiqiy kartaga o‘tkazib, SHA-256 chek olasiz.
          </p>
        </div>
        <div className="bg-white border border-emerald-200 rounded-2xl px-4 py-3 text-right shrink-0 shadow-xs">
          <div className="text-[11px] font-medium text-emerald-700">Seyfda mavjud qoldiq</div>
          <div className="text-2xl font-mono font-bold text-slate-900 tabular-nums">
            {formatNum(availableVaultUzs)} <span className="text-sm font-semibold text-slate-500">UZS</span>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <TrendingUp className="w-3.5 h-3.5" />
            Jami tushgan (tasdiqlangan)
          </div>
          <div className="text-lg font-mono font-bold text-slate-900 tabular-nums">
            {formatNum(totalInflowUzs)} UZS
          </div>
          <div className="text-[11px] text-slate-500">{approvedOrders.length} ta tasdiqlangan buyurtma</div>
        </div>

        <div className="bg-white border border-amber-200 rounded-2xl p-4 space-y-1 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700">
            <Clock className="w-3.5 h-3.5" />
            Kutilmoqda (seyfga tushmagan)
          </div>
          <div className="text-lg font-mono font-bold text-amber-700 tabular-nums">
            {formatNum(totalPendingUzs)} UZS
          </div>
          <div className="text-[11px] text-slate-500">{pendingOrders.length} ta tasdiqlanmagan buyurtma</div>
        </div>

        <div className="bg-white border border-blue-200 rounded-2xl p-4 space-y-1 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
            <CreditCard className="w-3.5 h-3.5" />
            Kartaga o‘tkazilgan
          </div>
          <div className="text-lg font-mono font-bold text-blue-700 tabular-nums">
            {formatNum(totalWithdrawnUzs)} UZS
          </div>
          <div className="text-[11px] text-slate-500">{transfers.length} ta o‘tkazma</div>
        </div>
      </div>

      {/* Transfer Form */}
      <form
        onSubmit={handleTransfer}
        className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ArrowRight className="w-4 h-4 text-emerald-600" />
            Seyfdan kartaga o‘tkazish
          </h3>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
            <ShieldCheck className="w-3.5 h-3.5" />
            Karta Luhn + BIN + muddat tekshiriladi
          </span>
        </div>

        {payoutCfg?.cardLast4 && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setUseLinkedCard(true)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
                useLinkedCard
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Saqlangan kartam ({payoutCfg.cardMasked} · {payoutCfg.cardExpiry})
            </button>
            <button
              type="button"
              onClick={() => setUseLinkedCard(false)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
                !useLinkedCard
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Boshqa karta kiritish
            </button>
          </div>
        )}

        {(!useLinkedCard || !payoutCfg?.cardLast4) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1 sm:col-span-1">
              <label className="text-xs font-semibold text-slate-700">Qabul qiluvchi karta (16 raqam)</label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={cardInput}
                onChange={(e) => setCardInput(formatCardDigits(e.target.value))}
                placeholder="8600 1234 5678 9012"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-xl"
              />
              {cardPreview && (
                <p
                  className={`text-[11px] font-medium ${
                    cardPreview.valid ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {cardPreview.valid
                    ? `${cardPreview.network}${cardPreview.bankHint ? ` · ${cardPreview.bankHint}` : ''}`
                    : cardPreview.error}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Muddati (MM/YY)</label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={expiryInput}
                onChange={(e) => setExpiryInput(formatExpiryInput(e.target.value))}
                placeholder="08/28"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Karta egasi</label>
              <input
                type="text"
                value={receiverName}
                onChange={(e) => setReceiverName(e.target.value)}
                placeholder="Ism Familiya"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">O‘tkazma summasi (UZS)</label>
              <div className="flex items-center gap-1">
                {[25, 50, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    disabled={availableVaultUzs < 10000}
                    onClick={() => pickPreset(pct)}
                    className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-100 hover:bg-emerald-100 text-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    {pct === 100 ? 'Barchasi' : `${pct}%`}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="number"
              required
              min={10000}
              max={availableVaultUzs > 0 ? availableVaultUzs : undefined}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="Masalan: 125000"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-xl tabular-nums"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Izoh (ixtiyoriy)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Masalan: Haftalik tushum yechish"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
        </div>

        <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
          <b>Eslatma:</b> Xavfsizlik uchun to‘liq 16 xonali karta raqami va CVV bazada saqlanmaydi. Bank/Click/Payme merchant kalitlari serverga ulanmaguncha o‘tkazmalar seyf jurnaliga rasmiy SHA-256 chek bilan <b>RECORDED_READY</b> holatida yoziladi.
        </p>

        {msg && (
          <div className="flex items-start gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
            <span>{msg}</span>
          </div>
        )}
        {err && (
          <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
            <span>{err}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={busy || availableVaultUzs < 10000}
          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-xl disabled:opacity-50 cursor-pointer shadow-xs"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          Seyfdan kartaga o‘tkazish va chek chiqarish
        </button>
      </form>

      {/* Transfer History */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900">Seyfdan kartaga o‘tkazmalar tarixi</h3>
        {transfers.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            Hali seyfdan kartaga o‘tkazma amalga oshirilmagan.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 pr-3">Sana</th>
                  <th className="py-2 pr-3">Summa</th>
                  <th className="py-2 pr-3">Karta</th>
                  <th className="py-2 pr-3">Holat</th>
                  <th className="py-2 pr-3">Izoh</th>
                  <th className="py-2 text-right">Chek</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transfers.map((tr) => {
                  const linkedReceipt = receipts.find((r) => r.id === tr.receiptId || r.orderId === tr.id);
                  return (
                    <tr key={tr.id}>
                      <td className="py-2.5 pr-3 font-mono text-slate-500 whitespace-nowrap">
                        {new Date(tr.createdAtMs).toLocaleDateString('uz-UZ')}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatNum(tr.amountUzs)} UZS
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">
                        {tr.cardMasked} ({tr.cardExpiry})
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-50 border border-emerald-200 text-emerald-700">
                          {tr.status === 'TRANSFERRED' ? 'O‘TKAZILDI' : 'TAYYOR (CHEK)'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 max-w-[200px] truncate">{tr.note}</td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        {linkedReceipt ? (
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(linkedReceipt)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer"
                          >
                            <Receipt className="w-3 h-3" />
                            Chek
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
