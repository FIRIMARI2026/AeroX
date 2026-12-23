import { useEffect, useState } from 'react';
import {
  Shield,
  Lock,
  Unlock,
  KeyRound,
  CreditCard,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Database,
  EyeOff,
  Layers,
} from 'lucide-react';
import {
  SITE_GATE_SECTIONS,
  formatCardDigits,
  formatExpiryInput,
  isValidCardExpiry,
  type AdminCardVaultDoc,
  type AdminDbMasterLock,
  type DecryptedCardVaultPayload,
  type PrivateUserAccount,
  type SiteGateRecord,
  type SiteGateSectionId,
} from '../shared/catalog';
import { validateRealCard } from '../shared/cardValidation';
import {
  fetchAdminCardVault,
  fetchAdminDbMasterLock,
  fetchSiteGates,
  saveAdminDbMasterLock,
  saveAdminPayoutSettings,
  saveEncryptedCardVault,
  saveSiteGate,
  unlockEncryptedCardVault,
} from '../lib/firebase';

interface AdminSecurityPanelProps {
  account: PrivateUserAccount;
  onGatesChanged?: (gates: Record<string, SiteGateRecord>) => void;
  onVaultSaved?: () => void;
}

export function AdminSecurityPanel({
  account,
  onGatesChanged,
  onVaultSaved,
}: AdminSecurityPanelProps) {
  const [vaultDoc, setVaultDoc] = useState<AdminCardVaultDoc | null>(null);
  const [unlockedCard, setUnlockedCard] = useState<DecryptedCardVaultPayload | null>(null);
  const [dbLock, setDbLock] = useState<AdminDbMasterLock | null>(null);
  const [gates, setGates] = useState<Record<string, SiteGateRecord>>({});
  const [loading, setLoading] = useState(true);

  // Unlock form
  const [unlockMaster, setUnlockMaster] = useState('');
  const [unlockPin, setUnlockPin] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  // Setup / Update 3-layer card vault form
  const [receiverName, setReceiverName] = useState(account.name);
  const [bankName, setBankName] = useState('');
  const [cardInput, setCardInput] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [vaultMasterPwd, setVaultMasterPwd] = useState('');
  const [vaultPin, setVaultPin] = useState('');
  const [autoRouteEnabled, setAutoRouteEnabled] = useState(true);
  const [savingVault, setSavingVault] = useState(false);

  // DB Master Lock form
  const [dbLockEnabled, setDbLockEnabled] = useState(false);
  const [dbMaintenance, setDbMaintenance] = useState(false);
  const [dbPassword, setDbPassword] = useState('');
  const [savingDbLock, setSavingDbLock] = useState(false);

  // Section gate drafts
  const [gateDraftPwd, setGateDraftPwd] = useState<Record<string, string>>({});
  const [gateDraftHint, setGateDraftHint] = useState<Record<string, string>>({});
  const [savingGateId, setSavingGateId] = useState<string | null>(null);

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function loadSecurity() {
    setLoading(true);
    try {
      const [v, d, g] = await Promise.all([
        fetchAdminCardVault().catch(() => null),
        fetchAdminDbMasterLock().catch(() => null),
        fetchSiteGates(),
      ]);
      setVaultDoc(v);
      setDbLock(d);
      setGates(g);
      if (d) {
        setDbLockEnabled(d.enabled);
        setDbMaintenance(d.maintenanceMode);
      }
      const hints: Record<string, string> = {};
      Object.values(g).forEach((item) => {
        hints[item.sectionId] = item.hint;
      });
      setGateDraftHint(hints);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSecurity();
  }, []);

  async function handleSaveVault(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);

    let masked = unlockedCard?.cardMasked ?? '';
    let last4 = unlockedCard?.cardLast4 ?? '';
    let detectedBank = bankName.trim();
    if (cardInput.trim()) {
      const check = validateRealCard(cardInput, cardExpiry);
      if (!check.valid) {
        setErr(check.error || 'Bunday karta topilmadi!');
        return;
      }
      masked = check.masked;
      last4 = check.last4;
      if (!detectedBank && check.bankHint) detectedBank = check.bankHint;
    }
    if (!masked || !last4) {
      setErr('16 xonali qabul kartasini kiriting.');
      return;
    }
    if (!isValidCardExpiry(cardExpiry)) {
      setErr('Yaroqlilik muddati MM/YY ko‘rinishida bo‘lishi kerak.');
      return;
    }
    if (vaultMasterPwd.length < 6) {
      setErr('2-qavat Master parol kamida 6 ta belgidan iborat bo‘lishi kerak.');
      return;
    }
    if (!/^\d{4,8}$/.test(vaultPin)) {
      setErr('3-qavat Xavfsizlik PIN kodi 4–8 ta raqamdan iborat bo‘lishi kerak.');
      return;
    }

    setSavingVault(true);
    try {
      const payload: DecryptedCardVaultPayload = {
        receiverName: receiverName.trim() || account.name,
        bankName: detectedBank,
        cardLast4: last4,
        cardMasked: masked,
        cardExpiry: cardExpiry.trim(),
        lockedAtMs: Date.now(),
      };
      const saved = await saveEncryptedCardVault({
        payload,
        masterPassword: vaultMasterPwd,
        securityPin: vaultPin,
        autoRouteEnabled,
      });
      // Keep non-sensitive routing metadata synced inside admin_settings/payout
      await saveAdminPayoutSettings({
        receiverName: payload.receiverName,
        bankName: payload.bankName,
        cardLast4: payload.cardLast4,
        cardMasked: payload.cardMasked,
        cardExpiry: payload.cardExpiry,
        autoRouteEnabled,
      }).catch(() => {});

      setVaultDoc(saved);
      setUnlockedCard(null);
      setCardInput('');
      setVaultMasterPwd('');
      setVaultPin('');
      onVaultSaved?.();
      setMsg(
        'Karta 3-qavatli qulf bilan AES-256-GCM shifrlanib saqlandi! Ko‘rish yoki o‘zgartirish uchun Master parol + PIN kerak bo‘ladi.'
      );
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Karta seyfini saqlashda xatolik.');
    } finally {
      setSavingVault(false);
    }
  }

  async function handleUnlockVault(e: React.FormEvent) {
    e.preventDefault();
    if (!vaultDoc) return;
    setMsg(null);
    setErr(null);
    setUnlocking(true);
    try {
      const res = await unlockEncryptedCardVault({
        vault: vaultDoc,
        masterPassword: unlockMaster,
        securityPin: unlockPin,
      });
      if (!res.ok) {
        setErr(res.reason);
        const fresh = await fetchAdminCardVault().catch(() => null);
        if (fresh) setVaultDoc(fresh);
        return;
      }
      setUnlockedCard(res.data);
      setReceiverName(res.data.receiverName);
      setBankName(res.data.bankName);
      setCardExpiry(res.data.cardExpiry);
      setAutoRouteEnabled(vaultDoc.autoRouteEnabled);
      setUnlockMaster('');
      setUnlockPin('');
      setMsg('3-qavatli karta seyfi muvaffaqiyatli ochildi.');
    } finally {
      setUnlocking(false);
    }
  }

  async function handleSaveDbLock(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    if (dbLockEnabled && !dbLock?.hash && dbPassword.length < 6) {
      setErr('Baza Master paroli kamida 6 ta belgidan iborat bo‘lishi kerak.');
      return;
    }
    setSavingDbLock(true);
    try {
      const saved = await saveAdminDbMasterLock({
        enabled: dbLockEnabled,
        password: dbPassword || undefined,
        maintenanceMode: dbMaintenance,
        existing: dbLock,
      });
      setDbLock(saved);
      setDbPassword('');
      setMsg(
        saved.enabled
          ? 'Baza & Admin Panel qo‘shimcha Master parol bilan qulflandi.'
          : 'Baza Master parol sozlamalari yangilandi.'
      );
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Baza qulfini saqlashda xatolik.');
    } finally {
      setSavingDbLock(false);
    }
  }

  async function handleToggleGate(sectionId: SiteGateSectionId, label: string, nextLocked: boolean) {
    setMsg(null);
    setErr(null);
    const existing = gates[sectionId] ?? null;
    const pwd = (gateDraftPwd[sectionId] ?? '').trim();
    if (nextLocked && !existing?.verifierHash && pwd.length < 4) {
      setErr(`"${label}" bo‘limini qulflash uchun kamida 4 belgili parol kiriting.`);
      return;
    }
    setSavingGateId(sectionId);
    try {
      const saved = await saveSiteGate({
        sectionId,
        label,
        locked: nextLocked,
        password: pwd || undefined,
        hint: gateDraftHint[sectionId] ?? '',
        existing,
      });
      const updated = { ...gates, [sectionId]: saved };
      setGates(updated);
      setGateDraftPwd((prev) => ({ ...prev, [sectionId]: '' }));
      onGatesChanged?.(updated);
      setMsg(
        saved.locked
          ? `"${label}" bo‘limiga parol o‘rnatildi.`
          : `"${label}" bo‘limidan parol olib tashlandi.`
      );
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Bo‘lim qulfini saqlashda xatolik.');
    } finally {
      setSavingGateId(null);
    }
  }

  const lockedOut = vaultDoc ? vaultDoc.lockedUntilMs > Date.now() : false;

  return (
    <div className="space-y-5">
      {/* Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300">
            <Layers className="w-4 h-4" />
            Ko‘p qavatli xavfsizlik markazi (Admin-Only)
          </div>
          <h3 className="text-base sm:text-lg font-bold">
            Karta seyfi, Baza Master paroli & Bo‘lim qulflari
          </h3>
          <p className="text-xs text-slate-300">
            Barcha parollar PBKDF2-SHA256 (120,000 marta xeshlangan), karta ma’lumotlari esa AES-256-GCM bilan shifrlangan holda Firestore’da saqlanadi.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono shrink-0">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-200">
            1: RBAC
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-blue-500/20 border border-blue-400/30 text-blue-200">
            2: AES-256
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/30 text-amber-200">
            3: PIN
          </span>
        </div>
      </div>

      {msg && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          {msg}
        </div>
      )}
      {err && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          {err}
        </div>
      )}

      {loading ? (
        <div className="p-6 text-center text-xs text-slate-500 bg-white border border-slate-200 rounded-2xl">
          Xavfsizlik sozlamalari yuklanmoqda...
        </div>
      ) : (
        <>
          {/* 1. 3-Layer Encrypted Hidden Card Vault */}
          <div className="bg-white border border-indigo-200 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <EyeOff className="w-4 h-4 text-indigo-600" />
                  1. Ko‘p qavatli shifrlangan karta seyfi (3-qavat)
                </h4>
                <p className="text-xs text-slate-500">
                  Karta ma’lumotlari Master parol + 4–8 raqamli PIN bilan shifrlanadi. 5 marta xato urinishdan keyin 15 daqiqaga avtomatik bloklanadi.
                </p>
              </div>
              {vaultDoc?.enabled && (
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-mono font-bold border shrink-0 ${
                    unlockedCard
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : lockedOut
                        ? 'bg-red-50 border-red-200 text-red-700'
                        : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  }`}
                >
                  {unlockedCard ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  {unlockedCard ? 'OCHIQ' : lockedOut ? 'BLOKLANGAN' : '3-QAVAT QULFLANGAN'}
                </span>
              )}
            </div>

            {vaultDoc?.enabled && !unlockedCard && (
              <form
                onSubmit={handleUnlockVault}
                className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-3"
              >
                <div className="text-xs font-semibold text-indigo-900 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  Ulangan kartani ko‘rish yoki o‘zgartirish uchun 2- va 3-qavat qulfni oching:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="password"
                    required
                    value={unlockMaster}
                    onChange={(e) => setUnlockMaster(e.target.value)}
                    placeholder="2-qavat: Master parol"
                    className="px-3 py-2 text-xs bg-white border border-indigo-200 rounded-xl"
                  />
                  <input
                    type="password"
                    required
                    inputMode="numeric"
                    value={unlockPin}
                    onChange={(e) => setUnlockPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="3-qavat: PIN (4–8 raqam)"
                    className="px-3 py-2 text-xs font-mono bg-white border border-indigo-200 rounded-xl"
                  />
                  <button
                    type="submit"
                    disabled={unlocking || lockedOut}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-50 cursor-pointer"
                  >
                    {unlocking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Seyfni ochish
                  </button>
                </div>
              </form>
            )}

            {unlockedCard && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5 font-mono text-emerald-900">
                  <div className="font-bold">
                    {unlockedCard.receiverName} · {unlockedCard.bankName || 'Bank'}
                  </div>
                  <div>
                    {unlockedCard.cardMasked} · Muddati: {unlockedCard.cardExpiry}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setUnlockedCard(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-semibold cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Qulfni darhol yopish
                </button>
              </div>
            )}

            <form onSubmit={handleSaveVault} className="space-y-3 pt-2 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                {vaultDoc?.enabled
                  ? 'Yangi karta yoki yangi Master parol/PIN bilan qayta shifrlash:'
                  : 'Qabul kartasini 3-qavatli qulf bilan biriktirish:'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                  placeholder="Karta egasi ismi"
                  className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                />
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Bank nomi"
                  className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={cardInput}
                  onChange={(e) => setCardInput(formatCardDigits(e.target.value))}
                  placeholder={unlockedCard ? `O‘zgartirish (${unlockedCard.cardMasked})` : '8600 0000 0000 0000'}
                  className="px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={cardExpiry}
                  onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                  placeholder="MM/YY"
                  className="px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
                />
                <input
                  type="password"
                  required
                  value={vaultMasterPwd}
                  onChange={(e) => setVaultMasterPwd(e.target.value)}
                  placeholder="2-qavat: Master parol (6+ belgi)"
                  className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                />
                <input
                  type="password"
                  required
                  inputMode="numeric"
                  value={vaultPin}
                  onChange={(e) => setVaultPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  placeholder="3-qavat: PIN (4–8 raqam)"
                  className="px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoRouteEnabled}
                    onChange={(e) => setAutoRouteEnabled(e.target.checked)}
                    className="accent-indigo-600 w-4 h-4"
                  />
                  Barcha to‘lovlarni yashirin qabul kartasiga yo‘naltirish
                </label>
                <button
                  type="submit"
                  disabled={savingVault}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 rounded-xl disabled:opacity-50 cursor-pointer"
                >
                  {savingVault ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Shield className="w-3.5 h-3.5" />}
                  3-qavat bilan shifrlab saqlash
                </button>
              </div>
            </form>
          </div>

          {/* 2. Database & Admin Console Master Password Lock */}
          <form
            onSubmit={handleSaveDbLock}
            className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="space-y-0.5">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Database className="w-4 h-4 text-emerald-600" />
                  2. Ma’lumotlar bazasi va Admin panel Master paroli
                </h4>
                <p className="text-xs text-slate-500">
                  Admin paneldagi moliyaviy bo‘limlar, foydalanuvchilar va buyurtmalar jadvalini qo‘shimcha shaxsiy parol bilan qulflang.
                </p>
              </div>
              <span
                className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg border ${
                  dbLock?.enabled
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                {dbLock?.enabled ? 'YOQILGAN' : 'O‘CHIRILGAN'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dbLockEnabled}
                  onChange={(e) => setDbLockEnabled(e.target.checked)}
                  className="accent-emerald-600 w-4 h-4"
                />
                Baza & Admin Master qulfini yoqish
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dbMaintenance}
                  onChange={(e) => setDbMaintenance(e.target.checked)}
                  className="accent-amber-600 w-4 h-4"
                />
                Texnik xizmat rejimi (eslatma)
              </label>
              <input
                type="password"
                value={dbPassword}
                onChange={(e) => setDbPassword(e.target.value)}
                placeholder={dbLock?.hash ? 'Yangi parol (ixtiyoriy)' : 'Master parol (6+ belgi)'}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingDbLock}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {savingDbLock && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Baza qulfini saqlash
              </button>
            </div>
          </form>

          {/* 3. Per-Section Custom Passwords */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="space-y-0.5">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-600" />
                3. Saytdagi hamma bo‘limga alohida parol qo‘yish
              </h4>
              <p className="text-xs text-slate-500">
                Istalgan bo‘limni shaxsiy parol bilan qulflang — foydalanuvchilar kiritishdan oldin shu parolni terishadi. Admin avtomatik kira oladi.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {SITE_GATE_SECTIONS.map((sec) => {
                const current = gates[sec.id];
                const isLocked = Boolean(current?.locked);
                const busy = savingGateId === sec.id;
                return (
                  <div
                    key={sec.id}
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      isLocked
                        ? 'bg-amber-50/50 border-amber-200'
                        : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">{sec.label}</span>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                          isLocked
                            ? 'bg-amber-100 border-amber-300 text-amber-800'
                            : 'bg-white border-slate-200 text-slate-500'
                        }`}
                      >
                        {isLocked ? 'QULFLANGAN' : 'OCHIQ'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="password"
                        value={gateDraftPwd[sec.id] ?? ''}
                        onChange={(e) =>
                          setGateDraftPwd((prev) => ({ ...prev, [sec.id]: e.target.value }))
                        }
                        placeholder={isLocked ? 'Yangi parol' : 'Parol (4+ belgi)'}
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      />
                      <input
                        type="text"
                        value={gateDraftHint[sec.id] ?? ''}
                        onChange={(e) =>
                          setGateDraftHint((prev) => ({ ...prev, [sec.id]: e.target.value }))
                        }
                        placeholder="Ishora (ixtiyoriy)"
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleGate(sec.id, sec.label, true)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50 cursor-pointer"
                      >
                        {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Lock className="w-3 h-3" />}
                        {isLocked ? 'Parolni yangilash' : 'Qulflash'}
                      </button>
                      {isLocked && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleGate(sec.id, sec.label, false)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                        >
                          <Unlock className="w-3 h-3" />
                          Ochish
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
