import { useEffect, useState } from 'react';
import {
  X,
  AlertCircle,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  Copy,
  Check,
  UserCheck,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import {
  apiFetch,
  findEmailByIdentifier,
  getLastEmail,
  getSavedAccounts,
  removeSavedAccount,
  saveAccountRef,
  setAuthToken,
  setLastEmail,
  type SavedAccountRef,
} from '../lib/api';
import {
  registerWithEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase';
import { useI18n } from '../lib/i18n';
import type { PrivateUserAccount, PublicUser } from '../shared/catalog';

const FIREBASE_AUTH_PROVIDERS_URL =
  'https://console.firebase.google.com/project/durable-inkwell-bvc14/authentication/providers';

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
    getSavedAccounts().length > 0 || getLastEmail() ? 'login' : 'register'
  );
  const [savedAccounts, setSavedAccounts] = useState<SavedAccountRef[]>([]);
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState(() => getLastEmail());
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerDisabled, setProviderDisabled] = useState(false);
  const [createdAccount, setCreatedAccount] = useState<PrivateUserAccount | null>(null);
  const [createdLocalUser, setCreatedLocalUser] = useState<PublicUser | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (!open) return;
    const saved = getSavedAccounts();
    setSavedAccounts(saved);
    const defaultId =
      currentFbAccount?.email || currentUser?.email || saved[0]?.email || getLastEmail();
    if (defaultId) {
      setIdentifier(defaultId);
      setMode('login');
    } else {
      setMode('register');
    }
    setError(null);
    setProviderDisabled(false);
    setCreatedAccount(null);
    setCreatedLocalUser(null);
  }, [open, currentFbAccount, currentUser]);

  if (!open) return null;

  function copyCreatedId(idVal: string) {
    navigator.clipboard?.writeText(idVal).catch(() => {});
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  }

  function handlePickSaved(acc: SavedAccountRef) {
    setIdentifier(acc.publicId);
    setMode('login');
    setError(null);
    setProviderDisabled(false);
  }

  function handleRemoveSaved(uid: string) {
    removeSavedAccount(uid);
    setSavedAccounts(getSavedAccounts());
  }

  function mapFirebaseError(err: unknown): { message: string; disabled?: boolean; existing?: boolean } {
    const raw = err instanceof Error ? err.message : String(err ?? '');
    if (raw.includes('auth/operation-not-allowed')) {
      return {
        message:
          'Firebase loyihada Email/Parol kirish hali yoqilmagan. Pastdagi havola orqali 1 marta yoqing (10 soniya).',
        disabled: true,
      };
    }
    if (raw.includes('auth/email-already-in-use')) {
      return {
        message: 'Bu pochta bilan hisob allaqachon yaratilgan — «Kirish» bo‘limidan kiring.',
        existing: true,
      };
    }
    if (
      raw.includes('auth/invalid-credential') ||
      raw.includes('auth/wrong-password') ||
      raw.includes('auth/user-not-found')
    ) {
      return { message: 'ID / elektron pochta yoki parol noto‘g‘ri.' };
    }
    if (raw.includes('auth/weak-password')) {
      return { message: 'Parol kamida 6 ta belgidan iborat bo‘lishi kerak.' };
    }
    if (raw.includes('auth/invalid-email')) {
      return { message: 'To‘g‘ri elektron pochta kiriting.' };
    }
    if (raw.includes('auth/too-many-requests')) {
      return { message: 'Ko‘p urinish bo‘ldi. Biroz kutib qayta urinib ko‘ring.' };
    }
    if (raw.includes('unauthorized-domain')) {
      return {
        message: 'Bu domen Firebase Authorized domains ro‘yxatiga qo‘shilmagan.',
      };
    }
    if (raw.includes('popup-closed-by-user')) {
      return { message: 'Kirish oynasi yopildi. Qayta urinib ko‘ring.' };
    }
    return { message: raw || t('auth_generic_err') };
  }

  async function syncLegacySession(
    action: 'login' | 'register',
    cleanEmail: string,
    pwd: string,
    fullName?: string,
    refCode?: string
  ) {
    try {
      const endpoint = action === 'register' ? '/api/auth/register' : '/api/auth/login';
      const body =
        action === 'register'
          ? { name: fullName || cleanEmail.split('@')[0], email: cleanEmail, password: pwd, referral_code: refCode || '' }
          : { email: cleanEmail, password: pwd };
      const res = await apiFetch<{ token: string; user: PublicUser }>(endpoint, {
        method: 'POST',
        body,
      });
      setAuthToken(res.token, remember);
      onSuccess(res.user);
    } catch {
      // Best-effort sync for legacy Express routes; fallback to login if already exists on register
      if (action === 'register') {
        try {
          const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
            method: 'POST',
            body: { email: cleanEmail, password: pwd },
          });
          setAuthToken(res.token, remember);
          onSuccess(res.user);
        } catch {
          // ignore on static hosts
        }
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setProviderDisabled(false);

    try {
      if (mode === 'register') {
        const cleanName = name.trim();
        const cleanEmail = identifier.trim().toLowerCase();
        if (cleanName.length < 2) {
          setError('Ism kamida 2 ta belgidan iborat bo‘lishi kerak.');
          return;
        }
        if (!cleanEmail.includes('@')) {
          setError('Ro‘yxatdan o‘tish uchun to‘g‘ri elektron pochta kiriting.');
          return;
        }
        const account = await registerWithEmail(cleanName, cleanEmail, password);
        saveAccountRef({
          uid: account.uid,
          publicId: account.publicId,
          name: account.name,
          email: account.email,
        });
        setSavedAccounts(getSavedAccounts());
        onFirebaseSuccess?.(account);
        void syncLegacySession(
          'register',
          cleanEmail,
          password,
          cleanName,
          referralCode.trim().toUpperCase()
        );
        setPassword('');
        setCreatedAccount(account);
      } else {
        const resolvedEmail = findEmailByIdentifier(identifier);
        if (!resolvedEmail) {
          setError(
            'Bu ID ushbu qurilmada saqlanmagan. Birinchi marta elektron pochta bilan kiring — keyin ID orqali kiraverasiz.'
          );
          return;
        }
        const account = await signInWithEmail(resolvedEmail, password);
        if (remember) {
          saveAccountRef({
            uid: account.uid,
            publicId: account.publicId,
            name: account.name,
            email: account.email,
          });
          setLastEmail(account.email);
        }
        setSavedAccounts(getSavedAccounts());
        onFirebaseSuccess?.(account);
        void syncLegacySession('login', resolvedEmail, password);
        setPassword('');
        onClose();
      }
    } catch (err) {
      const mapped = mapFirebaseError(err);
      if (mapped.disabled) {
        // Automatic instant fallback to built-in Express ID account so user isn't blocked!
        try {
          const cleanEmail = identifier.trim().toLowerCase();
          if (mode === 'register') {
            const cleanName = name.trim();
            const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/register', {
              method: 'POST',
              body: {
                name: cleanName,
                email: cleanEmail,
                password,
                referral_code: referralCode.trim().toUpperCase(),
              },
            });
            setAuthToken(res.token, remember);
            saveAccountRef({
              uid: res.user.id,
              publicId: res.user.public_id,
              name: res.user.name,
              email: res.user.email,
            });
            setSavedAccounts(getSavedAccounts());
            onSuccess(res.user);
            setPassword('');
            setCreatedLocalUser(res.user);
            setProviderDisabled(true);
            return;
          }
          const resolvedEmail = findEmailByIdentifier(identifier);
          if (resolvedEmail) {
            const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
              method: 'POST',
              body: { email: resolvedEmail, password },
            });
            setAuthToken(res.token, remember);
            if (remember) {
              saveAccountRef({
                uid: res.user.id,
                publicId: res.user.public_id,
                name: res.user.name,
                email: res.user.email,
              });
              setLastEmail(res.user.email);
            }
            setSavedAccounts(getSavedAccounts());
            onSuccess(res.user);
            setPassword('');
            onClose();
            return;
          }
        } catch (fallbackErr) {
          setError(fallbackErr instanceof Error ? fallbackErr.message : mapped.message);
          setProviderDisabled(true);
          return;
        }
      }
      setError(mapped.message);
      setProviderDisabled(Boolean(mapped.disabled));
      if (mapped.existing) {
        setMode('login');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleOptionalGoogle() {
    setGoogleLoading(true);
    setError(null);
    setProviderDisabled(false);
    try {
      const account = await signInWithGoogle();
      saveAccountRef({
        uid: account.uid,
        publicId: account.publicId,
        name: account.name,
        email: account.email,
      });
      onFirebaseSuccess?.(account);
      onClose();
    } catch (err) {
      const mapped = mapFirebaseError(err);
      setError(mapped.message);
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            {createdAccount || createdLocalUser
              ? 'Hisob yaratildi va ID berildi'
              : mode === 'register'
                ? 'Yangi hisob ochish'
                : 'ID yoki Email bilan kirish'}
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
          {createdAccount || createdLocalUser ? (
            <div className="space-y-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">
                  {createdAccount?.name || createdLocalUser?.name}
                </p>
                <p className="text-xs text-slate-500 font-mono">
                  {createdAccount?.email || createdLocalUser?.email}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                  Sizning doimiy hisob ID raqamingiz
                </div>
                <div className="flex items-center justify-center gap-2">
                  <span className="text-2xl font-mono font-bold text-blue-700 tracking-wider tabular-nums">
                    #{createdAccount?.publicId || createdLocalUser?.public_id}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyCreatedId(createdAccount?.publicId || createdLocalUser?.public_id || '')
                    }
                    className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
                    aria-label="ID nusxalash"
                  >
                    {copiedId ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4 text-slate-500" />
                    )}
                  </button>
                </div>
                {createdAccount ? (
                  <p className="text-[11px] text-emerald-700 font-medium">
                    +{createdAccount.promoTokens} promo tok bonus qo‘shildi · Butun sayt shu ID bilan ishlaydi
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Hisobingiz saqlandi va ID berildi. Bulutli bo‘limlar (Studio/Duel/Do‘kon) uchun Firebase Console’da{' '}
                    <a
                      href={FIREBASE_AUTH_PROVIDERS_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-blue-700 underline"
                    >
                      Email/Password
                    </a>{' '}
                    ni yoqsangiz, avtomatik ulanadi.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-teal-600 hover:from-blue-700 hover:to-teal-700 rounded-xl cursor-pointer"
              >
                Davom etish
              </button>
            </div>
          ) : (
            <>
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-900 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>
                  Har qanday yaratilgan hisobga doimiy <b>6 xonali ID</b> beriladi va bulutda saqlanadi. Keyingi safar shu ID bilan kirasiz.
                </span>
              </div>

              {savedAccounts.length > 0 && mode === 'login' && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" />
                    Saqlangan hisoblar:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {savedAccounts.map((acc) => (
                      <div
                        key={acc.uid}
                        className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => handlePickSaved(acc)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-700 cursor-pointer flex items-center gap-1.5"
                        >
                          <span className="truncate max-w-[100px]">{acc.name}</span>
                          <span className="font-mono text-blue-700">#{acc.publicId}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSaved(acc.uid)}
                          className="px-1.5 py-1.5 text-slate-400 hover:text-red-600 border-l border-slate-200 cursor-pointer"
                          aria-label="Ro‘yxatdan olib tashlash"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                    setProviderDisabled(false);
                  }}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Hisob ochish
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setProviderDisabled(false);
                  }}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Kirish (ID / Email)
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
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
                    {mode === 'login' ? 'Hisob ID raqami yoki elektron pochta' : t('auth_email_label')}
                  </label>
                  <input
                    id="auth-email"
                    name="email"
                    type={mode === 'login' ? 'text' : 'email'}
                    autoComplete={mode === 'login' ? 'username' : 'email'}
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={mode === 'login' ? '482913 yoki name@example.com' : 'name@example.com'}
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
                  <span>Hisob va ID raqamni ushbu qurilmada saqlab qo‘yish</span>
                </label>

                {error && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-red-700" />
                      <span>{error}</span>
                    </div>
                    {providerDisabled && (
                      <a
                        href={FIREBASE_AUTH_PROVIDERS_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 hover:underline pl-6"
                      >
                        Firebase Console → Email/Password ni yoqish
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || googleLoading}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-teal-600 hover:from-blue-700 hover:to-teal-700 rounded-xl disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {mode === 'login' ? 'Kirish' : 'Hisob yaratish va ID olish'}
                </button>
              </form>

              <div className="pt-2 border-t border-slate-100 text-center">
                <button
                  type="button"
                  disabled={googleLoading || loading}
                  onClick={handleOptionalGoogle}
                  className="text-[11px] text-slate-400 hover:text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {googleLoading ? 'Ulanmoqda...' : 'Admin / ixtiyoriy: Google orqali kirish'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
