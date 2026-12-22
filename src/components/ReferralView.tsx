import { useEffect, useState, useCallback } from 'react';
import { Copy, Check, RefreshCw, Trophy, ArrowRight, Users } from 'lucide-react';
import {
  PRIZE_SHARES,
  WEEKLY_PRIZE_POOL,
  MIN_COMPETITION_TOKENS,
  formatNum,
  formatUzs,
  type LeaderboardEntry,
  type PublicUser,
} from '../shared/catalog';
import { apiFetch } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { APP_IMAGES, TOURNAMENT_HALLS } from '../lib/visuals';
import { SafeImage } from './SafeImage';

interface ReferralViewProps {
  user: PublicUser | null;
  onOpenAuth: () => void;
  onEnterHallModule: (moduleId: string) => void;
}

interface MyReferralsResponse {
  referral_code: string;
  active_tokens: number;
  eligible_for_top5: boolean;
  min_required_tokens: number;
  invited_count: number;
  qualified_count: number;
  invited: Array<{
    id: string;
    name: string;
    created_at: number;
    total_purchased_tokens: number;
    ai_runs_count: number;
    total_tokens_spent: number;
    fraud_status: string;
    qualified: boolean;
  }>;
}

const RANK_THEMES = [
  { card: 'from-amber-50 to-orange-50 border-amber-200', accent: 'text-amber-700', bar: 'bg-amber-500' },
  { card: 'from-sky-50 to-blue-50 border-sky-200', accent: 'text-sky-700', bar: 'bg-sky-500' },
  { card: 'from-emerald-50 to-teal-50 border-emerald-200', accent: 'text-emerald-700', bar: 'bg-emerald-500' },
  { card: 'from-indigo-50 to-blue-50 border-indigo-200', accent: 'text-indigo-700', bar: 'bg-indigo-500' },
  { card: 'from-rose-50 to-orange-50 border-rose-200', accent: 'text-rose-700', bar: 'bg-rose-500' },
];

export function ReferralView({ user, onOpenAuth, onEnterHallModule }: ReferralViewProps) {
  const { t } = useI18n();
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myRef, setMyRef] = useState<MyReferralsResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const lb = await apiFetch<{ leaderboard: LeaderboardEntry[] }>('/api/referrals/leaderboard');
      setLeaderboard(lb.leaderboard);
      if (user) {
        const mine = await apiFetch<MyReferralsResponse>('/api/referrals/me');
        setMyRef(mine);
      } else {
        setMyRef(null);
      }
    } catch {
      // handled cleanly by empty state
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCopyCode() {
    if (!myRef && !user) return;
    const code = myRef?.referral_code ?? user?.referral_code ?? '';
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  function scrollToLeaderboard() {
    const el = document.getElementById('top5-arena-board');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Grand Tournament Arena Hero */}
      <section className="relative rounded-2xl overflow-hidden border border-slate-200 min-h-[260px] lg:min-h-[300px] flex flex-col justify-end">
        <div className="absolute inset-0">
          <SafeImage
            src={APP_IMAGES.grandArena}
            alt={t('halls_strip_title')}
            fallbackGradient="from-slate-900 via-blue-900 to-amber-700"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/60 to-slate-950/25" />
        </div>

        <div className="relative p-5 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5 text-white">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-xs font-medium text-amber-300 tracking-wide">
              {t('ref_eyebrow')} <span aria-hidden="true">·</span>{' '}
              {t('ref_entry_cond', { min: MIN_COMPETITION_TOKENS, uzs: formatUzs(MIN_COMPETITION_TOKENS) })}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight [text-wrap:balance]">
              {t('ref_title', { pool: formatNum(WEEKLY_PRIZE_POOL) })}
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">{t('ref_desc')}</p>
            <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-200 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-300" />
                {formatUzs(WEEKLY_PRIZE_POOL)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-cyan-300" />
                {t('halls_live_participants', { n: leaderboard.length })}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={scrollToLeaderboard}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              {t('halls_scroll_top5')}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={loadData}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl transition-colors cursor-pointer whitespace-nowrap backdrop-blur-xs"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              {t('btn_refresh')}
            </button>
          </div>
        </div>
      </section>

      {/* Colorful 5 Prize Slots */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {PRIZE_SHARES.map((share, idx) => {
          const theme = RANK_THEMES[idx] ?? RANK_THEMES[0];
          return (
            <div
              key={share.rank}
              className={`rounded-2xl border bg-gradient-to-br p-4 space-y-1.5 ${theme.card} ${
                idx === 4 ? 'col-span-2 sm:col-span-1' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-medium tabular-nums">
                <span className={theme.accent}>{t('ref_place', { rank: share.rank })}</span>
                <span className="font-mono text-slate-600">{share.percent}%</span>
              </div>
              <p className="text-lg font-mono font-bold text-slate-900 tabular-nums">
                {formatNum(share.tokens)} tok
              </p>
              <p className="text-xs font-mono text-slate-600 tabular-nums">{formatUzs(share.tokens)}</p>
              <div className="h-1.5 rounded-full bg-white/80 overflow-hidden pt-0">
                <div className={`h-full rounded-full ${theme.bar}`} style={{ width: `${share.percent * 2.2}%` }} />
              </div>
            </div>
          );
        })}
      </section>

      {/* 4 Specialty Tournament Halls */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-slate-900">{t('halls_grid_title')}</h2>
          <p className="text-sm text-slate-600">{t('halls_grid_sub')}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-5">
          {TOURNAMENT_HALLS.map((hall) => (
            <article
              key={hall.id}
              className="group bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between hover:border-slate-300 transition-colors"
            >
              <div className="relative h-44 sm:h-48 overflow-hidden bg-slate-900">
                <SafeImage
                  src={hall.image}
                  alt={t(hall.titleKey)}
                  fallbackGradient={hall.fallback}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className={`absolute inset-0 bg-gradient-to-t ${hall.scrim}`} />
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 text-white space-y-1">
                  <p className="text-xs font-medium text-white/90">
                    {t(hall.focusKey)} <span aria-hidden="true">·</span> {t(hall.ruleKey)}
                  </p>
                  <h3 className="text-lg sm:text-xl font-bold leading-snug">{t(hall.titleKey)}</h3>
                </div>
              </div>

              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-sm text-slate-600 leading-relaxed flex-1">{t(hall.descKey)}</p>
                <button
                  type="button"
                  onClick={() => onEnterHallModule(hall.targetModuleId)}
                  className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${hall.btnClass}`}
                >
                  {t('halls_enter_btn')}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Personal Referral Code Card */}
      <section className="bg-gradient-to-br from-blue-50/80 via-white to-emerald-50/70 border border-blue-200/70 rounded-2xl p-5 sm:p-6">
        {!user ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900">{t('ref_guest_title')}</h3>
              <p className="text-sm text-slate-600">{t('ref_guest_desc')}</p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-teal-600 hover:from-blue-700 hover:to-teal-700 rounded-xl cursor-pointer whitespace-nowrap self-start sm:self-auto transition-colors"
            >
              {t('btn_login')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-5 space-y-2">
              <p className="text-xs font-medium text-slate-600">{t('ref_your_code')}</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 min-h-[44px] px-3.5 py-2.5 bg-white border border-blue-200 rounded-xl font-mono text-sm font-bold text-slate-900 tracking-wide flex items-center truncate">
                  {myRef?.referral_code ?? user.referral_code}
                </code>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? t('btn_copied') : t('btn_copy')}
                </button>
              </div>
            </div>
            <div className="lg:col-span-7 grid grid-cols-3 gap-3 pt-4 lg:pt-0 lg:pl-6 border-t lg:border-t-0 lg:border-l border-slate-200">
              <div>
                <p className="text-xs text-slate-500">{t('ref_invited')}</p>
                <p className="text-xl font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                  {myRef?.invited_count ?? 0}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{t('ref_qualified')}</p>
                <p className="text-xl font-mono font-bold text-emerald-700 tabular-nums mt-0.5">
                  {myRef?.qualified_count ?? 0}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{t('ref_part_status')}</p>
                <p
                  className={`text-sm font-bold mt-1.5 ${
                    myRef?.eligible_for_top5 ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {myRef?.eligible_for_top5 ? t('ref_active') : t('ref_low_bal')}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* TOP-5 Leaderboard — Desktop Table + Mobile Stacked Cards */}
      <section id="top5-arena-board" className="bg-white border border-slate-200 rounded-2xl overflow-hidden scroll-mt-20">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">{t('ref_table_title')}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{t('ref_table_sub')}</p>
          </div>
        </div>

        {leaderboard.length === 0 ? (
          <div className="py-12 px-5 text-center space-y-3">
            <p className="text-sm text-slate-600 max-w-md mx-auto">{t('ref_empty')}</p>
            {!user && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                {t('btn_login_register')}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {leaderboard.map((row, idx) => {
                const theme = RANK_THEMES[idx] ?? RANK_THEMES[0];
                return (
                  <div key={row.user_id} className="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-xl bg-gradient-to-br border flex items-center justify-center font-mono font-bold text-sm shrink-0 ${theme.card} ${theme.accent}`}
                      >
                        #{row.rank}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{row.name}</p>
                        <p className="text-xs font-mono text-slate-500 truncate">
                          {row.qualified_referrals} ref · {formatNum(row.referred_spend_tokens)} tok
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                        {formatNum(row.prize_tokens)} tok
                      </p>
                      <p className={`text-xs font-mono font-medium tabular-nums ${theme.accent}`}>
                        {row.prize_percent}%
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5 whitespace-nowrap">{t('ref_col_rank')}</th>
                    <th className="py-3 px-5 whitespace-nowrap">{t('ref_col_user')}</th>
                    <th className="py-3 px-5 whitespace-nowrap text-right">{t('ref_col_refs')}</th>
                    <th className="py-3 px-5 whitespace-nowrap text-right">{t('ref_col_spend')}</th>
                    <th className="py-3 px-5 whitespace-nowrap text-right">{t('ref_col_bal')}</th>
                    <th className="py-3 px-5 whitespace-nowrap text-right">{t('ref_col_prize')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {leaderboard.map((row, idx) => {
                    const theme = RANK_THEMES[idx] ?? RANK_THEMES[0];
                    return (
                      <tr key={row.user_id} className="hover:bg-slate-50/80">
                        <td className={`py-3.5 px-5 font-mono font-bold tabular-nums whitespace-nowrap ${theme.accent}`}>
                          #{row.rank}
                        </td>
                        <td className="py-3.5 px-5">
                          <p className="font-semibold text-slate-900">{row.name}</p>
                          <p className="text-xs font-mono text-slate-500">{row.referral_code}</p>
                        </td>
                        <td className="py-3.5 px-5 font-mono text-right tabular-nums text-slate-900">
                          {row.qualified_referrals}
                        </td>
                        <td className="py-3.5 px-5 font-mono text-right tabular-nums text-slate-700">
                          {formatNum(row.referred_spend_tokens)} tok
                        </td>
                        <td className="py-3.5 px-5 font-mono text-right tabular-nums text-slate-700">
                          {formatNum(row.active_tokens)} tok
                        </td>
                        <td className="py-3.5 px-5 font-mono text-right tabular-nums">
                          <span className="font-bold text-slate-900">{formatNum(row.prize_tokens)} tok</span>
                          <span className={`block text-xs font-medium ${theme.accent}`}>{row.prize_percent}%</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* My Invited Referrals */}
      {user && myRef && myRef.invited.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">{t('ref_my_list')}</h3>
          </div>
          <div className="md:hidden divide-y divide-slate-100">
            {myRef.invited.map((inv) => (
              <div key={inv.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{inv.name}</p>
                  <p className="text-slate-500 font-mono mt-0.5 tabular-nums">
                    {formatNum(inv.total_purchased_tokens)} tok · {inv.ai_runs_count} AI · {inv.fraud_status}
                  </p>
                </div>
                <span className={`font-bold shrink-0 ${inv.qualified ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {inv.qualified ? t('ref_counted_yes') : t('ref_counted_no')}
                </span>
              </div>
            ))}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">{t('ref_col_name')}</th>
                  <th className="py-2.5 px-5 text-right">{t('ref_col_purchase')}</th>
                  <th className="py-2.5 px-5 text-right">{t('ref_col_runs')}</th>
                  <th className="py-2.5 px-5">{t('ldg_col_status')}</th>
                  <th className="py-2.5 px-5 text-right">{t('ref_col_counted')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {myRef.invited.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-3 px-5 font-semibold text-slate-900">{inv.name}</td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums">
                      {formatNum(inv.total_purchased_tokens)} tok
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums">{inv.ai_runs_count}</td>
                    <td className="py-3 px-5 font-mono">{inv.fraud_status}</td>
                    <td
                      className={`py-3 px-5 text-right font-bold ${
                        inv.qualified ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {inv.qualified ? t('ref_counted_yes') : t('ref_counted_no')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
