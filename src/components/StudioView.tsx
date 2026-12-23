import { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Loader2,
  Eye,
  Code2,
  Sparkles,
  Share2,
  Check,
  Clock,
  SlidersHorizontal,
  ShieldCheck,
  AlertCircle,
  Lock,
} from 'lucide-react';
import {
  MODEL_TIERS,
  STUDIO_TEMPLATES,
  extractHtmlBlock,
  formatNum,
  type CreationCatalogItem,
  type ModelTier,
  type PrivateUserAccount,
  type StudioRunRecord,
} from '../shared/catalog';
import {
  deductTokensAndSaveStudioRun,
  fetchStudioRuns,
  publishToShowcase,
} from '../lib/firebase';
import { useI18n } from '../lib/i18n';

interface StudioViewProps {
  account: PrivateUserAccount | null;
  onAccountUpdate: (acc: PrivateUserAccount) => void;
  onOpenAuth: () => void;
  onOpenWallet: () => void;
  onOpenShowcaseItem?: (itemId: string) => void;
  preset?: CreationCatalogItem | null;
  onPresetConsumed?: () => void;
}

const TIER_ORDER: ModelTier[] = ['LIGHT', 'MEDIUM', 'HEAVY'];

export function StudioView({
  account,
  onAccountUpdate,
  onOpenAuth,
  onOpenWallet,
  onOpenShowcaseItem,
  preset,
  onPresetConsumed,
}: StudioViewProps) {
  const { lang } = useI18n();
  const [selectedTemplateId, setSelectedTemplateId] = useState(STUDIO_TEMPLATES[0].id);
  const [tier, setTier] = useState<ModelTier>(STUDIO_TEMPLATES[0].defaultTier);
  const [systemInstruction, setSystemInstruction] = useState(STUDIO_TEMPLATES[0].systemInstruction);
  const [prompt, setPrompt] = useState(STUDIO_TEMPLATES[0].prompt);
  const [temperature, setTemperature] = useState(STUDIO_TEMPLATES[0].temperature);
  const [maxTokens, setMaxTokens] = useState(STUDIO_TEMPLATES[0].maxTokens);
  const [outputView, setOutputView] = useState<'output' | 'preview'>('output');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState('');
  const [lastEconomics, setLastEconomics] = useState<{
    costTokens: number;
    revenueUzs: number;
    estCostUsd: number;
    estCostUzs: number;
    marginUzs: number;
  } | null>(null);
  const [runs, setRuns] = useState<StudioRunRecord[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [publishedId, setPublishedId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(true);

  const spec = MODEL_TIERS[tier];
  const totalBalance = account ? account.promoTokens + account.paidTokens : 0;
  const htmlPreview = useMemo(() => extractHtmlBlock(output), [output]);

  useEffect(() => {
    if (!preset) return;
    setSelectedTemplateId('custom');
    setTier(preset.tier);
    setSystemInstruction(preset.systemInstruction);
    setPrompt(preset.prompt);
    setMaxTokens(Math.min(MODEL_TIERS[preset.tier].maxOutputTokens, 2048));
    setError(null);
    onPresetConsumed?.();
  }, [preset, onPresetConsumed]);

  useEffect(() => {
    if (!account) {
      setRuns([]);
      return;
    }
    let cancelled = false;
    fetchStudioRuns(account.uid)
      .then((list) => {
        if (!cancelled) setRuns(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [account?.uid]);

  function applyTemplate(tplId: string) {
    const tpl = STUDIO_TEMPLATES.find((x) => x.id === tplId);
    if (!tpl) return;
    setSelectedTemplateId(tpl.id);
    setTier(tpl.defaultTier);
    setSystemInstruction(tpl.systemInstruction);
    setPrompt(tpl.prompt);
    setTemperature(tpl.temperature);
    setMaxTokens(Math.min(tpl.maxTokens, MODEL_TIERS[tpl.defaultTier].maxOutputTokens));
    setError(null);
  }

  function pickTier(nextTier: ModelTier) {
    setTier(nextTier);
    setMaxTokens((curr) => Math.min(curr, MODEL_TIERS[nextTier].maxOutputTokens));
  }

  async function handleRun() {
    setError(null);
    setPublishedId(null);
    if (!account) {
      onOpenAuth();
      return;
    }
    if (!prompt.trim()) {
      setError(
        lang === 'ru'
          ? 'Введите промпт.'
          : lang === 'en'
            ? 'Please enter a prompt.'
            : 'Iltimos, prompt kiriting.'
      );
      return;
    }
    if (totalBalance < spec.costTokens) {
      setError(
        lang === 'ru'
          ? `Недостаточно токенов (нужно ${spec.costTokens} tok, доступно ${totalBalance} tok).`
          : lang === 'en'
            ? `Insufficient tokens (need ${spec.costTokens} tok, have ${totalBalance} tok).`
            : `Token yetarli emas (${spec.costTokens} tok kerak, mavjud: ${totalBalance} tok).`
      );
      return;
    }

    setRunning(true);
    const idempotencyKey = `studio-${account.uid.slice(0, 8)}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;

    try {
      const resp = await fetch('/api/studio/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: systemInstruction,
          prompt: prompt.trim(),
          temperature,
          max_tokens: maxTokens,
          tier,
          idempotency_key: idempotencyKey,
          client_uid: account.uid,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error || 'Studio xatolik qaytardi. Tokenlaringiz yechilmadi.');
        return;
      }

      setOutput(String(data.output ?? ''));
      setLastEconomics(data.economics);
      setOutputView(data.hasHtmlPreview ? 'preview' : 'output');

      const tpl = STUDIO_TEMPLATES.find((x) => x.id === selectedTemplateId);
      const saved = await deductTokensAndSaveStudioRun({
        account,
        title: prompt.trim().slice(0, 72),
        template: tpl?.id ?? 'custom',
        tier,
        temperature,
        maxTokens,
        prompt: prompt.trim(),
        output: String(data.output ?? ''),
        hasHtmlPreview: Boolean(data.hasHtmlPreview),
        costTokens: data.economics.costTokens,
        costUsd: data.economics.estCostUsd,
        costUzs: data.economics.estCostUzs,
        revenueUzs: data.economics.revenueUzs,
        marginUzs: data.economics.marginUzs,
        idempotencyKey,
      });

      onAccountUpdate(saved.account);
      setRuns((prev) => [saved.run, ...prev].slice(0, 25));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Serverga ulanishda xatolik. Tokenlaringiz yechilmadi.'
      );
    } finally {
      setRunning(false);
    }
  }

  async function handlePublishShowcase() {
    if (!account || !output.trim()) return;
    setPublishing(true);
    setError(null);
    try {
      const tpl = STUDIO_TEMPLATES.find((x) => x.id === selectedTemplateId);
      const item = await publishToShowcase({
        account,
        title: prompt.trim().slice(0, 90) || 'AeroX Studio Demo',
        category: tpl?.category ?? 'Studio',
        promptSummary: prompt.trim().slice(0, 240),
        previewHtml: htmlPreview ?? '',
        outputExcerpt: output.slice(0, 12000),
        modelTier: tier,
      });
      setPublishedId(item.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Showcasega joylashda xatolik.');
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Vibrant Light Header */}
      <div className="bg-gradient-to-r from-indigo-50 via-blue-50 to-cyan-50 border border-blue-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              AeroX Studio
            </h1>
            <span className="text-[11px] font-mono font-semibold text-indigo-700 bg-white border border-indigo-200 px-2 py-0.5 rounded-md">
              Model Router
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            System Instruction, Temperature, Model Router (5 / 15 / 50 tok) va xavfsiz Live Preview — hammasi Firebase da saqlanadi.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {account ? (
            <button
              type="button"
              onClick={onOpenWallet}
              className="px-3 py-2 text-xs font-mono font-semibold bg-white border border-blue-200 rounded-xl text-slate-800 hover:bg-blue-50 transition-colors tabular-nums cursor-pointer shadow-xs"
            >
              <span className="text-emerald-700">{formatNum(account.promoTokens)}</span>
              <span className="text-slate-400 mx-1">/</span>
              <span className="text-blue-700">{formatNum(account.paidTokens)}</span>
              <span className="text-slate-500 ml-1">tok</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3.5 py-2 text-xs font-semibold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl transition-colors cursor-pointer"
            >
              Google bilan kirish
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Parametrlar
          </button>
        </div>
      </div>

      {/* Templates Row */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider shrink-0 pr-1">
          Shablonlar:
        </span>
        {STUDIO_TEMPLATES.map((tpl) => {
          const active = tpl.id === selectedTemplateId;
          const label = lang === 'ru' ? tpl.labelRu : lang === 'en' ? tpl.labelEn : tpl.labelUz;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-700'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 space-y-4">
          {showSettings && (
            <div className="bg-white border border-slate-200/90 rounded-2xl p-4 space-y-4 shadow-xs">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">Model Router</span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    Kvota: {spec.perMinLimit}/daq · {spec.dailyLimit}/kun
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {TIER_ORDER.map((tKey) => {
                    const item = MODEL_TIERS[tKey];
                    const active = tier === tKey;
                    return (
                      <button
                        key={tKey}
                        type="button"
                        onClick={() => pickTier(tKey)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-gradient-to-br from-blue-600 to-indigo-600 border-blue-600 text-white shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-blue-300'
                        }`}
                      >
                        <div className="text-xs font-bold">{item.label}</div>
                        <div
                          className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                            active ? 'text-blue-100' : 'text-slate-500'
                          }`}
                        >
                          {item.costTokens} tok
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  System Instruction
                </label>
                <textarea
                  value={systemInstruction}
                  onChange={(e) => setSystemInstruction(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 text-xs leading-relaxed bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-y"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>Temperature</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {temperature.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={temperature}
                    onChange={(e) => setTemperature(Number(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>max_tokens</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {maxTokens}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={256}
                    max={spec.maxOutputTokens}
                    step={128}
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(Number(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 space-y-3 shadow-xs">
            <label className="text-xs font-semibold text-slate-700 block">Prompt / Vazifa</label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={6}
              placeholder="Vazifa yoki UI/kod yaratish buyrug‘ini yozing..."
              className="w-full px-3.5 py-2.5 text-sm leading-relaxed bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-y"
            />

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1 flex-wrap">
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                {spec.label}: {spec.costTokens} tok · {formatNum(spec.costTokens * 1250)} UZS
              </div>
              <button
                type="button"
                disabled={running}
                onClick={handleRun}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-xl disabled:opacity-50 transition-all cursor-pointer shadow-xs"
              >
                {running ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Ishlanmoqda...
                  </>
                ) : !account ? (
                  <>
                    <Lock className="w-4 h-4" />
                    Google bilan kirish
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Ishga tushirish (-{spec.costTokens} tok)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="xl:col-span-7 flex flex-col bg-white border border-slate-200/90 rounded-2xl overflow-hidden min-h-[460px] shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setOutputView('output')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  outputView === 'output'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                Kod / Matn
              </button>
              <button
                type="button"
                onClick={() => setOutputView('preview')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  outputView === 'preview'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Live Preview
              </button>
            </div>

            {output && (
              <div className="flex items-center gap-2">
                {publishedId ? (
                  <button
                    type="button"
                    onClick={() => onOpenShowcaseItem?.(publishedId)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Joylandi
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={publishing || !account}
                    onClick={handlePublishShowcase}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:border-blue-400 hover:text-blue-700 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {publishing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                    Showcasega joylash
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 bg-slate-50/40 overflow-auto">
            {!output ? (
              <div className="h-full min-h-[340px] flex flex-col items-center justify-center p-8 text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                  <Sparkles className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-800">
                  Natija shu yerda paydo bo‘ladi
                </p>
                <p className="text-xs text-slate-500 max-w-sm">
                  HTML/UI kod so‘rasangiz, Live Preview bo‘limida xavfsiz izolyatsiyalangan iframe ichida jonli ko‘rasiz.
                </p>
              </div>
            ) : outputView === 'preview' && htmlPreview ? (
              <div className="flex flex-col h-full min-h-[380px]">
                <div className="px-3 py-1.5 bg-emerald-50 border-b border-emerald-200 text-[11px] font-medium text-emerald-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                  Sandboxed Live Preview (izolyatsiyalangan muhit)
                </div>
                <iframe
                  title="AeroX Sandboxed Preview"
                  sandbox="allow-scripts"
                  srcDoc={htmlPreview}
                  className="w-full flex-1 min-h-[380px] bg-white border-0"
                />
              </div>
            ) : outputView === 'preview' ? (
              <div className="p-6 text-center text-xs text-slate-500 min-h-[320px] flex items-center justify-center">
                Bu javobda HTML hujjat (` ```html `) topilmadi. Kod / Matn ko‘rinishiga o‘ting yoki HTML UI demo so‘rang.
              </div>
            ) : (
              <pre className="p-4 sm:p-5 text-xs sm:text-[13px] leading-relaxed font-mono text-slate-800 whitespace-pre-wrap break-words bg-white">
                {output}
              </pre>
            )}
          </div>

          {lastEconomics && (
            <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 flex-wrap text-[11px] font-mono tabular-nums">
              <span className="text-slate-600">
                API tannarx:{' '}
                <strong className="text-slate-900">${lastEconomics.estCostUsd.toFixed(5)}</strong> (
                {formatNum(Math.round(lastEconomics.estCostUzs))} UZS)
              </span>
              <span className="text-slate-600">
                Tushum:{' '}
                <strong className="text-blue-700">
                  {formatNum(Math.round(lastEconomics.revenueUzs))} UZS
                </strong>
              </span>
              <span className="text-emerald-700 font-semibold">
                Marja: +{formatNum(Math.round(lastEconomics.marginUzs))} UZS
              </span>
            </div>
          )}
        </div>
      </div>

      {account && runs.length > 0 && (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <Clock className="w-4 h-4 text-blue-600" />
            Saqlangan Studio ishlari — Firestore ({runs.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {runs.slice(0, 6).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setPrompt(r.prompt);
                  setOutput(r.output);
                  setTier(r.tier);
                  setOutputView(r.hasHtmlPreview ? 'preview' : 'output');
                  setLastEconomics({
                    costTokens: r.costTokens,
                    revenueUzs: r.costTokens * 1250,
                    estCostUsd: r.costUsd,
                    estCostUzs: r.costUzs,
                    marginUzs: r.marginUzs,
                  });
                }}
                className="p-3 text-left rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-400 transition-colors cursor-pointer space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                    {r.tier} · -{r.costTokens} tok
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                    ${r.costUsd.toFixed(4)}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-800 line-clamp-2">{r.title}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
