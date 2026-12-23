import { useEffect, useState } from 'react';
import {
  Swords,
  Trophy,
  Flame,
  Award,
  Plus,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Lock,
} from 'lucide-react';
import {
  BADGE_SPECS,
  formatNum,
  type DuelRecord,
  type PrivateUserAccount,
  type UserProfile,
} from '../shared/catalog';
import {
  createDuel,
  fetchDuels,
  fetchLeaderboardProfiles,
  joinAndCompleteDuel,
} from '../lib/firebase';
import { useI18n } from '../lib/i18n';

interface DuelArenaViewProps {
  account: PrivateUserAccount | null;
  onAccountUpdate: (acc: PrivateUserAccount) => void;
  onOpenAuth: () => void;
}

const DUEL_CATEGORIES = ['Arxitektura', 'Prompt', 'Biznes', 'IELTS', 'Kod'];

export function DuelArenaView({ account, onAccountUpdate, onOpenAuth }: DuelArenaViewProps) {
  const { lang } = useI18n();
  const [duels, setDuels] = useState<DuelRecord[]>([]);
  const [leaders, setLeaders] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [topic, setTopic] = useState('');
  const [category, setCategory] = useState(DUEL_CATEGORIES[0]);
  const [entry, setEntry] = useState('');
  const [creating, setCreating] = useState(false);
  const [activeJoinId, setActiveJoinId] = useState<string | null>(null);
  const [joinEntry, setJoinEntry] = useState('');
  const [joining, setJoining] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [dList, pList] = await Promise.all([fetchDuels(), fetchLeaderboardProfiles()]);
      setDuels(dList);
      setLeaders(pList.slice(0, 5));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yuklashda xatolik.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleCreateDuel(e: React.FormEvent) {
    e.preventDefault();
    if (!account) {
      onOpenAuth();
      return;
    }
    if (!topic.trim() || !entry.trim()) return;
    setCreating(true);
    setError(null);
    setMessage(null);
    try {
      const created = await createDuel({
        account,
        topic: topic.trim(),
        category,
        creatorEntry: entry.trim(),
      });
      setDuels((prev) => [created, ...prev]);
      setTopic('');
      setEntry('');
      setMessage('Duel ochildi! Boshqa foydalanuvchi qo‘shilishini kuting.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Duel ochishda xatolik.');
    } finally {
      setCreating(false);
    }
  }

  async function handleJoinSubmit(duel: DuelRecord) {
    if (!account) {
      onOpenAuth();
      return;
    }
    if (!joinEntry.trim()) return;
    setJoining(true);
    setError(null);
    setMessage(null);
    try {
      const updatedAcc = await joinAndCompleteDuel({
        duel,
        account,
        opponentEntry: joinEntry.trim(),
      });
      onAccountUpdate(updatedAcc);
      setActiveJoinId(null);
      setJoinEntry('');
      setMessage('Duel yakunlandi! XP va promo_tokens balansingizga qo‘shildi.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Duelni yakunlashda xatolik.');
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-violet-400">
            <Swords className="w-4 h-4" />
            Gamification & Social
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-100">
            AI Duel Arena & TOP-5 Ligalar
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            2 foydalanuvchi bitta vazifada bellashadi. Mukofot: XP, nishonlar va promo_tokens (balansdan alohida).
          </p>
        </div>

        {account ? (
          <div className="grid grid-cols-3 gap-2.5 shrink-0">
            <div className="px-3 py-2 rounded-xl bg-[#09090B] border border-[#27272A] text-center">
              <div className="text-[10px] text-zinc-500">XP</div>
              <div className="text-sm font-mono font-bold text-indigo-300 tabular-nums">
                {formatNum(account.xp)}
              </div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-[#09090B] border border-[#27272A] text-center">
              <div className="text-[10px] text-zinc-500 flex items-center justify-center gap-1">
                <Flame className="w-3 h-3 text-amber-400" />
                Streak
              </div>
              <div className="text-sm font-mono font-bold text-amber-300 tabular-nums">
                {account.streak}k
              </div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-[#09090B] border border-[#27272A] text-center">
              <div className="text-[10px] text-zinc-500">G‘alaba</div>
              <div className="text-sm font-mono font-bold text-emerald-300 tabular-nums">
                {account.duelWins}
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl cursor-pointer shrink-0"
          >
            <Lock className="w-3.5 h-3.5" />
            Qatnashish uchun kirish
          </button>
        )}
      </div>

      {/* Badges */}
      {account && account.badges.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <Award className="w-4 h-4 text-zinc-500" />
          {account.badges.map((bid) => {
            const spec = BADGE_SPECS[bid];
            if (!spec) return null;
            const label = lang === 'ru' ? spec.labelRu : lang === 'en' ? spec.labelEn : spec.labelUz;
            return (
              <span
                key={bid}
                className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border ${spec.color}`}
              >
                {label}
              </span>
            );
          })}
        </div>
      )}

      {message && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {message}
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Create & List Duels */}
        <div className="lg:col-span-8 space-y-5">
          <form
            onSubmit={handleCreateDuel}
            className="bg-[#111114] border border-[#27272A] rounded-2xl p-4 sm:p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
              <Plus className="w-4 h-4 text-indigo-400" />
              Yangi AI Duel ochish
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Vazifa / mavzu (masalan: SaaS landing prompt)"
                className="sm:col-span-2 px-3 py-2 text-sm bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="px-3 py-2 text-sm bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-200 focus:outline-none focus:border-indigo-500"
              >
                {DUEL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              required
              rows={3}
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
              placeholder="O‘zingizning prompt yoki yechim javobingizni kiriting..."
              className="w-full px-3 py-2 text-xs sm:text-sm bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-zinc-500">
                Mukofot: +50 XP · +15 promo_tokens
              </span>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Duel e’lon qilish
              </button>
            </div>
          </form>

          {/* Duels List */}
          <div className="space-y-3">
            {loading ? (
              <div className="p-8 text-center text-xs text-zinc-500">Yuklanmoqda...</div>
            ) : duels.length === 0 ? (
              <div className="p-8 bg-[#111114] border border-[#27272A] rounded-2xl text-center text-xs text-zinc-500">
                Hozircha faol duellar yo‘q. Birinchi bo‘lib duel oching!
              </div>
            ) : (
              duels.map((d) => {
                const canJoin = d.status === 'OPEN' && (!account || d.creatorId !== account.uid);
                return (
                  <div
                    key={d.id}
                    className="bg-[#111114] border border-[#27272A] rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-violet-500/10 border border-violet-500/25 text-violet-300">
                            {d.category}
                          </span>
                          <span
                            className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                              d.status === 'OPEN'
                                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                                : d.status === 'COMPLETED'
                                  ? 'bg-zinc-800 border-zinc-700 text-zinc-300'
                                  : 'bg-amber-500/10 border-amber-500/25 text-amber-300'
                            }`}
                          >
                            {d.status}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-zinc-100">{d.topic}</h3>
                        <p className="text-xs text-zinc-500">
                          {d.creatorName} vs {d.opponentName || 'Raqib kutilmoqda...'} · +{d.rewardXp} XP · +{d.rewardPromoTokens} promo_tokens
                        </p>
                      </div>
                      {canJoin && activeJoinId !== d.id && (
                        <button
                          type="button"
                          onClick={() => (account ? setActiveJoinId(d.id) : onOpenAuth())}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg shrink-0 cursor-pointer"
                        >
                          Bellashish
                        </button>
                      )}
                    </div>

                    {d.status === 'COMPLETED' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div className="p-2.5 rounded-xl bg-[#09090B] border border-[#27272A]">
                          <div className="text-[10px] font-mono text-zinc-500 mb-1">
                            {d.creatorName}{' '}
                            {d.winnerId === d.creatorId && (
                              <span className="text-emerald-400">★ G‘olib</span>
                            )}
                          </div>
                          <p className="text-zinc-300 line-clamp-3">{d.creatorEntry}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#09090B] border border-[#27272A]">
                          <div className="text-[10px] font-mono text-zinc-500 mb-1">
                            {d.opponentName}{' '}
                            {d.winnerId === d.opponentId && (
                              <span className="text-emerald-400">★ G‘olib</span>
                            )}
                          </div>
                          <p className="text-zinc-300 line-clamp-3">{d.opponentEntry}</p>
                        </div>
                      </div>
                    )}

                    {activeJoinId === d.id && (
                      <div className="space-y-2 pt-2 border-t border-[#27272A]">
                        <textarea
                          rows={3}
                          value={joinEntry}
                          onChange={(e) => setJoinEntry(e.target.value)}
                          placeholder="Raqibingizdan yaxshiroq yechim yoki prompt yozing..."
                          className="w-full px-3 py-2 text-xs bg-[#09090B] border border-[#27272A] rounded-xl text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-violet-500"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveJoinId(null)}
                            className="px-3 py-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
                          >
                            Bekor qilish
                          </button>
                          <button
                            type="button"
                            disabled={joining}
                            onClick={() => handleJoinSubmit(d)}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg disabled:opacity-50 cursor-pointer"
                          >
                            {joining && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            Yuborish va yakunlash
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Weekly TOP-5 League */}
        <div className="lg:col-span-4">
          <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-zinc-100">Haftalik TOP-5 Liga</h2>
            </div>

            {leaders.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">
                Hozircha reyting bo‘sh. Birinchi bo‘lib kiring!
              </p>
            ) : (
              <div className="space-y-2">
                {leaders.map((p, idx) => (
                  <div
                    key={p.uid}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#09090B] border border-[#27272A]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-mono font-bold shrink-0 ${
                          idx === 0
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-100 truncate">{p.name}</p>
                        <p className="text-[10px] font-mono text-zinc-500">
                          {p.tier} · {p.streak}k streak
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-mono font-bold text-indigo-300 tabular-nums shrink-0">
                      {formatNum(p.xp)} XP
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
