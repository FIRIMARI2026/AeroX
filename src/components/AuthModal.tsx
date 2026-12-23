import { useState } from 'react';
import { X, AlertCircle, Loader2, ShieldCheck, Database } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import type { PrivateUserAccount } from '../shared/catalog';
import { useI18n } from '../lib/i18n';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (account: PrivateUserAccount) => void;
}

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  const { lang } = useI18n();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleGoogleLogin() {
    setLoading(true);
    setError(null);
    try {
      const account = await signInWithGoogle();
      onSuccess(account);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Kirishda xatolik yuz berdi.';
      if (msg.includes('unauthorized-domain')) {
        setError(
          'Ushbu domen Firebase Authentication Authorized domains ro‘yxatiga qo‘shilmagan.'
        );
      } else if (msg.includes('popup-closed-by-user')) {
        setError('Kirish oynasi yopildi. Qayta urinib ko‘ring.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-[#111114] border border-[#27272A] rounded-2xl overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-[#27272A] flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-100">
            {lang === 'ru'
              ? 'Вход в AeroX 2.0'
              : lang === 'en'
                ? 'Sign in to AeroX 2.0'
                : 'AeroX 2.0 ga kirish'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="p-1.5 text-zinc-500 hover:text-zinc-200 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="space-y-2 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
              <Database className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-zinc-100">
              Firebase Firestore doimiy hisobi
            </p>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Balansingiz, 6 xonali ID, SHA-256 ledger tarixi, Studio ishlari va buyurtmalaringiz bulutli bazada doimiy saqlanadi — server qayta ishga tushsa ham o‘chmaydi.
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-3 px-4 py-2.5 text-sm font-semibold text-zinc-950 bg-white hover:bg-zinc-200 rounded-xl disabled:opacity-50 transition-colors cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
            )}
            Google orqali davom etish
          </button>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Yangi hisobga +50 promo_tokens xush kelibsiz bonusi
          </div>
        </div>
      </div>
    </div>
  );
}
