import { useEffect, useState } from 'react';
import { CreditCard, Loader2, CheckCircle2, AlertCircle, Lock, ShieldCheck, Receipt } from 'lucide-react';
import {
  MIN_WITHDRAW_TOKENS,
  TOKEN_PRICE_UZS,
  formatCardDigits,
  formatExpiryInput,
  formatNum,
  type PaymentReceiptRecord,
  type PayoutRequestRecord,
  type PrivateUserAccount,
} from '../shared/catalog';
import { detectCardNetwork, validateRealCard } from '../shared/cardValidation';
import {
  createPaymentReceipt,
  createPayoutRequest,
  fetchPaymentReceipts,
  fetchPayoutRequests,
} from '../lib/firebase';
import { ReceiptModal } from './ReceiptModal';

interface CardWithdrawPanelProps {
  account: PrivateUserAccount | null;
  onAccountUpdate: (acc: PrivateUserAccount) => void;
  onOpenAuth: () => void;
}

export function CardWithdrawPanel({
  account,
  onAccountUpdate,
  onOpenAuth,
}: CardWithdrawPanelProps) {
  const [amount, setAmount] = useState(MIN_WITHDRAW_TOKENS);
  const [cardInput, setCardInput] = useState('');
  const [expiryInput, setExpiryInput] = useState('');
  const [requests, setRequests] = useState<PayoutRequestRecord[]>([]);
  const [receipts, setReceipts] = useState<PaymentReceiptRecord[]>([]);
  const [activeReceipt, setActiveReceipt] = useState<PaymentReceiptRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!account) {
      setRequests([]);
      setReceipts([]);
      return;
    }
    fetchPayoutRequests(account.uid, account.role === 'ADMIN')
      .then(setRequests)
      .catch(() => {});
    fetchPaymentReceipts(account.uid, account.role === 'ADMIN')
      .then((list) => setReceipts(list.filter((r) => r.orderType === 'CARD_WITHDRAW')))
      .catch(() => {});
  }, [account?.uid, account?.role]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    if (!account) {
      onOpenAuth();
      return;
    }
    const safeAmount = Math.round(Number(amount));
    if (safeAmount < MIN_WITHDRAW_TOKENS) {
      setErr(`Minimal yechish: ${formatNum(MIN_WITHDRAW_TOKENS)} paid_tokens.`);
      return;
    }
    if (account.paidTokens < safeAmount) {
      setErr(`paid_tokens yetarli emas (mavjud: ${formatNum(account.paidTokens)} tok).`);
      return;
    }
    const localCheck = validateRealCard(cardInput, expiryInput);
    if (!localCheck.valid) {
      setErr(localCheck.error || 'Bunday karta topilmadi!');
      return;
    }

    setBusy(true);
    try {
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

      const res = await createPayoutRequest({
        account,
        amountTokens: safeAmount,
        cardMasked: verifyData.masked,
        cardLast4: verifyData.last4,
        cardExpiry: verifyData.expiry,
      });
      onAccountUpdate(res.account);
      setRequests((prev) => [res.request, ...prev]);
      const issued = await createPaymentReceipt({
        orderId: res.request.id,
        orderType: 'CARD_WITHDRAW',
        ownerId: account.uid,
        ownerName: account.name,
        itemTitle: `Kartaga pul yechish (${safeAmount} paid tok)`,
        tokens: safeAmount,
        bonusPromoTokens: 0,
        amountUzs: safeAmount * TOKEN_PRICE_UZS,
        paymentMethod: 'CARD_PAYOUT',
        cardMasked: verifyData.masked,
        cardExpiry: res.request.cardExpiry,
        status: 'PAYOUT_REQUESTED',
        note: `Karta tekshirildi (${cardLabel}). Admin to‘lovni tasdiqlagach yakuniy chek shakllantiriladi.`,
      }).catch(() => null);
      if (issued) {
        setReceipts((prev) => [issued, ...prev]);
        setActiveReceipt(issued);
      }
      setCardInput('');
      setExpiryInput('');
      setMsg(
        `Karta tasdiqlandi (${cardLabel} ${verifyData.masked}). So‘rov yuborildi (${formatNum(safeAmount)} tok = ${formatNum(safeAmount * TOKEN_PRICE_UZS)} UZS) va elektron chek chiqarildi.`
      );
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Yechish so‘rovida xatolik.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-white border border-blue-200/90 rounded-2xl p-5 space-y-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-blue-600" />
            Karta raqam va yaroqlilik muddati bilan pul yechish (Firebase)
          </h2>
          <p className="text-xs text-slate-500">
            Faqat <code>paid_tokens</code> yechiladi (1,000+ tok = 1,250,000+ UZS). Xavfsizlik uchun faqat maskalangan karta raqam va muddati (MM/YY) saqlanadi.
          </p>
        </div>
        {account && (
          <div className="text-xs font-mono font-bold text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl shrink-0 tabular-nums">
            Mavjud: {formatNum(account.paidTokens)} paid tok
          </div>
        )}
      </div>

      {!account ? (
        <button
          type="button"
          onClick={onOpenAuth}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5" />
          Google bilan kirish
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Token miqdori (min 1,000)</label>
              <input
                type="number"
                required
                min={MIN_WITHDRAW_TOKENS}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
            <div className="space-y-1">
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
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Yaroqlilik muddati</label>
              <input
                type="text"
                required
                inputMode="numeric"
                value={expiryInput}
                onChange={(e) => setExpiryInput(formatExpiryInput(e.target.value))}
                placeholder="MM/YY"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              Summa: <strong className="font-mono tabular-nums">{formatNum(Math.max(0, amount) * TOKEN_PRICE_UZS)} UZS</strong> · CVV so‘ralmaydi
            </span>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-rose-500 to-orange-500 hover:from-rose-600 hover:to-orange-600 rounded-xl disabled:opacity-50 cursor-pointer"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Kartaga yechish so‘rovi
            </button>
          </div>
        </form>
      )}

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

      {requests.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <h3 className="text-xs font-bold text-slate-700">Pul yechish so‘rovlari ({requests.length})</h3>
          {requests.map((r) => {
            const rc = receipts.find((x) => x.orderId === r.id);
            return (
              <div
                key={r.id}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs flex-wrap"
              >
                <div className="font-mono text-slate-700">
                  {r.cardMasked} ({r.cardExpiry}) · {formatNum(r.amountTokens)} tok ({formatNum(r.amountUzs)} UZS)
                </div>
                <div className="flex items-center gap-2">
                  {rc && (
                    <button
                      type="button"
                      onClick={() => setActiveReceipt(rc)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 cursor-pointer"
                    >
                      <Receipt className="w-3 h-3" />
                      Chek
                    </button>
                  )}
                  <span
                    className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border ${
                      r.status === 'APPROVED'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : r.status === 'REJECTED'
                          ? 'bg-red-50 border-red-200 text-red-700'
                          : 'bg-amber-50 border-amber-200 text-amber-700'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
