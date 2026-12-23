import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  browserLocalPersistence,
  setPersistence,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  increment,
  onSnapshot,
  runTransaction,
  Timestamp,
  type DocumentData,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ADMIN_EMAIL_BOOTSTRAP,
  WELCOME_PROMO_TOKENS,
  TOKEN_PRICE_UZS,
  DEFAULT_STORE_PACKAGES,
  computeTierFromXp,
  type AdminAuditLog,
  type AdminCardVaultDoc,
  type AdminDbMasterLock,
  type AdminPayoutSettings,
  type AiMetricRecord,
  type CustomOrderRecord,
  type CustomOrderStatus,
  type DecryptedCardVaultPayload,
  type DualLedgerEntry,
  type DuelRecord,
  type FirestorePaymentOrder,
  type ModelTier,
  type OrderGatewayMethod,
  type PaymentReceiptRecord,
  type PayoutRequestRecord,
  type PrivateUserAccount,
  type ReceiptStatus,
  type ShowcaseItem,
  type SiteGateRecord,
  type SiteGateSectionId,
  type StudioRunRecord,
  type TokenCatalogPackage,
  type UserProfile,
  type VaultTransferRecord,
} from '../shared/catalog';
import {
  decryptJsonWithPassword,
  encryptJsonWithPassword,
  generateRandomSaltBase64,
  generateReceiptNumber,
  hashSecretPbkdf2,
  verifySecretPbkdf2,
} from './security';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore if browser restricts persistence
});
// CRITICAL: always pass explicit firestoreDatabaseId from firebase-applet-config.json
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((p) => ({
          providerId: p.providerId,
          displayName: p.displayName,
          email: p.email,
          photoUrl: p.photoURL,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, '_health', 'ping'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore connection offline — check Firebase configuration.');
      return false;
    }
    // Permission denied simply proves the server is reachable
    return true;
  }
}

export function isVerifiedAdminEmail(user: FirebaseUser | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL_BOOTSTRAP.toLowerCase()
  );
}

export async function signInWithGoogle(): Promise<PrivateUserAccount> {
  const cred = await signInWithPopup(auth, googleProvider);
  return ensureUserRecords(cred.user);
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string
): Promise<PrivateUserAccount> {
  const cleanName = name.trim().slice(0, 80);
  const cleanEmail = email.trim().toLowerCase();
  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
  }
  return ensureUserRecords(cred.user, cleanName);
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<PrivateUserAccount> {
  const cleanEmail = email.trim().toLowerCase();
  const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  return ensureUserRecords(cred.user);
}

export async function sendAdminEmailVerify(): Promise<void> {
  if (auth.currentUser) {
    await sendEmailVerification(auth.currentUser);
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged, type FirebaseUser };

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

function generatePublicId(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

function generateRefCode(uid: string): string {
  return 'AERO-' + uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

async function sha256Hex(payload: string): Promise<string> {
  const enc = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function mapUserDoc(uid: string, data: DocumentData): PrivateUserAccount {
  return {
    uid,
    email: String(data.email ?? ''),
    name: String(data.name ?? 'AeroX User'),
    publicId: String(data.publicId ?? '100000'),
    referralCode: String(data.referralCode ?? generateRefCode(uid)),
    role: data.role === 'ADMIN' ? 'ADMIN' : 'USER',
    promoTokens: Number(data.promoTokens ?? 0),
    paidTokens: Number(data.paidTokens ?? 0),
    vaultLockedTokens: Number(data.vaultLockedTokens ?? 0),
    fraudStatus: (data.fraudStatus ?? 'NORMAL') as PrivateUserAccount['fraudStatus'],
    bannedUntil: typeof data.bannedUntil === 'number' ? data.bannedUntil : null,
    xp: Number(data.xp ?? 0),
    streak: Number(data.streak ?? 1),
    duelWins: Number(data.duelWins ?? 0),
    badges: Array.isArray(data.badges) ? data.badges.map(String) : ['early_builder'],
    lastActiveDay: String(data.lastActiveDay ?? todayKey()),
    totalRuns: Number(data.totalRuns ?? 0),
    totalCostUsd: Number(data.totalCostUsd ?? 0),
    createdAtMs: toMs(data.createdAt),
    updatedAtMs: toMs(data.updatedAt),
  };
}

function mapProfileDoc(uid: string, data: DocumentData): UserProfile {
  return {
    uid,
    publicId: String(data.publicId ?? '100000'),
    name: String(data.name ?? 'AeroX User'),
    referralCode: String(data.referralCode ?? generateRefCode(uid)),
    xp: Number(data.xp ?? 0),
    streak: Number(data.streak ?? 1),
    duelWins: Number(data.duelWins ?? 0),
    badges: Array.isArray(data.badges) ? data.badges.map(String) : ['early_builder'],
    tier: (data.tier ?? 'BRONZE') as UserProfile['tier'],
    createdAtMs: toMs(data.createdAt),
  };
}

export async function appendDualLedgerEntry(params: {
  ownerId: string;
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
}): Promise<DualLedgerEntry> {
  const path = 'ledger_entries';
  let seq = 1;
  let prevHash = 'GENESIS_000000000000000000000000';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', params.ownerId),
      orderBy('seq', 'desc'),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const last = snap.docs[0].data();
      seq = Number(last.seq ?? 0) + 1;
      prevHash = String(last.hash ?? prevHash);
    }
  } catch {
    // Fallback if composite index is still building: read owner ledger docs without orderBy
    try {
      const snap = await getDocs(query(collection(db, path), where('ownerId', '==', params.ownerId)));
      let maxSeq = 0;
      snap.forEach((d) => {
        const s = Number(d.data().seq ?? 0);
        if (s >= maxSeq) {
          maxSeq = s;
          prevHash = String(d.data().hash ?? prevHash);
        }
      });
      seq = maxSeq + 1;
    } catch {
      // first entry
    }
  }

  const hashPayload = [
    params.ownerId,
    seq,
    params.type,
    params.bucket,
    params.delta,
    params.balanceAfterPromo,
    params.balanceAfterPaid,
    params.idempotencyKey,
    params.auditLog,
    prevHash,
  ].join('|');
  const hash = await sha256Hex(hashPayload);

  const docPayload = {
    ownerId: params.ownerId,
    seq,
    type: params.type.slice(0, 48),
    bucket: params.bucket,
    delta: Math.round(params.delta),
    balanceAfterPromo: Math.max(0, Math.round(params.balanceAfterPromo)),
    balanceAfterPaid: Math.max(0, Math.round(params.balanceAfterPaid)),
    modelTier: params.modelTier ?? 'SYSTEM',
    costUsd: Number((params.costUsd ?? 0).toFixed(6)),
    costUzs: Number((params.costUzs ?? 0).toFixed(2)),
    marginUzs: Number((params.marginUzs ?? 0).toFixed(2)),
    idempotencyKey: params.idempotencyKey.slice(0, 128),
    auditLog: params.auditLog.slice(0, 300),
    prevHash,
    hash,
    createdAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, path), docPayload);
    return {
      id: ref.id,
      ...docPayload,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function ensureUserRecords(
  fbUser: FirebaseUser,
  displayNameOverride?: string
): Promise<PrivateUserAccount> {
  const uid = fbUser.uid;
  const userRef = doc(db, 'users', uid);
  const profileRef = doc(db, 'profiles', uid);
  const email = fbUser.email ?? '';
  const name = (displayNameOverride || fbUser.displayName || email.split('@')[0] || 'AeroX Builder').slice(
    0,
    80
  );
  const adminBootstrap = isVerifiedAdminEmail(fbUser);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = mapUserDoc(uid, snap.data());
      // Update daily streak gracefully
      const today = todayKey();
      if (existing.lastActiveDay !== today) {
        const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        const nextStreak = existing.lastActiveDay === yesterday ? existing.streak + 1 : 1;
        const nextBadges = [...existing.badges];
        if (nextStreak >= 7 && !nextBadges.includes('streak_7')) {
          nextBadges.push('streak_7');
        }
        await updateDoc(userRef, {
          streak: nextStreak,
          lastActiveDay: today,
          badges: nextBadges,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(profileRef, {
          streak: nextStreak,
          badges: nextBadges,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        return { ...existing, streak: nextStreak, lastActiveDay: today, badges: nextBadges };
      }
      return existing;
    }

    const publicId = generatePublicId();
    const referralCode = generateRefCode(uid);
    const today = todayKey();
    const role: 'USER' | 'ADMIN' = adminBootstrap ? 'ADMIN' : 'USER';
    const initialPromo = WELCOME_PROMO_TOKENS;

    const newUserDoc = {
      email,
      name,
      publicId,
      referralCode,
      role,
      promoTokens: initialPromo,
      paidTokens: 0,
      vaultLockedTokens: 0,
      fraudStatus: 'NORMAL',
      bannedUntil: null,
      xp: 25,
      streak: 1,
      duelWins: 0,
      badges: ['early_builder'],
      lastActiveDay: today,
      totalRuns: 0,
      totalCostUsd: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const newProfileDoc = {
      publicId,
      name,
      referralCode,
      xp: 25,
      streak: 1,
      duelWins: 0,
      badges: ['early_builder'],
      tier: 'BRONZE',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, newUserDoc);
    await setDoc(profileRef, newProfileDoc);

    if (adminBootstrap) {
      await setDoc(doc(db, 'admins', uid), {
        grantedBy: 'bootstrap',
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }

    await appendDualLedgerEntry({
      ownerId: uid,
      type: 'REGISTER_WELCOME',
      bucket: 'PROMO',
      delta: initialPromo,
      balanceAfterPromo: initialPromo,
      balanceAfterPaid: 0,
      modelTier: 'SYSTEM',
      idempotencyKey: `welcome-${uid}`,
      auditLog: `AeroX 2.0 xush kelibsiz bonusi (+${initialPromo} promo_tokens, naqdga yechilmaydi)`,
    });

    return {
      uid,
      email,
      name,
      publicId,
      referralCode,
      role,
      promoTokens: initialPromo,
      paidTokens: 0,
      vaultLockedTokens: 0,
      fraudStatus: 'NORMAL',
      bannedUntil: null,
      xp: 25,
      streak: 1,
      duelWins: 0,
      badges: ['early_builder'],
      lastActiveDay: today,
      totalRuns: 0,
      totalCostUsd: 0,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function fetchUserAccount(uid: string): Promise<PrivateUserAccount | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? mapUserDoc(uid, snap.data()) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export function subscribeUserAccount(
  uid: string,
  onUpdate: (acc: PrivateUserAccount) => void
): () => void {
  const ref = doc(db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        onUpdate(mapUserDoc(uid, snap.data()));
      }
    },
    (error) => {
      console.error('users snapshot error:', error);
    }
  );
}

export async function fetchUserLedger(uid: string): Promise<DualLedgerEntry[]> {
  try {
    const q = query(collection(db, 'ledger_entries'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        seq: Number(data.seq ?? 0),
        type: String(data.type ?? 'SYSTEM'),
        bucket: (data.bucket ?? 'NONE') as DualLedgerEntry['bucket'],
        delta: Number(data.delta ?? 0),
        balanceAfterPromo: Number(data.balanceAfterPromo ?? 0),
        balanceAfterPaid: Number(data.balanceAfterPaid ?? 0),
        modelTier: data.modelTier as ModelTier | 'SYSTEM' | undefined,
        costUsd: Number(data.costUsd ?? 0),
        costUzs: Number(data.costUzs ?? 0),
        marginUzs: Number(data.marginUzs ?? 0),
        idempotencyKey: String(data.idempotencyKey ?? ''),
        auditLog: String(data.auditLog ?? ''),
        prevHash: String(data.prevHash ?? ''),
        hash: String(data.hash ?? ''),
        createdAtMs: toMs(data.createdAt),
      };
    });
    return items.sort((a, b) => b.seq - a.seq);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'ledger_entries');
  }
}

export async function verifyLedgerChain(entries: DualLedgerEntry[]): Promise<{
  ok: boolean;
  brokenAtSeq?: number;
}> {
  const ordered = [...entries].sort((a, b) => a.seq - b.seq);
  let expectedPrev = 'GENESIS_000000000000000000000000';
  for (const e of ordered) {
    if (e.prevHash !== expectedPrev) {
      return { ok: false, brokenAtSeq: e.seq };
    }
    const payload = [
      e.ownerId,
      e.seq,
      e.type,
      e.bucket,
      e.delta,
      e.balanceAfterPromo,
      e.balanceAfterPaid,
      e.idempotencyKey,
      e.auditLog,
      e.prevHash,
    ].join('|');
    const recomputed = await sha256Hex(payload);
    if (recomputed !== e.hash) {
      return { ok: false, brokenAtSeq: e.seq };
    }
    expectedPrev = e.hash;
  }
  return { ok: true };
}

export async function deductTokensAndSaveStudioRun(params: {
  account: PrivateUserAccount;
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
  revenueUzs: number;
  marginUzs: number;
  idempotencyKey: string;
}): Promise<{ account: PrivateUserAccount; run: StudioRunRecord; entry: DualLedgerEntry }> {
  const { account, costTokens } = params;
  // Consume promoTokens first, then paidTokens
  const promoSpend = Math.min(account.promoTokens, costTokens);
  const paidSpend = costTokens - promoSpend;
  const nextPromo = Math.max(0, account.promoTokens - promoSpend);
  const nextPaid = Math.max(0, account.paidTokens - paidSpend);
  const nextXp = account.xp + (params.tier === 'HEAVY' ? 40 : params.tier === 'MEDIUM' ? 20 : 10);
  const nextRuns = account.totalRuns + 1;
  const nextCostUsd = Number((account.totalCostUsd + params.costUsd).toFixed(6));
  const nextBadges = account.badges.includes('studio_pilot')
    ? account.badges
    : [...account.badges, 'studio_pilot'];
  const nextTier = computeTierFromXp(nextXp);

  try {
    await updateDoc(doc(db, 'users', account.uid), {
      promoTokens: nextPromo,
      paidTokens: nextPaid,
      xp: nextXp,
      totalRuns: nextRuns,
      totalCostUsd: nextCostUsd,
      badges: nextBadges,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'profiles', account.uid), {
      xp: nextXp,
      badges: nextBadges,
      tier: nextTier,
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    const runPayload = {
      ownerId: account.uid,
      title: params.title.slice(0, 140),
      template: params.template.slice(0, 60),
      tier: params.tier,
      temperature: Number(params.temperature.toFixed(2)),
      maxTokens: Math.round(params.maxTokens),
      prompt: params.prompt.slice(0, 12000),
      output: params.output.slice(0, 65000),
      hasHtmlPreview: params.hasHtmlPreview,
      costTokens: Math.round(costTokens),
      costUsd: Number(params.costUsd.toFixed(6)),
      costUzs: Number(params.costUzs.toFixed(2)),
      marginUzs: Number(params.marginUzs.toFixed(2)),
      createdAt: serverTimestamp(),
    };
    const runRef = await addDoc(collection(db, 'studio_runs'), runPayload);

    await addDoc(collection(db, 'ai_metrics'), {
      ownerId: account.uid,
      modelTier: params.tier,
      promptChars: params.prompt.length,
      outputChars: params.output.length,
      tokensCharged: Math.round(costTokens),
      revenueUzs: Number(params.revenueUzs.toFixed(2)),
      estCostUsd: Number(params.costUsd.toFixed(6)),
      estCostUzs: Number(params.costUzs.toFixed(2)),
      marginUzs: Number(params.marginUzs.toFixed(2)),
      createdAt: serverTimestamp(),
    });

    const bucket: 'PROMO' | 'PAID' = paidSpend > 0 ? 'PAID' : 'PROMO';
    const entry = await appendDualLedgerEntry({
      ownerId: account.uid,
      type: `STUDIO_${params.tier}`,
      bucket,
      delta: -costTokens,
      balanceAfterPromo: nextPromo,
      balanceAfterPaid: nextPaid,
      modelTier: params.tier,
      costUsd: params.costUsd,
      costUzs: params.costUzs,
      marginUzs: params.marginUzs,
      idempotencyKey: params.idempotencyKey,
      auditLog: `AeroX Studio [${params.tier}] -${costTokens} tok (promo: -${promoSpend}, paid: -${paidSpend})`,
    });

    return {
      account: {
        ...account,
        promoTokens: nextPromo,
        paidTokens: nextPaid,
        xp: nextXp,
        totalRuns: nextRuns,
        totalCostUsd: nextCostUsd,
        badges: nextBadges,
      },
      run: {
        id: runRef.id,
        ...runPayload,
        createdAtMs: Date.now(),
      },
      entry,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'studio_runs');
  }
}

export async function fetchStudioRuns(uid: string): Promise<StudioRunRecord[]> {
  try {
    const q = query(collection(db, 'studio_runs'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          title: String(data.title ?? 'Studio Run'),
          template: String(data.template ?? 'custom'),
          tier: (data.tier ?? 'MEDIUM') as ModelTier,
          temperature: Number(data.temperature ?? 0.5),
          maxTokens: Number(data.maxTokens ?? 1536),
          prompt: String(data.prompt ?? ''),
          output: String(data.output ?? ''),
          hasHtmlPreview: Boolean(data.hasHtmlPreview),
          costTokens: Number(data.costTokens ?? 0),
          costUsd: Number(data.costUsd ?? 0),
          costUzs: Number(data.costUzs ?? 0),
          marginUzs: Number(data.marginUzs ?? 0),
          createdAtMs: toMs(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, 25);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'studio_runs');
  }
}

// ─── Showcase ────────────────────────────────────────────────────────
export async function publishToShowcase(params: {
  account: PrivateUserAccount;
  title: string;
  category: string;
  promptSummary: string;
  previewHtml: string;
  outputExcerpt: string;
  modelTier: ModelTier;
}): Promise<ShowcaseItem> {
  const payload = {
    authorId: params.account.uid,
    authorName: params.account.name.slice(0, 80),
    title: params.title.slice(0, 140),
    category: params.category.slice(0, 48),
    promptSummary: params.promptSummary.slice(0, 400),
    previewHtml: params.previewHtml.slice(0, 59000),
    outputExcerpt: params.outputExcerpt.slice(0, 19500),
    modelTier: params.modelTier,
    likesCount: 0,
    createdAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, 'showcase'), payload);
    if (!params.account.badges.includes('showcase_author')) {
      const nextBadges = [...params.account.badges, 'showcase_author'];
      await updateDoc(doc(db, 'users', params.account.uid), {
        badges: nextBadges,
        xp: params.account.xp + 30,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      await updateDoc(doc(db, 'profiles', params.account.uid), {
        badges: nextBadges,
        xp: params.account.xp + 30,
        tier: computeTierFromXp(params.account.xp + 30),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    return {
      id: ref.id,
      ...payload,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'showcase');
  }
}

export async function fetchShowcaseItems(): Promise<ShowcaseItem[]> {
  try {
    const q = query(collection(db, 'showcase'), orderBy('createdAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        authorId: String(data.authorId ?? ''),
        authorName: String(data.authorName ?? 'Builder'),
        title: String(data.title ?? 'Showcase'),
        category: String(data.category ?? 'Umumiy'),
        promptSummary: String(data.promptSummary ?? ''),
        previewHtml: String(data.previewHtml ?? ''),
        outputExcerpt: String(data.outputExcerpt ?? ''),
        modelTier: (data.modelTier ?? 'MEDIUM') as ModelTier,
        likesCount: Number(data.likesCount ?? 0),
        createdAtMs: toMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'showcase');
  }
}

export async function likeShowcaseItem(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'showcase', id), {
      likesCount: increment(1),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `showcase/${id}`);
  }
}

export async function deleteShowcaseItem(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'showcase', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `showcase/${id}`);
  }
}

// ─── AI Duel Arena & Leaderboard ─────────────────────────────────────
export async function fetchLeaderboardProfiles(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'profiles'), orderBy('xp', 'desc'), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapProfileDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'profiles');
  }
}

export async function fetchDuels(): Promise<DuelRecord[]> {
  try {
    const q = query(collection(db, 'duels'), orderBy('createdAt', 'desc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        creatorId: String(data.creatorId ?? ''),
        creatorName: String(data.creatorName ?? 'Player'),
        opponentId: data.opponentId ? String(data.opponentId) : null,
        opponentName: data.opponentName ? String(data.opponentName) : null,
        topic: String(data.topic ?? ''),
        category: String(data.category ?? 'AI'),
        status: (data.status ?? 'OPEN') as DuelRecord['status'],
        creatorEntry: data.creatorEntry ? String(data.creatorEntry) : null,
        opponentEntry: data.opponentEntry ? String(data.opponentEntry) : null,
        winnerId: data.winnerId ? String(data.winnerId) : null,
        rewardXp: Number(data.rewardXp ?? 50),
        rewardPromoTokens: Number(data.rewardPromoTokens ?? 15),
        createdAtMs: toMs(data.createdAt),
        updatedAtMs: toMs(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'duels');
  }
}

export async function createDuel(params: {
  account: PrivateUserAccount;
  topic: string;
  category: string;
  creatorEntry: string;
}): Promise<DuelRecord> {
  const payload = {
    creatorId: params.account.uid,
    creatorName: params.account.name.slice(0, 80),
    opponentId: null,
    opponentName: null,
    topic: params.topic.slice(0, 400),
    category: params.category.slice(0, 48),
    status: 'OPEN',
    creatorEntry: params.creatorEntry.slice(0, 12000),
    opponentEntry: null,
    winnerId: null,
    rewardXp: 50,
    rewardPromoTokens: 15,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, 'duels'), payload);
    return {
      id: ref.id,
      ...payload,
      status: 'OPEN',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'duels');
  }
}

export async function joinAndCompleteDuel(params: {
  duel: DuelRecord;
  account: PrivateUserAccount;
  opponentEntry: string;
}): Promise<PrivateUserAccount> {
  const duelRef = doc(db, 'duels', params.duel.id);
  const creatorLen = (params.duel.creatorEntry ?? '').trim().length;
  const oppLen = params.opponentEntry.trim().length;
  const winnerId = oppLen >= creatorLen ? params.account.uid : params.duel.creatorId;
  const rewardPromo = winnerId === params.account.uid ? params.duel.rewardPromoTokens : 5;
  const rewardXp = winnerId === params.account.uid ? params.duel.rewardXp : 20;

  try {
    await updateDoc(duelRef, {
      opponentId: params.account.uid,
      opponentName: params.account.name.slice(0, 80),
      status: 'ACTIVE',
      updatedAt: serverTimestamp(),
    });
    await updateDoc(duelRef, {
      opponentEntry: params.opponentEntry.slice(0, 12000),
      status: 'COMPLETED',
      winnerId,
      updatedAt: serverTimestamp(),
    });

    const nextPromo = params.account.promoTokens + rewardPromo;
    const nextXp = params.account.xp + rewardXp;
    const nextWins = params.account.duelWins + (winnerId === params.account.uid ? 1 : 0);
    const nextBadges = params.account.badges.includes('duel_challenger')
      ? params.account.badges
      : [...params.account.badges, 'duel_challenger'];

    await updateDoc(doc(db, 'users', params.account.uid), {
      promoTokens: nextPromo,
      xp: nextXp,
      duelWins: nextWins,
      badges: nextBadges,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'profiles', params.account.uid), {
      xp: nextXp,
      duelWins: nextWins,
      badges: nextBadges,
      tier: computeTierFromXp(nextXp),
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    await appendDualLedgerEntry({
      ownerId: params.account.uid,
      type: 'DUEL_REWARD',
      bucket: 'PROMO',
      delta: rewardPromo,
      balanceAfterPromo: nextPromo,
      balanceAfterPaid: params.account.paidTokens,
      modelTier: 'SYSTEM',
      idempotencyKey: `duel-${params.duel.id}-${params.account.uid}`,
      auditLog: `AI Duel Arena mukofoti (+${rewardPromo} promo_tokens, +${rewardXp} XP)`,
    });

    return {
      ...params.account,
      promoTokens: nextPromo,
      xp: nextXp,
      duelWins: nextWins,
      badges: nextBadges,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `duels/${params.duel.id}`);
  }
}

// ─── Custom B2B AI Orders ────────────────────────────────────────────
export async function createCustomOrder(params: {
  account: PrivateUserAccount;
  projectTitle: string;
  scopeTz: string;
  deadline: string;
  budgetUzs: number;
  milestonePlan: string;
  contact: string;
}): Promise<CustomOrderRecord> {
  const payload = {
    ownerId: params.account.uid,
    ownerName: params.account.name.slice(0, 80),
    projectTitle: params.projectTitle.slice(0, 140),
    scopeTz: params.scopeTz.slice(0, 8000),
    deadline: params.deadline.slice(0, 40),
    budgetUzs: Math.max(500000, Math.round(params.budgetUzs)),
    milestonePlan: params.milestonePlan.slice(0, 2000),
    contact: params.contact.slice(0, 120),
    status: 'SUBMITTED' as CustomOrderStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, 'custom_orders'), payload);
    return {
      id: ref.id,
      ...payload,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'custom_orders');
  }
}

export async function fetchCustomOrders(uid: string, isAdmin: boolean): Promise<CustomOrderRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'custom_orders'), orderBy('createdAt', 'desc'), limit(50))
      : query(collection(db, 'custom_orders'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          ownerName: String(data.ownerName ?? ''),
          projectTitle: String(data.projectTitle ?? ''),
          scopeTz: String(data.scopeTz ?? ''),
          deadline: String(data.deadline ?? ''),
          budgetUzs: Number(data.budgetUzs ?? 0),
          milestonePlan: String(data.milestonePlan ?? ''),
          contact: String(data.contact ?? ''),
          status: (data.status ?? 'SUBMITTED') as CustomOrderStatus,
          createdAtMs: toMs(data.createdAt),
          updatedAtMs: toMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'custom_orders');
  }
}

export async function updateCustomOrderStatus(id: string, status: CustomOrderStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'custom_orders', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `custom_orders/${id}`);
  }
}

// ─── Admin Console Helpers ───────────────────────────────────────────
export async function fetchAllUsersForAdmin(): Promise<PrivateUserAccount[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs
      .map((d) => mapUserDoc(d.id, d.data()))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchAdminAuditLogs(): Promise<AdminAuditLog[]> {
  try {
    const q = query(collection(db, 'admin_audit_logs'), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        adminId: String(data.adminId ?? ''),
        action: String(data.action ?? ''),
        targetUid: String(data.targetUid ?? ''),
        deltaTokens: Number(data.deltaTokens ?? 0),
        bucket: String(data.bucket ?? 'PROMO'),
        note: String(data.note ?? ''),
        createdAtMs: toMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_audit_logs');
  }
}

export async function fetchAiMetricsForAdmin(): Promise<AiMetricRecord[]> {
  try {
    const q = query(collection(db, 'ai_metrics'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        modelTier: (data.modelTier ?? 'MEDIUM') as ModelTier,
        promptChars: Number(data.promptChars ?? 0),
        outputChars: Number(data.outputChars ?? 0),
        tokensCharged: Number(data.tokensCharged ?? 0),
        revenueUzs: Number(data.revenueUzs ?? 0),
        estCostUsd: Number(data.estCostUsd ?? 0),
        estCostUzs: Number(data.estCostUzs ?? 0),
        marginUzs: Number(data.marginUzs ?? 0),
        createdAtMs: toMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'ai_metrics');
  }
}

export async function adminGrantTokens(params: {
  adminUid: string;
  target: PrivateUserAccount;
  amount: number;
  bucket: 'PROMO' | 'PAID';
  note: string;
}): Promise<PrivateUserAccount> {
  const safeAmount = Math.max(1, Math.min(50000, Math.round(params.amount)));
  const nextPromo =
    params.bucket === 'PROMO' ? params.target.promoTokens + safeAmount : params.target.promoTokens;
  const nextPaid =
    params.bucket === 'PAID' ? params.target.paidTokens + safeAmount : params.target.paidTokens;

  try {
    await updateDoc(doc(db, 'users', params.target.uid), {
      promoTokens: nextPromo,
      paidTokens: nextPaid,
      updatedAt: serverTimestamp(),
    });
    await addDoc(collection(db, 'admin_audit_logs'), {
      adminId: params.adminUid,
      action: 'LIMITED_RESERVE_GRANT',
      targetUid: params.target.uid,
      deltaTokens: safeAmount,
      bucket: params.bucket,
      note: params.note.slice(0, 300),
      createdAt: serverTimestamp(),
    });
    await appendDualLedgerEntry({
      ownerId: params.target.uid,
      type: 'ADMIN_RESERVE_GRANT',
      bucket: params.bucket,
      delta: safeAmount,
      balanceAfterPromo: nextPromo,
      balanceAfterPaid: nextPaid,
      modelTier: 'SYSTEM',
      idempotencyKey: `adm-${Date.now()}-${params.target.uid.slice(0, 8)}`,
      auditLog: `Admin grant (+${safeAmount} ${params.bucket}): ${params.note.slice(0, 120)}`,
    });
    return {
      ...params.target,
      promoTokens: nextPromo,
      paidTokens: nextPaid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.target.uid}`);
  }
}

// ─── Hidden Admin Payout Card Settings (strictly admin-only) ─────────
export async function fetchAdminPayoutSettings(): Promise<AdminPayoutSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'admin_settings', 'payout'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      receiverName: String(d.receiverName ?? ''),
      bankName: String(d.bankName ?? ''),
      cardLast4: String(d.cardLast4 ?? ''),
      cardMasked: String(d.cardMasked ?? ''),
      cardExpiry: String(d.cardExpiry ?? ''),
      autoRouteEnabled: Boolean(d.autoRouteEnabled),
      clickMerchantId: String(d.clickMerchantId ?? ''),
      paymeMerchantId: String(d.paymeMerchantId ?? ''),
      updatedAtMs: toMs(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'admin_settings/payout');
  }
}

export async function saveAdminPayoutSettings(params: {
  receiverName: string;
  bankName: string;
  cardLast4: string;
  cardMasked: string;
  cardExpiry: string;
  autoRouteEnabled: boolean;
  clickMerchantId?: string;
  paymeMerchantId?: string;
}): Promise<AdminPayoutSettings> {
  const payload = {
    receiverName: params.receiverName.trim().slice(0, 80),
    bankName: params.bankName.trim().slice(0, 60),
    cardLast4: params.cardLast4.slice(0, 4),
    cardMasked: params.cardMasked.slice(0, 32),
    cardExpiry: params.cardExpiry.trim().slice(0, 5),
    autoRouteEnabled: Boolean(params.autoRouteEnabled),
    clickMerchantId: (params.clickMerchantId ?? '').trim().slice(0, 64),
    paymeMerchantId: (params.paymeMerchantId ?? '').trim().slice(0, 64),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'admin_settings', 'payout'), payload);
    return {
      ...payload,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'admin_settings/payout');
  }
}

// ─── Token Store Catalog Packages ────────────────────────────────────
export async function fetchTokenCatalogPackages(onlyEnabled = true): Promise<TokenCatalogPackage[]> {
  try {
    const q = query(collection(db, 'token_packages'), limit(40));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? 'Paket'),
        tokens: Number(data.tokens ?? 0),
        bonusPromoTokens: Number(data.bonusPromoTokens ?? 0),
        priceUzs: Number(data.priceUzs ?? 0),
        description: String(data.description ?? ''),
        popular: Boolean(data.popular),
        enabled: data.enabled !== false,
        createdAtMs: toMs(data.createdAt),
        updatedAtMs: toMs(data.updatedAt),
      };
    });
    return items
      .filter((p) => !onlyEnabled || p.enabled)
      .sort((a, b) => a.tokens - b.tokens);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'token_packages');
  }
}

export async function createTokenCatalogPackage(params: {
  name: string;
  tokens: number;
  bonusPromoTokens: number;
  priceUzs: number;
  description: string;
  popular: boolean;
}): Promise<TokenCatalogPackage> {
  const payload = {
    name: params.name.trim().slice(0, 80),
    tokens: Math.max(1, Math.min(500000, Math.round(params.tokens))),
    bonusPromoTokens: Math.max(0, Math.min(50000, Math.round(params.bonusPromoTokens))),
    priceUzs: Math.max(1000, Math.round(params.priceUzs)),
    description: params.description.trim().slice(0, 240),
    popular: Boolean(params.popular),
    enabled: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, 'token_packages'), payload);
    return { id: ref.id, ...payload, createdAtMs: Date.now(), updatedAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'token_packages');
  }
}

export async function deleteTokenCatalogPackage(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'token_packages', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `token_packages/${id}`);
  }
}

export async function seedDefaultTokenPackages(): Promise<TokenCatalogPackage[]> {
  const created: TokenCatalogPackage[] = [];
  for (const pkg of DEFAULT_STORE_PACKAGES) {
    created.push(await createTokenCatalogPackage(pkg));
  }
  return created;
}

// ─── Persistent Token Purchase Orders (Routed to Hidden Admin Card) ──
export async function createFirestorePaymentOrder(params: {
  account: PrivateUserAccount;
  packageId: string;
  packageName: string;
  tokens: number;
  bonusPromoTokens: number;
  amountUzs: number;
  method: OrderGatewayMethod;
  payerCardMasked: string;
  payerCardExpiry: string;
  referenceNote: string;
}): Promise<FirestorePaymentOrder> {
  const payload = {
    ownerId: params.account.uid,
    ownerName: params.account.name.slice(0, 80),
    packageId: params.packageId.slice(0, 80),
    packageName: params.packageName.slice(0, 100),
    tokens: Math.max(1, Math.min(500000, Math.round(params.tokens))),
    bonusPromoTokens: Math.max(0, Math.min(50000, Math.round(params.bonusPromoTokens))),
    amountUzs: Math.max(1000, Math.round(params.amountUzs)),
    method: params.method,
    payerCardMasked: params.payerCardMasked.slice(0, 32),
    payerCardExpiry: params.payerCardExpiry.slice(0, 10),
    referenceNote: params.referenceNote.trim().slice(0, 200),
    routedToAdminCard: true,
    status: 'PENDING' as const,
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, 'payment_orders'), payload);
    return {
      id: ref.id,
      ...payload,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'payment_orders');
  }
}

export async function fetchFirestorePaymentOrders(
  uid: string,
  isAdmin: boolean
): Promise<FirestorePaymentOrder[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'payment_orders'), limit(100))
      : query(collection(db, 'payment_orders'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          ownerName: String(data.ownerName ?? ''),
          packageId: String(data.packageId ?? ''),
          packageName: String(data.packageName ?? ''),
          tokens: Number(data.tokens ?? 0),
          bonusPromoTokens: Number(data.bonusPromoTokens ?? 0),
          amountUzs: Number(data.amountUzs ?? 0),
          method: (data.method ?? 'UZCARD_HUMO') as OrderGatewayMethod,
          payerCardMasked: String(data.payerCardMasked ?? ''),
          payerCardExpiry: String(data.payerCardExpiry ?? ''),
          referenceNote: String(data.referenceNote ?? ''),
          routedToAdminCard: Boolean(data.routedToAdminCard),
          status: (data.status ?? 'PENDING') as FirestorePaymentOrder['status'],
          adminNote: String(data.adminNote ?? ''),
          createdAtMs: toMs(data.createdAt),
          updatedAtMs: toMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payment_orders');
  }
}

export async function decideFirestorePaymentOrder(params: {
  adminUid: string;
  order: FirestorePaymentOrder;
  decision: 'APPROVED' | 'REJECTED';
  adminNote: string;
}): Promise<{
  alreadyProcessed: boolean;
  addedPaid: number;
  addedPromo: number;
  nextPaid: number | null;
  nextPromo: number | null;
}> {
  const orderRef = doc(db, 'payment_orders', params.order.id);
  const userRef = doc(db, 'users', params.order.ownerId);

  try {
    const txResult = await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('Buyurtma bazada topilmadi.');
      }
      const orderData = orderSnap.data();
      const curStatus = String(orderData.status ?? 'PENDING');
      if (curStatus !== 'PENDING') {
        return {
          alreadyProcessed: true,
          addedPaid: 0,
          addedPromo: 0,
          nextPaid: null as number | null,
          nextPromo: null as number | null,
        };
      }

      const addPaid = Math.max(0, Math.round(Number(orderData.tokens ?? params.order.tokens ?? 0)));
      const addPromo = Math.max(
        0,
        Math.round(Number(orderData.bonusPromoTokens ?? params.order.bonusPromoTokens ?? 0))
      );

      if (params.decision === 'APPROVED') {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) {
          throw new Error('Foydalanuvchi hisobi Firestore bazasida topilmadi.');
        }
        const curUser = mapUserDoc(params.order.ownerId, userSnap.data());
        const nextPaid = curUser.paidTokens + addPaid;
        const nextPromo = curUser.promoTokens + addPromo;

        // Atomically credit tokens AND mark order approved in one transaction
        tx.update(userRef, {
          paidTokens: nextPaid,
          promoTokens: nextPromo,
          updatedAt: serverTimestamp(),
        });
        tx.update(orderRef, {
          status: 'APPROVED',
          adminNote: params.adminNote.slice(0, 240),
          updatedAt: serverTimestamp(),
        });

        return {
          alreadyProcessed: false,
          addedPaid: addPaid,
          addedPromo: addPromo,
          nextPaid,
          nextPromo,
        };
      }

      tx.update(orderRef, {
        status: 'REJECTED',
        adminNote: params.adminNote.slice(0, 240),
        updatedAt: serverTimestamp(),
      });
      return {
        alreadyProcessed: false,
        addedPaid: 0,
        addedPromo: 0,
        nextPaid: null as number | null,
        nextPromo: null as number | null,
      };
    });

    if (txResult.alreadyProcessed) {
      return txResult;
    }

    // Secondary audit, SHA-256 ledger, and final receipt writes never roll back committed token credit
    if (params.decision === 'APPROVED' && txResult.nextPaid !== null && txResult.nextPromo !== null) {
      await appendDualLedgerEntry({
        ownerId: params.order.ownerId,
        type: 'ORDER_APPROVED',
        bucket: 'PAID',
        delta: txResult.addedPaid,
        balanceAfterPromo: txResult.nextPromo,
        balanceAfterPaid: txResult.nextPaid,
        modelTier: 'SYSTEM',
        idempotencyKey: `order-ok-${params.order.id}`,
        auditLog: `Token xaridi tasdiqlandi (+${txResult.addedPaid} paid, +${txResult.addedPromo} promo · ${params.order.amountUzs.toLocaleString('uz-UZ')} UZS)`,
      }).catch((e) => console.error('ledger write warning:', e));

      await addDoc(collection(db, 'admin_audit_logs'), {
        adminId: params.adminUid,
        action: 'PAYMENT_ORDER_APPROVED',
        targetUid: params.order.ownerId,
        deltaTokens: txResult.addedPaid,
        bucket: 'PAID',
        note: `${params.order.packageName} (${params.order.amountUzs.toLocaleString('uz-UZ')} UZS) -> admin card`,
        createdAt: serverTimestamp(),
      }).catch((e) => console.error('audit write warning:', e));
    }

    await createPaymentReceipt({
      orderId: params.order.id,
      orderType: 'TOKEN_PURCHASE',
      ownerId: params.order.ownerId,
      ownerName: params.order.ownerName,
      itemTitle: `${params.order.packageName} (${params.order.tokens} paid tok)`,
      tokens: params.order.tokens,
      bonusPromoTokens: params.order.bonusPromoTokens,
      amountUzs: params.order.amountUzs,
      paymentMethod: params.order.method,
      cardMasked: params.order.payerCardMasked,
      cardExpiry: params.order.payerCardExpiry,
      status: params.decision === 'APPROVED' ? 'PAID_CONFIRMED' : 'REJECTED',
      note:
        params.decision === 'APPROVED'
          ? 'To‘lov tasdiqlandi va tokenlar darhol hisobga tushirildi'
          : params.adminNote || 'Buyurtma rad etildi',
    }).catch(() => {});

    return txResult;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payment_orders/${params.order.id}`);
  }
}

// ─── Card + Expiry Withdrawal Requests (MASKED ONLY — No full PAN/CVV) ─
export async function createPayoutRequest(params: {
  account: PrivateUserAccount;
  amountTokens: number;
  cardMasked: string;
  cardLast4: string;
  cardExpiry: string;
}): Promise<{ account: PrivateUserAccount; request: PayoutRequestRecord }> {
  const tokens = Math.round(params.amountTokens);
  const amountUzs = tokens * TOKEN_PRICE_UZS;
  const nextPaid = params.account.paidTokens - tokens;
  if (nextPaid < 0) {
    throw new Error('Yechiladigan paid_tokens balansi yetarli emas.');
  }

  try {
    await updateDoc(doc(db, 'users', params.account.uid), {
      paidTokens: nextPaid,
      updatedAt: serverTimestamp(),
    });

    const payload = {
      ownerId: params.account.uid,
      ownerName: params.account.name.slice(0, 80),
      amountTokens: tokens,
      amountUzs,
      cardMasked: params.cardMasked.slice(0, 32),
      cardLast4: params.cardLast4.slice(0, 4),
      cardExpiry: params.cardExpiry.slice(0, 5),
      status: 'PENDING' as const,
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const ref = await addDoc(collection(db, 'payout_requests'), payload);

    await appendDualLedgerEntry({
      ownerId: params.account.uid,
      type: 'PAYOUT_REQUEST',
      bucket: 'PAID',
      delta: -tokens,
      balanceAfterPromo: params.account.promoTokens,
      balanceAfterPaid: nextPaid,
      modelTier: 'SYSTEM',
      idempotencyKey: `payout-${ref.id}`,
      auditLog: `Pul yechish so‘rovi (-${tokens} paid · ${params.cardMasked} · ${params.cardExpiry})`,
    });

    return {
      account: { ...params.account, paidTokens: nextPaid },
      request: {
        id: ref.id,
        ...payload,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'payout_requests');
  }
}

export async function fetchPayoutRequests(
  uid: string,
  isAdmin: boolean
): Promise<PayoutRequestRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'payout_requests'), limit(100))
      : query(collection(db, 'payout_requests'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          ownerName: String(data.ownerName ?? ''),
          amountTokens: Number(data.amountTokens ?? 0),
          amountUzs: Number(data.amountUzs ?? 0),
          cardMasked: String(data.cardMasked ?? ''),
          cardLast4: String(data.cardLast4 ?? ''),
          cardExpiry: String(data.cardExpiry ?? ''),
          status: (data.status ?? 'PENDING') as PayoutRequestRecord['status'],
          adminNote: String(data.adminNote ?? ''),
          createdAtMs: toMs(data.createdAt),
          updatedAtMs: toMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payout_requests');
  }
}

export async function decidePayoutRequest(params: {
  adminUid: string;
  req: PayoutRequestRecord;
  decision: 'APPROVED' | 'REJECTED';
  adminNote: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'payout_requests', params.req.id), {
      status: params.decision,
      adminNote: params.adminNote.slice(0, 240),
      updatedAt: serverTimestamp(),
    });

    if (params.decision === 'REJECTED') {
      const targetSnap = await getDoc(doc(db, 'users', params.req.ownerId));
      if (targetSnap.exists()) {
        const cur = mapUserDoc(params.req.ownerId, targetSnap.data());
        const nextPaid = cur.paidTokens + params.req.amountTokens;
        await updateDoc(doc(db, 'users', params.req.ownerId), {
          paidTokens: nextPaid,
          updatedAt: serverTimestamp(),
        });
        await appendDualLedgerEntry({
          ownerId: params.req.ownerId,
          type: 'PAYOUT_REFUND',
          bucket: 'PAID',
          delta: params.req.amountTokens,
          balanceAfterPromo: cur.promoTokens,
          balanceAfterPaid: nextPaid,
          modelTier: 'SYSTEM',
          idempotencyKey: `payout-refund-${params.req.id}`,
          auditLog: `Pul yechish rad etildi, balansga qaytarildi (+${params.req.amountTokens} paid)`,
        });
      }
    } else {
      await addDoc(collection(db, 'admin_audit_logs'), {
        adminId: params.adminUid,
        action: 'PAYOUT_APPROVED',
        targetUid: params.req.ownerId,
        deltaTokens: -params.req.amountTokens,
        bucket: 'PAID',
        note: `Paid out ${params.req.amountUzs.toLocaleString('uz-UZ')} UZS to ${params.req.cardMasked} (${params.req.cardExpiry})`,
        createdAt: serverTimestamp(),
      });
    }

    await createPaymentReceipt({
      orderId: params.req.id,
      orderType: 'CARD_WITHDRAW',
      ownerId: params.req.ownerId,
      ownerName: params.req.ownerName,
      itemTitle: `Kartaga pul yechish (${params.req.amountTokens} paid tok)`,
      tokens: params.req.amountTokens,
      bonusPromoTokens: 0,
      amountUzs: params.req.amountUzs,
      paymentMethod: 'CARD_PAYOUT',
      cardMasked: params.req.cardMasked,
      cardExpiry: params.req.cardExpiry,
      status: params.decision === 'APPROVED' ? 'PAYOUT_COMPLETED' : 'REJECTED',
      note:
        params.decision === 'APPROVED'
          ? 'Kartaga to‘lov muvaffaqiyatli amalga oshirildi'
          : 'So‘rov rad etildi, tokenlar balansga qaytarildi',
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payout_requests/${params.req.id}`);
  }
}

// ─── Immutable Payment Receipts (Chek) ─────────────────────────────────
export async function createPaymentReceipt(params: {
  orderId: string;
  orderType: 'TOKEN_PURCHASE' | 'CARD_WITHDRAW' | 'CUSTOM_ORDER';
  ownerId: string;
  ownerName: string;
  itemTitle: string;
  tokens: number;
  bonusPromoTokens?: number;
  amountUzs: number;
  paymentMethod: OrderGatewayMethod | 'CARD_PAYOUT';
  cardMasked?: string;
  cardExpiry?: string;
  status: ReceiptStatus;
  note?: string;
}): Promise<PaymentReceiptRecord> {
  const receiptNumber = generateReceiptNumber();
  const safeTokens = Math.max(0, Math.round(params.tokens));
  const safeBonus = Math.max(0, Math.round(params.bonusPromoTokens ?? 0));
  const safeAmount = Math.max(0, Math.round(params.amountUzs));
  const safeCard = (params.cardMasked ?? '').slice(0, 32);
  const safeExpiry = (params.cardExpiry ?? '').slice(0, 10);
  const hashInput = [
    receiptNumber,
    params.orderId,
    params.orderType,
    params.ownerId,
    safeTokens,
    safeAmount,
    params.paymentMethod,
    safeCard,
    params.status,
  ].join('|');
  const verificationHash = await sha256Hex(hashInput);

  const payload = {
    receiptNumber,
    orderId: params.orderId.slice(0, 128),
    orderType: params.orderType,
    ownerId: params.ownerId,
    ownerName: params.ownerName.slice(0, 80),
    itemTitle: params.itemTitle.slice(0, 140),
    tokens: safeTokens,
    bonusPromoTokens: safeBonus,
    amountUzs: safeAmount,
    paymentMethod: params.paymentMethod,
    cardMasked: safeCard,
    cardExpiry: safeExpiry,
    status: params.status,
    verificationHash,
    note: (params.note ?? '').slice(0, 240),
    createdAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, 'receipts'), payload);
    return {
      id: ref.id,
      ...payload,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'receipts');
  }
}

export async function fetchPaymentReceipts(
  uid: string,
  isAdmin: boolean
): Promise<PaymentReceiptRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'receipts'), limit(100))
      : query(collection(db, 'receipts'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          receiptNumber: String(data.receiptNumber ?? ''),
          orderId: String(data.orderId ?? ''),
          orderType: (data.orderType ?? 'TOKEN_PURCHASE') as PaymentReceiptRecord['orderType'],
          ownerId: String(data.ownerId ?? ''),
          ownerName: String(data.ownerName ?? ''),
          itemTitle: String(data.itemTitle ?? ''),
          tokens: Number(data.tokens ?? 0),
          bonusPromoTokens: Number(data.bonusPromoTokens ?? 0),
          amountUzs: Number(data.amountUzs ?? 0),
          paymentMethod: (data.paymentMethod ?? 'UZCARD_HUMO') as PaymentReceiptRecord['paymentMethod'],
          cardMasked: String(data.cardMasked ?? ''),
          cardExpiry: String(data.cardExpiry ?? ''),
          status: (data.status ?? 'ISSUED_PENDING') as ReceiptStatus,
          verificationHash: String(data.verificationHash ?? ''),
          note: String(data.note ?? ''),
          createdAtMs: toMs(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'receipts');
  }
}

// ─── 3-Layer Encrypted Hidden Card Vault (Admin-Only) ─────────────────
const VAULT_MAX_ATTEMPTS = 5;
const VAULT_LOCKOUT_MS = 15 * 60 * 1000;

export async function fetchAdminCardVault(): Promise<AdminCardVaultDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'admin_locks', 'card_vault'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      enabled: Boolean(d.enabled),
      encryptedPayload: String(d.encryptedPayload ?? ''),
      iv: String(d.iv ?? ''),
      salt: String(d.salt ?? ''),
      pinSalt: String(d.pinSalt ?? ''),
      pinHash: String(d.pinHash ?? ''),
      autoRouteEnabled: d.autoRouteEnabled !== false,
      failedAttempts: Number(d.failedAttempts ?? 0),
      lockedUntilMs: Number(d.lockedUntilMs ?? 0),
      layerCount: Number(d.layerCount ?? 3),
      updatedAtMs: toMs(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'admin_locks/card_vault');
  }
}

export async function saveEncryptedCardVault(params: {
  payload: DecryptedCardVaultPayload;
  masterPassword: string;
  securityPin: string;
  autoRouteEnabled: boolean;
}): Promise<AdminCardVaultDoc> {
  const enc = await encryptJsonWithPassword(params.payload, params.masterPassword);
  const pinSalt = generateRandomSaltBase64(16);
  const pinHash = await hashSecretPbkdf2(params.securityPin, pinSalt);

  const docData = {
    enabled: true,
    encryptedPayload: enc.encryptedPayload,
    iv: enc.iv,
    salt: enc.salt,
    pinSalt,
    pinHash,
    autoRouteEnabled: Boolean(params.autoRouteEnabled),
    failedAttempts: 0,
    lockedUntilMs: 0,
    layerCount: 3,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'admin_locks', 'card_vault'), docData);
    return {
      ...docData,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'admin_locks/card_vault');
  }
}

export async function unlockEncryptedCardVault(params: {
  vault: AdminCardVaultDoc;
  masterPassword: string;
  securityPin: string;
}): Promise<{ ok: true; data: DecryptedCardVaultPayload } | { ok: false; reason: string; lockedUntilMs?: number }> {
  const now = Date.now();
  if (params.vault.lockedUntilMs > now) {
    return {
      ok: false,
      reason: 'Ko‘p marta xato urinish! Seyf vaqtincha bloklangan.',
      lockedUntilMs: params.vault.lockedUntilMs,
    };
  }

  const pinOk = await verifySecretPbkdf2(
    params.securityPin,
    params.vault.pinSalt,
    params.vault.pinHash
  );

  let decrypted: DecryptedCardVaultPayload | null = null;
  if (pinOk) {
    try {
      decrypted = await decryptJsonWithPassword<DecryptedCardVaultPayload>(
        params.vault.encryptedPayload,
        params.vault.iv,
        params.vault.salt,
        params.masterPassword
      );
    } catch {
      decrypted = null;
    }
  }

  if (!pinOk || !decrypted) {
    const nextFails = Math.min(20, params.vault.failedAttempts + 1);
    const nextLockUntil = nextFails >= VAULT_MAX_ATTEMPTS ? now + VAULT_LOCKOUT_MS : 0;
    await updateDoc(doc(db, 'admin_locks', 'card_vault'), {
      failedAttempts: nextFails,
      lockedUntilMs: nextLockUntil,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    return {
      ok: false,
      reason:
        nextLockUntil > 0
          ? '5 marta xato! Karta seyfi 15 daqiqaga avtomatik qulflandi.'
          : `Master parol yoki PIN noto‘g‘ri (${nextFails}/${VAULT_MAX_ATTEMPTS}).`,
      lockedUntilMs: nextLockUntil,
    };
  }

  if (params.vault.failedAttempts > 0 || params.vault.lockedUntilMs > 0) {
    await updateDoc(doc(db, 'admin_locks', 'card_vault'), {
      failedAttempts: 0,
      lockedUntilMs: 0,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  return { ok: true, data: decrypted };
}

// ─── Admin Database / Console Master Password Lock ────────────────────
export async function fetchAdminDbMasterLock(): Promise<AdminDbMasterLock | null> {
  try {
    const snap = await getDoc(doc(db, 'admin_locks', 'db_master'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      enabled: Boolean(d.enabled),
      salt: String(d.salt ?? ''),
      hash: String(d.hash ?? ''),
      maintenanceMode: Boolean(d.maintenanceMode),
      failedAttempts: Number(d.failedAttempts ?? 0),
      lockedUntilMs: Number(d.lockedUntilMs ?? 0),
      updatedAtMs: toMs(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'admin_locks/db_master');
  }
}

export async function saveAdminDbMasterLock(params: {
  enabled: boolean;
  password?: string;
  maintenanceMode: boolean;
  existing?: AdminDbMasterLock | null;
}): Promise<AdminDbMasterLock> {
  let salt = params.existing?.salt ?? '';
  let hash = params.existing?.hash ?? '';
  if (params.password && params.password.length >= 6) {
    salt = generateRandomSaltBase64(16);
    hash = await hashSecretPbkdf2(params.password, salt);
  }
  const docData = {
    enabled: Boolean(params.enabled && hash),
    salt,
    hash,
    maintenanceMode: Boolean(params.maintenanceMode),
    failedAttempts: 0,
    lockedUntilMs: 0,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'admin_locks', 'db_master'), docData);
    return { ...docData, updatedAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'admin_locks/db_master');
  }
}

// ─── Admin-Configured Section Password Gates ──────────────────────────
export async function fetchSiteGates(): Promise<Record<string, SiteGateRecord>> {
  try {
    const snap = await getDocs(query(collection(db, 'site_gates'), limit(30)));
    const map: Record<string, SiteGateRecord> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const sid = String(data.sectionId ?? d.id) as SiteGateSectionId;
      map[sid] = {
        sectionId: sid,
        label: String(data.label ?? sid),
        locked: Boolean(data.locked),
        salt: String(data.salt ?? ''),
        verifierHash: String(data.verifierHash ?? ''),
        hint: String(data.hint ?? ''),
        updatedAtMs: toMs(data.updatedAt),
      };
    }
    return map;
  } catch {
    return {};
  }
}

export async function saveSiteGate(params: {
  sectionId: SiteGateSectionId;
  label: string;
  locked: boolean;
  password?: string;
  hint?: string;
  existing?: SiteGateRecord | null;
}): Promise<SiteGateRecord> {
  let salt = params.existing?.salt ?? '';
  let verifierHash = params.existing?.verifierHash ?? '';
  if (params.password && params.password.trim().length >= 4) {
    salt = generateRandomSaltBase64(16);
    verifierHash = await hashSecretPbkdf2(params.password.trim(), salt);
  }
  const shouldLock = Boolean(params.locked && verifierHash);
  const payload = {
    sectionId: params.sectionId,
    label: params.label.slice(0, 80),
    locked: shouldLock,
    salt: shouldLock ? salt : '',
    verifierHash: shouldLock ? verifierHash : '',
    hint: (params.hint ?? '').trim().slice(0, 120),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'site_gates', params.sectionId), payload);
    return {
      ...payload,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `site_gates/${params.sectionId}`);
  }
}

// ─── Admin Revenue Vault (Seyf) & Safe-to-Card Transfers ──────────────
export async function fetchVaultTransfers(): Promise<VaultTransferRecord[]> {
  try {
    const q = query(collection(db, 'vault_transfers'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          adminId: String(data.adminId ?? ''),
          adminName: String(data.adminName ?? 'Admin'),
          amountUzs: Number(data.amountUzs ?? 0),
          cardMasked: String(data.cardMasked ?? ''),
          cardLast4: String(data.cardLast4 ?? ''),
          cardExpiry: String(data.cardExpiry ?? ''),
          bankName: String(data.bankName ?? ''),
          receiverName: String(data.receiverName ?? ''),
          status: (data.status === 'TRANSFERRED' ? 'TRANSFERRED' : 'RECORDED_READY') as VaultTransferRecord['status'],
          receiptId: String(data.receiptId ?? ''),
          note: String(data.note ?? ''),
          createdAtMs: toMs(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'vault_transfers');
  }
}

export async function createVaultToCardTransfer(params: {
  admin: PrivateUserAccount;
  amountUzs: number;
  cardMasked: string;
  cardLast4: string;
  cardExpiry: string;
  bankName?: string;
  receiverName?: string;
  note?: string;
  availableVaultUzs: number;
}): Promise<{ transfer: VaultTransferRecord; receipt: PaymentReceiptRecord }> {
  const safeAmount = Math.round(params.amountUzs);
  if (safeAmount < 10000) {
    throw new Error('Minimal o‘tkazma summasi 10,000 UZS.');
  }
  if (safeAmount > params.availableVaultUzs) {
    throw new Error('Seyfda yetarli mablag‘ mavjud emas.');
  }

  const transferRef = doc(collection(db, 'vault_transfers'));
  const noteText = (params.note ?? 'Seyfdan kartaga yechish').trim().slice(0, 240);

  const receipt = await createPaymentReceipt({
    orderId: transferRef.id,
    orderType: 'CARD_WITHDRAW',
    ownerId: params.admin.uid,
    ownerName: params.receiverName?.trim() || params.admin.name,
    itemTitle: `Seyfdan kartaga o‘tkazma (${params.bankName?.trim() || 'Karta'})`,
    tokens: 0,
    amountUzs: safeAmount,
    paymentMethod: 'CARD_PAYOUT',
    cardMasked: params.cardMasked,
    cardExpiry: params.cardExpiry,
    status: 'PAYOUT_REQUESTED',
    note: noteText,
  });

  const payload = {
    adminId: params.admin.uid,
    adminName: params.admin.name.slice(0, 80),
    amountUzs: safeAmount,
    cardMasked: params.cardMasked.slice(0, 32),
    cardLast4: params.cardLast4.slice(0, 4),
    cardExpiry: params.cardExpiry.slice(0, 5),
    bankName: (params.bankName ?? '').trim().slice(0, 60),
    receiverName: (params.receiverName ?? params.admin.name).trim().slice(0, 80),
    status: 'RECORDED_READY' as const,
    receiptId: receipt.id,
    note: noteText,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(transferRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `vault_transfers/${transferRef.id}`);
  }

  await addDoc(collection(db, 'admin_audit_logs'), {
    adminId: params.admin.uid,
    action: 'VAULT_TO_CARD_TRANSFER',
    targetUid: params.admin.uid,
    deltaTokens: 0,
    bucket: 'VAULT_UZS',
    note: `Seyfdan ${safeAmount} UZS -> ${params.cardMasked} (${params.cardExpiry})`,
    createdAt: serverTimestamp(),
  }).catch(() => {});

  return {
    transfer: {
      id: transferRef.id,
      ...payload,
      createdAtMs: Date.now(),
    },
    receipt,
  };
}


