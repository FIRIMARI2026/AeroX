import { useState } from 'react';
import { Lock, ShieldAlert, Loader2, KeyRound } from 'lucide-react';
import type { SiteGateRecord } from '../shared/catalog';
import { verifySecretPbkdf2 } from '../lib/security';

interface SectionGateLockProps {
  gate: SiteGateRecord;
  isAdmin: boolean;
  onUnlocked: () => void;
}

export function SectionGateLock({ gate, isAdmin, onUnlocked }: SectionGateLockProps) {
  const [password, setPassword] = useState('');
  const [checking, setChecking] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!password.trim()) {
      setErr('Iltimos, kirish parolini kiriting.');
      return;
    }
    setChecking(true);
    try {
      const ok = await verifySecretPbkdf2(password.trim(), gate.salt, gate.verifierHash);
      if (ok) {
        onUnlocked();
      } else {
        setErr('Parol noto‘g‘ri. Qaytadan urinib ko‘ring.');
      }
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="max-w-md mx-auto my-8 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5 text-center">
      <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-xs">
        <Lock className="w-5 h-5" />
      </div>

      <div className="space-y-1">
        <h2 className="text-lg font-bold text-slate-900">
          {gate.label} — Parol bilan himoyalangan
        </h2>
        <p className="text-xs text-slate-500">
          Ushbu bo‘lim administrator tomonidan qulflangan. Davom etish uchun parolni kiriting.
        </p>
        {gate.hint && (
          <p className="text-[11px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1 inline-block mt-2">
            Ishora: {gate.hint}
          </p>
        )}
      </div>

      <form onSubmit={handleUnlock} className="space-y-3 text-left">
        <div className="relative">
          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Bo‘lim paroli"
            className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>

        {err && (
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            {err}
          </div>
        )}

        <button
          type="submit"
          disabled={checking}
          className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-xl disabled:opacity-50 cursor-pointer"
        >
          {checking && <Loader2 className="w-4 h-4 animate-spin" />}
          Qulfni ochish
        </button>
      </form>

      {isAdmin && (
        <button
          type="button"
          onClick={onUnlocked}
          className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
        >
          Admin sifatida darhol kirish
        </button>
      )}
    </div>
  );
}
