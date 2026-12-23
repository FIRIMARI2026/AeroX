import { useEffect, useState } from 'react';
import { X, AlertCircle, Loader2, ShieldCheck, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import {
  apiFetch,
  ApiError,
  getLastEmail,
  setAuthToken,
  setLastEmail,
} from '../lib/api';
import { signInWithGoogle } from '../lib/firebase';
import { useI18n } from '../lib/i18n';
import type { PrivateUserAccount, PublicUser } from '../shared/catalog';

interface AuthModalProps {
  open: boolean;
  hasAdmin: boolean;
  currentUser?: PublicUser | null;
  currentFbAccount?: PrivateUserAccount | null;
  onClose: () => void;
  onSuccess: (user: PublicUser) => void;
  onFirebaseSuccess?: (account: PrivateUserAccount) => void;
}

export function AuthModal({
  open,
  hasAdmin,
  currentUser = null,
  currentFbAccount = null,
  onClose,
  onSuccess,
  onFirebaseSuccess,
}: AuthModalProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'login' | 'register'>(() =>
    getLastEmail() ? 'login' : 'register'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState(() => getLastEmail());
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [remember, setRemember] = useState(true);
  const [showEmailForm, setShowEmailForm] = useState(true);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const saved = currentUser?.email || currentFbAccount?.email || getLastEmail();
    if (saved) {
      setEmail(saved);
      setMode('login');
    }
    setError(null);
    // If already logged into one account, collapse the confusing redundant email form
    setShowEmailForm(!currentUser && !currentFbAccount);
  }, [open, currentUser, currentFbAccount]);

  if (!open) return null;

  async function handleGoogleLogin() {
    setGoogleLoading(true);
    setError(null);
    try {
      const account = await signInWithGoogle();
      if (account.email) setLastEmail(account.email);
      onFirebaseSuccess?.(account);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('auth_generic_err');
      if (msg.includes('unauthorized-domain')) {
        setError(
          'Bu domen Firebase Console → Authentication → Authorized domains ro‘yxatiga qo‘shilmagan.'
        );
      } else if (msg.includes('popup-closed-by-user')) {
        setError('Google oynasi yopildi. Qayta urinib ko‘ring.');
      } else {
        setError(msg);
      }
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { email: cleanEmail, password }
          : {
              name: name.trim(),
              email: cleanEmail,
              password,
              referral_code: referralCode.trim().toUpperCase(),
            };
      const res = await apiFetch<{ token: string; user: PublicUser }>(endpoint, {
        method: 'POST',
        body,
      });
      setAuthToken(res.token, remember);
      if (remember) {
        setLastEmail(res.user.email || cleanEmail);
      }
      onSuccess(res.user);
      onClose();
      setPassword('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('auth_generic_err'));
    } finally {
      setLoading(false);
    }
  }

  const isInvalidCreds = Boolean(error && error.toLowerCase().includes('noto‘g‘ri'));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            {currentUser && !currentFbAccount
              ? 'Bulutli hisobni 1 marta ulash'
              : currentFbAccount
                ? 'Hisob ulangan va saqlangan'
                : mode === 'login'
                  ? t('auth_login_title')
                  : t('auth_register_title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('btn_close')}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {currentUser && !currentFbAccount && (
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                Email saqlangan: <span className="font-mono">{currentUser.email}</span>
              </div>
              <p className="text-blue-800/90 leading-relaxed">
                Studio, Duel, Token do‘koni va Buyurtmalar doimiy bulutda saqlanishi uchun pastdagi{' '}
                <b>Google bilan kirish</b> tugmasini 1 marta bosing — keyin brauzerda abadiy saqlanib qoladi.
              </p>
            </div>
          )}

          {currentFbAccount && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-2">
              <div className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Google/Firebase ulangan: <span className="font-mono">{currentFbAccount.email}</span>
              </div>
              <p className="text-emerald-800/90">
                Hisobingiz brauzerda saqlangan. Sahifani yangilasangiz ham qayta pochta so‘ramaydi.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
              >
                Davom etish
              </button>
            </div>
          )}

          {/* Firebase Google Sign-In for permanent cloud persistence */}
          {!currentFbAccount && (
            <div className="space-y-2">
              <button
                type="button"
                disabled={googleLoading || loading}
                onClick={handleGoogleLogin}
                className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold rounded-xl disabled:opacity-50 transition-colors cursor-pointer shadow-xs ${
                  currentUser
                    ? 'text-white bg-gradient-to-r from-blue-600 to-teal-600 hover:from-blue-700 hover:to-teal-700'
                    : 'text-slate-800 bg-white border border-slate-300 hover:bg-slate-50'
                }`}
              >
                {googleLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill={currentUser ? '#fff' : '#4285F4'}
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill={currentUser ? '#fff' : '#34A853'}
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill={currentUser ? '#fff' : '#FBBC05'}
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill={currentUser ? '#fff' : '#EA4335'}
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                )}
                Google bilan kirish (doimiy saqlanadi)
              </button>
              <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                Studio, Duel, Showcase va Buyurtmalar bulutda saqlanadi (+50 promo tok)
              </p>
            </div>
          )}

          {error && !showEmailForm && (
            <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-700" />
              <span>{error}</span>
            </div>
          )}

          {currentUser || currentFbAccount ? (
            <button
              type="button"
              onClick={() => setShowEmailForm((v) => !v)}
              className="w-full py-2 text-[11px] font-medium text-slate-500 hover:text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              {showEmailForm ? (
                <>
                  Email / parol formasini yopish <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  Eski email / parol bilan kirish (ixtiyoriy) <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          ) : (
            <div className="relative flex items-center gap-3 py-1">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-[11px] font-medium text-slate-400 uppercase">yoki email bilan</span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>
          )}

          {showEmailForm && (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t('auth_tab_register')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t('auth_tab_login')}
                </button>
              </div>

              {mode === 'register' && !hasAdmin && (
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  {t('auth_first_admin_note')}
                </p>
              )}

              {mode === 'register' && (
                <div className="space-y-1">
                  <label htmlFor="auth-name" className="text-xs font-medium text-slate-700">
                    {t('auth_name_label')}
                  </label>
                  <input
                    id="auth-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('auth_name_ph')}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="auth-email" className="text-xs font-medium text-slate-700">
                  {t('auth_email_label')}
                </label>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="auth-password" className="text-xs font-medium text-slate-700">
                  {t('auth_password_label')}
                </label>
                <input
                  id="auth-password"
                  name="password"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('auth_password_ph')}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              {mode === 'register' && (
                <div className="space-y-1">
                  <label htmlFor="auth-ref" className="text-xs font-medium text-slate-700">
                    {t('auth_ref_label')}
                  </label>
                  <input
                    id="auth-ref"
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    placeholder={t('auth_ref_ph')}
                    className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Meni eslab qol (pochta va sessiya saqlansin)</span>
              </label>

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900 space-y-1">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-700" />
                    <span>{error}</span>
                  </div>
                  {isInvalidCreds && !currentFbAccount && (
                    <p className="pl-6 text-[11px] text-red-800/90">
                      Google orqali ro‘yxatdan o‘tgan bo‘lsangiz, yuqoridagi <b>Google bilan kirish</b> tugmasini bosing.
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-teal-600 hover:from-blue-700 hover:to-teal-700 rounded-xl disabled:opacity-50 transition-colors cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {mode === 'login' ? t('auth_submit_login') : t('auth_submit_register')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
