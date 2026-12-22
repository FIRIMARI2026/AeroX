import { useState, useEffect } from 'react';
import { Send, Loader2, Copy, Check, AlertCircle, ExternalLink } from 'lucide-react';
import {
  formatUzs,
  type AiModuleSpec,
  type LedgerEntry,
  type PublicUser,
} from '../shared/catalog';
import { apiFetch, ApiError } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { getModuleVisual } from '../lib/visuals';
import { SafeImage } from './SafeImage';

interface AiRunnerViewProps {
  modules: AiModuleSpec[];
  selectedModuleId: string;
  onSelectModule: (id: string) => void;
  user: PublicUser | null;
  onUserUpdate: (u: PublicUser) => void;
  onOpenAuth: () => void;
  onOpenTopup: () => void;
}

interface RunResult {
  mode?: 'BUILTIN_GEMINI' | 'EXTERNAL_LINK';
  external_url?: string;
  output: string;
  module_id: string;
  module_name: string;
  charged_tokens: number;
  ledger_entry: LedgerEntry;
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function SafeTextOutput({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-2 text-sm text-slate-800 leading-relaxed break-words">
      {lines.map((line, i) => {
        if (!line.trim()) {
          return <div key={i} className="h-2" />;
        }
        if (line.startsWith('### ')) {
          return (
            <h4 key={i} className="text-sm font-semibold text-slate-900 pt-2">
              {line.slice(4)}
            </h4>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h3 key={i} className="text-base font-semibold text-slate-900 pt-2">
              {line.slice(3)}
            </h3>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h2 key={i} className="text-lg font-semibold text-slate-900 pt-2">
              {line.slice(2)}
            </h2>
          );
        }
        return (
          <p key={i} className="whitespace-pre-wrap">
            {line}
          </p>
        );
      })}
    </div>
  );
}

export function AiRunnerView({
  modules,
  selectedModuleId,
  onSelectModule,
  user,
  onUserUpdate,
  onOpenAuth,
  onOpenTopup,
}: AiRunnerViewProps) {
  const { t } = useI18n();
  const activeMod = modules.find((m) => m.id === selectedModuleId) ?? modules[0];
  const [prompt, setPrompt] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmSpend, setConfirmSpend] = useState(false);
  const [voucherCode, setVoucherCode] = useState('');
  const [redeemBusy, setRedeemBusy] = useState(false);

  useEffect(() => {
    setError(null);
    setConfirmSpend(false);
  }, [selectedModuleId]);

  const isExternal = activeMod.mode === 'EXTERNAL_LINK';
  const insufficient = user !== null && user.active_tokens < activeMod.cost;
  const shortage = user !== null ? Math.max(0, activeMod.cost - user.active_tokens) : activeMod.cost;
  const quarantined =
    user !== null &&
    (user.fraud_status === 'UNDER_REVIEW' ||
      user.fraud_status === 'CONFIRMED_FRAUD' ||
      (user.banned_until !== null && user.banned_until > Date.now()));
  const locked = !user || insufficient || quarantined;

  async function handleInlineRedeem(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = voucherCode.trim();
    if (!cleaned) {
      setError(t('run_err_empty_code'));
      return;
    }
    setRedeemBusy(true);
    setError(null);
    try {
      const data = await apiFetch<{ user: PublicUser }>('/api/tokens/redeem', {
        method: 'POST',
        body: { password: cleaned },
      });
      onUserUpdate(data.user);
      setVoucherCode('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('auth_generic_err'));
    } finally {
      setRedeemBusy(false);
    }
  }

  function handleRequestRun() {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (insufficient) {
      setError(
        t('run_err_low', { cost: activeMod.cost, uzs: formatUzs(activeMod.cost), have: user.active_tokens })
      );
      return;
    }
    if (!isExternal && !prompt.trim()) {
      setError(t('run_err_empty_prompt'));
      return;
    }
    setError(null);
    setConfirmSpend(true);
  }

  async function handleConfirmRun() {
    if (!user) {
      onOpenAuth();
      return;
    }
    setConfirmSpend(false);
    setRunning(true);
    setError(null);
    setResult(null);

    try {
      const data = await apiFetch<RunResult & { user: PublicUser }>('/api/ai/run', {
        method: 'POST',
        body: { module_id: activeMod.id, prompt: isExternal ? 'unlock' : prompt.trim() },
      });
      onUserUpdate(data.user);
      setResult(data);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(t('run_err_conn'));
      }
    } finally {
      setRunning(false);
    }
  }

  async function handleCopy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  }

  const activeVisual = getModuleVisual(activeMod);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
      {/* Mobile Horizontal Module Switcher */}
      <div className="lg:hidden flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {modules.map((mod) => {
          const isSelected = mod.id === activeMod.id;
          const v = getModuleVisual(mod);
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => onSelectModule(mod.id)}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 border ${
                isSelected
                  ? `${v.chipActive} border-transparent`
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              <span className="truncate max-w-[140px]">
                {String(mod.order).padStart(2, '0')}. {mod.name}
              </span>
              <span className={`font-mono tabular-nums ${isSelected ? 'text-white/90' : 'text-slate-500'}`}>
                {mod.cost}
              </span>
            </button>
          );
        })}
      </div>

      {/* Desktop Left: Colorful Module List */}
      <aside className="hidden lg:block lg:col-span-4 bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70">
          <h2 className="text-sm font-bold text-slate-900">{t('run_list_title', { count: modules.length })}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('run_list_sub')}</p>
        </div>
        <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
          {modules.map((mod) => {
            const isSelected = mod.id === activeMod.id;
            const v = getModuleVisual(mod);
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onSelectModule(mod.id)}
                className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-center gap-3 cursor-pointer ${
                  isSelected ? `${v.chipActive}` : 'hover:bg-slate-50 text-slate-900'
                }`}
              >
                <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-white/20">
                  <SafeImage src={v.image} alt={mod.name} fallbackGradient={v.fallback} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">
                    {String(mod.order).padStart(2, '0')}. {mod.name}
                  </p>
                  <p className={`text-xs truncate mt-0.5 ${isSelected ? 'text-white/80' : 'text-slate-500'}`}>
                    {mod.category}
                  </p>
                </div>
                <span
                  className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                    isSelected ? 'text-white' : 'text-slate-700'
                  }`}
                >
                  {mod.cost} tok
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right: Composer and Output */}
      <div className="lg:col-span-8 space-y-5">
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {/* Selected Module Photographic Header */}
          <div className="relative min-h-[140px] sm:min-h-[156px] flex flex-col justify-end overflow-hidden bg-slate-900">
            <div className="absolute inset-0">
              <SafeImage src={activeVisual.image} alt={activeMod.name} fallbackGradient={activeVisual.fallback} />
              <div className={`absolute inset-0 bg-gradient-to-t ${activeVisual.scrim}`} />
            </div>
            <div className="relative p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3 text-white">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-medium text-white/90">
                  {t('run_mod_label')} #{activeMod.order} <span aria-hidden="true">·</span> {activeMod.category}
                </p>
                <h2 className="text-xl sm:text-2xl font-bold leading-tight">{activeMod.name}</h2>
                <p className="text-xs sm:text-sm text-white/85 line-clamp-2">{activeMod.shortDesc}</p>
              </div>
              <div className="sm:text-right shrink-0">
                <p className="text-lg font-mono font-bold tabular-nums">{activeMod.cost} tok</p>
                <p className="text-xs text-white/85 font-mono tabular-nums">{formatUzs(activeMod.cost)}</p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">

          {/* Token Gate Notice */}
          {!user && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-slate-900">
                  {t('run_gate_title', { cost: activeMod.cost, uzs: formatUzs(activeMod.cost) })}
                </p>
                <p className="text-xs text-slate-600">{t('run_gate_desc')}</p>
              </div>
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {t('btn_login_register')}
              </button>
            </div>
          )}

          {user && insufficient && !quarantined && (
            <form onSubmit={handleInlineRedeem} className="p-4 bg-amber-50 border border-amber-200 rounded-lg space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-amber-950">
                    {t('run_low_title', { shortage, uzs: formatUzs(shortage) })}
                  </p>
                  <p className="text-xs text-amber-900 tabular-nums">
                    {t('run_low_sub', { cost: activeMod.cost, have: user.active_tokens })}
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  value={voucherCode}
                  onChange={(e) => setVoucherCode(e.target.value)}
                  placeholder={t('run_voucher_ph')}
                  autoComplete="off"
                  className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-amber-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
                />
                <button
                  type="submit"
                  disabled={redeemBusy}
                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {redeemBusy ? t('run_voucher_checking') : t('run_voucher_activate')}
                </button>
                <button
                  type="button"
                  onClick={onOpenTopup}
                  className="px-3 py-2 text-xs font-medium text-amber-950 underline cursor-pointer whitespace-nowrap"
                >
                  {t('run_prices')}
                </button>
              </div>
            </form>
          )}

          {isExternal ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
              <p className="text-sm font-medium text-slate-900">{t('run_ext_title')}</p>
              <p className="text-xs text-slate-600 leading-relaxed">{t('run_ext_desc')}</p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="ai-prompt" className="text-xs font-medium text-slate-700">
                  {t('run_prompt_label')}
                </label>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => setPrompt(activeMod.examplePrompt)}
                  className="text-xs font-medium text-blue-700 hover:underline disabled:text-slate-400 disabled:no-underline cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {t('run_put_example')}
                </button>
              </div>
              <textarea
                id="ai-prompt"
                rows={6}
                disabled={locked}
                value={prompt}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  if (confirmSpend) setConfirmSpend(false);
                }}
                placeholder={
                  !user
                    ? t('run_prompt_ph_guest', { cost: activeMod.cost })
                    : insufficient
                      ? t('run_prompt_ph_low', { cost: activeMod.cost })
                      : activeMod.placeholder
                }
                className="w-full p-3.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 resize-y disabled:opacity-60 disabled:cursor-not-allowed"
              />
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{t('run_charge_note')}</span>
                <span className="tabular-nums font-mono">{prompt.length} / 8000</span>
              </div>
            </div>
          )}

          {quarantined && (
            <div className="flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <span>{t('run_quarantine_warn', { status: user?.fraud_status ?? '' })}</span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-900">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
              <span>{error}</span>
            </div>
          )}

          {/* Explicit spend confirmation bar */}
          {confirmSpend && user && !insufficient && !quarantined && (
            <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-slate-900 tabular-nums">
                  {t('run_confirm_title', { cost: activeMod.cost, uzs: formatUzs(activeMod.cost) })}
                </p>
                <p className="text-xs text-slate-600 tabular-nums font-mono">
                  {t('run_confirm_sub', { have: user.active_tokens, after: user.active_tokens - activeMod.cost })}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmSpend(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                >
                  {t('btn_cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRun}
                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  {t('run_confirm_btn', { cost: activeMod.cost })}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs text-slate-600 tabular-nums">
              {user ? (
                <>
                  {t('run_balance_label')}:{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {user.active_tokens} tok
                  </span>{' '}
                  <span className="text-slate-400">({formatUzs(user.active_tokens)})</span>
                </>
              ) : (
                `${t('run_price_label')}: ${activeMod.cost} tok (${formatUzs(activeMod.cost)})`
              )}
            </div>

            <div className="flex items-center gap-2">
              {!user ? (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t('btn_login')} ({activeMod.cost} tok)
                </button>
              ) : insufficient ? (
                <button
                  type="button"
                  onClick={onOpenTopup}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t('run_btn_topup', { cost: activeMod.cost })}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={running || quarantined || confirmSpend}
                  onClick={handleRequestRun}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                >
                  {running ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t('run_working')}
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      {t('run_btn_use', { cost: activeMod.cost })}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
          </div>
        </section>

        {/* Output Panel */}
        {running && (
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="h-4 w-40 bg-slate-100 rounded animate-pulse" />
            <div className="h-3.5 w-full bg-slate-100 rounded animate-pulse" />
            <div className="h-3.5 w-11/12 bg-slate-100 rounded animate-pulse" />
            <div className="h-3.5 w-4/5 bg-slate-100 rounded animate-pulse" />
          </section>
        )}

        {result && !running && (
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {result.mode === 'EXTERNAL_LINK'
                    ? t('run_out_opened', { name: result.module_name })
                    : t('run_out_answer', { name: result.module_name })}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums font-mono">
                  {t('run_out_charged', { cost: result.charged_tokens, hash: result.ledger_entry.hash.slice(0, 14) })}
                </p>
              </div>
              {result.mode !== 'EXTERNAL_LINK' && (
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? t('btn_copied') : t('btn_copy')}
                </button>
              )}
            </div>
            <div className="p-6">
              {result.mode === 'EXTERNAL_LINK' && result.external_url && isSafeHttpUrl(result.external_url) ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900">{t('run_ext_ready')}</p>
                    <p className="text-xs font-mono text-slate-500 truncate">{result.external_url}</p>
                  </div>
                  <a
                    href={result.external_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    {t('run_ext_open')}
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              ) : (
                <SafeTextOutput text={result.output} />
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
