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
} from 'lucide-react';
import {
  ADMIN_RESERVE_DEFAULT_TOKENS,
  TOKEN_PRICE_UZS,
  formatNum,
  type AdminAuditLog,
  type AiMetricRecord,
  type CustomOrderRecord,
  type CustomOrderStatus,
  type PrivateUserAccount,
} from '../shared/catalog';
import {
  adminGrantTokens,
  fetchAdminAuditLogs,
  fetchAiMetricsForAdmin,
  fetchAllUsersForAdmin,
  fetchCustomOrders,
  updateCustomOrderStatus,
} from '../lib/firebase';

interface AdminConsoleViewProps {
  account: PrivateUserAccount;
  onRefreshAccount: () => void;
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

export function AdminConsoleView({ account, onRefreshAccount }: AdminConsoleViewProps) {
  const [users, setUsers] = useState<PrivateUserAccount[]>([]);
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [metrics, setMetrics] = useState<AiMetricRecord[]>([]);
  const [orders, setOrders] = useState<CustomOrderRecord[]>([]);
  const [targetUid, setTargetUid] = useState('');
  const [amount, setAmount] = useState(50);
  const [bucket, setBucket] = useState<'PROMO' | 'PAID'>('PROMO');
  const [note, setNote] = useState('Limited admin grant');
  const [granting, setGranting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function loadAll() {
    try {
      const [u, l, m, o] = await Promise.all([
        fetchAllUsersForAdmin(),
        fetchAdminAuditLogs(),
        fetchAiMetricsForAdmin(),
        fetchCustomOrders(account.uid, true),
      ]);
      setUsers(u);
      setLogs(l);
      setMetrics(m);
      setOrders(o);
      if (!targetUid && u.length > 0) setTargetUid(u[0].uid);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Admin ma’lumotlarini yuklashda xatolik.');
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const totalGranted = logs.reduce((s, l) => s + Math.max(0, l.deltaTokens), 0);
  const reserveRemaining = Math.max(0, ADMIN_RESERVE_DEFAULT_TOKENS - totalGranted);
  const totalRevenueUzs = metrics.reduce((s, m) => s + m.revenueUzs, 0);
  const totalCostUsd = metrics.reduce((s, m) => s + m.estCostUsd, 0);
  const totalMarginUzs = metrics.reduce((s, m) => s + m.marginUzs, 0);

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

  return (
    <div className="space-y-6">
      <div className="bg-[#111114] border border-violet-500/30 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-violet-400">
            <Shield className="w-4 h-4" />
            RBAC Admin Console
          </div>
          <h1 className="text-xl font-semibold text-zinc-100">
            500,000 Token Zaxira & Iqtisodiy Audit
          </h1>
          <p className="text-xs text-zinc-400">
            Nominal qiymat: {formatNum(ADMIN_RESERVE_DEFAULT_TOKENS * TOKEN_PRICE_UZS)} UZS · Har bir grant admin_audit_logs ga muhrlanadi.
          </p>
        </div>
        <div className="text-right font-mono tabular-nums">
          <div className="text-[11px] text-zinc-500">Qolgan zaxira</div>
          <div className="text-xl font-bold text-violet-300">{formatNum(reserveRemaining)} tok</div>
        </div>
      </div>

      {/* Economics Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="bg-[#111114] border border-[#27272A] rounded-xl p-4">
          <div className="text-[11px] text-zinc-500 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" /> Foydalanuvchilar
          </div>
          <div className="text-lg font-mono font-bold text-zinc-100 tabular-nums mt-1">
            {users.length}
          </div>
        </div>
        <div className="bg-[#111114] border border-[#27272A] rounded-xl p-4">
          <div className="text-[11px] text-zinc-500 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-indigo-400" /> AI Tushum
          </div>
          <div className="text-lg font-mono font-bold text-indigo-300 tabular-nums mt-1">
            {formatNum(Math.round(totalRevenueUzs))} UZS
          </div>
        </div>
        <div className="bg-[#111114] border border-[#27272A] rounded-xl p-4">
          <div className="text-[11px] text-zinc-500">API Tannarx</div>
          <div className="text-lg font-mono font-bold text-amber-300 tabular-nums mt-1">
            ${totalCostUsd.toFixed(4)}
          </div>
        </div>
        <div className="bg-[#111114] border border-[#27272A] rounded-xl p-4">
          <div className="text-[11px] text-zinc-500">Sof Marja</div>
          <div className="text-lg font-mono font-bold text-emerald-400 tabular-nums mt-1">
            +{formatNum(Math.round(totalMarginUzs))} UZS
          </div>
        </div>
      </div>

      {msg && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {msg}
        </div>
      )}
      {err && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {err}
        </div>
      )}

      {/* Limited Grant Form */}
      <form
        onSubmit={handleGrant}
        className="bg-[#111114] border border-[#27272A] rounded-2xl p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
          <Send className="w-4 h-4 text-indigo-400" />
          Limitli token grant (admin_audit_logs)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            value={targetUid}
            onChange={(e) => setTargetUid(e.target.value)}
            className="sm:col-span-2 px-3 py-2 text-xs bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-100"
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
            className="px-3 py-2 text-xs bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-100"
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
            className="px-3 py-2 text-xs font-mono bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-100"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Audit izohi..."
            className="flex-1 px-3 py-2 text-xs bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-100"
          />
          <button
            type="submit"
            disabled={granting}
            className="inline-flex items-center justify-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl disabled:opacity-50 cursor-pointer"
          >
            {granting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Grant yuborish
          </button>
        </div>
      </form>

      {/* Custom Orders Manager */}
      <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-indigo-400" />
          B2B Custom Orders ({orders.length})
        </h2>
        {orders.length === 0 ? (
          <p className="text-xs text-zinc-500">Hozircha buyurtmalar yo‘q.</p>
        ) : (
          <div className="space-y-2.5">
            {orders.map((o) => (
              <div
                key={o.id}
                className="p-3 rounded-xl bg-[#09090B] border border-[#27272A] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-100 truncate">
                    {o.projectTitle} — {formatNum(o.budgetUzs)} UZS
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate">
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
                  className="px-2.5 py-1.5 text-[11px] font-mono bg-[#18181B] border border-[#27272A] rounded-lg text-zinc-200"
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
      <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
          <History className="w-4 h-4 text-zinc-400" />
          Admin Audit Logs ({logs.length})
        </h2>
        {logs.length === 0 ? (
          <p className="text-xs text-zinc-500">Hozircha yozuv yo‘q.</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {logs.map((l) => (
              <div
                key={l.id}
                className="p-2.5 rounded-xl bg-[#09090B] border border-[#27272A] flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono text-indigo-300">{l.action}</span>
                  <span className="text-zinc-500 mx-2">·</span>
                  <span className="text-zinc-300">{l.note}</span>
                </div>
                <span className="font-mono text-emerald-400 shrink-0">
                  +{l.deltaTokens} {l.bucket}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
