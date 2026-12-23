import { useEffect, useState } from 'react';
import { Briefcase, Loader2, CheckCircle2, AlertCircle, Shield, Lock } from 'lucide-react';
import {
  formatNum,
  type CustomOrderRecord,
  type CustomOrderStatus,
  type PrivateUserAccount,
} from '../shared/catalog';
import { createCustomOrder, fetchCustomOrders } from '../lib/firebase';

interface CustomOrdersViewProps {
  account: PrivateUserAccount | null;
  onOpenAuth: () => void;
}

const STATUS_BADGE: Record<CustomOrderStatus, string> = {
  SUBMITTED: 'bg-sky-500/10 border-sky-500/30 text-sky-300',
  SCOPING: 'bg-indigo-500/10 border-indigo-500/30 text-indigo-300',
  ESCROW_LOCKED: 'bg-violet-500/10 border-violet-500/30 text-violet-300',
  IN_PROGRESS: 'bg-amber-500/10 border-amber-500/30 text-amber-300',
  DELIVERED: 'bg-teal-500/10 border-teal-500/30 text-teal-300',
  COMPLETED: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300',
  CANCELLED: 'bg-zinc-800 border-zinc-700 text-zinc-400',
};

export function CustomOrdersView({ account, onOpenAuth }: CustomOrdersViewProps) {
  const [orders, setOrders] = useState<CustomOrderRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [projectTitle, setProjectTitle] = useState('');
  const [scopeTz, setScopeTz] = useState('');
  const [deadline, setDeadline] = useState('');
  const [budgetUzs, setBudgetUzs] = useState(5000000);
  const [milestonePlan, setMilestonePlan] = useState(
    '30% — Arxitektura & TZ · 40% — MVP & AI integratsiya · 30% — Yakuniy topshirish'
  );
  const [contact, setContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!account) {
      setOrders([]);
      return;
    }
    setLoading(true);
    fetchCustomOrders(account.uid, account.role === 'ADMIN')
      .then(setOrders)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [account?.uid, account?.role]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!account) {
      onOpenAuth();
      return;
    }
    setSubmitting(true);
    setMsg(null);
    setErr(null);
    try {
      const created = await createCustomOrder({
        account,
        projectTitle: projectTitle.trim(),
        scopeTz: scopeTz.trim(),
        deadline: deadline.trim(),
        budgetUzs: Number(budgetUzs),
        milestonePlan: milestonePlan.trim(),
        contact: contact.trim(),
      });
      setOrders((prev) => [created, ...prev]);
      setProjectTitle('');
      setScopeTz('');
      setDeadline('');
      setContact('');
      setMsg('Buyurtma muvaffaqiyatli qabul qilindi! Escrow/Milestone rejasi Firestore da saqlandi.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Buyurtma yuborishda xatolik.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-indigo-400">
            <Briefcase className="w-4 h-4" />
            B2B / Custom Studio
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-100">
            Maxsus AI loyihaga buyurtma berish
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            TZ, muddat, budjet va bosqichma-bosqich milestone / escrow oqimi. Token zaxirasiga bog‘lanmaydi.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 shrink-0">
          <Shield className="w-4 h-4" />
          Alohida Escrow oqimi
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 bg-[#111114] border border-[#27272A] rounded-2xl p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-zinc-100">Yangi TZ yuborish</h2>

          <div className="space-y-1.5">
            <label className="text-xs text-zinc-400 block">Loyiha nomi</label>
            <input
              type="text"
              required
              minLength={3}
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              placeholder="Masalan: Telegram AI sotuv agenti + CRM integratsiya"
              className="w-full px-3 py-2 text-sm bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-zinc-400 block">Texnik topshiriq (TZ)</label>
            <textarea
              required
              minLength={10}
              rows={5}
              value={scopeTz}
              onChange={(e) => setScopeTz(e.target.value)}
              placeholder="Qaysi muammo hal qilinadi, asosiy funksiyalar, integratsiyalar..."
              className="w-full px-3 py-2 text-xs sm:text-sm bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400 block">Muddat (Deadline)</label>
              <input
                type="date"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400 block">Budjet (UZS, min 500,000)</label>
              <input
                type="number"
                required
                min={500000}
                step={100000}
                value={budgetUzs}
                onChange={(e) => setBudgetUzs(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-zinc-400 block">Milestone / Escrow rejasi</label>
            <input
              type="text"
              required
              value={milestonePlan}
              onChange={(e) => setMilestonePlan(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-200 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-zinc-400 block">Bog‘lanish (Telegram / Telefon)</label>
            <input
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="@username yoki +998 ..."
              className="w-full px-3 py-2 text-sm bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 rounded-xl disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : !account ? (
              <Lock className="w-4 h-4" />
            ) : null}
            {account ? 'Buyurtmani yuborish' : 'Yuborish uchun Google bilan kiring'}
          </button>
        </form>

        <div className="lg:col-span-6 space-y-3">
          <h2 className="text-sm font-semibold text-zinc-200">
            Buyurtmalar ro‘yxati ({orders.length})
          </h2>
          {!account ? (
            <div className="p-8 bg-[#111114] border border-[#27272A] rounded-2xl text-center text-xs text-zinc-500">
              Buyurtmalaringizni ko‘rish uchun hisobga kiring.
            </div>
          ) : loading ? (
            <div className="p-8 text-center text-xs text-zinc-500">Yuklanmoqda...</div>
          ) : orders.length === 0 ? (
            <div className="p-8 bg-[#111114] border border-[#27272A] rounded-2xl text-center text-xs text-zinc-500">
              Hozircha buyurtmalar yo‘q.
            </div>
          ) : (
            orders.map((o) => (
              <div
                key={o.id}
                className="bg-[#111114] border border-[#27272A] rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-100 truncate">
                      {o.projectTitle}
                    </h3>
                    <p className="text-[11px] font-mono text-zinc-500 tabular-nums">
                      Budjet: {formatNum(o.budgetUzs)} UZS · Muddat: {o.deadline}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded border shrink-0 ${STATUS_BADGE[o.status]}`}
                  >
                    {o.status}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 line-clamp-3">{o.scopeTz}</p>
                <p className="text-[11px] text-indigo-300/90 border-t border-[#27272A] pt-2">
                  {o.milestonePlan}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
