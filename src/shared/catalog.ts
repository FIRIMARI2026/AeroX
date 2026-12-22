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
