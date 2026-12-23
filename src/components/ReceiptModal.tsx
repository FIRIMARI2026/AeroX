import { useEffect, useMemo, useState } from 'react';
import {
  Printer,
  Download,
  Copy,
  Check,
  X,
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { formatNum, type PaymentReceiptRecord } from '../shared/catalog';
import { sha256Hex } from '../lib/security';

interface ReceiptModalProps {
  receipt: PaymentReceiptRecord | null;
  onClose: () => void;
}

const STATUS_META: Record<
  PaymentReceiptRecord['status'],
  { label: string; className: string; icon: typeof CheckCircle2 }
> = {
  ISSUED_PENDING: {
    label: 'Qabul qilindi (tasdiqlash kutilmoqda)',
    className: 'bg-amber-50 border-amber-200 text-amber-800',
    icon: Clock,
  },
  PAID_CONFIRMED: {
    label: 'To‘lov tasdiqlangan',
    className: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    icon: CheckCircle2,
  },
  PAYOUT_REQUESTED: {
    label: 'Yechish so‘rovi qabul qilindi',
    className: 'bg-blue-50 border-blue-200 text-blue-800',
    icon: Clock,
  },
  PAYOUT_COMPLETED: {
    label: 'Kartaga to‘lab berildi',
    className: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Rad etilgan',
    className: 'bg-red-50 border-red-200 text-red-800',
    icon: AlertCircle,
  },
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function VerificationMatrix({ hash }: { hash: string }) {
  const cells = useMemo(() => {
    const size = 9;
    const out: boolean[] = [];
    const source = hash.padEnd(81, '0');
    for (let i = 0; i < size * size; i++) {
      const code = parseInt(source[i % source.length], 16) || 0;
      const r = Math.floor(i / size);
      const c = i % size;
      const isCorner = (r < 2 && c < 2) || (r < 2 && c >= size - 2) || (r >= size - 2 && c < 2);
      out.push(isCorner ? true : code % 2 === 0);
    }
    return out;
  }, [hash]);

  return (
    <svg
      viewBox="0 0 90 90"
      className="w-20 h-20 rounded-lg border border-slate-200 bg-white p-1 shrink-0"
      aria-label="Verification code"
    >
      {cells.map((filled, idx) => {
        if (!filled) return null;
        const r = Math.floor(idx / 9);
        const c = idx % 9;
        return <rect key={idx} x={c * 10 + 1} y={r * 10 + 1} width={8} height={8} rx={1.5} fill="#0f172a" />;
      })}
    </svg>
  );
}

export function ReceiptModal({ receipt, onClose }: ReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const [hashValid, setHashValid] = useState<boolean | null>(null);

  useEffect(() => {
    if (!receipt) {
      setHashValid(null);
      return;
    }
    const hashInput = [
      receipt.receiptNumber,
      receipt.orderId,
      receipt.orderType,
      receipt.ownerId,
      receipt.tokens,
      receipt.amountUzs,
      receipt.paymentMethod,
      receipt.cardMasked || '',
      receipt.status,
    ].join('|');
    sha256Hex(hashInput)
      .then((computed) => setHashValid(computed === receipt.verificationHash))
      .catch(() => setHashValid(null));
  }, [receipt]);

  if (!receipt) return null;

  const meta = STATUS_META[receipt.status] ?? STATUS_META.ISSUED_PENDING;
  const StatusIcon = meta.icon;
  const dateStr = new Date(receipt.createdAtMs || Date.now()).toLocaleString('uz-UZ', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  async function handleCopy() {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(receipt.receiptNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  }

  function handleDownload() {
    if (!receipt) return;
    const html = `<!doctype html>
<html lang="uz">
<head>
<meta charset="utf-8" />
<title>AeroX Chek — ${escapeHtml(receipt.receiptNumber)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f4f7fb; color: #0f172a; padding: 32px; }
  .card { max-width: 460px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .muted { color: #64748b; font-size: 12px; }
  .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px dashed #e2e8f0; font-size: 13px; }
  .total { font-size: 18px; font-weight: 700; color: #1d4ed8; }
  .hash { font-family: monospace; font-size: 11px; background: #f8fafc; padding: 10px; border-radius: 8px; word-break: break-all; margin-top: 14px; border: 1px solid #e2e8f0; }
</style>
</head>
<body>
  <div class="card">
    <h1>AeroX AI-SaaS</h1>
    <div class="muted">Rasmiy elektron to‘lov cheki · ${escapeHtml(receipt.receiptNumber)}</div>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0;" />
    <div class="row"><span>Sana</span><strong>${escapeHtml(dateStr)}</strong></div>
    <div class="row"><span>Mijoz</span><strong>${escapeHtml(receipt.ownerName)}</strong></div>
    <div class="row"><span>Xizmat / Paket</span><strong>${escapeHtml(receipt.itemTitle)}</strong></div>
    <div class="row"><span>To‘lov usuli</span><strong>${escapeHtml(receipt.paymentMethod)}</strong></div>
    <div class="row"><span>Karta</span><strong>${escapeHtml(receipt.cardMasked || '—')} ${receipt.cardExpiry ? `(${escapeHtml(receipt.cardExpiry)})` : ''}</strong></div>
    <div class="row"><span>Tokenlar</span><strong>${escapeHtml(formatNum(receipt.tokens))} tok${receipt.bonusPromoTokens > 0 ? ` (+${escapeHtml(formatNum(receipt.bonusPromoTokens))} promo)` : ''}</strong></div>
    <div class="row"><span>Holat</span><strong>${escapeHtml(meta.label)}</strong></div>
    <div class="row" style="border-bottom:none;padding-top:12px;"><span>Jami summa</span><span class="total">${escapeHtml(formatNum(receipt.amountUzs))} UZS</span></div>
    ${receipt.note ? `<p class="muted" style="margin-top:12px;">${escapeHtml(receipt.note)}</p>` : ''}
    <div class="hash">SHA-256: ${escapeHtml(receipt.verificationHash)}</div>
  </div>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${receipt.receiptNumber}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 print:bg-white print:p-0">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden print:shadow-none print:border-0">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-teal-600 text-white p-5 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 font-bold text-base">
              <span className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </span>
              AeroX Elektron Chek
            </div>
            <p className="text-xs font-mono text-blue-100">{receipt.receiptNumber}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition-colors cursor-pointer print:hidden"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold ${meta.className}`}>
            <StatusIcon className="w-4 h-4 shrink-0" />
            {meta.label}
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-slate-200">
              <span className="text-slate-500">Sana va vaqt</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">{dateStr}</span>
            </div>
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-slate-200">
              <span className="text-slate-500">Foydalanuvchi</span>
              <span className="font-semibold text-slate-900">{receipt.ownerName}</span>
            </div>
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-slate-200">
              <span className="text-slate-500">Buyurtma / Xizmat</span>
              <span className="font-semibold text-slate-900 text-right">{receipt.itemTitle}</span>
            </div>
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-slate-200">
              <span className="text-slate-500">To‘lov usuli</span>
              <span className="font-mono font-semibold text-slate-800">{receipt.paymentMethod}</span>
            </div>
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-slate-200">
              <span className="text-slate-500">Karta</span>
              <span className="font-mono font-semibold text-slate-800">
                {receipt.cardMasked || '—'}{' '}
                {receipt.cardExpiry ? <span className="text-slate-500">({receipt.cardExpiry})</span> : ''}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-slate-200">
              <span className="text-slate-500">Tokenlar</span>
              <span className="font-mono font-bold text-emerald-700 tabular-nums">
                {formatNum(receipt.tokens)} tok
                {receipt.bonusPromoTokens > 0 ? ` (+${formatNum(receipt.bonusPromoTokens)} promo)` : ''}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-sm font-bold text-slate-900">Jami summa</span>
              <span className="text-lg font-mono font-bold text-blue-700 tabular-nums">
                {formatNum(receipt.amountUzs)} UZS
              </span>
            </div>
          </div>

          {receipt.note && (
            <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              {receipt.note}
            </p>
          )}

          {/* Integrity Hash + Matrix */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <VerificationMatrix hash={receipt.verificationHash} />
            <div className="min-w-0 space-y-1">
              <div
                className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                  hashValid === false ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {hashValid === false
                  ? 'Ogohlantirish: chek imzosi mos emas!'
                  : hashValid === true
                    ? 'Haqiqiy chek (SHA-256 tasdiqlangan)'
                    : 'SHA-256 tekshirilmoqda...'}
              </div>
              <p className="text-[10px] font-mono text-slate-500 break-all leading-relaxed">
                {receipt.verificationHash}
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-3 gap-2 pt-1 print:hidden">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Nusxalandi' : 'Nusxalash'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-xl cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Yuklab olish
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Chop etish
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
