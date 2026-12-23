import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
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
  Timestamp,
  type DocumentData,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ADMIN_EMAIL_BOOTSTRAP,
  WELCOME_PROMO_TOKENS,
  computeTierFromXp,
  type AdminAuditLog,
  type AiMetricRecord,
  type CustomOrderRecord,
  type CustomOrderStatus,
  type DualLedgerEntry,
  type DuelRecord,
  type ModelTier,
  type PrivateUserAccount,
  type ShowcaseItem,
  type StudioRunRecord,
  type UserProfile,
} from '../shared/catalog';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
// CRITICAL: always pass explicit firestoreDatabaseId from firebase-applet-config.json
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export async function ensureUserRecords(fbUser: FirebaseUser): Promise<PrivateUserAccount> {
  const uid = fbUser.uid;
  const userRef = doc(db, 'users', uid);
  const profileRef = doc(db, 'profiles', uid);
  const email = fbUser.email ?? '';
  const name = (fbUser.displayName || email.split('@')[0] || 'AeroX Builder').slice(0, 80);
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
