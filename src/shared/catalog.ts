export const TOKEN_PRICE_UZS = 1250;
export const MIN_WITHDRAW_TOKENS = 1000;
export const MIN_COMPETITION_TOKENS = 250;
export const WEEKLY_PRIZE_POOL = 5000;
export const QUARANTINE_DAYS = 30;
export const QUARANTINE_MS = QUARANTINE_DAYS * 24 * 60 * 60 * 1000;
export const ADMIN_RESERVE_DEFAULT_TOKENS = 500000;

export const PRIZE_SHARES: ReadonlyArray<{ rank: number; percent: number; tokens: number }> = [
  { rank: 1, percent: 36, tokens: 1800 },
  { rank: 2, percent: 24, tokens: 1200 },
  { rank: 3, percent: 16, tokens: 800 },
  { rank: 4, percent: 14, tokens: 700 },
  { rank: 5, percent: 10, tokens: 500 },
];

export type FraudStatus = 'NORMAL' | 'UNDER_REVIEW' | 'CLEARED' | 'CONFIRMED_FRAUD';

export type AiModuleMode = 'BUILTIN_GEMINI' | 'EXTERNAL_LINK';

export interface AiModuleSpec {
  id: string;
  order: number;
  name: string;
  cost: number;
  category: string;
  shortDesc: string;
  placeholder: string;
  examplePrompt: string;
  thinkingLevel: 'low' | 'medium' | 'high';
  mode?: AiModuleMode;
}

export const AI_MODULES: ReadonlyArray<AiModuleSpec> = [
  {
    id: 'aerox-architect',
    order: 1,
    name: 'AeroX Architect AI',
    cost: 200,
    category: 'Arxitektura',
    shortDesc: 'Murakkab tizimlar, SaaS, mikroservislar va texnik yo‘l xaritasini chuqur loyihalaydi.',
    placeholder: 'Loyiha maqsadi, kutilayotgan foydalanuvchilar soni va cheklovlarni yozing...',
    examplePrompt: 'O‘zbekistonda kichik do‘konlar uchun kuniga 50 000 ta chekni qayta ishlovchi SaaS kassa tizimi arxitekturasini tuz.',
    thinkingLevel: 'high',
  },
  {
    id: 'ielts-tutor',
    order: 2,
    name: 'IELTS / Til Ustoz',
    cost: 20,
    category: 'Ta’lim',
    shortDesc: 'Writing Task 1/2 baholash, Speaking savollari, grammatika va so‘z boyligini oshirish.',
    placeholder: 'Insho matningizni, gapni yoki mashq qilmoqchi bo‘lgan mavzuni kiriting...',
    examplePrompt: 'IELTS Writing Task 2: "Technology makes people more isolated." Shu mavzuda Band 7.5 darajadagi reja va kirish qismini yozib ber.',
    thinkingLevel: 'medium',
  },
  {
    id: 'ui-ux-advisor',
    order: 3,
    name: 'UI/UX Dizayn Maslahatchi',
    cost: 20,
    category: 'Dizayn',
    shortDesc: 'Interfeys oqimi, axborot iyerarxiyasi, tipografiya va konversiya auditini bajaradi.',
    placeholder: 'Sahifa yoki ilova ekranini, foydalanuvchi muammosini tasvirlang...',
    examplePrompt: 'Moliyaviy mobil ilovada pul o‘tkazish ekranining foydalanuvchi oqimini (UX) 4 qadamdan 2 qadamga qisqartirish bo‘yicha maslahat ber.',
    thinkingLevel: 'medium',
  },
  {
    id: 'codefix-ai',
    order: 4,
    name: 'CodeFix AI',
    cost: 15,
    category: 'Dasturlash',
    shortDesc: 'Xatolarni topadi, kodni optimallashtiradi va xavfsiz yechim hamda refaktoring beradi.',
    placeholder: 'Kod parchasi, xatolik xabari va ishlatilayotgan tilni yozing...',
    examplePrompt: 'TypeScriptda async/await ichida parallel so‘rovlar bir-birining balansini bosib yuboryapti (race condition). Uni mutex bilan qanday to‘g‘ri hal qilaman?',
    thinkingLevel: 'high',
  },
  {
    id: 'biznes-kalkulyator',
    order: 5,
    name: 'Biznes & Pul Kalkulyator',
    cost: 15,
    category: 'Moliya',
    shortDesc: 'Unit-iqtisodiyot, marja, break-even nuqtasi, ROI va narx strategiyasini hisoblaydi.',
    placeholder: 'Xarajatlar, narx, sotuv hajmi va kutilayotgan maqsadni kiriting...',
    examplePrompt: 'Onlayn kurs narxi 450 000 so‘m, har bir sotuvga reklama 90 000 so‘m, platforma xarajati oyiga 6 mln so‘m. Zararsizlik nuqtasini hisobla.',
    thinkingLevel: 'medium',
  },
  {
    id: 'oyin-syujet',
    order: 6,
    name: "O'yin G'oya & Syujet AI",
    cost: 15,
    category: 'Kreativ',
    shortDesc: 'O‘yin mexanikasi, qahramonlar, dunyo qurilishi va daraja ssenariylarini yaratadi.',
    placeholder: 'Janr, platforma, o‘yinchi auditoriyasi va asosiy g‘oyani yozing...',
    examplePrompt: 'Mobil telefon uchun tarixiy Ipak yo‘li mavzusidagi strategik karta o‘yini mexanikasi va 3 ta asosiy qahramonni ishlab chiq.',
    thinkingLevel: 'medium',
  },
  {
    id: 'rezyume-murabbiy',
    order: 7,
    name: 'Rezyume & Suhbat Murabbiyi',
    cost: 15,
    category: 'Karyera',
    shortDesc: 'Rezyume tahlili, STAR usulida javoblar va texnik yoki HR suhbatga tayyorgarlik.',
    placeholder: 'Lavozim nomi, tajribangiz yoki rezyume matningizni kiriting...',
    examplePrompt: 'Middle Frontend dasturchi lavozimi uchun suhbatda beriladigan 5 ta muhim savol va STAR usulidagi javob shablonlarini ber.',
    thinkingLevel: 'medium',
  },
  {
    id: 'matematika-fizika',
    order: 8,
    name: 'Matematika & Fizika Yechuvchi',
    cost: 10,
    category: 'Fan',
    shortDesc: 'Masalalarni bosqichma-bosqich formulalar, isbot va birlik tekshiruvi bilan yechadi.',
    placeholder: 'Masala shartini aniq sonlar va birliklar bilan kiriting...',
    examplePrompt: 'Jism 20 m/s boshlang‘ich tezlik bilan tik yuqoriga otildi (g = 10 m/s²). Maksimal balandlik va uchish vaqtini top.',
    thinkingLevel: 'high',
  },
  {
    id: 'smm-ssenariy',
    order: 9,
    name: 'SMM & Video Ssenariy',
    cost: 10,
    category: 'Marketing',
    shortDesc: 'Reels/Shorts ssenariysi, ilmiy asoslangan hooklar va kontent reja tayyorlaydi.',
    placeholder: 'Mahsulot, maqsadli auditoriya, format va davomiyligini yozing...',
    examplePrompt: 'Yangi IT o‘quv markazi uchun 45 soniyalik Instagram Reels ssenariysini yoz: birinchi 3 soniya hook, muammo, yechim va CTA bilan.',
    thinkingLevel: 'low',
  },
  {
    id: 'smart-tarjimon',
    order: 10,
    name: 'Smart Tarjimon & Prompt AI',
    cost: 5,
    category: 'Tezkor',
    shortDesc: 'Kontekstga mos tabiiy tarjima hamda aniq natija beruvchi AI promptlarni shakllantiradi.',
    placeholder: 'Tarjima qilinadigan matn yoki yaxshilanishi kerak bo‘lgan promptni kiriting...',
    examplePrompt: '"Menga reklama yozib ber" degan oddiy promptni yuqori konversiyali professional promptga aylantir.',
    thinkingLevel: 'low',
  },
];

export interface PublicUser {
  id: string;
  public_id: string;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN';
  referral_code: string;
  referred_by: string | null;
  active_tokens: number;
  withdrawable_tokens: number;
  vault_locked_tokens: number;
  vault_owner_id: string | null;
  fraud_status: FraudStatus;
  banned_until: number | null;
  total_purchased_tokens: number;
  total_tokens_spent: number;
  ai_runs_count: number;
  created_at: number;
}

export interface LedgerEntry {
  id: string;
  seq: number;
  timestamp: number;
  user_id: string;
  type:
    | 'REGISTER'
    | 'TOKEN_PURCHASE'
    | 'AI_USAGE'
    | 'WITHDRAW_REQUEST'
    | 'WITHDRAW_APPROVE'
    | 'WITHDRAW_REJECT_REFUND'
    | 'VAULT_LOCK'
    | 'VAULT_REFUND'
    | 'FRAUD_STATUS_CHANGE'
    | 'COMPETITION_PRIZE'
    | 'ADMIN_GRANT';
  delta_active: number;
  delta_withdrawable: number;
  delta_vault: number;
  balance_after_active: number;
  balance_after_withdrawable: number;
  balance_after_vault: number;
  module_id?: string;
  audit_log: string;
  prev_hash: string;
  hash: string;
}

export interface WithdrawalRecord {
  id: string;
  user_id: string;
  user_name: string;
  amount_tokens: number;
  amount_uzs: number;
  destination_masked: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  admin_note: string | null;
  created_at: number;
  decided_at: number | null;
}

export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  name: string;
  referral_code: string;
  qualified_referrals: number;
  referred_spend_tokens: number;
  prize_percent: number;
  prize_tokens: number;
  prize_uzs: number;
  active_tokens: number;
}

export type VoucherStatus = 'ACTIVE' | 'REDEEMED' | 'REVOKED';

export interface VoucherSummary {
  id: string;
  serial: string;
  tokens: number;
  price_uzs: number;
  status: VoucherStatus;
  created_by: string;
  created_at: number;
  redeemed_by: string | null;
  redeemed_by_name: string | null;
  redeemed_at: number | null;
  password_plain?: string | null;
}

export interface CreatedVoucher extends VoucherSummary {
  password: string;
}

export type PaymentMethod = 'CLICK' | 'PAYME' | 'UZCARD_HUMO' | 'BANK_CASH';
export type PaymentOrderStatus = 'PENDING' | 'PAID' | 'REJECTED';

export interface PaymentOrder {
  id: string;
  order_no: string;
  user_id: string;
  user_name: string;
  user_email: string;
  tokens: number;
  amount_uzs: number;
  method: PaymentMethod;
  payer_reference: string;
  status: PaymentOrderStatus;
  delivery_mode: 'DIRECT_CREDIT' | 'VOUCHER';
  issued_voucher_serial: string | null;
  admin_note: string | null;
  created_at: number;
  decided_at: number | null;
}

export interface PaymentSettings {
  receiver_name: string;
  card_number: string;
  click_url: string;
  payme_url: string;
  support_contact: string;
}

export interface StoredAiModule extends AiModuleSpec {
  enabled: boolean;
  mode: AiModuleMode;
  external_url: string;
  system_instruction: string;
  access_password?: string;
  created_at: number;
}

export interface TokenPackage {
  id: string;
  name: string;
  tokens: number;
  price_uzs: number;
  description: string;
  buy_url: string;
  enabled: boolean;
  created_at: number;
}

export function formatUzs(tokens: number): string {
  return new Intl.NumberFormat('uz-UZ').format(Math.round(tokens * TOKEN_PRICE_UZS)) + ' UZS';
}

export function formatNum(n: number): string {
  return new Intl.NumberFormat('uz-UZ').format(n);
}

// ─── AeroX 2.0: Model Router, Studio, Gamification & Firestore Types ───
export const USD_TO_UZS_DEFAULT = 12800;
export const ADMIN_EMAIL_BOOTSTRAP = 'naconapalion@gmail.com';
export const WELCOME_PROMO_TOKENS = 50;

export type ModelTier = 'LIGHT' | 'MEDIUM' | 'HEAVY';

export interface ModelTierSpec {
  id: ModelTier;
  label: string;
  costTokens: number;
  thinkingLevel: 'low' | 'medium' | 'high';
  maxOutputTokens: number;
  perMinLimit: number;
  dailyLimit: number;
  inputCostUsdPer1KChars: number;
  outputCostUsdPer1KChars: number;
  accent: string;
}

export const MODEL_TIERS: Record<ModelTier, ModelTierSpec> = {
  LIGHT: {
    id: 'LIGHT',
    label: 'Light',
    costTokens: 5,
    thinkingLevel: 'low',
    maxOutputTokens: 1024,
    perMinLimit: 12,
    dailyLimit: 120,
    inputCostUsdPer1KChars: 0.00018,
    outputCostUsdPer1KChars: 0.0007,
    accent: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'Medium',
    costTokens: 15,
    thinkingLevel: 'medium',
    maxOutputTokens: 2048,
    perMinLimit: 8,
    dailyLimit: 60,
    inputCostUsdPer1KChars: 0.00045,
    outputCostUsdPer1KChars: 0.0018,
    accent: 'text-indigo-400 border-indigo-500/30 bg-indigo-500/10',
  },
  HEAVY: {
    id: 'HEAVY',
    label: 'Heavy',
    costTokens: 50,
    thinkingLevel: 'high',
    maxOutputTokens: 4096,
    perMinLimit: 4,
    dailyLimit: 25,
    inputCostUsdPer1KChars: 0.0012,
    outputCostUsdPer1KChars: 0.0045,
    accent: 'text-violet-400 border-violet-500/30 bg-violet-500/10',
  },
};

export interface StudioTemplate {
  id: string;
  labelUz: string;
  labelRu: string;
  labelEn: string;
  category: string;
  defaultTier: ModelTier;
  temperature: number;
  maxTokens: number;
  systemInstruction: string;
  prompt: string;
}

export const STUDIO_TEMPLATES: ReadonlyArray<StudioTemplate> = [
  {
    id: 'code-arch',
    labelUz: 'Kod / Arxitektura',
    labelRu: 'Код / Архитектура',
    labelEn: 'Code / Architecture',
    category: 'Kod',
    defaultTier: 'HEAVY',
    temperature: 0.35,
    maxTokens: 2048,
    systemInstruction:
      'Siz senior full-stack arxitektor va UI muhandissiz. Aniq, production darajadagi yechim bering. Agar foydalanuvchi UI yoki interaktiv demo so‘rasa, to‘liq yakka HTML hujjatini ```html ... ``` bloki ichida qaytaring.',
    prompt:
      'Zamonaviy Linear/Vercel dark uslubidagi SaaS narxlar (Pricing) sahifasini to‘liq responsive HTML/CSS (bitta ```html fayl ichida) qilib yarat: 3 ta tarif, oylik/yillik switch va toza tipografiya bilan.',
  },
  {
    id: 'ielts-math',
    labelUz: 'IELTS / Matematika',
    labelRu: 'IELTS / Математика',
    labelEn: 'IELTS / Math',
    category: 'Ta’lim',
    defaultTier: 'MEDIUM',
    temperature: 0.5,
    maxTokens: 1536,
    systemInstruction:
      'Siz IELTS 8.5 eksperti va matematika olimpiadasi murabbiyisiz. Har bir javobni bosqichma-bosqich, tushunarli formulalar, xatolar tahlili va amaliy misollar bilan tushuntiring.',
    prompt:
      'IELTS Writing Task 2 uchun Band 7.5+ darajadagi "AI education will replace traditional teachers" mavzusida kuchli reja, thesis statement va C1 darajadagi 8 ta foydali iborani ber.',
  },
  {
    id: 'biz-strategy',
    labelUz: 'Biznes / Strategiya',
    labelRu: 'Бизнес / Стратегия',
    labelEn: 'Business / Strategy',
    category: 'Biznes',
    defaultTier: 'MEDIUM',
    temperature: 0.65,
    maxTokens: 2048,
    systemInstruction:
      'Siz unit-iqtisodiyot, fintech va SaaS strategiyasi bo‘yicha maslahatchisiz. Raqamlar bilan (UZS va USD) break-even, CAC, LTV, marja va 90 kunlik o‘sish rejasini tuzing.',
    prompt:
      'Toshkentda B2B AI-avtomatlashtirish agentligi uchun unit-iqtisodiyot, 3 ta tarif rejasi va birinchi 10 ta pullik mijozni jalb qilish bo‘yicha 30 kunlik reja tuz.',
  },
  {
    id: 'roast-fix',
    labelUz: 'Roast & Fix',
    labelRu: 'Разбор и Фикс',
    labelEn: 'Roast & Fix',
    category: 'Audit',
    defaultTier: 'LIGHT',
    temperature: 0.7,
    maxTokens: 1536,
    systemInstruction:
      'Siz qattiqqo‘l, ammo foydali senior code/product reviewer siz. Avval zaif joylarni keskin, aniq ro‘yxat qiling, so‘ngra ularni to‘liq yaxshilangan yechim bilan ko‘rsating.',
    prompt:
      'Quyidagi landing sahifa g‘oyasini Roast & Fix qil: "Biz eng zo‘r AI platformamiz, tez, arzon va hammaga mos. Ro‘yxatdan o‘ting!" — konversiyani 3x oshiradigan headline, subheadline va CTA yozib ber.',
  },
];

export interface BadgeSpec {
  id: string;
  labelUz: string;
  labelRu: string;
  labelEn: string;
  color: string;
}

export const BADGE_SPECS: Record<string, BadgeSpec> = {
  early_builder: {
    id: 'early_builder',
    labelUz: 'Ilk Quruvchi',
    labelRu: 'Первый строитель',
    labelEn: 'Early Builder',
    color: 'text-sky-400 border-sky-500/30 bg-sky-500/10',
  },
  studio_pilot: {
    id: 'studio_pilot',
    labelUz: 'Studio Uchuvchisi',
    labelRu: 'Пилот Студии',
    labelEn: 'Studio Pilot',
    color: 'text-indigo-400 border-indigo-500/30 bg-indigo-500/10',
  },
  duel_challenger: {
    id: 'duel_challenger',
    labelUz: 'Duel Jangchisi',
    labelRu: 'Дуэлянт',
    labelEn: 'Duel Challenger',
    color: 'text-violet-400 border-violet-500/30 bg-violet-500/10',
  },
  showcase_author: {
    id: 'showcase_author',
    labelUz: 'Showcase Muallifi',
    labelRu: 'Автор Showcase',
    labelEn: 'Showcase Author',
    color: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
  },
  streak_7: {
    id: 'streak_7',
    labelUz: '7 Kunlik Streak',
    labelRu: 'Серия 7 дней',
    labelEn: '7-Day Streak',
    color: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
  },
};

export interface UserProfile {
  uid: string;
  publicId: string;
  name: string;
  referralCode: string;
  xp: number;
  streak: number;
  duelWins: number;
  badges: string[];
  tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'DIAMOND';
  createdAtMs: number;
}

export interface PrivateUserAccount {
  uid: string;
  email: string;
  name: string;
  publicId: string;
  referralCode: string;
  role: 'USER' | 'ADMIN';
  promoTokens: number;
  paidTokens: number;
  vaultLockedTokens: number;
  fraudStatus: FraudStatus;
  bannedUntil: number | null;
  xp: number;
  streak: number;
  duelWins: number;
  badges: string[];
  lastActiveDay: string;
  totalRuns: number;
  totalCostUsd: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DualLedgerEntry {
  id: string;
  ownerId: string;
  seq: number;
  type: string;
  bucket: 'PROMO' | 'PAID' | 'VAULT' | 'NONE';
  delta: number;
  balanceAfterPromo: number;
  balanceAfterPaid: number;
  modelTier?: ModelTier | 'SYSTEM';
  costUsd?: number;
  costUzs?: number;
  marginUzs?: number;
  idempotencyKey: string;
  auditLog: string;
  prevHash: string;
  hash: string;
  createdAtMs: number;
}

export interface StudioRunRecord {
  id: string;
  ownerId: string;
  title: string;
  template: string;
  tier: ModelTier;
  temperature: number;
  maxTokens: number;
  prompt: string;
  output: string;
  hasHtmlPreview: boolean;
  costTokens: number;
  costUsd: number;
  costUzs: number;
  marginUzs: number;
  createdAtMs: number;
}

export interface ShowcaseItem {
  id: string;
  authorId: string;
  authorName: string;
  title: string;
  category: string;
  promptSummary: string;
  previewHtml: string;
  outputExcerpt: string;
  modelTier: ModelTier;
  likesCount: number;
  createdAtMs: number;
}

export interface DuelRecord {
  id: string;
  creatorId: string;
  creatorName: string;
  opponentId: string | null;
  opponentName: string | null;
  topic: string;
  category: string;
  status: 'OPEN' | 'ACTIVE' | 'COMPLETED';
  creatorEntry: string | null;
  opponentEntry: string | null;
  winnerId: string | null;
  rewardXp: number;
  rewardPromoTokens: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type CustomOrderStatus =
  | 'SUBMITTED'
  | 'SCOPING'
  | 'ESCROW_LOCKED'
  | 'IN_PROGRESS'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface CustomOrderRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  projectTitle: string;
  scopeTz: string;
  deadline: string;
  budgetUzs: number;
  milestonePlan: string;
  contact: string;
  status: CustomOrderStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminAuditLog {
  id: string;
  adminId: string;
  action: string;
  targetUid: string;
  deltaTokens: number;
  bucket: string;
  note: string;
  createdAtMs: number;
}

export interface AiMetricRecord {
  id: string;
  ownerId: string;
  modelTier: ModelTier;
  promptChars: number;
  outputChars: number;
  tokensCharged: number;
  revenueUzs: number;
  estCostUsd: number;
  estCostUzs: number;
  marginUzs: number;
  createdAtMs: number;
}

export function extractHtmlBlock(text: string): string | null {
  const htmlFence = text.match(/```html\s*([\s\S]*?)```/i);
  if (htmlFence && htmlFence[1]?.trim()) {
    return htmlFence[1].trim();
  }
  const docMatch = text.match(/(<!doctype\s+html[\s\S]*<\/html>)/i);
  if (docMatch && docMatch[1]?.trim()) {
    return docMatch[1].trim();
  }
  return null;
}

export function computeTierFromXp(xp: number): 'BRONZE' | 'SILVER' | 'GOLD' | 'DIAMOND' {
  if (xp >= 2000) return 'DIAMOND';
  if (xp >= 800) return 'GOLD';
  if (xp >= 250) return 'SILVER';
  return 'BRONZE';
}

// ─── Creation Catalog ("Barcha narsa yaratish katalogi") ─────────────
export interface CreationCatalogItem {
  id: string;
  titleUz: string;
  category: string;
  descriptionUz: string;
  tier: ModelTier;
  systemInstruction: string;
  prompt: string;
  hasHtmlPreview: boolean;
}

export const CREATION_CATALOG: ReadonlyArray<CreationCatalogItem> = [
  {
    id: 'create-website',
    titleUz: 'Landing / Veb-sayt',
    category: 'Veb',
    descriptionUz: 'To‘liq responsive HTML/CSS sayt (Live Preview bilan).',
    tier: 'HEAVY',
    hasHtmlPreview: true,
    systemInstruction:
      'Siz senior web dizayner va frontend dasturchisiz. To‘liq zamonaviy responsive yakka HTML hujjatini ```html ... ``` bloki ichida qaytaring.',
    prompt:
      'Zamonaviy AI startap uchun chiroyli, responsive Landing sahifa yarat (Hero, Xususiyatlar, Narxlar, CTA) — to‘liq ```html fayl ichida.',
  },
  {
    id: 'create-saas-ui',
    titleUz: 'SaaS Dashboard UI',
    category: 'UI/UX',
    descriptionUz: 'Boshqaruv paneli, grafiklar va statistika kartalari.',
    tier: 'HEAVY',
    hasHtmlPreview: true,
    systemInstruction:
      'Siz UI/UX arxitektorsiz. Interaktiv dashboard interfeysini to‘liq yakka HTML hujjatida ```html ... ``` bloki ichida yarating.',
    prompt:
      'Do‘kon sotuvlarini kuzatuvchi zamonaviy Dashboard UI (sidebar, 4 KPI karta, jadval va filtr tugmalari) yarat — ```html ichida.',
  },
  {
    id: 'create-telegram-bot',
    titleUz: 'Telegram Bot & Arxitektura',
    category: 'Bot',
    descriptionUz: 'Sotuv/zakaz bot TZ, handler kodi va DB sxemasi.',
    tier: 'MEDIUM',
    hasHtmlPreview: false,
    systemInstruction:
      'Siz Node.js/Python Telegram bot arxitektorisiz. Bosqichma-bosqich arxitektura, foydalanuvchi oqimi va tayyor kod namunasini bering.',
    prompt:
      'Onlayn do‘kon uchun buyurtma qabul qiluvchi Telegram bot (katalog, savatcha, Click/Payme to‘lov holati va admin xabarnoma) TZ va kod arxitekturasini yoz.',
  },
  {
    id: 'create-brand-kit',
    titleUz: 'Brend & Logo Konsepsiya',
    category: 'Dizayn',
    descriptionUz: 'Nom, slogan, rang palitrasi va SVG logo g‘oyasi.',
    tier: 'MEDIUM',
    hasHtmlPreview: true,
    systemInstruction:
      'Siz brend-strateg va dizaynersiz. To‘liq brend yo‘riqnomasi va chiroyli SVG logo + rang palitrasini ```html ... ``` preview bilan bering.',
    prompt:
      'Yangi fintech/AI loyihasi uchun 3 ta brend nomi, slogan, rang palitrasi va zamonaviy SVG logo namunasini ```html preview ichida yarat.',
  },
  {
    id: 'create-biz-plan',
    titleUz: 'Biznes Reja & Unit-Iqtisod',
    category: 'Biznes',
    descriptionUz: 'UZS/USD da moliyaviy model, marja va break-even.',
    tier: 'MEDIUM',
    hasHtmlPreview: false,
    systemInstruction:
      'Siz moliyaviy tahlilchisiz. Aniq formulalar, jadvallar va real O‘zbekiston bozori raqamlari (UZS) bilan biznes-reja tuzing.',
    prompt:
      'Raqamli xizmatlar platformasi uchun 6 oylik daromad-xarajat rejasi, zararsizlik nuqtasi (break-even) va narx strategiyasini tuz.',
  },
  {
    id: 'create-mobile-app',
    titleUz: 'Mobil Ilova UX/TZ',
    category: 'Mobil',
    descriptionUz: 'Ekranlar ro‘yxati, user flow va texnik spetsifikatsiya.',
    tier: 'HEAVY',
    hasHtmlPreview: false,
    systemInstruction:
      'Siz mobile product manager siz. Ekranlar arxitekturasi, API endpointlar va MVP muddatini tuzing.',
    prompt:
      'Yetkazib berish (delivery) mobil ilovasi uchun MVP texnik topshiriq, 8 ta asosiy ekran va buyurtma holatlari oqimini tuz.',
  },
  {
    id: 'create-smm-pack',
    titleUz: 'SMM Kontent & Reels',
    category: 'Marketing',
    descriptionUz: '30 kunlik reja, hooklar va sotuv ssenariylari.',
    tier: 'LIGHT',
    hasHtmlPreview: false,
    systemInstruction:
      'Siz yuqori konversiyali SMM kopirayter va video ssenariynavissiz.',
    prompt:
      'IT/AI platforma uchun 5 ta kuchli Instagram Reels ssenariysi (3 soniya hook, asosiy qism, kuchli CTA) yozib ber.',
  },
  {
    id: 'create-ielts-essay',
    titleUz: 'IELTS / Ilmiy Matn',
    category: 'Ta’lim',
    descriptionUz: 'Band 7.5+ insho rejasi, grammatika va C1 iboralar.',
    tier: 'LIGHT',
    hasHtmlPreview: false,
    systemInstruction:
      'Siz IELTS 8.5 eksperti va akademik muharrirsiz.',
    prompt:
      'IELTS Writing Task 2 uchun Band 8 darajadagi tuzilma, kuchli argumentlar va 10 ta akademik ibora bilan namuna yoz.',
  },
];

// ─── Hidden Payout Card, Token Store & Persistent Cash Turnover Types ──
export interface AdminPayoutSettings {
  receiverName: string;
  bankName: string;
  cardLast4: string;
  cardMasked: string;
  cardExpiry: string;
  autoRouteEnabled: boolean;
  clickMerchantId: string;
  paymeMerchantId: string;
  updatedAtMs: number;
}

export interface TokenCatalogPackage {
  id: string;
  name: string;
  tokens: number;
  bonusPromoTokens: number;
  priceUzs: number;
  description: string;
  popular: boolean;
  enabled: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export type OrderGatewayMethod = 'PAYME' | 'CLICK' | 'UZCARD_HUMO' | 'STRIPE';

export interface FirestorePaymentOrder {
  id: string;
  ownerId: string;
  ownerName: string;
  packageId: string;
  packageName: string;
  tokens: number;
  bonusPromoTokens: number;
  amountUzs: number;
  method: OrderGatewayMethod;
  payerCardMasked: string;
  payerCardExpiry: string;
  referenceNote: string;
  routedToAdminCard: boolean;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  adminNote: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PayoutRequestRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  amountTokens: number;
  amountUzs: number;
  cardMasked: string;
  cardLast4: string;
  cardExpiry: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  adminNote: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export const DEFAULT_STORE_PACKAGES: ReadonlyArray<{
  name: string;
  tokens: number;
  bonusPromoTokens: number;
  priceUzs: number;
  description: string;
  popular: boolean;
}> = [
  {
    name: 'Starter',
    tokens: 50,
    bonusPromoTokens: 10,
    priceUzs: 62500,
    description: 'Studio va tezkor AI modullarni sinash uchun',
    popular: false,
  },
  {
    name: 'Builder Pro',
    tokens: 250,
    bonusPromoTokens: 50,
    priceUzs: 312500,
    description: 'Haftalik turnir va faol AI yaratish uchun eng ommabop paket',
    popular: true,
  },
  {
    name: 'Studio Business',
    tokens: 1000,
    bonusPromoTokens: 200,
    priceUzs: 1250000,
    description: 'Jamoa va yirik AI loyihalar uchun maksimal zaxira',
    popular: false,
  },
];

export function formatCardDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatExpiryInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function isValidCardExpiry(expiry: string): boolean {
  return /^(0[1-9]|1[0-2])\/[0-9]{2}$/.test(expiry.trim());
}

export function maskCardNumber(raw: string): { valid: boolean; last4: string; masked: string } {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 16) {
    return { valid: false, last4: '', masked: '' };
  }
  const last4 = digits.slice(-4);
  return {
    valid: true,
    last4,
    masked: `•••• •••• •••• ${last4}`,
  };
}

// ─── Multi-Layer Encrypted Vault, Section Password Gates & Receipts ──
export interface DecryptedCardVaultPayload {
  receiverName: string;
  bankName: string;
  cardLast4: string;
  cardMasked: string;
  cardExpiry: string;
  clickMerchantId?: string;
  paymeMerchantId?: string;
  lockedAtMs: number;
}

export interface AdminCardVaultDoc {
  enabled: boolean;
  encryptedPayload: string;
  iv: string;
  salt: string;
  pinSalt: string;
  pinHash: string;
  autoRouteEnabled: boolean;
  failedAttempts: number;
  lockedUntilMs: number;
  layerCount: number;
  updatedAtMs: number;
}

export interface AdminDbMasterLock {
  enabled: boolean;
  salt: string;
  hash: string;
  maintenanceMode: boolean;
  failedAttempts: number;
  lockedUntilMs: number;
  updatedAtMs: number;
}

export type SiteGateSectionId =
  | 'store'
  | 'studio'
  | 'duel'
  | 'showcase'
  | 'orders'
  | 'ledger'
  | 'withdraw';

export interface SiteGateRecord {
  sectionId: SiteGateSectionId;
  label: string;
  locked: boolean;
  salt: string;
  verifierHash: string;
  hint: string;
  updatedAtMs: number;
}

export const SITE_GATE_SECTIONS: ReadonlyArray<{ id: SiteGateSectionId; label: string }> = [
  { id: 'store', label: 'Token do‘koni' },
  { id: 'studio', label: 'AeroX Studio' },
  { id: 'duel', label: 'AI Duel Arena' },
  { id: 'showcase', label: 'Showcase Galereya' },
  { id: 'orders', label: 'B2B Buyurtmalar' },
  { id: 'ledger', label: 'Hamyon & Jurnal' },
  { id: 'withdraw', label: 'Pul yechish' },
];

export type ReceiptStatus =
  | 'ISSUED_PENDING'
  | 'PAID_CONFIRMED'
  | 'PAYOUT_REQUESTED'
  | 'PAYOUT_COMPLETED'
  | 'REJECTED';

export interface PaymentReceiptRecord {
  id: string;
  receiptNumber: string;
  orderId: string;
  orderType: 'TOKEN_PURCHASE' | 'CARD_WITHDRAW' | 'CUSTOM_ORDER';
  ownerId: string;
  ownerName: string;
  itemTitle: string;
  tokens: number;
  bonusPromoTokens: number;
  amountUzs: number;
  paymentMethod: OrderGatewayMethod | 'CARD_PAYOUT';
  cardMasked: string;
  cardExpiry: string;
  status: ReceiptStatus;
  verificationHash: string;
  note: string;
  createdAtMs: number;
}

export interface VaultTransferRecord {
  id: string;
  adminId: string;
  adminName: string;
  amountUzs: number;
  cardMasked: string;
  cardLast4: string;
  cardExpiry: string;
  bankName: string;
  receiverName: string;
  status: 'RECORDED_READY' | 'TRANSFERRED';
  receiptId: string;
  note: string;
  createdAtMs: number;
}

