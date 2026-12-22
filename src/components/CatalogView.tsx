import { useState } from 'react';
import { ArrowRight, Search, Trophy } from 'lucide-react';
import {
  TOKEN_PRICE_UZS,
  MIN_WITHDRAW_TOKENS,
  MIN_COMPETITION_TOKENS,
  WEEKLY_PRIZE_POOL,
  formatNum,
  formatUzs,
  type AiModuleSpec,
  type PublicUser,
} from '../shared/catalog';
import { useI18n } from '../lib/i18n';
import { APP_IMAGES, TOURNAMENT_HALLS, getModuleVisual } from '../lib/visuals';
import { SafeImage } from './SafeImage';

interface CatalogViewProps {
  modules: AiModuleSpec[];
  user: PublicUser | null;
  onSelectModule: (moduleId: string) => void;
  onOpenTopup: () => void;
  onOpenAuth: () => void;
  onOpenHalls: () => void;
}

const STAT_CARDS = [
  { key: 'price', cls: 'from-blue-50 to-cyan-50 border-blue-200/80', labelCls: 'text-blue-700' },
  { key: 'pool', cls: 'from-amber-50 to-orange-50 border-amber-200/80', labelCls: 'text-amber-700' },
  { key: 'comp', cls: 'from-emerald-50 to-teal-50 border-emerald-200/80', labelCls: 'text-emerald-700' },
  { key: 'wd', cls: 'from-indigo-50 to-sky-50 border-indigo-200/80', labelCls: 'text-indigo-700' },
];

export function CatalogView({
  modules,
  user,
  onSelectModule,
  onOpenTopup,
  onOpenAuth,
  onOpenHalls,
}: CatalogViewProps) {
  const { t } = useI18n();
  const ALL_KEY = '__ALL__';
  const categories = [ALL_KEY, ...Array.from(new Set(modules.map((m) => m.category)))];
  const [selectedCategory, setSelectedCategory] = useState<string>(ALL_KEY);
  const [query, setQuery] = useState<string>('');

  const filtered = modules.filter((mod) => {
    const matchesCategory = selectedCategory === ALL_KEY || mod.category === selectedCategory;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      mod.name.toLowerCase().includes(q) ||
      mod.shortDesc.toLowerCase().includes(q) ||
      mod.category.toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Vibrant Photographic Hero */}
      <section className="relative rounded-2xl overflow-hidden border border-slate-200 min-h-[280px] sm:min-h-[320px] flex flex-col justify-end">
        <div className="absolute inset-0">
          <SafeImage
            src={APP_IMAGES.heroHub}
            alt="AeroX AI Workspace"
            fallbackGradient="from-blue-700 via-teal-600 to-amber-500"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-900/70 to-slate-900/25" />
        </div>

        <div className="relative p-5 sm:p-8 lg:p-10 max-w-2xl space-y-4 text-white">
          <p className="text-xs font-medium text-cyan-300 tracking-wide">
            {t('cat_eyebrow')} <span aria-hidden="true">·</span> 1 token = {formatNum(TOKEN_PRICE_UZS)} UZS
          </p>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight [text-wrap:balance]">
            {t('cat_hero_title', { count: modules.length })}
          </h1>
          <p className="text-sm sm:text-[15px] text-slate-200 leading-relaxed max-w-xl">
            {t('cat_hero_desc')}
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => modules[0] && onSelectModule(modules[0].id)}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-teal-500 hover:from-blue-500 hover:to-teal-400 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('cat_open_ai')}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={user ? onOpenTopup : onOpenAuth}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/30 rounded-xl backdrop-blur-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user ? t('cat_topup') : t('btn_login_register')}
            </button>
          </div>
        </div>
      </section>

      {/* Colorful Tokenomics Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className={`rounded-2xl border bg-gradient-to-br p-4 sm:p-5 ${STAT_CARDS[0].cls}`}>
          <p className={`text-xs font-medium ${STAT_CARDS[0].labelCls}`}>{t('cat_stat_price')}</p>
          <p className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums font-mono mt-1">1,250 UZS</p>
          <p className="text-xs text-slate-600 mt-1 tabular-nums">10 tok = 12,500 UZS</p>
        </div>
        <div className={`rounded-2xl border bg-gradient-to-br p-4 sm:p-5 ${STAT_CARDS[1].cls}`}>
          <p className={`text-xs font-medium ${STAT_CARDS[1].labelCls}`}>{t('cat_stat_pool')}</p>
          <p className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums font-mono mt-1">
            {formatNum(WEEKLY_PRIZE_POOL)} tok
          </p>
          <p className="text-xs text-slate-600 mt-1 tabular-nums">{formatUzs(WEEKLY_PRIZE_POOL)}</p>
        </div>
        <div className={`rounded-2xl border bg-gradient-to-br p-4 sm:p-5 ${STAT_CARDS[2].cls}`}>
          <p className={`text-xs font-medium ${STAT_CARDS[2].labelCls}`}>{t('cat_stat_min_comp')}</p>
          <p className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums font-mono mt-1">
            {formatNum(MIN_COMPETITION_TOKENS)} tok
          </p>
          <p className="text-xs text-slate-600 mt-1 tabular-nums">
            {formatUzs(MIN_COMPETITION_TOKENS)} {t('cat_stat_balance_word')}
          </p>
        </div>
        <div className={`rounded-2xl border bg-gradient-to-br p-4 sm:p-5 ${STAT_CARDS[3].cls}`}>
          <p className={`text-xs font-medium ${STAT_CARDS[3].labelCls}`}>{t('cat_stat_min_withdraw')}</p>
          <p className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums font-mono mt-1">
            {formatNum(MIN_WITHDRAW_TOKENS)} tok
          </p>
          <p className="text-xs text-slate-600 mt-1 tabular-nums">{formatUzs(MIN_WITHDRAW_TOKENS)}</p>
        </div>
      </section>

      {/* Featured Tournament Halls Strip */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-amber-700 inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              {t('halls_strip_eyebrow')}
            </p>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">{t('halls_strip_title')}</h2>
          </div>
          <button
            type="button"
            onClick={onOpenHalls}
            className="min-h-[40px] inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            {t('halls_strip_cta')}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex md:grid md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-1">
          {TOURNAMENT_HALLS.map((hall) => (
            <button
              key={hall.id}
              type="button"
              onClick={onOpenHalls}
              className="group snap-start shrink-0 w-[78vw] max-w-[290px] md:w-auto md:max-w-none relative h-40 rounded-2xl overflow-hidden border border-slate-200 text-left cursor-pointer"
            >
              <SafeImage
                src={hall.image}
                alt={t(hall.titleKey)}
                fallbackGradient={hall.fallback}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className={`absolute inset-0 bg-gradient-to-t ${hall.scrim}`} />
              <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                <p className="text-[11px] font-medium text-white/90">{t(hall.focusKey)}</p>
                <p className="text-sm font-bold leading-snug mt-0.5">{t(hall.titleKey)}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Catalog Toolbar */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">{t('cat_heading')}</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {t('cat_showing', { count: filtered.length })}
            </p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('cat_search_ph')}
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
        </div>

        {/* Interactive category filter chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[40px] px-4 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-gradient-to-r from-blue-600 to-teal-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {cat === ALL_KEY ? t('cat_all') : cat}
            </button>
          ))}
        </div>

        {/* Image-Enriched Colorful AI Module Grid */}
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
            <p className="text-sm font-semibold text-slate-900">{t('cat_empty_title')}</p>
            <p className="text-xs text-slate-500 mt-1">{t('cat_empty_desc')}</p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedCategory(ALL_KEY);
              }}
              className="mt-4 min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {t('cat_clear_filter')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
            {filtered.map((mod: AiModuleSpec) => {
              const visual = getModuleVisual(mod);
              const lowBalance = user !== null && user.active_tokens < mod.cost;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => onSelectModule(mod.id)}
                  className={`group text-left bg-white border border-slate-200 rounded-2xl overflow-hidden transition-colors flex flex-col justify-between cursor-pointer ${visual.accentBorder}`}
                >
                  <div>
                    <div className="relative h-32 sm:h-36 overflow-hidden bg-slate-900">
                      <SafeImage
                        src={visual.image}
                        alt={mod.name}
                        fallbackGradient={visual.fallback}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className={`absolute inset-0 bg-gradient-to-t ${visual.scrim}`} />
                      <div className="absolute inset-x-0 bottom-0 p-3.5 flex items-end justify-between gap-2 text-white">
                        <span className="text-xs font-medium text-white/95 tabular-nums truncate">
                          {String(mod.order).padStart(2, '0')} · {mod.category}
                        </span>
                        <span className="text-sm font-mono font-bold tabular-nums shrink-0">
                          {mod.cost} tok
                        </span>
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 space-y-1.5">
                      <h3 className={`text-base font-bold text-slate-900 transition-colors ${visual.groupHoverText}`}>
                        {mod.name}
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">{mod.shortDesc}</p>
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs min-h-[48px]">
                    <span className="text-slate-500 font-mono tabular-nums">{formatUzs(mod.cost)}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-bold whitespace-nowrap ${
                        lowBalance ? 'text-amber-700' : visual.accentText
                      }`}
                    >
                      {lowBalance ? t('cat_need_tok', { cost: mod.cost }) : t('cat_use')}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
