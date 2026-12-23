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
}

const TIER_ORDER: ModelTier[] = ['LIGHT', 'MEDIUM', 'HEAVY'];

export function StudioView({
  account,
  onAccountUpdate,
  onOpenAuth,
  onOpenWallet,
  onOpenShowcaseItem,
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
      if (data.hasHtmlPreview) {
        setOutputView('preview');
      } else {
        setOutputView('output');
      }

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

  const labels = {
    title: lang === 'ru' ? 'AeroX Studio' : lang === 'en' ? 'AeroX Studio' : 'AeroX Studio',
    sub:
      lang === 'ru'
        ? 'Системные инструкции, роутер моделей и изолированный Live Preview'
        : lang === 'en'
          ? 'System instructions, Model Router, and sandboxed Live Preview'
          : 'System Instruction, Model Router va izolyatsiyalangan Live Preview',
    run: lang === 'ru' ? 'Запустить' : lang === 'en' ? 'Run' : 'Ishga tushirish',
    running: lang === 'ru' ? 'Генерация...' : lang === 'en' ? 'Generating...' : 'Ishlanmoqda...',
    sysLabel: lang === 'ru' ? 'System Instruction' : lang === 'en' ? 'System Instruction' : 'System Instruction',
    promptLabel: lang === 'ru' ? 'Промпт / Задача' : lang === 'en' ? 'Prompt / Task' : 'Prompt / Vazifa',
    templates: lang === 'ru' ? 'Шаблоны' : lang === 'en' ? 'Templates' : 'Tayyor shablonlar',
    publish: lang === 'ru' ? 'В Showcase' : lang === 'en' ? 'Publish to Showcase' : 'Showcasega joylash',
    published: lang === 'ru' ? 'Опубликовано' : lang === 'en' ? 'Published' : 'Joylandi',
    history: lang === 'ru' ? 'История Studio (Firestore)' : lang === 'en' ? 'Studio History (Firestore)' : 'Saqlangan ishlar (Firestore)',
  };

  return (
    <div className="space-y-5">
      {/* Studio Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#111114] border border-[#27272A] rounded-2xl p-4 sm:p-5">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-zinc-100">
              {labels.title}
            </h1>
            <span className="text-[11px] font-mono text-indigo-300 bg-indigo-500/10 border border-indigo-500/25 px-2 py-0.5 rounded-md">
              v2.0
            </span>
          </div>
          <p className="text-xs sm:text-sm text-zinc-400">{labels.sub}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {account ? (
            <button
              type="button"
              onClick={onOpenWallet}
              className="px-3 py-2 text-xs font-mono bg-[#18181B] border border-[#27272A] rounded-lg text-zinc-200 hover:border-zinc-600 transition-colors tabular-nums cursor-pointer"
            >
              <span className="text-emerald-400">{formatNum(account.promoTokens)}</span>
              <span className="text-zinc-500 mx-1">/</span>
              <span className="text-indigo-400">{formatNum(account.paidTokens)}</span>
              <span className="text-zinc-500 ml-1">tok</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3.5 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors cursor-pointer"
            >
              Google / Kirish
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#18181B] border border-[#27272A] text-zinc-300 hover:text-white rounded-lg transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Parametrlar
          </button>
        </div>
      </div>

      {/* Templates Row */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <span className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider shrink-0 pr-1">
          {labels.templates}:
        </span>
        {STUDIO_TEMPLATES.map((tpl) => {
          const active = tpl.id === selectedTemplateId;
          const label = lang === 'ru' ? tpl.labelRu : lang === 'en' ? tpl.labelEn : tpl.labelUz;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-200'
                  : 'bg-[#111114] border-[#27272A] text-zinc-400 hover:text-zinc-200 hover:border-zinc-600'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Controls & Prompt */}
        <div className="xl:col-span-5 space-y-4">
          {showSettings && (
            <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-4 space-y-4">
              {/* Model Router */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">Model Router</span>
                  <span className="font-mono text-zinc-500 tabular-nums">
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
                            ? 'bg-indigo-500/15 border-indigo-500/50 text-white'
                            : 'bg-[#18181B] border-[#27272A] text-zinc-400 hover:border-zinc-600'
                        }`}
                      >
                        <div className="text-xs font-semibold">{item.label}</div>
                        <div className="text-[11px] font-mono text-zinc-300 tabular-nums mt-0.5">
                          {item.costTokens} tok
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* System Instruction */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-300 block">{labels.sysLabel}</label>
                <textarea
                  value={systemInstruction}
                  onChange={(e) => setSystemInstruction(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 text-xs leading-relaxed bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500 resize-y"
                />
              </div>

              {/* Sliders */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Temperature</span>
                    <span className="font-mono text-zinc-200 tabular-nums">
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
                    className="w-full accent-indigo-500 cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>max_tokens</span>
                    <span className="font-mono text-zinc-200 tabular-nums">{maxTokens}</span>
                  </div>
                  <input
                    type="range"
                    min={256}
                    max={spec.maxOutputTokens}
                    step={128}
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(Number(e.target.value))}
                    className="w-full accent-indigo-500 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Prompt Editor */}
          <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-4 space-y-3">
            <label className="text-xs font-medium text-zinc-300 block">{labels.promptLabel}</label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={6}
              placeholder="Vazifa yoki UI/kod yaratish buyrug‘ini yozing..."
              className="w-full px-3.5 py-2.5 text-sm leading-relaxed bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500 resize-y"
            />

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="text-[11px] text-zinc-500 font-mono tabular-nums">
                {spec.label}: {spec.costTokens} tok · {formatNum(spec.costTokens * 1250)} UZS
              </div>
              <button
                type="button"
                disabled={running}
                onClick={handleRun}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 rounded-xl disabled:opacity-50 transition-all cursor-pointer"
              >
                {running ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {labels.running}
                  </>
                ) : !account ? (
                  <>
                    <Lock className="w-4 h-4" />
                    Kirish ({spec.costTokens} tok)
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    {labels.run} (-{spec.costTokens} tok)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Output & Sandboxed Live Preview */}
        <div className="xl:col-span-7 flex flex-col bg-[#111114] border border-[#27272A] rounded-2xl overflow-hidden min-h-[460px]">
          <div className="px-4 py-3 border-b border-[#27272A] flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex items-center bg-[#09090B] border border-[#27272A] rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setOutputView('output')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  outputView === 'output'
                    ? 'bg-[#18181B] text-white'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                Kod / Matn
              </button>
              <button
                type="button"
                onClick={() => setOutputView('preview')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  outputView === 'preview'
                    ? 'bg-[#18181B] text-white'
                    : 'text-zinc-500 hover:text-zinc-300'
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded-lg cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {labels.published}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={publishing || !account}
                    onClick={handlePublishShowcase}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#18181B] border border-[#27272A] text-zinc-200 hover:border-indigo-500/50 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {publishing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                    {labels.publish}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 bg-[#09090B] overflow-auto">
            {!output ? (
              <div className="h-full min-h-[340px] flex flex-col items-center justify-center p-8 text-center space-y-2">
                <div className="w-11 h-11 rounded-xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center text-indigo-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <p className="text-sm font-medium text-zinc-300">
                  Natija shu yerda paydo bo‘ladi
                </p>
                <p className="text-xs text-zinc-500 max-w-sm">
                  HTML/UI kod so‘rasangiz, Live Preview bo‘limida xavfsiz izolyatsiyalangan iframe ichida jonli ko‘rasiz.
                </p>
              </div>
            ) : outputView === 'preview' && htmlPreview ? (
              <div className="flex flex-col h-full min-h-[380px]">
                <div className="px-3 py-1.5 bg-emerald-500/10 border-b border-emerald-500/20 text-[11px] text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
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
              <div className="p-6 text-center text-xs text-zinc-500 min-h-[320px] flex items-center justify-center">
                Bu javobda HTML hujjat (` ```html `) topilmadi. Matn/kod ko‘rinishiga o‘ting yoki UI/HTML demo so‘rang.
              </div>
            ) : (
              <pre className="p-4 sm:p-5 text-xs sm:text-[13px] leading-relaxed font-mono text-zinc-200 whitespace-pre-wrap break-words">
                {output}
              </pre>
            )}
          </div>

          {/* Economics Footer */}
          {lastEconomics && (
            <div className="px-4 py-2.5 border-t border-[#27272A] bg-[#111114] flex items-center justify-between gap-3 flex-wrap text-[11px] font-mono tabular-nums">
              <span className="text-zinc-400">
                API tannarx:{' '}
                <strong className="text-zinc-200">${lastEconomics.estCostUsd.toFixed(5)}</strong> (
                {formatNum(Math.round(lastEconomics.estCostUzs))} UZS)
              </span>
              <span className="text-zinc-400">
                Tushum:{' '}
                <strong className="text-indigo-300">
                  {formatNum(Math.round(lastEconomics.revenueUzs))} UZS
                </strong>
              </span>
              <span className="text-emerald-400">
                Marja: +{formatNum(Math.round(lastEconomics.marginUzs))} UZS
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Persistent Run History */}
      {account && runs.length > 0 && (
        <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
            <Clock className="w-4 h-4 text-zinc-500" />
            {labels.history} ({runs.length})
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
                className="p-3 text-left rounded-xl bg-[#09090B] border border-[#27272A] hover:border-indigo-500/40 transition-colors cursor-pointer space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                    {r.tier} · -{r.costTokens} tok
                  </span>
                  <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
                    ${r.costUsd.toFixed(4)}
                  </span>
                </div>
                <p className="text-xs text-zinc-200 line-clamp-2">{r.title}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
