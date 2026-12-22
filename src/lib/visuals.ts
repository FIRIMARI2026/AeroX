import type { AiModuleSpec } from '../shared/catalog';

export const APP_IMAGES = {
  heroHub: '/src/assets/images/hero_colorful_ai_hub_1797963125028.jpg',
  grandArena: '/src/assets/images/tournament_grand_arena_1797963124689.jpg',
  hallCoding: '/src/assets/images/hall_coding_cyber_1797963122735.jpg',
  hallDesign: '/src/assets/images/hall_design_creative_1797963124386.jpg',
  hallFinance: '/src/assets/images/hall_finance_strategy_1797963124376.jpg',
  hallEducation: '/src/assets/images/hall_education_science_1797963123499.jpg',
  platformBanner: '/src/assets/images/aerox_platform_banner_1797958848339.jpg',
  vaultShield: '/src/assets/images/aerox_vault_shield_1797958846647.jpg',
} as const;

export interface ModuleVisualTheme {
  image: string;
  scrim: string;
  fallback: string;
  accentText: string;
  groupHoverText: string;
  accentBg: string;
  accentBorder: string;
  chipActive: string;
  btnGradient: string;
}

const THEMES: Record<string, ModuleVisualTheme> = {
  blue: {
    image: APP_IMAGES.hallCoding,
    scrim: 'from-blue-950/80 via-blue-900/35 to-transparent',
    fallback: 'from-blue-600 to-cyan-500',
    accentText: 'text-blue-700',
    groupHoverText: 'group-hover:text-blue-700',
    accentBg: 'bg-blue-50',
    accentBorder: 'hover:border-blue-400',
    chipActive: 'bg-blue-600 text-white',
    btnGradient: 'from-blue-600 to-cyan-600',
  },
  emerald: {
    image: APP_IMAGES.hallFinance,
    scrim: 'from-emerald-950/80 via-emerald-900/35 to-transparent',
    fallback: 'from-emerald-600 to-teal-500',
    accentText: 'text-emerald-700',
    groupHoverText: 'group-hover:text-emerald-700',
    accentBg: 'bg-emerald-50',
    accentBorder: 'hover:border-emerald-400',
    chipActive: 'bg-emerald-600 text-white',
    btnGradient: 'from-emerald-600 to-teal-600',
  },
  coral: {
    image: APP_IMAGES.hallDesign,
    scrim: 'from-rose-950/75 via-orange-900/30 to-transparent',
    fallback: 'from-rose-500 to-amber-500',
    accentText: 'text-rose-700',
    groupHoverText: 'group-hover:text-rose-700',
    accentBg: 'bg-rose-50',
    accentBorder: 'hover:border-rose-400',
    chipActive: 'bg-rose-600 text-white',
    btnGradient: 'from-rose-500 to-orange-500',
  },
  amber: {
    image: APP_IMAGES.hallEducation,
    scrim: 'from-amber-950/80 via-sky-900/30 to-transparent',
    fallback: 'from-amber-500 to-sky-500',
    accentText: 'text-amber-700',
    groupHoverText: 'group-hover:text-amber-700',
    accentBg: 'bg-amber-50',
    accentBorder: 'hover:border-amber-400',
    chipActive: 'bg-amber-600 text-white',
    btnGradient: 'from-amber-500 to-orange-500',
  },
  indigo: {
    image: APP_IMAGES.platformBanner,
    scrim: 'from-indigo-950/80 via-slate-900/35 to-transparent',
    fallback: 'from-indigo-600 to-blue-500',
    accentText: 'text-indigo-700',
    groupHoverText: 'group-hover:text-indigo-700',
    accentBg: 'bg-indigo-50',
    accentBorder: 'hover:border-indigo-400',
    chipActive: 'bg-indigo-600 text-white',
    btnGradient: 'from-indigo-600 to-blue-600',
  },
  teal: {
    image: APP_IMAGES.heroHub,
    scrim: 'from-teal-950/80 via-cyan-900/30 to-transparent',
    fallback: 'from-teal-600 to-emerald-500',
    accentText: 'text-teal-700',
    groupHoverText: 'group-hover:text-teal-700',
    accentBg: 'bg-teal-50',
    accentBorder: 'hover:border-teal-400',
    chipActive: 'bg-teal-600 text-white',
    btnGradient: 'from-teal-600 to-cyan-600',
  },
  arena: {
    image: APP_IMAGES.grandArena,
    scrim: 'from-slate-950/85 via-blue-950/40 to-transparent',
    fallback: 'from-slate-800 to-amber-600',
    accentText: 'text-amber-700',
    groupHoverText: 'group-hover:text-amber-700',
    accentBg: 'bg-amber-50',
    accentBorder: 'hover:border-amber-400',
    chipActive: 'bg-amber-600 text-white',
    btnGradient: 'from-amber-500 to-orange-600',
  },
  vault: {
    image: APP_IMAGES.vaultShield,
    scrim: 'from-slate-950/80 via-emerald-950/40 to-transparent',
    fallback: 'from-slate-800 to-emerald-600',
    accentText: 'text-emerald-700',
    groupHoverText: 'group-hover:text-emerald-700',
    accentBg: 'bg-emerald-50',
    accentBorder: 'hover:border-emerald-400',
    chipActive: 'bg-emerald-600 text-white',
    btnGradient: 'from-emerald-600 to-slate-800',
  },
};

const MODULE_THEME_BY_ID: Record<string, keyof typeof THEMES> = {
  'aerox-architect': 'indigo',
  'ielts-tutor': 'amber',
  'ui-ux-advisor': 'coral',
  'codefix-ai': 'blue',
  'biznes-kalkulyator': 'emerald',
  'oyin-syujet': 'arena',
  'rezyume-suhbat': 'teal',
  'math-physics': 'amber',
  'smm-video': 'coral',
  'smart-tarjimon': 'blue',
};

const CYCLE_KEYS: Array<keyof typeof THEMES> = ['blue', 'emerald', 'coral', 'amber', 'indigo', 'teal'];

export function getModuleVisual(mod: Pick<AiModuleSpec, 'id' | 'order'>): ModuleVisualTheme {
  const mapped = MODULE_THEME_BY_ID[mod.id];
  if (mapped) return THEMES[mapped];
  const idx = Math.abs((mod.order || 1) - 1) % CYCLE_KEYS.length;
  return THEMES[CYCLE_KEYS[idx]];
}

export interface TournamentHallSpec {
  id: string;
  image: string;
  fallback: string;
  scrim: string;
  accentText: string;
  accentBg: string;
  btnClass: string;
  targetModuleId: string;
  titleKey: 'hall_coding_title' | 'hall_design_title' | 'hall_finance_title' | 'hall_edu_title';
  descKey: 'hall_coding_desc' | 'hall_design_desc' | 'hall_finance_desc' | 'hall_edu_desc';
  focusKey: 'hall_coding_focus' | 'hall_design_focus' | 'hall_finance_focus' | 'hall_edu_focus';
  ruleKey: 'hall_coding_rule' | 'hall_design_rule' | 'hall_finance_rule' | 'hall_edu_rule';
}

export const TOURNAMENT_HALLS: TournamentHallSpec[] = [
  {
    id: 'hall-coding',
    image: APP_IMAGES.hallCoding,
    fallback: 'from-blue-600 to-cyan-500',
    scrim: 'from-blue-950/85 via-blue-900/35 to-transparent',
    accentText: 'text-blue-700',
    accentBg: 'bg-blue-50',
    btnClass: 'bg-blue-600 hover:bg-blue-700 text-white',
    targetModuleId: 'codefix-ai',
    titleKey: 'hall_coding_title',
    descKey: 'hall_coding_desc',
    focusKey: 'hall_coding_focus',
    ruleKey: 'hall_coding_rule',
  },
  {
    id: 'hall-design',
    image: APP_IMAGES.hallDesign,
    fallback: 'from-rose-500 to-amber-500',
    scrim: 'from-rose-950/80 via-orange-900/30 to-transparent',
    accentText: 'text-rose-700',
    accentBg: 'bg-rose-50',
    btnClass: 'bg-rose-600 hover:bg-rose-700 text-white',
    targetModuleId: 'ui-ux-advisor',
    titleKey: 'hall_design_title',
    descKey: 'hall_design_desc',
    focusKey: 'hall_design_focus',
    ruleKey: 'hall_design_rule',
  },
  {
    id: 'hall-finance',
    image: APP_IMAGES.hallFinance,
    fallback: 'from-emerald-600 to-teal-500',
    scrim: 'from-emerald-950/85 via-emerald-900/35 to-transparent',
    accentText: 'text-emerald-700',
    accentBg: 'bg-emerald-50',
    btnClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    targetModuleId: 'biznes-kalkulyator',
    titleKey: 'hall_finance_title',
    descKey: 'hall_finance_desc',
    focusKey: 'hall_finance_focus',
    ruleKey: 'hall_finance_rule',
  },
  {
    id: 'hall-education',
    image: APP_IMAGES.hallEducation,
    fallback: 'from-amber-500 to-sky-500',
    scrim: 'from-sky-950/80 via-amber-900/25 to-transparent',
    accentText: 'text-sky-700',
    accentBg: 'bg-sky-50',
    btnClass: 'bg-sky-600 hover:bg-sky-700 text-white',
    targetModuleId: 'ielts-tutor',
    titleKey: 'hall_edu_title',
    descKey: 'hall_edu_desc',
    focusKey: 'hall_edu_focus',
    ruleKey: 'hall_edu_rule',
  },
];
