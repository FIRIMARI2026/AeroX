import { useState } from 'react';
import { ArrowUpRight, Search, Sparkles } from 'lucide-react';
import { AI_MODULES, formatNum, type AiModuleSpec } from '../shared/catalog';
import { localizeModule, useI18n } from '../lib/i18n';

interface ModulesGridViewProps {
  onLaunchStudio: () => void;
  onSelectModule?: (mod: AiModuleSpec) => void;
}

export function ModulesGridView({ onLaunchStudio, onSelectModule }: ModulesGridViewProps) {
  const { lang } = useI18n();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Barchasi');

  const localized = AI_MODULES.map((m) => localizeModule(m, lang));
  const categories = ['Barchasi', ...Array.from(new Set(localized.map((m) => m.category)))];
  const filtered = localized.filter((m) => {
    const matchCat = category === 'Barchasi' || m.category === category;
    const q = query.trim().toLowerCase();
    const matchQuery =
      !q ||
      m.name.toLowerCase().includes(q) ||
      m.shortDesc.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q);
    return matchCat && matchQuery;
  });

  return (
    <div className="space-y-6">
      <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-indigo-400">
            <Sparkles className="w-4 h-4" />
            10 ta ixtisoslashgan AI modul
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-100">
            AeroX Modullar Katalogi
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Har qanday modulni AeroX Studio da Live Preview va Model Router bilan ishga tushiring.
          </p>
        </div>
        <button
          type="button"
          onClick={onLaunchStudio}
          className="px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 rounded-xl shrink-0 cursor-pointer"
        >
          AeroX Studio ochish
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Modul qidirish..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#111114] border border-[#27272A] rounded-xl text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {categories.slice(0, 6).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-2 text-xs font-medium rounded-xl border whitespace-nowrap shrink-0 cursor-pointer ${
                category === cat
                  ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-200'
                  : 'bg-[#111114] border-[#27272A] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((m) => (
          <div
            key={m.id}
            className="bg-[#111114] border border-[#27272A] hover:border-zinc-600 rounded-2xl p-4 flex flex-col justify-between gap-4 transition-colors"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-zinc-500">{m.category}</span>
                <span className="text-[11px] font-mono text-indigo-300 tabular-nums">
                  {formatNum(m.cost)} tok
                </span>
              </div>
              <h3 className="text-sm font-semibold text-zinc-100">{m.name}</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">{m.shortDesc}</p>
            </div>

            <button
              type="button"
              onClick={() => (onSelectModule ? onSelectModule(m) : onLaunchStudio())}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium bg-[#18181B] border border-[#27272A] text-zinc-200 hover:border-indigo-500/50 rounded-xl transition-colors cursor-pointer"
            >
              Ishlatish
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
