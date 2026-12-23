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
  SUBMITTED: 'bg-sky-50 border-sky-200 text-sky-700',
  SCOPING: 'bg-indigo-50 border-indigo-200 text-indigo-700',
  ESCROW_LOCKED: 'bg-violet-50 border-violet-200 text-violet-700',
  IN_PROGRESS: 'bg-amber-50 border-amber-200 text-amber-700',
  DELIVERED: 'bg-teal-50 border-teal-200 text-teal-700',
  COMPLETED: 'bg-emerald-50 border-emerald-200 text-emerald-700',
  CANCELLED: 'bg-slate-100 border-slate-200 text-slate-600',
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
      <div className="bg-gradient-to-r from-blue-50 via-indigo-50 to-violet-50 border border-indigo-200/80 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-indigo-700">
            <Briefcase className="w-4 h-4" />
            B2B / Custom Studio
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Maxsus AI loyihaga buyurtma berish
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            TZ, muddat, budjet va bosqichma-bosqich milestone / escrow oqimi. Token zaxirasiga bog‘lanmaydi.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-emerald-200 text-xs font-semibold text-emerald-700 shrink-0 shadow-xs">
          <Shield className="w-4 h-4" />
          Alohida Escrow oqimi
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4 shadow-xs"
        >
          <h2 className="text-sm font-bold text-slate-900">Yangi TZ yuborish</h2>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">Loyiha nomi</label>
            <input
              type="text"
              required
              minLength={3}
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              placeholder="Masalan: Telegram AI sotuv agenti + CRM integratsiya"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">Texnik topshiriq (TZ)</label>
            <textarea
              required
              minLength={10}
              rows={5}
              value={scopeTz}
              onChange={(e) => setScopeTz(e.target.value)}
              placeholder="Qaysi muammo hal qilinadi, asosiy funksiyalar, integratsiyalar..."
              className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">Muddat (Deadline)</label>
              <input
                type="date"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">Budjet (UZS, min 500,000)</label>
              <input
                type="number"
                required
                min={500000}
                step={100000}
                value={budgetUzs}
                onChange={(e) => setBudgetUzs(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">Milestone / Escrow rejasi</label>
            <input
              type="text"
              required
              value={milestonePlan}
              onChange={(e) => setMilestonePlan(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">Bog‘lanish (Telegram / Telefon)</label>
            <input
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="@username yoki +998 ..."
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-xl disabled:opacity-50 cursor-pointer"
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
          <h2 className="text-sm font-bold text-slate-800">
            Buyurtmalar ro‘yxati ({orders.length})
          </h2>
          {!account ? (
            <div className="p-8 bg-white border border-slate-200 rounded-2xl text-center text-xs text-slate-500">
              Buyurtmalaringizni ko‘rish uchun Google hisobingiz bilan kiring.
            </div>
          ) : loading ? (
            <div className="p-8 text-center text-xs text-slate-500">Yuklanmoqda...</div>
          ) : orders.length === 0 ? (
            <div className="p-8 bg-white border border-slate-200 rounded-2xl text-center text-xs text-slate-500">
              Hozircha buyurtmalar yo‘q.
            </div>
          ) : (
            orders.map((o) => (
              <div
                key={o.id}
                className="bg-white border border-slate-200/90 rounded-2xl p-4 space-y-2.5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {o.projectTitle}
                    </h3>
                    <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                      Budjet: {formatNum(o.budgetUzs)} UZS · Muddat: {o.deadline}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border shrink-0 ${STATUS_BADGE[o.status]}`}
                  >
                    {o.status}
                  </span>
                </div>
                <p className="text-xs text-slate-600 line-clamp-3">{o.scopeTz}</p>
                <p className="text-[11px] font-medium text-indigo-700 border-t border-slate-100 pt-2">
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
