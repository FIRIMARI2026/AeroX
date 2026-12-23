import { useEffect, useState } from 'react';
import {
  Wallet,
  ShieldCheck,
  ShieldAlert,
  Copy,
  Check,
  LogOut,
  Lock,
  Sparkles,
  CreditCard,
} from 'lucide-react';
import {
  TOKEN_PRICE_UZS,
  formatNum,
  type DualLedgerEntry,
  type PrivateUserAccount,
} from '../shared/catalog';
import { fetchUserLedger, verifyLedgerChain } from '../lib/firebase';

interface WalletViewProps {
  account: PrivateUserAccount | null;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export function WalletView({ account, onOpenAuth, onLogout }: WalletViewProps) {
  const [entries, setEntries] = useState<DualLedgerEntry[]>([]);
  const [chainState, setChainState] = useState<{ ok: boolean; brokenAtSeq?: number }>({ ok: true });
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [webhooks, setWebhooks] = useState<{ payme: boolean; click: boolean; stripe: boolean } | null>(
    null
  );

  useEffect(() => {
    fetch('/api/webhooks/status')
      .then((r) => r.json())
      .then((d) => setWebhooks({ payme: Boolean(d.payme), click: Boolean(d.click), stripe: Boolean(d.stripe) }))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!account) {
      setEntries([]);
      return;
    }
    setLoading(true);
    fetchUserLedger(account.uid)
      .then(async (list) => {
        setEntries(list);
        setChainState(await verifyLedgerChain(list));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [account?.uid, account?.promoTokens, account?.paidTokens]);

  function copyId() {
    if (!account) return;
    navigator.clipboard.writeText(account.publicId).catch(() => {});
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  }

  if (!account) {
    return (
      <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-10 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center text-indigo-400">
          <Wallet className="w-5 h-5" />
        </div>
        <h1 className="text-xl font-semibold text-zinc-100">Ikki balansli hamyon & SHA-256 Ledger</h1>
        <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
          promo_tokens (bonus/duel), paid_tokens (real to‘lov), shaxsiy 6 xonali ID va kriptografik SHA-256 jurnalni ko‘rish uchun hisob oching yoki ID bilan kiring.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl cursor-pointer"
        >
          <Lock className="w-4 h-4" />
          Kirish
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Personal ID */}
      <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl font-semibold text-zinc-100 truncate">{account.name}</h1>
          <p className="text-xs font-mono text-zinc-400 truncate">{account.email}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={copyId}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#09090B] border border-[#27272A] text-xs font-mono text-zinc-200 hover:border-indigo-500/40 cursor-pointer"
          >
            <span>ID: {account.publicId}</span>
            {copiedId ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-zinc-500" />
            )}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#18181B] border border-[#27272A] text-xs text-zinc-300 hover:text-white cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Chiqish
          </button>
        </div>
      </div>

      {/* Dual Balance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-emerald-400">
            <span className="font-mono">promo_tokens</span>
            <Sparkles className="w-4 h-4" />
          </div>
          <p className="text-2xl font-mono font-bold text-zinc-100 tabular-nums">
            {formatNum(account.promoTokens)} <span className="text-sm text-zinc-500">tok</span>
          </p>
          <p className="text-[11px] text-zinc-500">
            Bonus / quest / duel mukofotlari · Naqdga yechilmaydi
          </p>
        </div>

        <div className="bg-[#111114] border border-indigo-500/30 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-indigo-400">
            <span className="font-mono">paid_tokens</span>
            <CreditCard className="w-4 h-4" />
          </div>
          <p className="text-2xl font-mono font-bold text-zinc-100 tabular-nums">
            {formatNum(account.paidTokens)} <span className="text-sm text-zinc-500">tok</span>
          </p>
          <p className="text-[11px] text-zinc-500 tabular-nums">
            Qiymati: {formatNum(account.paidTokens * TOKEN_PRICE_UZS)} UZS · Tasdiqlangan to‘lov
          </p>
        </div>

        <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-amber-400">
            <span className="font-mono">vault_locked_tokens</span>
            <ShieldAlert className="w-4 h-4" />
          </div>
          <p className="text-2xl font-mono font-bold text-zinc-100 tabular-nums">
            {formatNum(account.vaultLockedTokens)} <span className="text-sm text-zinc-500">tok</span>
          </p>
          <p className="text-[11px] text-zinc-500">Holat: {account.fraudStatus}</p>
        </div>
      </div>

      {/* Payment Gateway Endpoints Overview */}
      {webhooks && (
        <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-zinc-100">To‘lov webhook himoyasi</h2>
            <p className="text-xs text-zinc-500">
              Imzo tekshiruvi (timingSafeEqual) serverda yoqilgan. Kalitlar sozlanmaguncha fail-closed.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono">
            {(['payme', 'click', 'stripe'] as const).map((gw) => (
              <span
                key={gw}
                className={`px-2.5 py-1 rounded-lg border uppercase ${
                  webhooks[gw]
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-zinc-900 border-[#27272A] text-zinc-400'
                }`}
              >
                {gw}: {webhooks[gw] ? 'READY' : 'LOCKED'}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* SHA-256 Append-only Ledger Table */}
      <div className="bg-[#111114] border border-[#27272A] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#27272A] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            {chainState.ok ? (
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-red-400" />
            )}
            <h2 className="text-sm font-semibold text-zinc-100">
              Append-only SHA-256 Ledger ({entries.length})
            </h2>
          </div>
          <span
            className={`text-[11px] font-mono px-2.5 py-1 rounded-lg border ${
              chainState.ok
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : 'bg-red-500/10 border-red-500/25 text-red-300'
            }`}
          >
            {chainState.ok ? 'ZANJIR TASDIQLANGAN' : `BUZILGAN (#${chainState.brokenAtSeq})`}
          </span>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-xs text-zinc-500">Yuklanmoqda...</div>
          ) : entries.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">Hozircha ledger yozuvlari yo‘q.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#09090B] text-zinc-500 border-b border-[#27272A]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">#</th>
                  <th className="px-4 py-2.5 font-medium">Amal</th>
                  <th className="px-4 py-2.5 font-medium">Balans</th>
                  <th className="px-4 py-2.5 font-medium">Delta</th>
                  <th className="px-4 py-2.5 font-medium">Tannarx</th>
                  <th className="px-4 py-2.5 font-medium">SHA-256 Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#27272A]">
                {entries.map((e) => (
                  <tr key={e.id} className="hover:bg-[#18181B]/60">
                    <td className="px-4 py-3 font-mono text-zinc-500 tabular-nums">{e.seq}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-zinc-200">{e.type}</div>
                      <div className="text-[11px] text-zinc-500 line-clamp-1">{e.auditLog}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-400">{e.bucket}</td>
                    <td
                      className={`px-4 py-3 font-mono font-semibold tabular-nums ${
                        e.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {e.delta >= 0 ? '+' : ''}
                      {e.delta}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-400 tabular-nums">
                      {e.costUsd ? `$${e.costUsd.toFixed(5)}` : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-500">
                      {e.hash.slice(0, 14)}…
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
