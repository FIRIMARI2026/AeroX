import { useState } from 'react';
import { X, Lock, AlertCircle, Loader2 } from 'lucide-react';
import { apiFetch, ApiError, setAdminToken } from '../lib/api';
import { useI18n } from '../lib/i18n';

interface AdminGateModalProps {
  open: boolean;
  passcodeConfigured: boolean;
  onClose: () => void;
  onUnlocked: () => void;
}

export function AdminGateModal({
  open,
  passcodeConfigured,
  onClose,
  onUnlocked,
}: AdminGateModalProps) {
  const { t } = useI18n();
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setupMode, setSetupMode] = useState(!passcodeConfigured);

  if (!open) return null;

  const isSetup = setupMode || !passcodeConfigured;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (isSetup && passcode !== confirmPasscode) {
      setError(t('gate_mismatch'));
      return;
    }
    setBusy(true);
    try {
      const endpoint = isSetup ? '/api/admin/setup-passcode' : '/api/admin/unlock';
      const res = await apiFetch<{ admin_token: string }>(endpoint, {
        method: 'POST',
        body: { passcode: passcode.trim() },
      });
      setAdminToken(res.admin_token);
      setPasscode('');
      setConfirmPasscode('');
      onUnlocked();
    } catch (err) {
      if (err instanceof ApiError && err.message === 'SETUP_REQUIRED') {
        setSetupMode(true);
        setError(null);
      } else {
        setError(err instanceof ApiError ? err.message : t('gate_denied'));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-900">
            <Lock className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-semibold">
              {isSetup ? t('gate_setup_title') : t('gate_login_title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setPasscode('');
              setConfirmPasscode('');
              setError(null);
              onClose();
            }}
            aria-label={t('btn_close')}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {isSetup && (
            <p className="text-xs text-slate-600 leading-relaxed">
              {t('gate_setup_note')}
            </p>
          )}

          <div className="space-y-1">
            <label htmlFor="gate-pass" className="text-xs font-medium text-slate-700">
              {isSetup ? t('gate_new_pass') : t('gate_pass')}
            </label>
            <input
              id="gate-pass"
              type="password"
              required
              minLength={isSetup ? 6 : 1}
              autoFocus
              autoComplete="off"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="••••••"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          {isSetup && (
            <div className="space-y-1">
              <label htmlFor="gate-pass-2" className="text-xs font-medium text-slate-700">
                {t('gate_confirm_pass')}
              </label>
              <input
                id="gate-pass-2"
                type="password"
                required
                minLength={6}
                autoComplete="off"
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                placeholder="••••••"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-700" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {isSetup ? t('gate_submit_setup') : t('gate_submit_login')}
          </button>
        </form>
      </div>
    </div>
  );
}
