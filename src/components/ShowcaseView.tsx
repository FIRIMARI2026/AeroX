import { useEffect, useState } from 'react';
import { Globe, Heart, Link2, Check, Eye, X, Trash2, ShieldCheck } from 'lucide-react';
import type { PrivateUserAccount, ShowcaseItem } from '../shared/catalog';
import { deleteShowcaseItem, fetchShowcaseItems, likeShowcaseItem } from '../lib/firebase';

interface ShowcaseViewProps {
  account: PrivateUserAccount | null;
  highlightedId?: string | null;
  onClearHighlight?: () => void;
  onOpenAuth: () => void;
}

export function ShowcaseView({
  account,
  highlightedId,
  onClearHighlight,
  onOpenAuth,
}: ShowcaseViewProps) {
  const [items, setItems] = useState<ShowcaseItem[]>([]);
  const [category, setCategory] = useState('Barchasi');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ShowcaseItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const list = await fetchShowcaseItems();
      setItems(list);
      if (highlightedId) {
        const hit = list.find((x) => x.id === highlightedId);
        if (hit) setSelected(hit);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [highlightedId]);

  const categories = ['Barchasi', ...Array.from(new Set(items.map((x) => x.category)))];
  const filtered =
    category === 'Barchasi' ? items : items.filter((x) => x.category === category);

  function copyShareLink(id: string) {
    const url = `${window.location.origin}/?showcase=${encodeURIComponent(id)}`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  async function handleLike(item: ShowcaseItem) {
    if (!account) {
      onOpenAuth();
      return;
    }
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, likesCount: x.likesCount + 1 } : x))
    );
    if (selected?.id === item.id) {
      setSelected({ ...item, likesCount: item.likesCount + 1 });
    }
    try {
      await likeShowcaseItem(item.id);
    } catch {
      load();
    }
  }

  async function handleDelete(id: string) {
    await deleteShowcaseItem(id);
    setItems((prev) => prev.filter((x) => x.id !== id));
    if (selected?.id === id) setSelected(null);
  }

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-cyan-50 border border-emerald-200/80 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700">
            <Globe className="w-4 h-4" />
            Ommaviy Galereya
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            AeroX Showcase
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            AeroX Studio foydalanuvchilari yaratgan eng zo‘r UI, kod va tahlillarni havola bilan ulashing.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              category === cat
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-300'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-10 text-center text-xs text-slate-500">Yuklanmoqda...</div>
      ) : filtered.length === 0 ? (
        <div className="p-10 bg-white border border-slate-200 rounded-2xl text-center text-xs text-slate-500">
          Hozircha Showcase bo‘sh. AeroX Studio da natija yaratib, &ldquo;Showcasega joylash&rdquo; tugmasini bosing!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200/90 rounded-2xl p-4 flex flex-col justify-between gap-4 hover:border-blue-300 transition-colors shadow-xs"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700">
                    {item.category} · {item.modelTier}
                  </span>
                  <span className="text-[11px] text-slate-500 truncate">{item.authorName}</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 line-clamp-2">{item.title}</h3>
                <p className="text-xs text-slate-600 line-clamp-3">
                  {item.promptSummary || item.outputExcerpt.slice(0, 160)}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleLike(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-700 hover:border-rose-300 hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    <Heart className="w-3.5 h-3.5" />
                    <span className="tabular-nums font-mono">{item.likesCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyShareLink(item.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-700 hover:border-blue-300 transition-colors cursor-pointer"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5" />
                    )}
                    Havola
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSelected(item)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 rounded-lg cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Ko‘rish
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 truncate">{selected.title}</h2>
                <p className="text-xs text-slate-500">
                  {selected.authorName} · {selected.category} · {selected.modelTier}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {(account?.uid === selected.authorId || account?.role === 'ADMIN') && (
                  <button
                    type="button"
                    onClick={() => handleDelete(selected.id)}
                    className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                    aria-label="O‘chirish"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelected(null);
                    onClearHighlight?.();
                  }}
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-50">
              {selected.previewHtml ? (
                <div className="flex flex-col h-[62vh]">
                  <div className="px-4 py-1.5 bg-emerald-50 border-b border-emerald-200 text-[11px] font-medium text-emerald-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Izolyatsiyalangan Live Preview (sandbox)
                  </div>
                  <iframe
                    title={selected.title}
                    sandbox="allow-scripts"
                    srcDoc={selected.previewHtml}
                    className="w-full flex-1 bg-white border-0"
                  />
                </div>
              ) : (
                <pre className="p-5 text-xs font-mono text-slate-800 bg-white whitespace-pre-wrap break-words leading-relaxed">
                  {selected.outputExcerpt}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
