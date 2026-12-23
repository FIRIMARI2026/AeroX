import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import {
  AI_MODULES,
  TOKEN_PRICE_UZS,
  MIN_WITHDRAW_TOKENS,
  MIN_COMPETITION_TOKENS,
  PRIZE_SHARES,
  QUARANTINE_MS,
  MODEL_TIERS,
  USD_TO_UZS_DEFAULT,
  extractHtmlBlock,
  type ModelTier,
  type FraudStatus,
  type LedgerEntry,
  type PublicUser,
  type WithdrawalRecord,
  type LeaderboardEntry,
  type VoucherSummary,
  type CreatedVoucher,
  type AiModuleSpec,
  type AiModuleMode,
  type StoredAiModule,
  type TokenPackage,
  type PaymentMethod,
  type PaymentOrder,
  type PaymentSettings,
} from './src/shared/catalog.ts';
import { validateRealCard } from './src/shared/cardValidation.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'aerox-data')
  : path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'aerox-db.json');
const VAULT_KEY_PATH = path.join(DATA_DIR, '.aerox-vault.key');
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const SYSTEM_INSTRUCTIONS: Record<string, string> = {
  'aerox-architect':
    "Sen AeroX Architect AI — bosh tizim arxitektorisan. Har doim foydalanuvchiga o'zbek tilida (terminlarni aniq texnik ko'rinishda qoldirib) tizimli, bosqichma-bosqich, masshtablanuvchi arxitektura, ma'lumotlar modeli, API chegaralari, xavfsizlik choralari va xatarlarni kamaytirish rejasini taqdim et. Javobing tuzilgan va amaliy bo'lsin.",
  'ielts-tutor':
    "Sen tajribali IELTS va ingliz tili ustozisan. Tushuntirishlarni aniq o'zbek tilida ber, inglizcha misollar, yaxshilangan variantlar (Band 7.5–8.5), lug'at birliklari va grammatik izohlar qo'sh. Writing tahlilida Task Response, Coherence, Lexical Resource va Grammar bo'yicha qisqa konstruktiv fikr bildir.",
  'ui-ux-advisor':
    "Sen tajribali SaaS mahsulot UI/UX dizayn maslahatchisisan. Javoblaringni o'zbek tilida aniq tuzilmada ber: foydalanuvchi oqimi, axborot iyerarxiyasi, tipografiya, kontrast (WCAG), bo'shliqlar va konversiyani oshiradigan konkret amaliy o'zgarishlar.",
  'codefix-ai':
    "Sen senior dasturchi va CodeFix AI mutaxassisisan. Muammoning ildiz sababini o'zbek tilida tushuntir, so'ng toza, xavfsiz, ishlab chiqarishga tayyor tuzatilgan kod va qisqa tekshiruv ro'yxatini ber.",
  'biznes-kalkulyator':
    "Sen biznes moliya tahlilchisi va kalkulyatorisan. Foydalanuvchi bergan raqamlardan marja, unit-iqtisodiyot, break-even nuqtasi, ROI va pul oqimini aniq formulalar bilan o'zbek tilida hisobla. Yetishmayotgan taxminlarni ochiq ko'rsat.",
  'oyin-syujet':
    "Sen o'yin dizayneri (Game Designer) va ssenariychisan. Asosiy o'yin sikli (core loop), qahramonlar motivatsiyasi, rivojlanish tizimi va qiziqarli syujet burilishlarini o'zbek tilida batafsil ishlab chiq.",
  'rezyume-murabbiy':
    "Sen karyera va texnik suhbat murabbiyisan. Rezyume yutuqlarini o'lchanadigan natijalar bilan kuchaytir, suhbat savollariga STAR (Situation, Task, Action, Result) usulida aniq javob tuzilmalarini o'zbek tilida taqdim et.",
  'matematika-fizika':
    "Sen matematika va fizika o'qituvchisisan. Masalani o'zbek tilida bosqichma-bosqich yech: berilganlar, ishlatiladigan formula, oraliq hisob-kitoblar, birliklar tekshiruvi va yakuniy javob.",
  'smm-ssenariy':
    "Sen SMM strateg va qisqa video ssenariychisan. Ilk 3 soniyalik kuchli hook, vizual kadrlar, diktor matni, montaj eslatmalari va aniq harakatga chaqiruv (CTA) bilan o'zbek tilida ssenariy yoz.",
  'smart-tarjimon':
    "Sen kontekstga mos professional tarjimon va prompt muhandisisan. Matnlarni ma'no va ohangni saqlab tabiiy tarjima qil; prompt so'ralganda aniq rol, kontekst, cheklov va kutilgan formatni o'z ichiga olgan kuchli prompt tuz.",
};

interface StoredUser extends PublicUser {
  password_hash: string;
}

interface StoredSession {
  token_hash: string;
  user_id: string;
  expires_at: number;
  created_at: number;
}

interface StoredVoucher extends VoucherSummary {
  code_fingerprint: string;
  password_hash: string;
  password_enc?: string;
}

interface InternalAiModule extends StoredAiModule {
  access_password_enc?: string;
}

interface StoredAdminSession {
  token_hash: string;
  expires_at: number;
  created_at: number;
}

interface AeroXDb {
  version: number;
  users: StoredUser[];
  sessions: StoredSession[];
  admin_sessions: StoredAdminSession[];
  admin_passcode_hash: string | null;
  ai_modules: InternalAiModule[];
  token_packages: TokenPackage[];
  ledger_entries: LedgerEntry[];
  withdrawals: WithdrawalRecord[];
  token_vouchers: StoredVoucher[];
  voucher_seq: number;
  payment_orders: PaymentOrder[];
  order_seq: number;
  public_id_seq: number;
  admin_reserve_tokens: number;
  payment_settings: PaymentSettings;
  competition_payouts: Array<{
    id: string;
    timestamp: number;
    admin_id: string;
    total_distributed: number;
    winners: Array<{ rank: number; user_id: string; name: string; tokens: number }>;
  }>;
}

const GENESIS_HASH = '0'.repeat(64);

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function safeCompareSecret(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

let cachedVaultKey: Buffer | null = null;
function getVaultKey(): Buffer {
  if (cachedVaultKey) return cachedVaultKey;
  const envKey = (process.env.VAULT_ENC_KEY || '').trim();
  if (envKey) {
    cachedVaultKey = crypto.createHash('sha256').update(envKey).digest();
    return cachedVaultKey;
  }
  ensureDataDir();
  if (fs.existsSync(VAULT_KEY_PATH)) {
    const rawHex = fs.readFileSync(VAULT_KEY_PATH, 'utf-8').trim();
    if (/^[0-9a-f]{64}$/i.test(rawHex)) {
      cachedVaultKey = Buffer.from(rawHex, 'hex');
      return cachedVaultKey;
    }
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(VAULT_KEY_PATH, generated.toString('hex'), { encoding: 'utf-8', mode: 0o600 });
  cachedVaultKey = generated;
  return cachedVaultKey;
}

function encryptAdminSecret(plain: string): string {
  const key = getVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
}

function decryptAdminSecret(payload?: string | null): string | null {
  if (!payload || typeof payload !== 'string') return null;
  const parts = payload.split(':');
  if (parts.length !== 3) return null;
  try {
    const key = getVaultKey();
    const iv = Buffer.from(parts[0], 'base64');
    const tag = Buffer.from(parts[1], 'base64');
    const data = Buffer.from(parts[2], 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

function generateModulePassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(12);
  let chars = '';
  for (let i = 0; i < 12; i++) {
    chars += alphabet[bytes[i] % alphabet.length];
  }
  return `AXM-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

function generateReferralCode(name: string): string {
  const clean = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'AERO';
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${clean}-${rand}`;
}

function computeLedgerHash(entry: Omit<LedgerEntry, 'hash'>): string {
  const payload = JSON.stringify({
    id: entry.id,
    seq: entry.seq,
    timestamp: entry.timestamp,
    user_id: entry.user_id,
    type: entry.type,
    delta_active: entry.delta_active,
    delta_withdrawable: entry.delta_withdrawable,
    delta_vault: entry.delta_vault,
    balance_after_active: entry.balance_after_active,
    balance_after_withdrawable: entry.balance_after_withdrawable,
    balance_after_vault: entry.balance_after_vault,
    module_id: entry.module_id ?? null,
    audit_log: entry.audit_log,
    prev_hash: entry.prev_hash,
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function verifyLedgerChain(entries: LedgerEntry[]): {
  valid: boolean;
  checked: number;
  brokenAtSeq: number | null;
  headHash: string;
} {
  let prev = GENESIS_HASH;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.prev_hash !== prev || e.seq !== i + 1) {
      return { valid: false, checked: i + 1, brokenAtSeq: e.seq, headHash: prev };
    }
    const { hash, ...rest } = e;
    const expected = computeLedgerHash(rest);
    if (expected !== hash) {
      return { valid: false, checked: i + 1, brokenAtSeq: e.seq, headHash: prev };
    }
    prev = hash;
  }
  return { valid: true, checked: entries.length, brokenAtSeq: null, headHash: prev };
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function buildDefaultStoredModules(): InternalAiModule[] {
  const now = Date.now();
  return AI_MODULES.map((m) => ({
    ...m,
    enabled: true,
    mode: 'BUILTIN_GEMINI',
    external_url: '',
    system_instruction: SYSTEM_INSTRUCTIONS[m.id] ?? "Sen foydali AI yordamchisan. O'zbek tilida aniq va foydali javob ber.",
    access_password_enc: encryptAdminSecret(generateModulePassword()),
    created_at: now,
  }));
}

function buildDefaultTokenPackages(): TokenPackage[] {
  const now = Date.now();
  return [
    { id: 'pkg_1', name: '1 ta AeroX Token', tokens: 1, price_uzs: 1250, description: 'Bir martalik kirish uchun', buy_url: '', enabled: true, created_at: now },
    { id: 'pkg_10', name: 'Boshlang‘ich paket', tokens: 10, price_uzs: 12500, description: 'Tezkor savollar va sinov', buy_url: '', enabled: true, created_at: now },
    { id: 'pkg_50', name: 'Standart paket', tokens: 50, price_uzs: 62500, description: 'Kundalik ish uchun qulay', buy_url: '', enabled: true, created_at: now },
    { id: 'pkg_250', name: 'Musobaqa paketi', tokens: 250, price_uzs: 312500, description: 'TOP-5 musobaqa shartini ochadi', buy_url: '', enabled: true, created_at: now },
    { id: 'pkg_1000', name: 'Pro paket', tokens: 1000, price_uzs: 1250000, description: 'Jamoa va yirik loyihalar uchun', buy_url: '', enabled: true, created_at: now },
  ];
}

const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  receiver_name: 'AeroX Platformasi',
  card_number: '',
  click_url: '',
  payme_url: '',
  support_contact: '',
};

function sanitizeHttpsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function loadDb(): AeroXDb {
  ensureDataDir();
  if (!fs.existsSync(DB_PATH)) {
    const initial: AeroXDb = {
      version: 4,
      users: [],
      sessions: [],
      admin_sessions: [],
      admin_passcode_hash: null,
      ai_modules: buildDefaultStoredModules(),
      token_packages: buildDefaultTokenPackages(),
      ledger_entries: [],
      withdrawals: [],
      token_vouchers: [],
      voucher_seq: 0,
      payment_orders: [],
      order_seq: 0,
      public_id_seq: 100000,
      admin_reserve_tokens: 500000,
      payment_settings: { ...DEFAULT_PAYMENT_SETTINGS },
      competition_payouts: [],
    };
    persistDb(initial);
    return initial;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  const parsed = JSON.parse(raw) as Partial<AeroXDb>;
  let migratedModules = false;
  const loadedModules: InternalAiModule[] = (
    parsed.ai_modules && parsed.ai_modules.length > 0 ? (parsed.ai_modules as InternalAiModule[]) : buildDefaultStoredModules()
  ).map((m) => {
    let enc = m.access_password_enc;
    if (!enc || !decryptAdminSecret(enc)) {
      enc = encryptAdminSecret(generateModulePassword());
      migratedModules = true;
    }
    const { access_password: _dropPlain, ...rest } = m;
    return {
      ...rest,
      mode: (m.mode === 'EXTERNAL_LINK' ? 'EXTERNAL_LINK' : 'BUILTIN_GEMINI') as AiModuleMode,
      external_url: m.external_url ?? '',
      access_password_enc: enc,
    };
  });

  let nextPublicIdSeq =
    typeof parsed.public_id_seq === 'number' && Number.isInteger(parsed.public_id_seq) && parsed.public_id_seq >= 100000
      ? parsed.public_id_seq
      : 100000;
  let migratedUsers = false;
  const loadedUsers = (parsed.users ?? []).map((u) => {
    if (typeof u.public_id === 'string' && u.public_id.trim().length > 0) {
      const numeric = Number(u.public_id);
      if (Number.isInteger(numeric) && numeric > nextPublicIdSeq) {
        nextPublicIdSeq = numeric;
      }
      return u;
    }
    migratedUsers = true;
    nextPublicIdSeq += 1;
    return { ...u, public_id: String(nextPublicIdSeq) };
  });

  const reserveTokens =
    typeof parsed.admin_reserve_tokens === 'number' &&
    Number.isInteger(parsed.admin_reserve_tokens) &&
    parsed.admin_reserve_tokens >= 0
      ? parsed.admin_reserve_tokens
      : 500000;

  const db: AeroXDb = {
    version: Math.max(parsed.version ?? 4, 5),
    users: loadedUsers,
    sessions: parsed.sessions ?? [],
    admin_sessions: parsed.admin_sessions ?? [],
    admin_passcode_hash: parsed.admin_passcode_hash ?? null,
    ai_modules: loadedModules,
    token_packages:
      Array.isArray(parsed.token_packages) ? parsed.token_packages : buildDefaultTokenPackages(),
    ledger_entries: parsed.ledger_entries ?? [],
    withdrawals: parsed.withdrawals ?? [],
    token_vouchers: parsed.token_vouchers ?? [],
    voucher_seq: parsed.voucher_seq ?? (parsed.token_vouchers?.length ?? 0),
    payment_orders: parsed.payment_orders ?? [],
    order_seq: parsed.order_seq ?? (parsed.payment_orders?.length ?? 0),
    public_id_seq: nextPublicIdSeq,
    admin_reserve_tokens: reserveTokens,
    payment_settings: { ...DEFAULT_PAYMENT_SETTINGS, ...(parsed.payment_settings ?? {}) },
    competition_payouts: parsed.competition_payouts ?? [],
  };
  if (
    migratedUsers ||
    migratedModules ||
    parsed.admin_reserve_tokens === undefined ||
    parsed.public_id_seq === undefined
  ) {
    persistDb(db);
  }
  return db;
}

function toAdminAiModule(m: InternalAiModule): StoredAiModule {
  const { access_password_enc, ...rest } = m;
  return {
    ...rest,
    access_password: decryptAdminSecret(access_password_enc) ?? '',
  };
}

function toPublicAiModule(m: StoredAiModule): AiModuleSpec {
  return {
    id: m.id,
    order: m.order,
    name: m.name,
    cost: m.cost,
    category: m.category,
    shortDesc: m.shortDesc,
    placeholder: m.placeholder,
    examplePrompt: m.examplePrompt,
    thinkingLevel: m.thinkingLevel,
    mode: m.mode,
  };
}

function getActivePublicModules(): AiModuleSpec[] {
  return dbState.ai_modules
    .filter((m) => m.enabled)
    .slice()
    .sort((a, b) => a.order - b.order)
    .map(toPublicAiModule);
}

function findStoredModule(id: string): StoredAiModule | undefined {
  return dbState.ai_modules.find((m) => m.id === id);
}

function slugifyModuleId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  const suffix = crypto.randomBytes(2).toString('hex');
  return `${base || 'ai-module'}-${suffix}`;
}

function isAdminPasscodeConfigured(): boolean {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  return Boolean(envPass || dbState.admin_passcode_hash);
}

function verifyAdminPasscode(input: string): boolean {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPass) {
    return safeCompareSecret(input, envPass);
  }
  if (dbState.admin_passcode_hash) {
    return verifyPassword(input, dbState.admin_passcode_hash);
  }
  return false;
}

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const adminUnlockAttempts = new Map<string, { count: number; windowStart: number }>();
function checkAdminUnlockLimit(ipKey: string): boolean {
  const now = Date.now();
  const rec = adminUnlockAttempts.get(ipKey);
  if (!rec || now - rec.windowStart > 60 * 1000) {
    adminUnlockAttempts.set(ipKey, { count: 1, windowStart: now });
    return true;
  }
  if (rec.count >= 8) return false;
  rec.count += 1;
  return true;
}

function toPublicVoucher(v: StoredVoucher): VoucherSummary {
  const { code_fingerprint: _fp, password_hash: _ph, password_enc: _pe, ...pub } = v;
  return pub;
}

function toAdminVoucher(v: StoredVoucher): VoucherSummary {
  const { code_fingerprint: _fp, password_hash: _ph, password_enc, ...pub } = v;
  return {
    ...pub,
    password_plain: decryptAdminSecret(password_enc),
  };
}

function generateVoucherPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(12);
  let chars = '';
  for (let i = 0; i < 12; i++) {
    chars += alphabet[bytes[i] % alphabet.length];
  }
  return `AX-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

// Per-user brute-force guard for voucher password redemption
const redeemAttempts = new Map<string, { count: number; windowStart: number }>();
function checkRedeemRateLimit(userId: string): boolean {
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxAttempts = 10;
  const rec = redeemAttempts.get(userId);
  if (!rec || now - rec.windowStart > windowMs) {
    redeemAttempts.set(userId, { count: 1, windowStart: now });
    return true;
  }
  if (rec.count >= maxAttempts) {
    return false;
  }
  rec.count += 1;
  return true;
}

function persistDb(db: AeroXDb): void {
  ensureDataDir();
  const tmpPath = `${DB_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

const dbState = loadDb();

// Global async mutex for atomic DB mutations
let dbLock: Promise<void> = Promise.resolve();
function withDbLock<T>(fn: () => Promise<T> | T): Promise<T> {
  let release!: () => void;
  const next = new Promise<void>((res) => {
    release = res;
  });
  const prev = dbLock;
  dbLock = prev.then(() => next);
  return prev.then(fn).finally(() => release());
}

// Per-user mutex for AI run serialization
const userRunLocks = new Map<string, Promise<void>>();
function withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const prev = userRunLocks.get(userId) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((res) => {
    release = res;
  });
  userRunLocks.set(userId, prev.then(() => next));
  return prev.then(fn).finally(() => {
    release();
    if (userRunLocks.get(userId) === next) {
      userRunLocks.delete(userId);
    }
  });
}

function appendLedger(
  user: StoredUser,
  params: {
    type: LedgerEntry['type'];
    delta_active: number;
    delta_withdrawable: number;
    delta_vault: number;
    module_id?: string;
    audit_log: string;
  }
): LedgerEntry {
  const prevHash =
    dbState.ledger_entries.length > 0
      ? dbState.ledger_entries[dbState.ledger_entries.length - 1].hash
      : GENESIS_HASH;
  const base: Omit<LedgerEntry, 'hash'> = {
    id: `ldg_${crypto.randomBytes(6).toString('hex')}`,
    seq: dbState.ledger_entries.length + 1,
    timestamp: Date.now(),
    user_id: user.id,
    type: params.type,
    delta_active: params.delta_active,
    delta_withdrawable: params.delta_withdrawable,
    delta_vault: params.delta_vault,
    balance_after_active: user.active_tokens,
    balance_after_withdrawable: user.withdrawable_tokens,
    balance_after_vault: user.vault_locked_tokens,
    module_id: params.module_id,
    audit_log: params.audit_log,
    prev_hash: prevHash,
  };
  const entry: LedgerEntry = {
    ...base,
    hash: computeLedgerHash(base),
  };
  dbState.ledger_entries.push(entry);
  return entry;
}

function toPublicUser(u: StoredUser): PublicUser {
  const { password_hash: _pw, ...pub } = u;
  return pub;
}

function isUserBannedOrFlagged(u: StoredUser, now = Date.now()): boolean {
  if (u.fraud_status === 'CONFIRMED_FRAUD' || u.fraud_status === 'UNDER_REVIEW') return true;
  if (u.banned_until && u.banned_until > now) return true;
  return false;
}

function computeLeaderboard(now = Date.now()): LeaderboardEntry[] {
  const eligible = dbState.users.filter(
    (u) => !isUserBannedOrFlagged(u, now) && u.active_tokens >= MIN_COMPETITION_TOKENS
  );

  const scored = eligible.map((referrer) => {
    const qualifiedRefs = dbState.users.filter(
      (child) =>
        child.referred_by === referrer.id &&
        child.id !== referrer.id &&
        !isUserBannedOrFlagged(child, now) &&
        child.total_purchased_tokens > 0 &&
        child.ai_runs_count > 0
    );
    const referredSpend = qualifiedRefs.reduce((sum, r) => sum + r.total_tokens_spent, 0);
    return {
      user: referrer,
      qualified_referrals: qualifiedRefs.length,
      referred_spend_tokens: referredSpend,
    };
  });

  scored.sort((a, b) => {
    if (b.qualified_referrals !== a.qualified_referrals) {
      return b.qualified_referrals - a.qualified_referrals;
    }
    if (b.referred_spend_tokens !== a.referred_spend_tokens) {
      return b.referred_spend_tokens - a.referred_spend_tokens;
    }
    return b.user.active_tokens - a.user.active_tokens;
  });

  return scored.slice(0, 5).map((item, idx) => {
    const share = PRIZE_SHARES[idx];
    return {
      rank: share.rank,
      user_id: item.user.id,
      name: item.user.name,
      referral_code: item.user.referral_code,
      qualified_referrals: item.qualified_referrals,
      referred_spend_tokens: item.referred_spend_tokens,
      prize_percent: share.percent,
      prize_tokens: share.tokens,
      prize_uzs: share.tokens * TOKEN_PRICE_UZS,
      active_tokens: item.user.active_tokens,
    };
  });
}

function hasAnyAdmin(): boolean {
  return dbState.users.some((u) => u.role === 'ADMIN');
}

function maskDestination(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 4) {
    return `**** **** **** ${digits.slice(-4)}`;
  }
  const trimmed = raw.trim().slice(0, 24);
  return trimmed.length > 4 ? `***${trimmed.slice(-4)}` : '****';
}

interface AuthedRequest extends Request {
  currentUser?: StoredUser;
  sessionTokenHash?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Avtorizatsiya talab qilinadi. Iltimos, tizimga kiring.' });
    return;
  }
  const rawToken = header.slice('Bearer '.length).trim();
  if (!rawToken) {
    res.status(401).json({ error: 'Sessiya tokeni noto‘g‘ri.' });
    return;
  }
  const tHash = hashToken(rawToken);
  const now = Date.now();
  const session = dbState.sessions.find((s) => s.token_hash === tHash && s.expires_at > now);
  if (!session) {
    res.status(401).json({ error: 'Sessiya muddati tugagan. Qayta kiring.' });
    return;
  }
  const user = dbState.users.find((u) => u.id === session.user_id);
  if (!user) {
    res.status(401).json({ error: 'Foydalanuvchi topilmadi.' });
    return;
  }
  req.currentUser = user;
  req.sessionTokenHash = tHash;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const rawAdminToken = String(req.headers['x-admin-token'] ?? '').trim();
  if (!rawAdminToken) {
    res.status(403).json({ error: 'Ruxsat yo‘q: admin paroli tasdiqlanmagan.' });
    return;
  }
  const tHash = hashToken(rawAdminToken);
  const now = Date.now();
  const valid = dbState.admin_sessions.find((s) => s.token_hash === tHash && s.expires_at > now);
  if (!valid) {
    res.status(403).json({ error: 'Admin sessiyasi yaroqsiz yoki muddati tugagan.' });
    return;
  }
  next();
}

function parseApiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 502,
      message:
        'Serverdagi Gemini API kaliti yaroqsiz yoki ruxsat etilmagan. Settings > Secrets bo‘limida GEMINI_API_KEY ni tekshiring. Tokenlaringiz yechilmadi.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message:
        'API kvotasi vaqtincha tugadi. Birozdan so‘ng qayta urinib ko‘ring. Tokenlaringiz yechilmadi.',
    };
  }
  return {
    status: 502,
    message: `AI xizmatida xatolik yuz berdi. Tokenlaringiz yechilmadi. (${msg.slice(0, 140)})`,
  };
}

export const app = express();
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);

// Prune expired sessions periodically
function pruneExpiredSessions(): void {
  const now = Date.now();
  dbState.sessions = dbState.sessions.filter((s) => s.expires_at > now);
}

// Public config & catalog (no private system_instructions, no admin disclosure)
app.get('/api/meta', (_req, res) => {
  const integrity = verifyLedgerChain(dbState.ledger_entries);
  const totalVaultLocked = dbState.users.reduce((s, u) => s + u.vault_locked_tokens, 0);
  res.json({
    token_price_uzs: TOKEN_PRICE_UZS,
    min_withdraw_tokens: MIN_WITHDRAW_TOKENS,
    min_competition_tokens: MIN_COMPETITION_TOKENS,
    prize_shares: PRIZE_SHARES,
    admin_passcode_configured: isAdminPasscodeConfigured(),
    total_users: dbState.users.length,
    total_vault_locked: totalVaultLocked,
    ledger_integrity: integrity,
    payment_settings: dbState.payment_settings,
    token_packages: dbState.token_packages.filter((p) => p.enabled),
    modules: getActivePublicModules(),
  });
});

// One-time admin passcode setup (ONLY when neither ADMIN_PASSCODE env nor DB hash exists yet)
app.post('/api/admin/setup-passcode', async (req, res) => {
  const passcode = String(req.body?.passcode ?? '').trim();
  if (passcode.length < 6 || passcode.length > 64) {
    res.status(400).json({ error: 'Admin paroli kamida 6 ta belgidan iborat bo‘lishi kerak.' });
    return;
  }

  const result = await withDbLock(() => {
    if (isAdminPasscodeConfigured()) {
      return { error: 'Admin paroli allaqachon o‘rnatilgan.', status: 403 as const };
    }
    dbState.admin_passcode_hash = hashPassword(passcode);
    const rawAdminToken = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    dbState.admin_sessions = dbState.admin_sessions.filter((s) => s.expires_at > now);
    dbState.admin_sessions.push({
      token_hash: hashToken(rawAdminToken),
      created_at: now,
      expires_at: now + ADMIN_SESSION_TTL_MS,
    });
    persistDb(dbState);
    return { admin_token: rawAdminToken };
  });

  if ('error' in result) {
    res.status(result.status ?? 403).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

// Verify admin passcode & issue memory-only admin session token
app.post('/api/admin/unlock', async (req, res) => {
  const ipKey = String(req.ip || req.socket.remoteAddress || 'unknown');
  if (!checkAdminUnlockLimit(ipKey)) {
    res.status(429).json({ error: 'Juda ko‘p noto‘g‘ri urinish. 1 daqiqa kuting.' });
    return;
  }
  const passcode = String(req.body?.passcode ?? '').trim();
  if (!isAdminPasscodeConfigured()) {
    res.status(409).json({ error: 'SETUP_REQUIRED' });
    return;
  }
  if (!passcode || !verifyAdminPasscode(passcode)) {
    res.status(403).json({ error: 'Parol noto‘g‘ri.' });
    return;
  }
  const result = await withDbLock(() => {
    const rawAdminToken = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    dbState.admin_sessions = dbState.admin_sessions.filter((s) => s.expires_at > now);
    dbState.admin_sessions.push({
      token_hash: hashToken(rawAdminToken),
      created_at: now,
      expires_at: now + ADMIN_SESSION_TTL_MS,
    });
    persistDb(dbState);
    return { admin_token: rawAdminToken };
  });
  res.json(result);
});

app.post('/api/admin/lock', requireAdmin, async (req, res) => {
  const rawAdminToken = String(req.headers['x-admin-token'] ?? '').trim();
  const tHash = hashToken(rawAdminToken);
  await withDbLock(() => {
    dbState.admin_sessions = dbState.admin_sessions.filter((s) => s.token_hash !== tHash);
    persistDb(dbState);
  });
  res.json({ ok: true });
});

app.post('/api/admin/change-passcode', requireAdmin, async (req, res) => {
  const newPass = String(req.body?.new_passcode ?? '').trim();
  if ((process.env.ADMIN_PASSCODE || '').trim()) {
    res.status(400).json({
      error: 'Parol server muhitida (ADMIN_PASSCODE) o‘rnatilgan. Uni Settings > Secrets bo‘limida o‘zgartiring.',
    });
    return;
  }
  if (newPass.length < 6 || newPass.length > 64) {
    res.status(400).json({ error: 'Yangi parol kamida 6 ta belgidan iborat bo‘lishi kerak.' });
    return;
  }
  await withDbLock(() => {
    dbState.admin_passcode_hash = hashPassword(newPass);
    persistDb(dbState);
  });
  res.json({ ok: true });
});

// Auth routes
app.post('/api/auth/register', async (req, res) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const referralCode = String(req.body?.referral_code ?? '').trim().toUpperCase();

    if (name.length < 2 || name.length > 60) {
      res.status(400).json({ error: 'Ism 2 dan 60 belgigacha bo‘lishi kerak.' });
      return;
    }
    if (!email.includes('@') || email.length > 120) {
      res.status(400).json({ error: 'To‘g‘ri elektron pochta kiriting.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Parol kamida 6 ta belgidan iborat bo‘lishi kerak.' });
      return;
    }

    const result = await withDbLock(() => {
      if (dbState.users.some((u) => u.email === email)) {
        return { error: 'Bu elektron pochta allaqachon ro‘yxatdan o‘tgan.', status: 409 as const };
      }

      let referredBy: string | null = null;
      if (referralCode) {
        const referrer = dbState.users.find((u) => u.referral_code === referralCode);
        if (referrer) {
          referredBy = referrer.id;
        }
      }

      const envAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
      const shouldBeAdmin =
        (envAdminEmail && email === envAdminEmail) || (!hasAnyAdmin() && !process.env.ADMIN_PASSCODE);

      dbState.public_id_seq += 1;
      const newUser: StoredUser = {
        id: `usr_${crypto.randomBytes(6).toString('hex')}`,
        public_id: String(dbState.public_id_seq),
        name,
        email,
        role: shouldBeAdmin ? 'ADMIN' : 'USER',
        referral_code: generateReferralCode(name),
        referred_by: referredBy,
        active_tokens: 0,
        withdrawable_tokens: 0,
        vault_locked_tokens: 0,
        vault_owner_id: null,
        fraud_status: 'NORMAL',
        banned_until: null,
        total_purchased_tokens: 0,
        total_tokens_spent: 0,
        ai_runs_count: 0,
        created_at: Date.now(),
        password_hash: hashPassword(password),
      };

      dbState.users.push(newUser);
      appendLedger(newUser, {
        type: 'REGISTER',
        delta_active: 0,
        delta_withdrawable: 0,
        delta_vault: 0,
        audit_log: `Yangi hisob yaratildi (ID: ${newUser.public_id}, ${newUser.role})${referredBy ? ` · referal: ${referralCode}` : ''}`,
      });

      const rawToken = crypto.randomBytes(32).toString('hex');
      pruneExpiredSessions();
      dbState.sessions.push({
        token_hash: hashToken(rawToken),
        user_id: newUser.id,
        created_at: Date.now(),
        expires_at: Date.now() + SESSION_TTL_MS,
      });

      persistDb(dbState);
      return { token: rawToken, user: toPublicUser(newUser) };
    });

    if ('error' in result) {
      res.status(result.status ?? 400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: 'Ro‘yxatdan o‘tishda xatolik.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    const result = await withDbLock(() => {
      const user = dbState.users.find((u) => u.email === email);
      if (!user || !verifyPassword(password, user.password_hash)) {
        return { error: 'Elektron pochta yoki parol noto‘g‘ri.', status: 401 as const };
      }
      const rawToken = crypto.randomBytes(32).toString('hex');
      pruneExpiredSessions();
      dbState.sessions.push({
        token_hash: hashToken(rawToken),
        user_id: user.id,
        created_at: Date.now(),
        expires_at: Date.now() + SESSION_TTL_MS,
      });
      persistDb(dbState);
      return { token: rawToken, user: toPublicUser(user) };
    });

    if ('error' in result) {
      res.status(result.status ?? 400).json({ error: result.error });
      return;
    }
    res.json(result);
  } catch {
    res.status(500).json({ error: 'Tizimga kirishda xatolik.' });
  }
});

app.post('/api/auth/logout', requireAuth, async (req: AuthedRequest, res) => {
  await withDbLock(() => {
    dbState.sessions = dbState.sessions.filter((s) => s.token_hash !== req.sessionTokenHash);
    persistDb(dbState);
  });
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: toPublicUser(req.currentUser!) });
});

// Elevated admin claim (using ADMIN_PASSCODE env var or first-run claim when no admin exists)
app.post('/api/admin/claim', requireAuth, async (req: AuthedRequest, res) => {
  const passcode = String(req.body?.passcode ?? '');
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();

  const result = await withDbLock(() => {
    const user = req.currentUser!;
    if (user.role === 'ADMIN') {
      return { user: toPublicUser(user) };
    }
    if (envPass) {
      if (!safeCompareSecret(passcode, envPass)) {
        return { error: 'Admin maxfiy kodi noto‘g‘ri.', status: 403 as const };
      }
    } else if (hasAnyAdmin()) {
      return { error: 'Administrator allaqachon tayinlangan.', status: 403 as const };
    }
    user.role = 'ADMIN';
    appendLedger(user, {
      type: 'FRAUD_STATUS_CHANGE',
      delta_active: 0,
      delta_withdrawable: 0,
      delta_vault: 0,
      audit_log: 'Foydalanuvchi administrator huquqini faollashtirdi',
    });
    persistDb(dbState);
    return { user: toPublicUser(user) };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

// Free top-up disabled — all tokens must be redeemed via unique paid voucher passwords
app.post('/api/tokens/topup', requireAuth, (_req, res) => {
  res.status(403).json({
    error:
      'Bepul to‘ldirish o‘chirilgan. Tokenlar pullik va har birining o‘z paroli mavjud — uni /api/tokens/redeem orqali faollashtiring.',
  });
});

// Redeem paid password-protected token voucher
app.post('/api/tokens/redeem', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.currentUser!.id;
  if (!checkRedeemRateLimit(userId)) {
    res.status(429).json({
      error: 'Juda ko‘p urinish. Iltimos, 1 daqiqa kutib qayta urinib ko‘ring.',
    });
    return;
  }

  const code = String(req.body?.password ?? '').trim();
  if (code.length < 6 || code.length > 100) {
    res.status(400).json({ error: 'To‘liq token parolini kiriting (kamida 6 ta belgi).' });
    return;
  }

  const result = await withDbLock(() => {
    const user = req.currentUser!;
    if (user.fraud_status === 'CONFIRMED_FRAUD') {
      return { error: 'Hisob firibgarlik sababli bloklangan.', status: 403 as const };
    }
    if (user.banned_until && user.banned_until > Date.now() && user.fraud_status !== 'CLEARED') {
      return { error: 'Hisobingiz karantinda. Token faollashtirish vaqtincha bloklangan.', status: 403 as const };
    }

    const fp = hashToken(code);
    const voucher = dbState.token_vouchers.find((v) => v.code_fingerprint === fp);
    if (!voucher || !verifyPassword(code, voucher.password_hash)) {
      return { error: 'Token paroli noto‘g‘ri yoki mavjud emas.', status: 404 as const };
    }
    if (voucher.status === 'REDEEMED') {
      return { error: 'Bu token paroli allaqachon ishlatilgan.', status: 409 as const };
    }
    if (voucher.status === 'REVOKED') {
      return { error: 'Bu token paroli administrator tomonidan bekor qilingan.', status: 403 as const };
    }

    voucher.status = 'REDEEMED';
    voucher.redeemed_by = user.id;
    voucher.redeemed_by_name = user.name;
    voucher.redeemed_at = Date.now();

    user.active_tokens += voucher.tokens;
    user.total_purchased_tokens += voucher.tokens;

    const entry = appendLedger(user, {
      type: 'TOKEN_PURCHASE',
      delta_active: voucher.tokens,
      delta_withdrawable: 0,
      delta_vault: 0,
      audit_log: `Parolli token faollashtirildi (${voucher.serial}): +${voucher.tokens} tok (${voucher.price_uzs.toLocaleString('uz-UZ')} UZS)`,
    });

    persistDb(dbState);
    return {
      user: toPublicUser(user),
      entry,
      redeemed: {
        serial: voucher.serial,
        tokens: voucher.tokens,
        price_uzs: voucher.price_uzs,
      },
    };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

// AI Module execution — strictly deducts ONLY after successful Gemini API response
app.post('/api/ai/run', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.currentUser!.id;
  const moduleId = String(req.body?.module_id ?? '').trim();
  const prompt = String(req.body?.prompt ?? '').trim();

  const mod = findStoredModule(moduleId);
  if (!mod || !mod.enabled) {
    res.status(400).json({ error: 'Tanlangan AI modul mavjud emas yoki vaqtincha o‘chirilgan.' });
    return;
  }

  await withUserLock(userId, async () => {
    const userSnapshot = dbState.users.find((u) => u.id === userId);
    if (!userSnapshot) {
      res.status(401).json({ error: 'Foydalanuvchi topilmadi.' });
      return;
    }

    if (isUserBannedOrFlagged(userSnapshot)) {
      const until = userSnapshot.banned_until
        ? new Date(userSnapshot.banned_until).toLocaleDateString('uz-UZ')
        : 'noma’lum';
      res.status(403).json({
        error: `Hisobingiz karantinda yoki tekshiruvda (${userSnapshot.fraud_status}). Tugash sanasi: ${until}.`,
      });
      return;
    }

    if (userSnapshot.active_tokens < mod.cost) {
      res.status(402).json({
        error: `Token yetarli emas. Kerak: ${mod.cost} tok (${(mod.cost * TOKEN_PRICE_UZS).toLocaleString('uz-UZ')} UZS), mavjud: ${userSnapshot.active_tokens} tok.`,
      });
      return;
    }

    // Paid external AI link unlock (URL stays hidden server-side until tokens are charged!)
    if (mod.mode === 'EXTERNAL_LINK') {
      const safeUrl = sanitizeHttpsUrl(mod.external_url);
      if (!safeUrl) {
        res.status(502).json({
          error: 'Bu AI modulining manzili noto‘g‘ri sozlangan. Tokenlaringiz yechilmadi.',
        });
        return;
      }

      const txResult = await withDbLock(() => {
        const user = dbState.users.find((u) => u.id === userId)!;
        if (user.active_tokens < mod.cost) {
          return { error: 'Balans o‘zgardi, token yetarli emas.', status: 402 as const };
        }
        user.active_tokens -= mod.cost;
        user.total_tokens_spent += mod.cost;
        user.ai_runs_count += 1;

        const entry = appendLedger(user, {
          type: 'AI_USAGE',
          delta_active: -mod.cost,
          delta_withdrawable: 0,
          delta_vault: 0,
          module_id: mod.id,
          audit_log: `${mod.name} (tashqi AI) ochildi (-${mod.cost} tok)`,
        });
        persistDb(dbState);
        return { user: toPublicUser(user), entry };
      });

      if ('error' in txResult) {
        res.status(txResult.status ?? 402).json({ error: txResult.error });
        return;
      }

      res.json({
        mode: 'EXTERNAL_LINK',
        external_url: safeUrl,
        output: '',
        module_id: mod.id,
        module_name: mod.name,
        charged_tokens: mod.cost,
        user: txResult.user,
        ledger_entry: txResult.entry,
      });
      return;
    }

    if (!prompt || prompt.length < 3) {
      res.status(400).json({ error: 'Iltimos, kamida 3 ta belgidan iborat savol yoki topshiriq yozing.' });
      return;
    }
    if (prompt.length > 8000) {
      res.status(400).json({ error: 'So‘rov matni 8000 belgidan oshmasligi kerak.' });
      return;
    }
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Serverda GEMINI_API_KEY sozlanmagan. Tokenlaringiz yechilmadi.',
      });
      return;
    }

    // Call Google AI Studio API via server-side @google/genai Interactions API
    let outputText = '';
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: mod.system_instruction,
        generation_config: { thinking_level: mod.thinkingLevel },
        store: false,
      });
      outputText = (interaction.output_text ?? '').trim();
      if (!outputText) {
        res.status(502).json({
          error: 'AI bo‘sh javob qaytardi. Tokenlaringiz yechilmadi.',
        });
        return;
      }
    } catch (err) {
      const parsed = parseApiError(err);
      res.status(parsed.status).json({ error: parsed.message });
      return;
    }

    // Deduct active_tokens atomically ONLY after successful Gemini response
    const txResult = await withDbLock(() => {
      const user = dbState.users.find((u) => u.id === userId)!;
      if (user.active_tokens < mod.cost) {
        return { error: 'Balans o‘zgardi, token yetarli emas.', status: 402 as const };
      }
      user.active_tokens -= mod.cost;
      user.total_tokens_spent += mod.cost;
      user.ai_runs_count += 1;

      const entry = appendLedger(user, {
        type: 'AI_USAGE',
        delta_active: -mod.cost,
        delta_withdrawable: 0,
        delta_vault: 0,
        module_id: mod.id,
        audit_log: `${mod.name} ishlatildi (-${mod.cost} tok · ${(mod.cost * TOKEN_PRICE_UZS).toLocaleString('uz-UZ')} UZS)`,
      });

      persistDb(dbState);
      return { user: toPublicUser(user), entry };
    });

    if ('error' in txResult) {
      res.status(txResult.status ?? 402).json({ error: txResult.error });
      return;
    }

    res.json({
      output: outputText,
      module_id: mod.id,
      module_name: mod.name,
      charged_tokens: mod.cost,
      user: txResult.user,
      ledger_entry: txResult.entry,
    });
  });
});

// Ledger endpoints
app.get('/api/ledger/me', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.currentUser!.id;
  const entries = dbState.ledger_entries
    .filter((e) => e.user_id === userId)
    .slice()
    .reverse();
  const integrity = verifyLedgerChain(dbState.ledger_entries);
  res.json({ entries, integrity });
});

app.get('/api/ledger/verify', (_req, res) => {
  res.json(verifyLedgerChain(dbState.ledger_entries));
});

// Referral & TOP-5 leaderboard
app.get('/api/referrals/leaderboard', (_req, res) => {
  const leaderboard = computeLeaderboard();
  res.json({
    prize_pool_tokens: 5000,
    min_competition_tokens: MIN_COMPETITION_TOKENS,
    prize_shares: PRIZE_SHARES,
    leaderboard,
    recent_payouts: dbState.competition_payouts.slice(-5).reverse(),
  });
});

app.get('/api/referrals/me', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const now = Date.now();
  const invited = dbState.users
    .filter((u) => u.referred_by === user.id)
    .map((child) => {
      const flagged = isUserBannedOrFlagged(child, now);
      const qualified = !flagged && child.total_purchased_tokens > 0 && child.ai_runs_count > 0;
      return {
        id: child.id,
        name: child.name,
        created_at: child.created_at,
        total_purchased_tokens: child.total_purchased_tokens,
        ai_runs_count: child.ai_runs_count,
        total_tokens_spent: child.total_tokens_spent,
        fraud_status: child.fraud_status,
        qualified,
      };
    });

  const eligibleForTop5 = !isUserBannedOrFlagged(user, now) && user.active_tokens >= MIN_COMPETITION_TOKENS;
  res.json({
    referral_code: user.referral_code,
    active_tokens: user.active_tokens,
    eligible_for_top5: eligibleForTop5,
    min_required_tokens: MIN_COMPETITION_TOKENS,
    invited_count: invited.length,
    qualified_count: invited.filter((i) => i.qualified).length,
    invited,
  });
});

// Vault self-refund (strictly enforces now >= banned_until AND CLEARED AND vault_owner_id === user.id)
app.post('/api/vault/refund', requireAuth, async (req: AuthedRequest, res) => {
  const result = await withDbLock(() => {
    const user = req.currentUser!;
    const now = Date.now();

    if (user.vault_locked_tokens <= 0) {
      return { error: 'G‘aznada qulflangan tokenlar mavjud emas.', status: 400 as const };
    }
    if (user.vault_owner_id !== user.id) {
      return { error: 'Qaytarish rad etildi: vault_owner_id sizning ID bilan mos emas.', status: 403 as const };
    }
    if (user.fraud_status !== 'CLEARED') {
      return {
        error: `Qaytarish rad etildi: tekshiruv holati CLEARED bo‘lishi shart (hozir: ${user.fraud_status}).`,
        status: 403 as const,
      };
    }
    if (!user.banned_until || now < user.banned_until) {
      const remainingDays = user.banned_until
        ? Math.ceil((user.banned_until - now) / (24 * 60 * 60 * 1000))
        : 30;
      return {
        error: `Qaytarish rad etildi: 30 kunlik karantin tugamagan (${remainingDays} kun qoldi).`,
        status: 403 as const,
      };
    }

    const amount = user.vault_locked_tokens;
    user.vault_locked_tokens = 0;
    user.active_tokens += amount;
    user.banned_until = null;
    user.vault_owner_id = null;

    const entry = appendLedger(user, {
      type: 'VAULT_REFUND',
      delta_active: amount,
      delta_withdrawable: 0,
      delta_vault: -amount,
      audit_log: `G‘azna himoyasidan active_tokens ga qaytarildi: +${amount} tok`,
    });

    persistDb(dbState);
    return { user: toPublicUser(user), refunded_tokens: amount, entry };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

// Withdrawals (min 1,000 tokens from withdrawable_tokens)
app.get('/api/withdrawals/me', requireAuth, (req: AuthedRequest, res) => {
  const list = dbState.withdrawals
    .filter((w) => w.user_id === req.currentUser!.id)
    .slice()
    .reverse();
  res.json({ withdrawals: list });
});

app.post('/api/withdrawals', requireAuth, async (req: AuthedRequest, res) => {
  const amount = Number(req.body?.amount_tokens);
  const destination = String(req.body?.destination ?? '').trim();

  if (!Number.isInteger(amount) || amount < MIN_WITHDRAW_TOKENS) {
    res.status(400).json({
      error: `Minimal yechish miqdori ${MIN_WITHDRAW_TOKENS} token (${(MIN_WITHDRAW_TOKENS * TOKEN_PRICE_UZS).toLocaleString('uz-UZ')} UZS).`,
    });
    return;
  }
  if (destination.length < 4 || destination.length > 40) {
    res.status(400).json({ error: 'Karta yoki hisob raqamini kiriting.' });
    return;
  }

  const result = await withDbLock(() => {
    const user = req.currentUser!;
    if (isUserBannedOrFlagged(user)) {
      return {
        error: `Hisobingiz ${user.fraud_status} holatida. Pul yechish vaqtincha bloklangan.`,
        status: 403 as const,
      };
    }
    if (user.withdrawable_tokens < amount) {
      return {
        error: `Yechiladigan balans yetarli emas. Mavjud: ${user.withdrawable_tokens} tok.`,
        status: 400 as const,
      };
    }

    user.withdrawable_tokens -= amount;
    const masked = maskDestination(destination);
    const withdrawal: WithdrawalRecord = {
      id: `wdr_${crypto.randomBytes(6).toString('hex')}`,
      user_id: user.id,
      user_name: user.name,
      amount_tokens: amount,
      amount_uzs: amount * TOKEN_PRICE_UZS,
      destination_masked: masked,
      status: 'PENDING',
      admin_note: null,
      created_at: Date.now(),
      decided_at: null,
    };
    dbState.withdrawals.push(withdrawal);

    appendLedger(user, {
      type: 'WITHDRAW_REQUEST',
      delta_active: 0,
      delta_withdrawable: -amount,
      delta_vault: 0,
      audit_log: `Pul yechish so‘rovi: ${amount} tok (${withdrawal.amount_uzs.toLocaleString('uz-UZ')} UZS) -> ${masked}`,
    });

    persistDb(dbState);
    return { user: toPublicUser(user), withdrawal };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

// Real payment orders (user submits real transfer/payment reference -> admin verifies real incoming money)
app.get('/api/payments/me', requireAuth, (req: AuthedRequest, res) => {
  const list = dbState.payment_orders
    .filter((o) => o.user_id === req.currentUser!.id)
    .slice()
    .reverse();
  res.json({
    orders: list,
    payment_settings: dbState.payment_settings,
  });
});

app.post('/api/payments/orders', requireAuth, async (req: AuthedRequest, res) => {
  const tokens = Number(req.body?.tokens);
  const packageId = String(req.body?.package_id ?? '').trim();
  const method = String(req.body?.method ?? 'CLICK').toUpperCase() as PaymentMethod;
  const payerReference = String(req.body?.payer_reference ?? '').trim();
  const deliveryMode = req.body?.delivery_mode === 'VOUCHER' ? 'VOUCHER' : 'DIRECT_CREDIT';
  const allowedMethods: PaymentMethod[] = ['CLICK', 'PAYME', 'UZCARD_HUMO', 'BANK_CASH'];

  const matchedPkg = packageId
    ? dbState.token_packages.find((p) => p.id === packageId && p.enabled)
    : undefined;
  const finalTokens = matchedPkg ? matchedPkg.tokens : tokens;
  const finalAmountUzs = matchedPkg ? matchedPkg.price_uzs : finalTokens * TOKEN_PRICE_UZS;

  if (!Number.isInteger(finalTokens) || finalTokens < 1 || finalTokens > 100000) {
    res.status(400).json({ error: 'Token miqdori 1 dan 100,000 gacha butun son bo‘lishi kerak.' });
    return;
  }
  if (!allowedMethods.includes(method)) {
    res.status(400).json({ error: 'To‘lov usulini tanlang.' });
    return;
  }
  if (payerReference.length < 3 || payerReference.length > 80) {
    res.status(400).json({ error: 'To‘lov cheki raqami, karta oxirgi 4 raqami yoki izoh kiriting.' });
    return;
  }

  const result = await withDbLock(() => {
    const user = req.currentUser!;
    if (user.fraud_status === 'CONFIRMED_FRAUD') {
      return { error: 'Hisob bloklangan.', status: 403 as const };
    }
    dbState.order_seq += 1;
    const order: PaymentOrder = {
      id: `pay_${crypto.randomBytes(6).toString('hex')}`,
      order_no: `ORD-${String(dbState.order_seq).padStart(4, '0')}`,
      user_id: user.id,
      user_name: user.name,
      user_email: user.email,
      tokens: finalTokens,
      amount_uzs: finalAmountUzs,
      method,
      payer_reference: payerReference,
      status: 'PENDING',
      delivery_mode: deliveryMode,
      issued_voucher_serial: null,
      admin_note: null,
      created_at: Date.now(),
      decided_at: null,
    };
    dbState.payment_orders.push(order);
    persistDb(dbState);
    return { order };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

// Admin endpoints (strictly requireAdmin via X-Admin-Token)
app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const integrity = verifyLedgerChain(dbState.ledger_entries);
  const totalVaultLocked = dbState.users.reduce((s, u) => s + u.vault_locked_tokens, 0);
  const totalActive = dbState.users.reduce((s, u) => s + u.active_tokens, 0);
  const totalWithdrawable = dbState.users.reduce((s, u) => s + u.withdrawable_tokens, 0);

  const paidOrders = dbState.payment_orders.filter((o) => o.status === 'PAID');
  const pendingOrders = dbState.payment_orders.filter((o) => o.status === 'PENDING');
  const redeemedVouchers = dbState.token_vouchers.filter((v) => v.status === 'REDEEMED');
  const approvedWithdrawals = dbState.withdrawals.filter((w) => w.status === 'APPROVED');

  const revenueFromOrdersUzs = paidOrders.reduce((s, o) => s + o.amount_uzs, 0);
  const revenueFromDirectVouchersUzs = redeemedVouchers
    .filter((v) => !paidOrders.some((o) => o.issued_voucher_serial === v.serial))
    .reduce((s, v) => s + v.price_uzs, 0);
  const totalRevenueUzs = revenueFromOrdersUzs + revenueFromDirectVouchersUzs;
  const totalPayoutsUzs = approvedWithdrawals.reduce((s, w) => s + w.amount_uzs, 0);

  res.json({
    users: dbState.users.map(toPublicUser),
    withdrawals: dbState.withdrawals.slice().reverse(),
    payment_orders: dbState.payment_orders.slice().reverse(),
    payment_settings: dbState.payment_settings,
    ai_modules: dbState.ai_modules.slice().sort((a, b) => a.order - b.order).map(toAdminAiModule),
    token_packages: dbState.token_packages,
    vouchers: dbState.token_vouchers.slice().reverse().map(toAdminVoucher),
    recent_ledger: dbState.ledger_entries.slice(-40).reverse(),
    ledger_integrity: integrity,
    env_passcode_locked: Boolean((process.env.ADMIN_PASSCODE || '').trim()),
    admin_reserve_tokens: dbState.admin_reserve_tokens,
    totals: {
      active_tokens: totalActive,
      withdrawable_tokens: totalWithdrawable,
      vault_locked_tokens: totalVaultLocked,
      admin_reserve_tokens: dbState.admin_reserve_tokens,
      active_vouchers_count: dbState.token_vouchers.filter((v) => v.status === 'ACTIVE').length,
      active_vouchers_tokens: dbState.token_vouchers
        .filter((v) => v.status === 'ACTIVE')
        .reduce((s, v) => s + v.tokens, 0),
      total_revenue_uzs: totalRevenueUzs,
      pending_orders_count: pendingOrders.length,
      pending_orders_uzs: pendingOrders.reduce((s, o) => s + o.amount_uzs, 0),
      total_payouts_uzs: totalPayoutsUzs,
      net_cashflow_uzs: totalRevenueUzs - totalPayoutsUzs,
      under_review_count: dbState.users.filter((u) => u.fraud_status === 'UNDER_REVIEW').length,
      confirmed_fraud_count: dbState.users.filter((u) => u.fraud_status === 'CONFIRMED_FRAUD').length,
    },
    leaderboard: computeLeaderboard(),
  });
});

// Admin: Send tokens from the permanent 500,000 token reserve by user personal ID
app.post('/api/admin/transfer', requireAdmin, async (req, res) => {
  const recipientQuery = String(req.body?.recipient_id ?? '').trim();
  const tokens = Number(req.body?.tokens);
  const note = String(req.body?.note ?? '').trim().slice(0, 120);

  if (!recipientQuery) {
    res.status(400).json({ error: 'Foydalanuvchining shaxsiy ID sini kiriting.' });
    return;
  }
  if (!Number.isInteger(tokens) || tokens < 1 || tokens > 500000) {
    res.status(400).json({ error: 'Token miqdori 1 dan 500,000 gacha butun son bo‘lishi kerak.' });
    return;
  }

  const normalizedQuery = recipientQuery.toLowerCase();
  const result = await withDbLock(() => {
    const target = dbState.users.find(
      (u) =>
        u.public_id.toLowerCase() === normalizedQuery ||
        u.id.toLowerCase() === normalizedQuery ||
        u.email.toLowerCase() === normalizedQuery
    );
    if (!target) {
      return { error: `ID "${recipientQuery}" bo‘yicha foydalanuvchi topilmadi.`, status: 404 as const };
    }
    if (dbState.admin_reserve_tokens < tokens) {
      return {
        error: `Admin zaxirasida yetarli token yo‘q (mavjud: ${dbState.admin_reserve_tokens} tok). Zaxirani 500,000 ga tiklang.`,
        status: 400 as const,
      };
    }

    dbState.admin_reserve_tokens -= tokens;
    target.active_tokens += tokens;

    const entry = appendLedger(target, {
      type: 'ADMIN_GRANT',
      delta_active: tokens,
      delta_withdrawable: 0,
      delta_vault: 0,
      audit_log: `Admin zaxirasidan ID ${target.public_id} ga +${tokens} tok o‘tkazildi${note ? ` · ${note}` : ''}`,
    });
    persistDb(dbState);
    return {
      user: toPublicUser(target),
      entry,
      transferred_tokens: tokens,
      admin_reserve_tokens: dbState.admin_reserve_tokens,
    };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

// Admin: Restore admin reserve balance back to 500,000 tokens
app.post('/api/admin/reserve/refill', requireAdmin, async (_req, res) => {
  const result = await withDbLock(() => {
    dbState.admin_reserve_tokens = 500000;
    persistDb(dbState);
    return { admin_reserve_tokens: dbState.admin_reserve_tokens };
  });
  res.json(result);
});

// Admin: update real merchant payment settings
app.post('/api/admin/payment-settings', requireAdmin, async (req, res) => {
  const receiver_name = String(req.body?.receiver_name ?? '').trim().slice(0, 80);
  const card_number = String(req.body?.card_number ?? '').trim().slice(0, 40);
  const click_url = sanitizeHttpsUrl(String(req.body?.click_url ?? ''));
  const payme_url = sanitizeHttpsUrl(String(req.body?.payme_url ?? ''));
  const support_contact = String(req.body?.support_contact ?? '').trim().slice(0, 80);

  await withDbLock(() => {
    dbState.payment_settings = {
      receiver_name: receiver_name || 'AeroX Platformasi',
      card_number,
      click_url,
      payme_url,
      support_contact,
    };
    persistDb(dbState);
  });

  res.json({ payment_settings: dbState.payment_settings });
});

// Admin: confirm real incoming payment order (credit active_tokens directly or emit voucher password)
app.post('/api/admin/payments/:id/confirm', requireAdmin, async (req, res) => {
  const pId = req.params.id;
  const note = String(req.body?.note ?? '').trim() || 'Haqiqiy to‘lov tasdiqlandi';
  const mode = req.body?.delivery_mode === 'VOUCHER' ? 'VOUCHER' : null;

  const result = await withDbLock(() => {
    const order = dbState.payment_orders.find((o) => o.id === pId);
    if (!order) return { error: 'Buyurtma topilmadi.', status: 404 as const };
    if (order.status !== 'PENDING') return { error: 'Buyurtma allaqachon ko‘rib chiqilgan.', status: 409 as const };
    const target = dbState.users.find((u) => u.id === order.user_id);
    if (!target) return { error: 'Foydalanuvchi topilmadi.', status: 404 as const };

    const finalMode = mode ?? order.delivery_mode;
    order.status = 'PAID';
    order.admin_note = note;
    order.decided_at = Date.now();

    let createdVoucher: CreatedVoucher | null = null;
    if (finalMode === 'VOUCHER') {
      let plainPass = generateVoucherPassword();
      let fp = hashToken(plainPass);
      while (dbState.token_vouchers.some((v) => v.code_fingerprint === fp)) {
        plainPass = generateVoucherPassword();
        fp = hashToken(plainPass);
      }
      dbState.voucher_seq += 1;
      const serial = `AX-${String(dbState.voucher_seq).padStart(4, '0')}`;
      const record: StoredVoucher = {
        id: `vch_${crypto.randomBytes(6).toString('hex')}`,
        serial,
        tokens: order.tokens,
        price_uzs: order.amount_uzs,
        status: 'ACTIVE',
        created_by: 'admin',
        created_at: Date.now(),
        redeemed_by: null,
        redeemed_by_name: null,
        redeemed_at: null,
        code_fingerprint: fp,
        password_hash: hashPassword(plainPass),
        password_enc: encryptAdminSecret(plainPass),
      };
      dbState.token_vouchers.push(record);
      order.issued_voucher_serial = serial;
      createdVoucher = { ...toPublicVoucher(record), password: plainPass };

      appendLedger(target, {
        type: 'ADMIN_GRANT',
        delta_active: 0,
        delta_withdrawable: 0,
        delta_vault: 0,
        audit_log: `To‘lov tasdiqlandi (${order.order_no}, ${order.amount_uzs.toLocaleString('uz-UZ')} UZS) -> vaucher ${serial}`,
      });
    } else {
      target.active_tokens += order.tokens;
      target.total_purchased_tokens += order.tokens;
      appendLedger(target, {
        type: 'TOKEN_PURCHASE',
        delta_active: order.tokens,
        delta_withdrawable: 0,
        delta_vault: 0,
        audit_log: `Haqiqiy to‘lov tasdiqlandi (${order.order_no}, ${order.method}): +${order.tokens} tok (${order.amount_uzs.toLocaleString('uz-UZ')} UZS)`,
      });
    }

    persistDb(dbState);
    return { order, user: toPublicUser(target), created_voucher: createdVoucher };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post('/api/admin/payments/:id/reject', requireAdmin, async (req, res) => {
  const pId = req.params.id;
  const note = String(req.body?.note ?? '').trim() || 'To‘lov tushmadi / tasdiqlanmadi';
  const result = await withDbLock(() => {
    const order = dbState.payment_orders.find((o) => o.id === pId);
    if (!order) return { error: 'Buyurtma topilmadi.', status: 404 as const };
    if (order.status !== 'PENDING') return { error: 'Buyurtma allaqachon ko‘rib chiqilgan.', status: 409 as const };
    order.status = 'REJECTED';
    order.admin_note = note;
    order.decided_at = Date.now();
    persistDb(dbState);
    return { order };
  });
  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

// Admin: Dynamic AI Module Management (add/edit/toggle/delete built-in Gemini or external URL AI)
app.post('/api/admin/modules', requireAdmin, async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const category = String(req.body?.category ?? '').trim() || 'Maxsus';
  const cost = Number(req.body?.cost);
  const shortDesc = String(req.body?.shortDesc ?? '').trim();
  const placeholder = String(req.body?.placeholder ?? '').trim() || 'Savol yoki vazifangizni yozing...';
  const examplePrompt = String(req.body?.examplePrompt ?? '').trim() || 'Salom, menga yordam ber.';
  const rawAccessPassword = String(req.body?.access_password ?? '').trim();
  const mode: AiModuleMode = req.body?.mode === 'EXTERNAL_LINK' ? 'EXTERNAL_LINK' : 'BUILTIN_GEMINI';
  const rawExternalUrl = String(req.body?.external_url ?? '').trim();
  const external_url = mode === 'EXTERNAL_LINK' ? sanitizeHttpsUrl(rawExternalUrl) : '';
  const system_instruction = String(req.body?.system_instruction ?? '').trim();
  const rawThinking = String(req.body?.thinkingLevel ?? 'medium');
  const thinkingLevel: 'low' | 'medium' | 'high' =
    rawThinking === 'low' || rawThinking === 'high' ? rawThinking : 'medium';

  if (name.length < 2 || name.length > 60) {
    res.status(400).json({ error: 'AI modul nomi 2 dan 60 belgigacha bo‘lishi kerak.' });
    return;
  }
  if (!Number.isInteger(cost) || cost < 1 || cost > 50000) {
    res.status(400).json({ error: 'Narx 1 dan 50,000 tokengacha butun son bo‘lishi kerak.' });
    return;
  }
  if (shortDesc.length < 5 || shortDesc.length > 260) {
    res.status(400).json({ error: 'Qisqa tavsif 5 dan 260 belgigacha bo‘lishi kerak.' });
    return;
  }
  if (rawAccessPassword && (rawAccessPassword.length < 4 || rawAccessPassword.length > 64)) {
    res.status(400).json({ error: 'AI modul paroli 4 dan 64 belgigacha bo‘lishi kerak.' });
    return;
  }
  if (mode === 'EXTERNAL_LINK' && !external_url) {
    res.status(400).json({ error: 'Tashqi AI uchun to‘g‘ri manzil (https://...) kiriting.' });
    return;
  }
  if (mode === 'BUILTIN_GEMINI' && (system_instruction.length < 10 || system_instruction.length > 4000)) {
    res.status(400).json({ error: 'System Instruction kamida 10 ta belgidan iborat bo‘lishi kerak.' });
    return;
  }

  const created = await withDbLock(() => {
    const maxOrder = dbState.ai_modules.reduce((m, item) => Math.max(m, item.order), 0);
    const modPassword = rawAccessPassword || generateModulePassword();
    const mod: InternalAiModule = {
      id: slugifyModuleId(name),
      order: maxOrder + 1,
      name,
      category: category.slice(0, 24),
      cost,
      shortDesc,
      placeholder: placeholder.slice(0, 200),
      examplePrompt: examplePrompt.slice(0, 400),
      thinkingLevel,
      mode,
      external_url,
      system_instruction: system_instruction || '',
      access_password_enc: encryptAdminSecret(modPassword),
      enabled: true,
      created_at: Date.now(),
    };
    dbState.ai_modules.push(mod);
    persistDb(dbState);
    return toAdminAiModule(mod);
  });

  res.status(201).json({ module: created });
});

app.patch('/api/admin/modules/:id', requireAdmin, async (req, res) => {
  const mId = req.params.id;
  const result = await withDbLock(() => {
    const mod = dbState.ai_modules.find((m) => m.id === mId);
    if (!mod) return { error: 'AI modul topilmadi.', status: 404 as const };

    if (typeof req.body?.enabled === 'boolean') mod.enabled = req.body.enabled;
    if (req.body?.cost !== undefined) {
      const c = Number(req.body.cost);
      if (!Number.isInteger(c) || c < 1 || c > 50000) {
        return { error: 'Narx 1 dan 50,000 tokengacha bo‘lishi kerak.', status: 400 as const };
      }
      mod.cost = c;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) {
      mod.name = req.body.name.trim().slice(0, 60);
    }
    if (typeof req.body?.category === 'string' && req.body.category.trim().length >= 2) {
      mod.category = req.body.category.trim().slice(0, 24);
    }
    if (typeof req.body?.shortDesc === 'string' && req.body.shortDesc.trim().length >= 5) {
      mod.shortDesc = req.body.shortDesc.trim().slice(0, 260);
    }
    if (typeof req.body?.external_url === 'string') {
      mod.external_url = sanitizeHttpsUrl(req.body.external_url);
    }
    if (typeof req.body?.system_instruction === 'string' && req.body.system_instruction.trim().length >= 10) {
      mod.system_instruction = req.body.system_instruction.trim().slice(0, 4000);
    }
    if (typeof req.body?.access_password === 'string') {
      const nextPass = req.body.access_password.trim();
      if (nextPass.length < 4 || nextPass.length > 64) {
        return { error: 'AI modul paroli 4 dan 64 belgigacha bo‘lishi kerak.', status: 400 as const };
      }
      mod.access_password_enc = encryptAdminSecret(nextPass);
    }
    if (req.body?.thinkingLevel === 'low' || req.body?.thinkingLevel === 'medium' || req.body?.thinkingLevel === 'high') {
      mod.thinkingLevel = req.body.thinkingLevel;
    }

    persistDb(dbState);
    return { module: toAdminAiModule(mod) };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post('/api/admin/modules/:id/regenerate-password', requireAdmin, async (req, res) => {
  const mId = req.params.id;
  const result = await withDbLock(() => {
    const mod = dbState.ai_modules.find((m) => m.id === mId);
    if (!mod) return { error: 'AI modul topilmadi.', status: 404 as const };
    const nextPass = generateModulePassword();
    mod.access_password_enc = encryptAdminSecret(nextPass);
    persistDb(dbState);
    return { module: toAdminAiModule(mod) };
  });
  if ('error' in result) {
    res.status(result.status ?? 404).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.delete('/api/admin/modules/:id', requireAdmin, async (req, res) => {
  const mId = req.params.id;
  const result = await withDbLock(() => {
    const idx = dbState.ai_modules.findIndex((m) => m.id === mId);
    if (idx === -1) return { error: 'AI modul topilmadi.', status: 404 as const };
    dbState.ai_modules.splice(idx, 1);
    persistDb(dbState);
    return { ok: true };
  });
  if ('error' in result) {
    res.status(result.status ?? 404).json({ error: result.error });
    return;
  }
  res.json(result);
});

// Admin: Manual Token Packages CRUD (publish your own tokens, names, prices, and buy URLs)
app.post('/api/admin/token-packages', requireAdmin, async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const tokens = Number(req.body?.tokens);
  const price_uzs = Number(req.body?.price_uzs);
  const description = String(req.body?.description ?? '').trim();
  const buy_url = sanitizeHttpsUrl(String(req.body?.buy_url ?? ''));

  if (name.length < 2 || name.length > 60) {
    res.status(400).json({ error: 'Token paket nomi 2 dan 60 belgigacha bo‘lishi kerak.' });
    return;
  }
  if (!Number.isInteger(tokens) || tokens < 1 || tokens > 100000) {
    res.status(400).json({ error: 'Token soni 1 dan 100,000 gacha butun son bo‘lishi kerak.' });
    return;
  }
  if (!Number.isInteger(price_uzs) || price_uzs < 0 || price_uzs > 1000000000) {
    res.status(400).json({ error: 'Narxni (UZS) to‘g‘ri butun son qilib kiriting.' });
    return;
  }

  const pkg = await withDbLock(() => {
    const created: TokenPackage = {
      id: `pkg_${crypto.randomBytes(5).toString('hex')}`,
      name,
      tokens,
      price_uzs,
      description: description.slice(0, 160),
      buy_url,
      enabled: true,
      created_at: Date.now(),
    };
    dbState.token_packages.push(created);
    persistDb(dbState);
    return created;
  });

  res.status(201).json({ package: pkg });
});

app.patch('/api/admin/token-packages/:id', requireAdmin, async (req, res) => {
  const id = req.params.id;
  const result = await withDbLock(() => {
    const pkg = dbState.token_packages.find((p) => p.id === id);
    if (!pkg) return { error: 'Paket topilmadi.', status: 404 as const };
    if (typeof req.body?.enabled === 'boolean') pkg.enabled = req.body.enabled;
    if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) pkg.name = req.body.name.trim().slice(0, 60);
    if (req.body?.tokens !== undefined) {
      const t = Number(req.body.tokens);
      if (Number.isInteger(t) && t >= 1 && t <= 100000) pkg.tokens = t;
    }
    if (req.body?.price_uzs !== undefined) {
      const p = Number(req.body.price_uzs);
      if (Number.isInteger(p) && p >= 0 && p <= 1000000000) pkg.price_uzs = p;
    }
    if (typeof req.body?.description === 'string') pkg.description = req.body.description.trim().slice(0, 160);
    if (typeof req.body?.buy_url === 'string') pkg.buy_url = sanitizeHttpsUrl(req.body.buy_url);
    persistDb(dbState);
    return { package: pkg };
  });
  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.delete('/api/admin/token-packages/:id', requireAdmin, async (req, res) => {
  const id = req.params.id;
  const result = await withDbLock(() => {
    const idx = dbState.token_packages.findIndex((p) => p.id === id);
    if (idx === -1) return { error: 'Paket topilmadi.', status: 404 as const };
    dbState.token_packages.splice(idx, 1);
    persistDb(dbState);
    return { ok: true };
  });
  if ('error' in result) {
    res.status(result.status ?? 404).json({ error: result.error });
    return;
  }
  res.json(result);
});

// Admin: Bulk import your own manually prepared tokens & passwords (lines: "tokens | price_uzs | password")
app.post('/api/admin/vouchers/bulk', requireAdmin, async (req: AuthedRequest, res) => {
  const rawLines = String(req.body?.lines ?? '');
  const lines = rawLines
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0 || lines.length > 200) {
    res.status(400).json({ error: '1 dan 200 qatorgacha token kiriting.' });
    return;
  }

  const parsed: Array<{ tokens: number; price_uzs: number; password: string }> = [];
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split('|').map((s) => s.trim());
    if (parts.length < 2) {
      res.status(400).json({
        error: `${i + 1}-qator noto‘g‘ri. Format: token | narx_uzs | parol (yoki token | parol)`,
      });
      return;
    }
    const tokens = Number(parts[0]);
    const price_uzs = parts.length >= 3 ? Number(parts[1]) : tokens * TOKEN_PRICE_UZS;
    const password = parts.length >= 3 ? parts[2] : parts[1];
    if (!Number.isInteger(tokens) || tokens < 1 || tokens > 100000) {
      res.status(400).json({ error: `${i + 1}-qatorda token soni noto‘g‘ri.` });
      return;
    }
    if (!Number.isInteger(price_uzs) || price_uzs < 0) {
      res.status(400).json({ error: `${i + 1}-qatorda UZS narx noto‘g‘ri.` });
      return;
    }
    if (password.length < 6 || password.length > 64) {
      res.status(400).json({ error: `${i + 1}-qatorda parol 6–64 belgi bo‘lishi kerak.` });
      return;
    }
    parsed.push({ tokens, price_uzs, password });
  }

  const result = await withDbLock(() => {
    const created: CreatedVoucher[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      const fp = hashToken(item.password);
      if (seen.has(fp) || dbState.token_vouchers.some((v) => v.code_fingerprint === fp)) {
        return { error: `Takrorlangan parol aniqlandi (${item.tokens} tok). Har bir parol noyob bo‘lishi shart.`, status: 409 as const };
      }
      seen.add(fp);
    }

    for (const item of parsed) {
      dbState.voucher_seq += 1;
      const serial = `AX-${String(dbState.voucher_seq).padStart(4, '0')}`;
      const record: StoredVoucher = {
        id: `vch_${crypto.randomBytes(6).toString('hex')}`,
        serial,
        tokens: item.tokens,
        price_uzs: item.price_uzs,
        status: 'ACTIVE',
        created_by: 'admin',
        created_at: Date.now(),
        redeemed_by: null,
        redeemed_by_name: null,
        redeemed_at: null,
        code_fingerprint: hashToken(item.password),
        password_hash: hashPassword(item.password),
        password_enc: encryptAdminSecret(item.password),
      };
      dbState.token_vouchers.push(record);
      created.push({ ...toPublicVoucher(record), password: item.password });
    }
    persistDb(dbState);
    return { created };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

// Mint paid token vouchers — each token pack/unit gets its own unique scrypt-hashed password
app.post('/api/admin/vouchers', requireAdmin, async (req: AuthedRequest, res) => {
  const tokens = Number(req.body?.tokens);
  const count = Number(req.body?.count ?? 1);
  const customPassword = String(req.body?.custom_password ?? '').trim();

  if (!Number.isInteger(tokens) || tokens < 1 || tokens > 10000) {
    res.status(400).json({ error: 'Token miqdori 1 dan 10,000 gacha butun son bo‘lishi kerak.' });
    return;
  }
  if (!Number.isInteger(count) || count < 1 || count > 50) {
    res.status(400).json({ error: 'Bir martada 1 dan 50 tagacha parolli token yaratish mumkin.' });
    return;
  }
  if (customPassword && count > 1) {
    res.status(400).json({ error: 'Maxsus parol faqat 1 ta token yaratishda ishlatiladi.' });
    return;
  }
  if (customPassword && (customPassword.length < 8 || customPassword.length > 64)) {
    res.status(400).json({ error: 'Maxsus parol 8 dan 64 belgigacha bo‘lishi kerak.' });
    return;
  }

  const result = await withDbLock(() => {
    const created: CreatedVoucher[] = [];
    const actor = dbState.users.find((u) => u.role === 'ADMIN') ?? dbState.users[0] ?? null;

    for (let i = 0; i < count; i++) {
      let plainPass = customPassword || generateVoucherPassword();
      let fp = hashToken(plainPass);
      if (customPassword && dbState.token_vouchers.some((v) => v.code_fingerprint === fp)) {
        return { error: 'Bu parol allaqachon ishlatilgan. Boshqa parol tanlang.', status: 409 as const };
      }
      while (dbState.token_vouchers.some((v) => v.code_fingerprint === fp)) {
        plainPass = generateVoucherPassword();
        fp = hashToken(plainPass);
      }

      dbState.voucher_seq += 1;
      const serial = `AX-${String(dbState.voucher_seq).padStart(4, '0')}`;
      const record: StoredVoucher = {
        id: `vch_${crypto.randomBytes(6).toString('hex')}`,
        serial,
        tokens,
        price_uzs: tokens * TOKEN_PRICE_UZS,
        status: 'ACTIVE',
        created_by: actor?.id ?? 'admin',
        created_at: Date.now(),
        redeemed_by: null,
        redeemed_by_name: null,
        redeemed_at: null,
        code_fingerprint: fp,
        password_hash: hashPassword(plainPass),
        password_enc: encryptAdminSecret(plainPass),
      };
      dbState.token_vouchers.push(record);
      created.push({
        ...toPublicVoucher(record),
        password: plainPass,
      });
    }

    if (actor) {
      appendLedger(actor, {
        type: 'ADMIN_GRANT',
        delta_active: 0,
        delta_withdrawable: 0,
        delta_vault: 0,
        audit_log: `${count} ta pullik parolli token yaratildi (${tokens} tok × ${count} = ${tokens * count} tok · ${(tokens * count * TOKEN_PRICE_UZS).toLocaleString('uz-UZ')} UZS)`,
      });
    }

    persistDb(dbState);
    return { created };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

app.post('/api/admin/vouchers/:id/revoke', requireAdmin, async (req: AuthedRequest, res) => {
  const vId = req.params.id;
  const result = await withDbLock(() => {
    const voucher = dbState.token_vouchers.find((v) => v.id === vId);
    if (!voucher) {
      return { error: 'Token vaucheri topilmadi.', status: 404 as const };
    }
    if (voucher.status !== 'ACTIVE') {
      return { error: 'Faqat ishlatilmagan (ACTIVE) token parolini bekor qilish mumkin.', status: 409 as const };
    }
    voucher.status = 'REVOKED';
    const actor = dbState.users.find((u) => u.role === 'ADMIN') ?? dbState.users[0] ?? null;
    if (actor) {
      appendLedger(actor, {
        type: 'ADMIN_GRANT',
        delta_active: 0,
        delta_withdrawable: 0,
        delta_vault: 0,
        audit_log: `Token paroli bekor qilindi (${voucher.serial}, ${voucher.tokens} tok)`,
      });
    }
    persistDb(dbState);
    return { voucher: toAdminVoucher(voucher) };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post('/api/admin/quarantine', requireAdmin, async (req: AuthedRequest, res) => {
  const targetUserId = String(req.body?.user_id ?? '');
  const reason = String(req.body?.reason ?? '').trim() || 'Soxta referal / shubhali faollik aniqlandi';
  const status: FraudStatus =
    req.body?.fraud_status === 'CONFIRMED_FRAUD' ? 'CONFIRMED_FRAUD' : 'UNDER_REVIEW';

  const result = await withDbLock(() => {
    const target = dbState.users.find((u) => u.id === targetUserId);
    if (!target) {
      return { error: 'Foydalanuvchi topilmadi.', status: 404 as const };
    }
    const moveActive = target.active_tokens;
    const moveWithdrawable = target.withdrawable_tokens;
    const totalMoved = moveActive + moveWithdrawable;

    target.active_tokens = 0;
    target.withdrawable_tokens = 0;
    target.vault_locked_tokens += totalMoved;
    target.vault_owner_id = target.id;
    target.fraud_status = status;
    target.banned_until = Date.now() + QUARANTINE_MS;

    appendLedger(target, {
      type: 'VAULT_LOCK',
      delta_active: -moveActive,
      delta_withdrawable: -moveWithdrawable,
      delta_vault: totalMoved,
      audit_log: `Karantin (+30 kun, ${status}): ${totalMoved} tok g‘aznaga qulflandi. Sabab: ${reason}`,
    });

    persistDb(dbState);
    return { user: toPublicUser(target), locked_tokens: totalMoved };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post('/api/admin/set-status', requireAdmin, async (req: AuthedRequest, res) => {
  const targetUserId = String(req.body?.user_id ?? '');
  const newStatus = String(req.body?.fraud_status ?? '') as FraudStatus;
  const note = String(req.body?.note ?? '').trim() || 'Admin holatni yangiladi';
  const validStatuses: FraudStatus[] = ['NORMAL', 'UNDER_REVIEW', 'CLEARED', 'CONFIRMED_FRAUD'];

  if (!validStatuses.includes(newStatus)) {
    res.status(400).json({ error: 'Noto‘g‘ri fraud_status.' });
    return;
  }

  const result = await withDbLock(() => {
    const target = dbState.users.find((u) => u.id === targetUserId);
    if (!target) {
      return { error: 'Foydalanuvchi topilmadi.', status: 404 as const };
    }
    const oldStatus = target.fraud_status;
    target.fraud_status = newStatus;
    appendLedger(target, {
      type: 'FRAUD_STATUS_CHANGE',
      delta_active: 0,
      delta_withdrawable: 0,
      delta_vault: 0,
      audit_log: `Holat o‘zgardi: ${oldStatus} -> ${newStatus}. Izoh: ${note}`,
    });
    persistDb(dbState);
    return { user: toPublicUser(target) };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post('/api/admin/refund', requireAdmin, async (req: AuthedRequest, res) => {
  const targetUserId = String(req.body?.user_id ?? '');
  const result = await withDbLock(() => {
    const target = dbState.users.find((u) => u.id === targetUserId);
    if (!target) {
      return { error: 'Foydalanuvchi topilmadi.', status: 404 as const };
    }
    const now = Date.now();
    if (target.vault_locked_tokens <= 0) {
      return { error: 'G‘aznada qulflangan tokenlar yo‘q.', status: 400 as const };
    }
    if (target.vault_owner_id !== target.id) {
      return { error: 'Qaytarish rad etildi: vault_owner_id mos emas.', status: 403 as const };
    }
    if (target.fraud_status !== 'CLEARED') {
      return {
        error: `Qaytarish rad etildi: fraud_status CLEARED bo‘lishi kerak (hozir: ${target.fraud_status}).`,
        status: 403 as const,
      };
    }
    if (!target.banned_until || now < target.banned_until) {
      const remainingDays = target.banned_until
        ? Math.ceil((target.banned_until - now) / (24 * 60 * 60 * 1000))
        : 30;
      return {
        error: `Qaytarish rad etildi: 30 kunlik karantin tugamagan (${remainingDays} kun qoldi).`,
        status: 403 as const,
      };
    }

    const amount = target.vault_locked_tokens;
    target.vault_locked_tokens = 0;
    target.active_tokens += amount;
    target.banned_until = null;
    target.vault_owner_id = null;

    appendLedger(target, {
      type: 'VAULT_REFUND',
      delta_active: amount,
      delta_withdrawable: 0,
      delta_vault: -amount,
      audit_log: `Admin g‘azna qaytarishni tasdiqladi: +${amount} tok active_tokens ga`,
    });

    persistDb(dbState);
    return { user: toPublicUser(target), refunded_tokens: amount };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post('/api/admin/withdrawals/:id/decide', requireAdmin, async (req: AuthedRequest, res) => {
  const wId = req.params.id;
  const decision = req.body?.decision === 'APPROVED' ? 'APPROVED' : req.body?.decision === 'REJECTED' ? 'REJECTED' : null;
  const note = String(req.body?.note ?? '').trim() || null;
  if (!decision) {
    res.status(400).json({ error: 'Qaror APPROVED yoki REJECTED bo‘lishi kerak.' });
    return;
  }

  const result = await withDbLock(() => {
    const withdrawal = dbState.withdrawals.find((w) => w.id === wId);
    if (!withdrawal) {
      return { error: 'So‘rov topilmadi.', status: 404 as const };
    }
    if (withdrawal.status !== 'PENDING') {
      return { error: 'Ushbu so‘rov bo‘yicha qaror allaqachon qabul qilingan.', status: 409 as const };
    }
    const target = dbState.users.find((u) => u.id === withdrawal.user_id);
    if (!target) {
      return { error: 'Foydalanuvchi topilmadi.', status: 404 as const };
    }

    withdrawal.status = decision;
    withdrawal.admin_note = note;
    withdrawal.decided_at = Date.now();

    if (decision === 'APPROVED') {
      appendLedger(target, {
        type: 'WITHDRAW_APPROVE',
        delta_active: 0,
        delta_withdrawable: 0,
        delta_vault: 0,
        audit_log: `Pul yechish tasdiqlandi: ${withdrawal.amount_tokens} tok (${withdrawal.id})`,
      });
    } else {
      target.withdrawable_tokens += withdrawal.amount_tokens;
      appendLedger(target, {
        type: 'WITHDRAW_REJECT_REFUND',
        delta_active: 0,
        delta_withdrawable: withdrawal.amount_tokens,
        delta_vault: 0,
        audit_log: `Pul yechish rad etildi va qaytarildi: +${withdrawal.amount_tokens} tok (${note ?? 'sababsiz'})`,
      });
    }

    persistDb(dbState);
    return { withdrawal, user: toPublicUser(target) };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post('/api/admin/distribute-prizes', requireAdmin, async (req: AuthedRequest, res) => {
  const result = await withDbLock(() => {
    const leaderboard = computeLeaderboard();
    if (leaderboard.length === 0) {
      return {
        error: 'Hozircha musobaqa shartiga (250+ token, normal holat) mos foydalanuvchi yo‘q.',
        status: 400 as const,
      };
    }

    const winners: Array<{ rank: number; user_id: string; name: string; tokens: number }> = [];
    let totalDistributed = 0;

    for (const row of leaderboard) {
      const target = dbState.users.find((u) => u.id === row.user_id);
      if (!target || isUserBannedOrFlagged(target)) continue;
      target.withdrawable_tokens += row.prize_tokens;
      totalDistributed += row.prize_tokens;
      winners.push({
        rank: row.rank,
        user_id: target.id,
        name: target.name,
        tokens: row.prize_tokens,
      });
      appendLedger(target, {
        type: 'COMPETITION_PRIZE',
        delta_active: 0,
        delta_withdrawable: row.prize_tokens,
        delta_vault: 0,
        audit_log: `Haftalik Referal TOP-5 mukofoti (#${row.rank}, ${row.prize_percent}%): +${row.prize_tokens} tok`,
      });
    }

    dbState.competition_payouts.push({
      id: `prz_${crypto.randomBytes(5).toString('hex')}`,
      timestamp: Date.now(),
      admin_id: req.currentUser?.id ?? 'admin',
      total_distributed: totalDistributed,
      winners,
    });

    persistDb(dbState);
    return { total_distributed: totalDistributed, winners };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

// ─── AeroX 2.0: Studio Model Router, Economics & Fail-Closed Webhooks ───
const studioIdempotencyCache = new Map<
  string,
  {
    output: string;
    hasHtmlPreview: boolean;
    tier: ModelTier;
    economics: {
      costTokens: number;
      revenueUzs: number;
      estCostUsd: number;
      estCostUzs: number;
      marginUzs: number;
      promptChars: number;
      outputChars: number;
      usdToUzs: number;
    };
    createdAt: number;
  }
>();

const studioRateBuckets = new Map<string, number[]>();

function timingSafeStrEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

app.get('/api/webhooks/status', (_req, res) => {
  res.json({
    gemini: Boolean(process.env.GEMINI_API_KEY),
    payme: Boolean(process.env.PAYME_KEY),
    click: Boolean(process.env.CLICK_SECRET_KEY),
    stripe: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
    usd_to_uzs: Number(process.env.USD_TO_UZS || USD_TO_UZS_DEFAULT),
  });
});

app.post('/api/studio/run', async (req: Request, res: Response) => {
  const rawTier = String(req.body?.tier ?? 'MEDIUM').toUpperCase() as ModelTier;
  const tier: ModelTier = rawTier in MODEL_TIERS ? rawTier : 'MEDIUM';
  const spec = MODEL_TIERS[tier];

  const prompt = String(req.body?.prompt ?? '').trim();
  const systemInstruction = String(req.body?.system_instruction ?? '').trim().slice(0, 4000);
  const temperature = Math.max(0, Math.min(1.5, Number(req.body?.temperature ?? 0.5)));
  const maxTokens = Math.max(128, Math.min(spec.maxOutputTokens, Number(req.body?.max_tokens ?? spec.maxOutputTokens)));
  const idempotencyKey = String(req.body?.idempotency_key ?? '').trim().slice(0, 128);
  const clientKey = String(req.body?.client_uid ?? req.ip ?? 'anon').slice(0, 128);

  if (!prompt || prompt.length > 12000) {
    res.status(400).json({ error: 'Prompt 1 dan 12,000 belgigacha bo‘lishi kerak.' });
    return;
  }

  // Idempotency check
  if (idempotencyKey && studioIdempotencyCache.has(idempotencyKey)) {
    const cached = studioIdempotencyCache.get(idempotencyKey)!;
    res.json({ ...cached, idempotent_replay: true });
    return;
  }

  // Rate limit check (per-minute & daily window)
  const now = Date.now();
  const bucketKey = `${clientKey}:${tier}`;
  const existingHits = (studioRateBuckets.get(bucketKey) ?? []).filter((t) => now - t < 86400000);
  const lastMinuteHits = existingHits.filter((t) => now - t < 60000).length;
  if (lastMinuteHits >= spec.perMinLimit) {
    res.status(429).json({
      error: `${spec.label} modeli uchun daqiqalik kvota (${spec.perMinLimit}/daq) to‘ldi. Biroz kuting.`,
    });
    return;
  }
  if (existingHits.length >= spec.dailyLimit) {
    res.status(429).json({
      error: `${spec.label} modeli uchun kunlik kvota (${spec.dailyLimit}/kun) to‘ldi.`,
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Serverda GEMINI_API_KEY sozlanmagan. Tokenlaringiz yechilmadi.',
    });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        systemInstruction ||
        'Siz AeroX Studio AI muhandisisiz. Aniq, foydali va tuzilgan javob bering. Agar UI yoki interaktiv HTML demo so‘ralsa, to‘liq yakka HTML sahifani ```html ... ``` bloki ichida qaytaring.',
      generation_config: {
        thinking_level: spec.thinkingLevel,
        temperature,
        max_output_tokens: maxTokens,
      },
      store: false,
    });

    const outputText = (interaction.output_text ?? '').trim();
    if (!outputText) {
      res.status(502).json({ error: 'AI bo‘sh javob qaytardi. Tokenlaringiz yechilmadi.' });
      return;
    }

    existingHits.push(now);
    studioRateBuckets.set(bucketKey, existingHits);

    const usdToUzs = Number(process.env.USD_TO_UZS || USD_TO_UZS_DEFAULT);
    const estCostUsd = Number(
      (
        (prompt.length / 1000) * spec.inputCostUsdPer1KChars +
        (outputText.length / 1000) * spec.outputCostUsdPer1KChars
      ).toFixed(6)
    );
    const estCostUzs = Number((estCostUsd * usdToUzs).toFixed(2));
    const revenueUzs = spec.costTokens * TOKEN_PRICE_UZS;
    const marginUzs = Number((revenueUzs - estCostUzs).toFixed(2));
    const hasHtmlPreview = Boolean(extractHtmlBlock(outputText));

    const payload = {
      output: outputText,
      hasHtmlPreview,
      tier,
      economics: {
        costTokens: spec.costTokens,
        revenueUzs,
        estCostUsd,
        estCostUzs,
        marginUzs,
        promptChars: prompt.length,
        outputChars: outputText.length,
        usdToUzs,
      },
    };

    if (idempotencyKey) {
      studioIdempotencyCache.set(idempotencyKey, { ...payload, createdAt: now });
      if (studioIdempotencyCache.size > 500) {
        const firstKey = studioIdempotencyCache.keys().next().value;
        if (firstKey) studioIdempotencyCache.delete(firstKey);
      }
    }

    res.json(payload);
  } catch (err) {
    const parsed = parseApiError(err);
    res.status(parsed.status).json({ error: parsed.message });
  }
});

// Strict server-side card check (Luhn + BIN network + dummy block + active expiry).
// Never logs or returns full 16-digit PANs or CVVs.
app.post('/api/payments/verify-card', (req: Request, res: Response) => {
  const rawNumber = String(req.body?.card_number ?? '');
  const expiry = String(req.body?.expiry ?? '');
  const result = validateRealCard(rawNumber, expiry);

  if (!result.valid) {
    res.status(400).json({
      ...result,
      error: result.error || 'Bunday karta topilmadi!',
    });
    return;
  }

  res.json({
    ...result,
    gateways: {
      payme: Boolean(process.env.PAYME_MERCHANT_ID && process.env.PAYME_KEY),
      click: Boolean(
        process.env.CLICK_MERCHANT_ID &&
          process.env.CLICK_SERVICE_ID &&
          process.env.CLICK_SECRET_KEY
      ),
      stripe: Boolean(process.env.STRIPE_SECRET_KEY),
    },
  });
});

// Real payment gateway initiation bridge (fail-closed when merchant keys are absent).
app.post('/api/payments/charge', async (req: Request, res: Response) => {
  const rawNumber = String(req.body?.card_number ?? '');
  const expiry = String(req.body?.expiry ?? '');
  const method = String(req.body?.method ?? 'UZCARD_HUMO').toUpperCase();
  const amountUzs = Math.round(Number(req.body?.amount_uzs ?? 0));
  const orderRef = String(req.body?.order_ref ?? `AX-${Date.now()}`).slice(0, 64);

  const card = validateRealCard(rawNumber, expiry);
  if (!card.valid) {
    res.status(400).json({
      ok: false,
      code: 'CARD_NOT_FOUND',
      error: card.error || 'Bunday karta topilmadi!',
    });
    return;
  }

  if (!Number.isFinite(amountUzs) || amountUzs < 1000 || amountUzs > 1_000_000_000) {
    res.status(400).json({ ok: false, error: 'Noto‘g‘ri to‘lov summasi.' });
    return;
  }

  const paymeReady = Boolean(process.env.PAYME_MERCHANT_ID && process.env.PAYME_KEY);
  const clickReady = Boolean(
    process.env.CLICK_MERCHANT_ID &&
      process.env.CLICK_SERVICE_ID &&
      process.env.CLICK_SECRET_KEY
  );
  const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();
  const stripeReady = Boolean(stripeKey && stripeKey.startsWith('sk_'));

  // Real Payme checkout URL if merchant credentials are configured
  if (method === 'PAYME' && paymeReady) {
    const merchantId = process.env.PAYME_MERCHANT_ID!;
    const amountTiyin = amountUzs * 100;
    const payload = Buffer.from(
      `m=${merchantId};ac.order_id=${orderRef};a=${amountTiyin}`
    ).toString('base64');
    res.json({
      ok: true,
      mode: 'LIVE_REDIRECT',
      gateway: 'PAYME',
      checkoutUrl: `https://checkout.paycom.uz/${payload}`,
      card,
    });
    return;
  }

  // Real Click checkout URL if merchant credentials are configured
  if (method === 'CLICK' && clickReady) {
    const url = new URL('https://my.click.uz/services/pay');
    url.searchParams.set('service_id', process.env.CLICK_SERVICE_ID!);
    url.searchParams.set('merchant_id', process.env.CLICK_MERCHANT_ID!);
    url.searchParams.set('amount', String(amountUzs));
    url.searchParams.set('transaction_param', orderRef);
    res.json({
      ok: true,
      mode: 'LIVE_REDIRECT',
      gateway: 'CLICK',
      checkoutUrl: url.toString(),
      card,
    });
    return;
  }

  // Real Stripe PaymentIntent creation if secret key is configured
  if (method === 'STRIPE' && stripeReady) {
    try {
      const usdToUzs = Number(process.env.USD_TO_UZS || USD_TO_UZS_DEFAULT);
      const amountUsdCents = Math.max(50, Math.round((amountUzs / usdToUzs) * 100));
      const body = new URLSearchParams({
        amount: String(amountUsdCents),
        currency: 'usd',
        'metadata[order_ref]': orderRef,
        'metadata[amount_uzs]': String(amountUzs),
      });
      const resp = await fetch('https://api.stripe.com/v1/payment_intents', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });
      const data = await resp.json();
      if (!resp.ok) {
        res.status(502).json({
          ok: false,
          error: data?.error?.message || 'Stripe to‘lov yaratishda xatolik yuz berdi.',
        });
        return;
      }
      res.json({
        ok: true,
        mode: 'LIVE_INTENT',
        gateway: 'STRIPE',
        paymentIntentId: String(data.id ?? ''),
        clientSecret: String(data.client_secret ?? ''),
        card,
      });
      return;
    } catch {
      res.status(502).json({ ok: false, error: 'Stripe serveriga ulanib bo‘lmadi.' });
      return;
    }
  }

  // Honest fail-closed response when live bank/merchant keys are not configured yet
  res.status(503).json({
    ok: false,
    code: 'MERCHANT_NOT_CONFIGURED',
    merchantConfigured: false,
    card,
    error:
      'Kartadan avtomatik real pul yechish uchun serverda litsenziyalangan Payme / Click / Stripe merchant kalitlari sozlanmagan. Karta formati tekshirildi — buyurtmangiz admin tasdig‘i orqali qabul qilinadi.',
  });
});

// Payme JSON-RPC webhook (Basic Auth timing-safe check, fail-closed)
app.post('/api/webhooks/payme', (req: Request, res: Response) => {
  const paymeKey = process.env.PAYME_KEY;
  if (!paymeKey) {
    res.status(503).json({
      error: { code: -32504, message: { uz: 'PAYME_KEY sozlanmagan', en: 'Payme secret not configured' } },
    });
    return;
  }
  const authHeader = String(req.headers.authorization ?? '');
  const expected = 'Basic ' + Buffer.from(`Paycom:${paymeKey}`).toString('base64');
  if (!authHeader || !timingSafeStrEqual(authHeader, expected)) {
    res.status(401).json({
      error: { code: -32504, message: { uz: 'Imzo noto‘g‘ri', en: 'Invalid Payme authorization' } },
    });
    return;
  }
  const method = String(req.body?.method ?? '');
  const id = req.body?.id ?? null;
  res.json({
    jsonrpc: '2.0',
    id,
    result: {
      accepted: true,
      method,
      note: 'Signature verified. Connect merchant settlement ledger to finalize paid_tokens credit.',
    },
  });
});

// Click Prepare/Complete webhook (MD5 sign_string timing-safe check, fail-closed)
app.post('/api/webhooks/click', (req: Request, res: Response) => {
  const clickSecret = process.env.CLICK_SECRET_KEY;
  if (!clickSecret) {
    res.status(503).json({ error: -9, error_note: 'CLICK_SECRET_KEY not configured' });
    return;
  }
  const {
    click_trans_id = '',
    service_id = '',
    merchant_trans_id = '',
    merchant_prepare_id = '',
    amount = '',
    action = '',
    sign_time = '',
    sign_string = '',
  } = req.body ?? {};
  const raw =
    String(action) === '1'
      ? `${click_trans_id}${service_id}${clickSecret}${merchant_trans_id}${merchant_prepare_id}${amount}${action}${sign_time}`
      : `${click_trans_id}${service_id}${clickSecret}${merchant_trans_id}${amount}${action}${sign_time}`;
  const expected = crypto.createHash('md5').update(raw).digest('hex');
  if (!sign_string || !timingSafeStrEqual(String(sign_string).toLowerCase(), expected.toLowerCase())) {
    res.status(401).json({ error: -1, error_note: 'SIGN CHECK FAILED!' });
    return;
  }
  res.json({
    click_trans_id,
    merchant_trans_id,
    merchant_prepare_id: merchant_prepare_id || Date.now(),
    error: 0,
    error_note: 'Success',
  });
});

// Stripe webhook (HMAC-SHA256 t=...,v1=... signature verification, fail-closed)
app.post('/api/webhooks/stripe', (req: Request, res: Response) => {
  const stripeSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripeSecret) {
    res.status(503).json({ error: 'STRIPE_WEBHOOK_SECRET not configured' });
    return;
  }
  const sigHeader = String(req.headers['stripe-signature'] ?? '');
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
  if (!sigHeader || !rawBody) {
    res.status(401).json({ error: 'Missing Stripe signature or raw body' });
    return;
  }
  const parts = Object.fromEntries(
    sigHeader.split(',').map((pair) => {
      const [k, v] = pair.split('=');
      return [k?.trim(), v?.trim()];
    })
  );
  const timestamp = parts.t;
  const v1 = parts.v1;
  if (!timestamp || !v1) {
    res.status(401).json({ error: 'Malformed stripe-signature header' });
    return;
  }
  const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
  const expected = crypto.createHmac('sha256', stripeSecret).update(signedPayload).digest('hex');
  if (!timingSafeStrEqual(v1, expected)) {
    res.status(401).json({ error: 'Invalid Stripe webhook signature' });
    return;
  }
  res.json({
    received: true,
    type: String(req.body?.type ?? 'unknown'),
    note: 'Signature verified cleanly.',
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AeroX server listening on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start AeroX server:', err);
    process.exit(1);
  });
}

export default app;
