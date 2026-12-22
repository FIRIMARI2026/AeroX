import { useEffect, useState, useCallback } from 'react';
import {
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Trophy,
  Loader2,
  KeyRound,
  Copy,
  Check,
  Lock,
  Plus,
  Trash2,
  Send,
  ExternalLink,
  Package,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  ADMIN_RESERVE_DEFAULT_TOKENS,
  formatNum,
  formatUzs,
  type AiModuleMode,
  type CreatedVoucher,
  type FraudStatus,
  type LedgerEntry,
  type PaymentOrder,
  type PaymentSettings,
  type PublicUser,
  type StoredAiModule,
  type TokenPackage,
  type VoucherSummary,
  type WithdrawalRecord,
} from '../shared/catalog';
import { apiFetch, ApiError, setAdminToken } from '../lib/api';
import { useI18n } from '../lib/i18n';

interface AdminViewProps {
  user: PublicUser | null;
  onUserUpdate: (u: PublicUser) => void;
  onMetaChanged: () => void;
  onLocked: () => void;
}

interface AdminOverview {
  users: PublicUser[];
  withdrawals: WithdrawalRecord[];
  payment_orders: PaymentOrder[];
  payment_settings: PaymentSettings;
  ai_modules: StoredAiModule[];
  token_packages: TokenPackage[];
  vouchers: VoucherSummary[];
  recent_ledger: LedgerEntry[];
  ledger_integrity: { valid: boolean; checked: number; brokenAtSeq: number | null; headHash: string };
  env_passcode_locked: boolean;
  admin_reserve_tokens: number;
  totals: {
    active_tokens: number;
    withdrawable_tokens: number;
    vault_locked_tokens: number;
    admin_reserve_tokens: number;
    active_vouchers_count: number;
    active_vouchers_tokens: number;
    total_revenue_uzs: number;
    pending_orders_count: number;
    pending_orders_uzs: number;
    total_payouts_uzs: number;
    net_cashflow_uzs: number;
    under_review_count: number;
    confirmed_fraud_count: number;
  };
}

type AdminSection = 'transfer' | 'turnover' | 'modules' | 'passwords' | 'vouchers' | 'antifraud';

function getSafeHostname(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.hostname;
  } catch {
    // ignore
  }
  return '';
}

export function AdminView({ user, onUserUpdate, onMetaChanged, onLocked }: AdminViewProps) {
  const { t } = useI18n();
  const [section, setSection] = useState<AdminSection>('transfer');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [vaultImgErr, setVaultImgErr] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Admin Reserve Transfer (500,000 tok)
  const [transferRecipientId, setTransferRecipientId] = useState('');
  const [transferTokens, setTransferTokens] = useState('100');
  const [transferNote, setTransferNote] = useState('');

  // Vouchers & Manual Bulk Import
  const [mintTokens, setMintTokens] = useState('10');
  const [mintCount, setMintCount] = useState('1');
  const [mintCustomPass, setMintCustomPass] = useState('');
  const [bulkLines, setBulkLines] = useState('');
  const [justCreated, setJustCreated] = useState<CreatedVoucher[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Manual Token Packages
  const [pkgName, setPkgName] = useState('');
  const [pkgTokens, setPkgTokens] = useState('100');
  const [pkgPriceUzs, setPkgPriceUzs] = useState('125000');
  const [pkgDesc, setPkgDesc] = useState('');
  const [pkgBuyUrl, setPkgBuyUrl] = useState('');

  // Payment settings
  const [paySettings, setPaySettings] = useState<PaymentSettings>({
    receiver_name: '',
    card_number: '',
    click_url: '',
    payme_url: '',
    support_contact: '',
  });

  // New AI module form
  const [newModMode, setNewModMode] = useState<AiModuleMode>('BUILTIN_GEMINI');
  const [newModExternalUrl, setNewModExternalUrl] = useState('');
  const [newModName, setNewModName] = useState('');
  const [newModCat, setNewModCat] = useState('Maxsus');
  const [newModCost, setNewModCost] = useState('15');
  const [newModDesc, setNewModDesc] = useState('');
  const [newModPlaceholder, setNewModPlaceholder] = useState('');
  const [newModExample, setNewModExample] = useState('');
  const [newModThinking, setNewModThinking] = useState<'low' | 'medium' | 'high'>('medium');
  const [newModSystem, setNewModSystem] = useState('');
  const [newModPassword, setNewModPassword] = useState('');
  const [revealAllPasswords, setRevealAllPasswords] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<AdminOverview>('/api/admin/overview');
      setOverview(data);
      setPaySettings(data.payment_settings);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setAdminToken(null);
        onLocked();
        return;
      }
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : t('adm_msg_err'),
      });
    } finally {
      setLoading(false);
    }
  }, [onLocked, t]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleLockAdmin() {
    try {
      await apiFetch('/api/admin/lock', { method: 'POST' });
    } catch {
      // ignore
    }
    setAdminToken(null);
    onLocked();
  }

  async function handleSavePaySettings(e: React.FormEvent) {
    e.preventDefault();
    setBusyId('pay_settings');
    setFeedback(null);
    try {
      await apiFetch('/api/admin/payment-settings', { method: 'POST', body: paySettings });
      setFeedback({ kind: 'ok', text: t('adm_msg_pay_saved') });
      onMetaChanged();
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : t('adm_msg_err') });
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmOrder(orderId: string, mode: 'DIRECT_CREDIT' | 'VOUCHER') {
    setBusyId(`pay_${orderId}`);
    setFeedback(null);
    try {
      const res = await apiFetch<{
        order: PaymentOrder;
        user: PublicUser;
        created_voucher: CreatedVoucher | null;
      }>(`/api/admin/payments/${orderId}/confirm`, {
        method: 'POST',
        body: { delivery_mode: mode },
      });
      if (res.user.id === user?.id) onUserUpdate(res.user);
      if (res.created_voucher) {
        setJustCreated([res.created_voucher]);
        setSection('vouchers');
      }
      setFeedback({
        kind: 'ok',
        text: `${res.order.order_no} tasdiqlandi (${formatNum(res.order.amount_uzs)} UZS). ${
          res.created_voucher ? `Parolli vaucher yaratildi: ${res.created_voucher.serial}` : 'Tokenlar foydalanuvchiga o‘tkazildi.'
        }`,
      });
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : 'Xatolik.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRejectOrder(orderId: string) {
    setBusyId(`payr_${orderId}`);
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/payments/${orderId}/reject`, { method: 'POST' });
      setFeedback({ kind: 'ok', text: t('adm_msg_order_rejected') });
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : t('adm_msg_err') });
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddModule(e: React.FormEvent) {
    e.preventDefault();
    setBusyId('add_mod');
    setFeedback(null);
    try {
      await apiFetch('/api/admin/modules', {
        method: 'POST',
        body: {
          mode: newModMode,
          external_url: newModMode === 'EXTERNAL_LINK' ? newModExternalUrl.trim() : '',
          name: newModName.trim(),
          category: newModCat.trim(),
          cost: Math.floor(Number(newModCost) || 10),
          shortDesc: newModDesc.trim(),
          placeholder: newModPlaceholder.trim(),
          examplePrompt: newModExample.trim(),
          thinkingLevel: newModThinking,
          system_instruction: newModMode === 'BUILTIN_GEMINI' ? newModSystem.trim() : '',
          access_password: newModPassword.trim() || undefined,
        },
      });
      setNewModName('');
      setNewModExternalUrl('');
      setNewModDesc('');
      setNewModPlaceholder('');
      setNewModExample('');
      setNewModSystem('');
      setNewModPassword('');
      setFeedback({
        kind: 'ok',
        text: newModMode === 'EXTERNAL_LINK' ? t('adm_msg_mod_ext_added') : t('adm_msg_mod_added'),
      });
      onMetaChanged();
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : t('adm_msg_err') });
    } finally {
      setBusyId(null);
    }
  }

  async function handleTransferById(e: React.FormEvent) {
    e.preventDefault();
    const tokens = Math.floor(Number(transferTokens) || 0);
    setBusyId('transfer');
    setFeedback(null);
    try {
      const res = await apiFetch<{
        user: PublicUser;
        transferred_tokens: number;
        admin_reserve_tokens: number;
      }>('/api/admin/transfer', {
        method: 'POST',
        body: {
          recipient_id: transferRecipientId.trim(),
          tokens,
          note: transferNote.trim(),
        },
      });
      if (res.user.id === user?.id) onUserUpdate(res.user);
      setTransferNote('');
      setFeedback({
        kind: 'ok',
        text: `ID ${res.user.public_id} (${res.user.name}) ga +${formatNum(res.transferred_tokens)} tok yuborildi. Zaxira qoldig‘i: ${formatNum(res.admin_reserve_tokens)} tok.`,
      });
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : 'Token yuborishda xatolik.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRefillReserve() {
    setBusyId('refill_reserve');
    setFeedback(null);
    try {
      const res = await apiFetch<{ admin_reserve_tokens: number }>('/api/admin/reserve/refill', {
        method: 'POST',
      });
      setFeedback({
        kind: 'ok',
        text: `Admin zaxirasi ${formatNum(res.admin_reserve_tokens)} tok ga tiklandi.`,
      });
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : 'Zaxirani tiklashda xatolik.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddTokenPackage(e: React.FormEvent) {
    e.preventDefault();
    setBusyId('add_pkg');
    setFeedback(null);
    try {
      await apiFetch('/api/admin/token-packages', {
        method: 'POST',
        body: {
          name: pkgName.trim(),
          tokens: Math.floor(Number(pkgTokens) || 0),
          price_uzs: Math.floor(Number(pkgPriceUzs) || 0),
          description: pkgDesc.trim(),
          buy_url: pkgBuyUrl.trim(),
        },
      });
      setPkgName('');
      setPkgDesc('');
      setPkgBuyUrl('');
      setFeedback({ kind: 'ok', text: t('adm_msg_pkg_added') });
      onMetaChanged();
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : t('adm_msg_err') });
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleTokenPackage(pkg: TokenPackage) {
    setBusyId(`tp_${pkg.id}`);
    try {
      await apiFetch(`/api/admin/token-packages/${pkg.id}`, {
        method: 'PATCH',
        body: { enabled: !pkg.enabled },
      });
      onMetaChanged();
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : t('adm_msg_err') });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteTokenPackage(pkgId: string) {
    setBusyId(`dp_${pkgId}`);
    try {
      await apiFetch(`/api/admin/token-packages/${pkgId}`, { method: 'DELETE' });
      setFeedback({ kind: 'ok', text: t('adm_msg_pkg_deleted') });
      onMetaChanged();
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : t('adm_msg_err') });
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkImportVouchers(e: React.FormEvent) {
    e.preventDefault();
    if (!bulkLines.trim()) {
      setFeedback({ kind: 'err', text: 'Kamida 1 qator parolli token kiriting.' });
      return;
    }
    setBusyId('bulk_mint');
    setFeedback(null);
    try {
      const res = await apiFetch<{ created: CreatedVoucher[] }>('/api/admin/vouchers/bulk', {
        method: 'POST',
        body: { lines: bulkLines },
      });
      setJustCreated(res.created);
      setBulkLines('');
      setFeedback({
        kind: 'ok',
        text: `${res.created.length} ta qo‘lda kiritilgan parolli token saytga joylandi.`,
      });
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : 'Ommaviy kiritishda xatolik.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleModule(mod: StoredAiModule) {
    setBusyId(`tm_${mod.id}`);
    try {
      await apiFetch(`/api/admin/modules/${mod.id}`, {
        method: 'PATCH',
        body: { enabled: !mod.enabled },
      });
      onMetaChanged();
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : 'Xatolik.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteModule(modId: string) {
    setBusyId(`dm_${modId}`);
    try {
      await apiFetch(`/api/admin/modules/${modId}`, { method: 'DELETE' });
      setFeedback({ kind: 'ok', text: t('adm_msg_mod_deleted') });
      onMetaChanged();
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : t('adm_msg_err') });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRegenerateModulePassword(mod: StoredAiModule) {
    setBusyId(`rp_${mod.id}`);
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/modules/${mod.id}/regenerate-password`, { method: 'POST' });
      setRevealedIds((prev) => ({ ...prev, [mod.id]: true }));
      setFeedback({ kind: 'ok', text: t('adm_pw_regen_ok', { name: mod.name }) });
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : t('adm_msg_err') });
    } finally {
      setBusyId(null);
    }
  }

  function isSecretVisible(id: string): boolean {
    return revealAllPasswords || Boolean(revealedIds[id]);
  }

  function toggleSecretVisible(id: string) {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleMintVouchers(e: React.FormEvent) {
    e.preventDefault();
    const tokens = Math.floor(Number(mintTokens) || 0);
    const count = Math.floor(Number(mintCount) || 1);
    setBusyId('mint');
    setFeedback(null);
    try {
      const res = await apiFetch<{ created: CreatedVoucher[] }>('/api/admin/vouchers', {
        method: 'POST',
        body: {
          tokens,
          count,
          custom_password: count === 1 && mintCustomPass.trim() ? mintCustomPass.trim() : undefined,
        },
      });
      setJustCreated(res.created);
      setMintCustomPass('');
      setFeedback({
        kind: 'ok',
        text: `${res.created.length} ta parolli token yaratildi. Parollarni hozir nusxalab oling.`,
      });
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : 'Vaucher yaratishda xatolik.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRevokeVoucher(vId: string) {
    setBusyId(`rv_${vId}`);
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/vouchers/${vId}/revoke`, { method: 'POST' });
      setFeedback({ kind: 'ok', text: t('adm_msg_vch_revoked') });
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : t('adm_msg_err') });
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuarantine(targetId: string) {
    setBusyId(`q_${targetId}`);
    setFeedback(null);
    try {
      const res = await apiFetch<{ user: PublicUser; locked_tokens: number }>('/api/admin/quarantine', {
        method: 'POST',
        body: { user_id: targetId, fraud_status: 'UNDER_REVIEW', reason: 'Soxta referal/bot shubhasi — 30 kun' },
      });
      if (targetId === user?.id) onUserUpdate(res.user);
      setFeedback({ kind: 'ok', text: `Karantinga olindi. ${formatNum(res.locked_tokens)} tok g‘aznaga qulflandi.` });
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : 'Xatolik.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSetStatus(targetId: string, fraud_status: FraudStatus) {
    setBusyId(`s_${targetId}_${fraud_status}`);
    setFeedback(null);
    try {
      const res = await apiFetch<{ user: PublicUser }>('/api/admin/set-status', {
        method: 'POST',
        body: { user_id: targetId, fraud_status, note: `Admin holatni ${fraud_status} ga o‘zgartirdi` },
      });
      if (targetId === user?.id) onUserUpdate(res.user);
      setFeedback({ kind: 'ok', text: `Holat ${fraud_status} ga yangilandi.` });
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : 'Xatolik.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleAdminRefund(targetId: string) {
    setBusyId(`r_${targetId}`);
    setFeedback(null);
    try {
      const res = await apiFetch<{ user: PublicUser; refunded_tokens: number }>('/api/admin/refund', {
        method: 'POST',
        body: { user_id: targetId },
      });
      if (targetId === user?.id) onUserUpdate(res.user);
      setFeedback({ kind: 'ok', text: `G‘aznadan +${formatNum(res.refunded_tokens)} token qaytarildi.` });
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : 'Qaytarish rad etildi.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDecideWithdrawal(wId: string, decision: 'APPROVED' | 'REJECTED') {
    setBusyId(`w_${wId}`);
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/withdrawals/${wId}/decide`, {
        method: 'POST',
        body: { decision, note: decision === 'APPROVED' ? 'To‘lab berildi' : 'Rad etildi' },
      });
      setFeedback({
        kind: 'ok',
        text: decision === 'APPROVED' ? t('adm_msg_wd_approved') : t('adm_msg_wd_rejected'),
      });
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : t('adm_msg_err') });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDistributePrizes() {
    setBusyId('distribute');
    setFeedback(null);
    try {
      const res = await apiFetch<{ total_distributed: number; winners: Array<{ name: string; tokens: number }> }>(
        '/api/admin/distribute-prizes',
        { method: 'POST' }
      );
      setFeedback({
        kind: 'ok',
        text: `TOP-5 mukofoti taqsimlandi: jami ${formatNum(res.total_distributed)} tok (${res.winners.length} g‘olib).`,
      });
      await loadOverview();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof ApiError ? err.message : 'Xatolik.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      {/* Header banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 items-stretch bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="lg:col-span-8 p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs text-slate-500">{t('adm_eyebrow')}</p>
            <h2 className="text-xl font-semibold text-slate-900">{t('adm_title')}</h2>
            <p className="text-sm text-slate-600">{t('adm_desc')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {t('btn_refresh')}
            </button>
            <button
              type="button"
              onClick={handleLockAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              {t('adm_lock')}
            </button>
          </div>
        </div>
        <div className="lg:col-span-4 relative min-h-[140px] lg:min-h-full bg-slate-900 overflow-hidden">
          {!vaultImgErr ? (
            <img
              src="/src/assets/images/aerox_vault_shield_1797958846647.jpg"
              alt={t('adm_reserve_label')}
              referrerPolicy="no-referrer"
              onError={() => setVaultImgErr(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent flex flex-col justify-end p-5 text-white">
            <p className="text-xs text-slate-200">{t('adm_reserve_label')}</p>
            <p className="text-lg font-mono font-semibold tabular-nums mt-0.5">
              {formatNum(overview?.admin_reserve_tokens ?? ADMIN_RESERVE_DEFAULT_TOKENS)} tok
            </p>
          </div>
        </div>
      </section>

      {/* Section tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {[
          {
            key: 'transfer',
            label: `${t('adm_tab_transfer')} (${formatNum(overview?.admin_reserve_tokens ?? ADMIN_RESERVE_DEFAULT_TOKENS)})`,
          },
          { key: 'turnover', label: `${t('adm_tab_turnover')} (${overview?.totals.pending_orders_count ?? 0})` },
          { key: 'modules', label: `${t('adm_tab_modules')} (${overview?.ai_modules.length ?? 0})` },
          { key: 'passwords', label: `${t('adm_tab_passwords')} (${overview?.ai_modules.length ?? 0})` },
          { key: 'vouchers', label: `${t('adm_tab_vouchers')} (${overview?.token_packages?.length ?? 0})` },
          { key: 'antifraud', label: t('adm_tab_antifraud') },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setSection(tab.key as AdminSection)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === tab.key
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2.5 p-3.5 border rounded-lg text-sm ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 0: Admin Permanent 500,000 Token Reserve & Transfer by Personal ID */}
      {section === 'transfer' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">{t('adm_res_title')}</p>
              <p className="text-3xl font-mono font-semibold text-slate-900 tabular-nums">
                {formatNum(overview?.admin_reserve_tokens ?? ADMIN_RESERVE_DEFAULT_TOKENS)} tok
              </p>
              <p className="text-xs font-mono text-slate-500 tabular-nums">
                {formatUzs(overview?.admin_reserve_tokens ?? ADMIN_RESERVE_DEFAULT_TOKENS)}
              </p>
            </div>
            <button
              type="button"
              disabled={busyId === 'refill_reserve'}
              onClick={handleRefillReserve}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 disabled:opacity-50 cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              {busyId === 'refill_reserve' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              {t('adm_res_refill')}
            </button>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">{t('adm_tx_title')}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('adm_tx_desc')}</p>
            </div>
            <form onSubmit={handleTransferById} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4 space-y-1">
                <label htmlFor="tx-uid" className="text-xs font-medium text-slate-700">
                  {t('adm_tx_uid')}
                </label>
                <input
                  id="tx-uid"
                  type="text"
                  required
                  value={transferRecipientId}
                  onChange={(e) => setTransferRecipientId(e.target.value)}
                  placeholder="100001"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-3 space-y-1">
                <label htmlFor="tx-tok" className="text-xs font-medium text-slate-700">
                  {t('adm_tx_tokens_label')}
                </label>
                <input
                  id="tx-tok"
                  type="number"
                  min={1}
                  max={500000}
                  required
                  value={transferTokens}
                  onChange={(e) => setTransferTokens(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-3 space-y-1">
                <label htmlFor="tx-note" className="text-xs font-medium text-slate-700">
                  {t('adm_tx_note')}
                </label>
                <input
                  id="tx-note"
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder={t('adm_tx_note_ph')}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={busyId === 'transfer'}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {busyId === 'transfer' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {t('btn_send')}
                </button>
              </div>
            </form>
            <p className="text-xs font-mono text-slate-500 tabular-nums">
              {t('adm_tx_value')}: {formatNum(Math.max(0, Math.floor(Number(transferTokens) || 0)))} tok ·{' '}
              {formatUzs(Math.max(0, Math.floor(Number(transferTokens) || 0)))}
            </p>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">{t('adm_users_ids')}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">{t('adm_col_personal_id')}</th>
                    <th className="py-2.5 px-4">{t('adm_col_name_email')}</th>
                    <th className="py-2.5 px-4 text-right">{t('adm_col_balance')}</th>
                    <th className="py-2.5 px-4 text-right">{t('adm_col_quick_pick')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(overview?.users ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 px-4 text-center text-slate-500">
                        {t('adm_no_users')}
                      </td>
                    </tr>
                  ) : (
                    (overview?.users ?? []).map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {u.public_id}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">{u.name}</p>
                          <p className="text-slate-500 font-mono">{u.email}</p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatNum(u.active_tokens)} tok
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setTransferRecipientId(u.public_id)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded hover:bg-slate-200 cursor-pointer"
                          >
                            {t('adm_pick_id')}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 1: Real Money Turnover & Payment Orders */}
      {section === 'turnover' && (
        <div className="space-y-6">
          <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="p-5">
              <p className="text-xs text-slate-500">{t('adm_rev_total')}</p>
              <p className="text-lg font-mono font-semibold text-emerald-700 tabular-nums mt-1">
                {formatNum(overview?.totals.total_revenue_uzs ?? 0)} UZS
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-slate-500">{t('adm_rev_pending')}</p>
              <p className="text-lg font-mono font-semibold text-amber-700 tabular-nums mt-1">
                {formatNum(overview?.totals.pending_orders_uzs ?? 0)} UZS
              </p>
              <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                {t('adm_orders_count', { n: overview?.totals.pending_orders_count ?? 0 })}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-slate-500">{t('adm_rev_payouts')}</p>
              <p className="text-lg font-mono font-semibold text-slate-900 tabular-nums mt-1">
                {formatNum(overview?.totals.total_payouts_uzs ?? 0)} UZS
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-slate-500">{t('adm_rev_net')}</p>
              <p className="text-lg font-mono font-semibold text-slate-900 tabular-nums mt-1">
                {formatNum(overview?.totals.net_cashflow_uzs ?? 0)} UZS
              </p>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">{t('adm_orders_title')}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">{t('ldg_col_order')}</th>
                    <th className="py-2.5 px-4">{t('adm_col_buyer')}</th>
                    <th className="py-2.5 px-4">{t('ldg_col_method')}</th>
                    <th className="py-2.5 px-4 text-right">{t('ldg_col_sum')}</th>
                    <th className="py-2.5 px-4">{t('adm_col_note')}</th>
                    <th className="py-2.5 px-4">{t('ldg_col_status')}</th>
                    <th className="py-2.5 px-4 text-right">{t('ldg_col_action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(overview?.payment_orders ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 px-4 text-center text-slate-500">
                        {t('adm_orders_empty')}
                      </td>
                    </tr>
                  ) : (
                    (overview?.payment_orders ?? []).map((o) => (
                      <tr key={o.id}>
                        <td className="py-3 px-4 font-mono font-medium text-slate-900">{o.order_no}</td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">{o.user_name}</p>
                          <p className="text-slate-500 font-mono">{o.user_email}</p>
                        </td>
                        <td className="py-3 px-4 font-mono">{o.method}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatNum(o.tokens)} tok · {formatNum(o.amount_uzs)} UZS
                        </td>
                        <td className="py-3 px-4 text-slate-600 max-w-[180px] truncate">{o.payer_reference}</td>
                        <td className="py-3 px-4 font-mono">{o.status}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          {o.status === 'PENDING' ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => handleConfirmOrder(o.id, 'DIRECT_CREDIT')}
                                className="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                              >
                                {t('adm_confirm')}
                              </button>
                              <button
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => handleConfirmOrder(o.id, 'VOUCHER')}
                                className="px-2.5 py-1 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 cursor-pointer"
                              >
                                {t('adm_give_voucher')}
                              </button>
                              <button
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => handleRejectOrder(o.id)}
                                className="px-2.5 py-1 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded hover:bg-red-100 cursor-pointer"
                              >
                                {t('adm_reject')}
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-400">
                              {o.issued_voucher_serial ? o.issued_voucher_serial : t('adm_done')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">{t('adm_pay_settings_title')}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('adm_pay_settings_desc')}</p>
            </div>
            <form onSubmit={handleSavePaySettings} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_pay_receiver')}</label>
                <input
                  type="text"
                  value={paySettings.receiver_name}
                  onChange={(e) => setPaySettings({ ...paySettings, receiver_name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_pay_card')}</label>
                <input
                  type="text"
                  value={paySettings.card_number}
                  onChange={(e) => setPaySettings({ ...paySettings, card_number: e.target.value })}
                  placeholder="8600 0000 0000 0000"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_pay_click_url')}</label>
                <input
                  type="url"
                  value={paySettings.click_url}
                  onChange={(e) => setPaySettings({ ...paySettings, click_url: e.target.value })}
                  placeholder="https://my.click.uz/..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_pay_payme_url')}</label>
                <input
                  type="url"
                  value={paySettings.payme_url}
                  onChange={(e) => setPaySettings({ ...paySettings, payme_url: e.target.value })}
                  placeholder="https://checkout.paycom.uz/..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <label className="text-xs font-medium text-slate-700">{t('adm_pay_contact')}</label>
                <input
                  type="text"
                  value={paySettings.support_contact}
                  onChange={(e) => setPaySettings({ ...paySettings, support_contact: e.target.value })}
                  placeholder="@aerox_support"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={busyId === 'pay_settings'}
                  className="px-5 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  {t('adm_save_settings')}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* TAB 2: Dynamic AI Module Management (Built-in & External URL) */}
      {section === 'modules' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">{t('adm_mod_add_title')}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('adm_mod_add_desc')}</p>
            </div>
            <form onSubmit={handleAddModule} className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-4 space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_mod_mode')}</label>
                <select
                  value={newModMode}
                  onChange={(e) => setNewModMode(e.target.value as AiModuleMode)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                >
                  <option value="BUILTIN_GEMINI">{t('adm_mod_mode_gemini')}</option>
                  <option value="EXTERNAL_LINK">{t('adm_mod_mode_ext')}</option>
                </select>
              </div>
              <div className="md:col-span-4 space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_mod_name')}</label>
                <input
                  type="text"
                  required
                  value={newModName}
                  onChange={(e) => setNewModName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_mod_cat')}</label>
                <input
                  type="text"
                  required
                  value={newModCat}
                  onChange={(e) => setNewModCat(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_mod_cost')}</label>
                <input
                  type="number"
                  min={1}
                  max={50000}
                  required
                  value={newModCost}
                  onChange={(e) => setNewModCost(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>

              {newModMode === 'EXTERNAL_LINK' && (
                <div className="md:col-span-12 space-y-1">
                  <label className="text-xs font-medium text-slate-700">{t('adm_mod_url')}</label>
                  <input
                    type="url"
                    required
                    value={newModExternalUrl}
                    onChange={(e) => setNewModExternalUrl(e.target.value)}
                    placeholder="https://your-ai-app.com"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              )}

              <div className="md:col-span-12 space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_mod_desc')}</label>
                <input
                  type="text"
                  required
                  value={newModDesc}
                  onChange={(e) => setNewModDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="md:col-span-12 space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_pw_custom_opt')}</label>
                <input
                  type="text"
                  value={newModPassword}
                  onChange={(e) => setNewModPassword(e.target.value)}
                  placeholder="AXM-XXXX-XXXX-XXXX"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>

              {newModMode === 'BUILTIN_GEMINI' && (
                <>
                  <div className="md:col-span-2 space-y-1">
                    <label className="text-xs font-medium text-slate-700">Thinking</label>
                    <select
                      value={newModThinking}
                      onChange={(e) => setNewModThinking(e.target.value as 'low' | 'medium' | 'high')}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="low">low</option>
                      <option value="medium">medium</option>
                      <option value="high">high</option>
                    </select>
                  </div>
                  <div className="md:col-span-5 space-y-1">
                    <label className="text-xs font-medium text-slate-700">{t('adm_mod_ph_opt')}</label>
                    <input
                      type="text"
                      value={newModPlaceholder}
                      onChange={(e) => setNewModPlaceholder(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-5 space-y-1">
                    <label className="text-xs font-medium text-slate-700">{t('adm_mod_ex_opt')}</label>
                    <input
                      type="text"
                      value={newModExample}
                      onChange={(e) => setNewModExample(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-12 space-y-1">
                    <label className="text-xs font-medium text-slate-700">{t('adm_mod_sys')}</label>
                    <textarea
                      rows={4}
                      required
                      minLength={10}
                      value={newModSystem}
                      onChange={(e) => setNewModSystem(e.target.value)}
                      className="w-full p-3 text-sm border border-slate-200 rounded-lg resize-y"
                    />
                  </div>
                </>
              )}

              <div className="md:col-span-12">
                <button
                  type="submit"
                  disabled={busyId === 'add_mod'}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {busyId === 'add_mod' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  {t('adm_mod_publish')}
                </button>
              </div>
            </form>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">{t('adm_mod_list')}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">#</th>
                    <th className="py-2.5 px-4">{t('ref_col_name')}</th>
                    <th className="py-2.5 px-4">{t('adm_col_type_url')}</th>
                    <th className="py-2.5 px-4">{t('adm_mod_cat')}</th>
                    <th className="py-2.5 px-4 text-right">{t('run_price_label')}</th>
                    <th className="py-2.5 px-4">{t('adm_pw_col')}</th>
                    <th className="py-2.5 px-4">{t('ldg_col_status')}</th>
                    <th className="py-2.5 px-4 text-right">{t('ldg_col_action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(overview?.ai_modules ?? []).map((m) => {
                    const pw = m.access_password ?? '';
                    const shown = isSecretVisible(m.id);
                    return (
                      <tr key={m.id}>
                        <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums">{m.order}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{m.name}</td>
                        <td className="py-2.5 px-4 text-slate-600 font-mono">
                          {m.mode === 'EXTERNAL_LINK' ? (
                            <span className="inline-flex items-center gap-1 text-blue-700">
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              {getSafeHostname(m.external_url) || t('adm_ext_url_fallback')}
                            </span>
                          ) : (
                            'Gemini'
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{m.category}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{m.cost} tok</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 font-mono">
                            <span className={shown ? 'text-slate-900 font-semibold select-all' : 'text-slate-400 tracking-wider'}>
                              {pw ? (shown ? pw : '••••••••••••') : '—'}
                            </span>
                            {pw && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => toggleSecretVisible(m.id)}
                                  aria-label={shown ? t('adm_pw_hide') : t('adm_pw_show')}
                                  className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                                >
                                  {shown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(`mod_${m.id}`, pw)}
                                  aria-label={t('btn_copy')}
                                  className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                                >
                                  {copiedId === `mod_${m.id}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                        <td className={`py-2.5 px-4 font-mono font-medium ${m.enabled ? 'text-emerald-700' : 'text-slate-400'}`}>
                          {m.enabled ? t('adm_status_active') : t('adm_status_paused')}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => handleToggleModule(m)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded hover:bg-slate-200 cursor-pointer"
                          >
                            {m.enabled ? t('adm_btn_pause') : t('adm_btn_enable')}
                          </button>
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => handleDeleteModule(m.id)}
                            aria-label={t('btn_delete')}
                            className="p-1.5 text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100 cursor-pointer align-middle"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2B: Dedicated List of ALL AI Model Passwords & Saved Voucher Passwords */}
      {section === 'passwords' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{t('adm_pw_list_title')}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{t('adm_pw_list_desc')}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRevealAllPasswords((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 cursor-pointer whitespace-nowrap"
                >
                  {revealAllPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {revealAllPasswords ? t('adm_pw_hide_all') : t('adm_pw_show_all')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      'all_mod_pws',
                      (overview?.ai_modules ?? [])
                        .map((m) => `${m.order}. ${m.name} (${m.cost} tok) | ${m.access_password ?? ''}`)
                        .join('\n')
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  {copiedId === 'all_mod_pws' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedId === 'all_mod_pws' ? t('btn_copied') : t('adm_vch_copy_all')}
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">#</th>
                    <th className="py-2.5 px-4">{t('ref_col_name')}</th>
                    <th className="py-2.5 px-4">{t('adm_col_type_url')}</th>
                    <th className="py-2.5 px-4 text-right">{t('run_price_label')}</th>
                    <th className="py-2.5 px-4">{t('adm_pw_col')}</th>
                    <th className="py-2.5 px-4 text-right">{t('ldg_col_action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(overview?.ai_modules ?? []).map((m) => {
                    const pw = m.access_password ?? '';
                    const shown = isSecretVisible(m.id);
                    return (
                      <tr key={m.id}>
                        <td className="py-3 px-4 font-mono text-slate-500 tabular-nums">{m.order}</td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">{m.name}</p>
                          <p className="text-slate-500">{m.category}</p>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {m.mode === 'EXTERNAL_LINK' ? getSafeHostname(m.external_url) || t('adm_ext_url_fallback') : 'Gemini'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">{m.cost} tok</td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono">
                          <span className={shown ? 'text-slate-900 font-semibold select-all' : 'text-slate-400 tracking-wider'}>
                            {pw ? (shown ? pw : '••••••••••••') : '—'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          {pw && (
                            <>
                              <button
                                type="button"
                                onClick={() => toggleSecretVisible(m.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded hover:bg-slate-200 cursor-pointer"
                              >
                                {shown ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                {shown ? t('adm_pw_hide') : t('adm_pw_show')}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyText(`pw_${m.id}`, pw)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                              >
                                {copiedId === `pw_${m.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-700" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                {copiedId === `pw_${m.id}` ? t('btn_copied') : t('btn_copy')}
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => handleRegenerateModulePassword(m)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded hover:bg-amber-100 cursor-pointer"
                          >
                            {busyId === `rp_${m.id}` ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3 h-3" />
                            )}
                            {t('adm_pw_regen')}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">{t('adm_pw_vouchers_title')}</h3>
              {(overview?.vouchers ?? []).some((v) => v.password_plain) && (
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      'all_vch_pws',
                      (overview?.vouchers ?? [])
                        .filter((v) => v.password_plain)
                        .map((v) => `${v.serial} | ${v.tokens} tok | ${v.status} | ${v.password_plain}`)
                        .join('\n')
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 cursor-pointer whitespace-nowrap"
                >
                  {copiedId === 'all_vch_pws' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedId === 'all_vch_pws' ? t('btn_copied') : t('adm_vch_copy_all')}
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Serial</th>
                    <th className="py-2.5 px-4 text-right">{t('ldg_col_token')}</th>
                    <th className="py-2.5 px-4">{t('adm_pw_col')}</th>
                    <th className="py-2.5 px-4">{t('ldg_col_status')}</th>
                    <th className="py-2.5 px-4 text-right">{t('ldg_col_action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(overview?.vouchers ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 px-4 text-center text-slate-500">
                        {t('adm_vch_empty')}
                      </td>
                    </tr>
                  ) : (
                    (overview?.vouchers ?? []).map((v) => {
                      const shown = isSecretVisible(v.id);
                      return (
                        <tr key={v.id}>
                          <td className="py-2.5 px-4 font-mono font-medium text-slate-900">{v.serial}</td>
                          <td className="py-2.5 px-4 font-mono text-right tabular-nums">{formatNum(v.tokens)} tok</td>
                          <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                            {v.password_plain ? (
                              <span className={shown ? 'text-slate-900 font-semibold select-all' : 'text-slate-400 tracking-wider'}>
                                {shown ? v.password_plain : '••••••••••••'}
                              </span>
                            ) : (
                              <span className="text-slate-400">{t('adm_pw_legacy')}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 font-mono font-medium">{v.status}</td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                            {v.password_plain && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => toggleSecretVisible(v.id)}
                                  className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                                  aria-label={shown ? t('adm_pw_hide') : t('adm_pw_show')}
                                >
                                  {shown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(`vpw_${v.id}`, v.password_plain!)}
                                  className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                                  aria-label={t('btn_copy')}
                                >
                                  {copiedId === `vpw_${v.id}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: Manual Token Packages & Password-Protected Paid Vouchers */}
      {section === 'vouchers' && (
        <div className="space-y-6">
          {/* Manual Token Packages Manager */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">{t('adm_pkg_title')}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('adm_pkg_desc')}</p>
            </div>
            <form onSubmit={handleAddTokenPackage} className="p-6 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-3 space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_pkg_name')}</label>
                <input
                  type="text"
                  required
                  value={pkgName}
                  onChange={(e) => setPkgName(e.target.value)}
                  placeholder="Start 100"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_pkg_tokens')}</label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  required
                  value={pkgTokens}
                  onChange={(e) => setPkgTokens(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-3 space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_pkg_price')}</label>
                <input
                  type="number"
                  min={0}
                  max={1000000000}
                  required
                  value={pkgPriceUzs}
                  onChange={(e) => setPkgPriceUzs(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-4 space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_pkg_url')}</label>
                <input
                  type="url"
                  value={pkgBuyUrl}
                  onChange={(e) => setPkgBuyUrl(e.target.value)}
                  placeholder="https://my.click.uz/..."
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-9 space-y-1">
                <label className="text-xs font-medium text-slate-700">{t('adm_pkg_desc_opt')}</label>
                <input
                  type="text"
                  value={pkgDesc}
                  onChange={(e) => setPkgDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={busyId === 'add_pkg'}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {busyId === 'add_pkg' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Package className="w-4 h-4" />}
                  {t('adm_pkg_publish')}
                </button>
              </div>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">{t('ref_col_name')}</th>
                    <th className="py-2.5 px-4 text-right">{t('ldg_col_token')}</th>
                    <th className="py-2.5 px-4 text-right">{t('adm_pkg_price')}</th>
                    <th className="py-2.5 px-4">{t('ldg_col_status')}</th>
                    <th className="py-2.5 px-4 text-right">{t('ldg_col_action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(overview?.token_packages ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 px-4 text-center text-slate-500">
                        {t('adm_pkg_empty')}
                      </td>
                    </tr>
                  ) : (
                    (overview?.token_packages ?? []).map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4">
                          <p className="font-medium text-slate-900">{p.name}</p>
                          {p.description && <p className="text-slate-500 truncate max-w-[220px]">{p.description}</p>}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatNum(p.tokens)} tok</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatNum(p.price_uzs)} UZS</td>
                        <td className={`py-2.5 px-4 font-mono font-medium ${p.enabled ? 'text-emerald-700' : 'text-slate-400'}`}>
                          {p.enabled ? t('adm_status_active') : t('adm_status_paused')}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => handleToggleTokenPackage(p)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded hover:bg-slate-200 cursor-pointer"
                          >
                            {p.enabled ? t('adm_btn_hide') : t('adm_btn_show')}
                          </button>
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => handleDeleteTokenPackage(p.id)}
                            aria-label={t('btn_delete')}
                            className="p-1.5 text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100 cursor-pointer align-middle"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Manual Bulk Password Import */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">{t('adm_bulk_title')}</h3>
              <p className="text-xs text-slate-500 mt-0.5 font-mono">{t('adm_bulk_hint')}</p>
            </div>
            <form onSubmit={handleBulkImportVouchers} className="space-y-3">
              <textarea
                rows={4}
                value={bulkLines}
                onChange={(e) => setBulkLines(e.target.value)}
                placeholder={'10 | 12500 | AEROX-CODE-1001\n50 | 60000 | AEROX-CODE-5001'}
                className="w-full p-3 text-xs font-mono border border-slate-200 rounded-lg resize-y"
              />
              <button
                type="submit"
                disabled={busyId === 'bulk_mint'}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {busyId === 'bulk_mint' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                {t('adm_bulk_btn')}
              </button>
            </form>
          </section>

          {/* Single/Auto Voucher Minting */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">{t('adm_vch_title')}</h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {t('adm_vch_active_summary', {
                  count: overview?.totals.active_vouchers_count ?? 0,
                  tokens: formatNum(overview?.totals.active_vouchers_tokens ?? 0),
                })}
              </p>
            </div>

            <form onSubmit={handleMintVouchers} className="p-6 space-y-4 border-b border-slate-200">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-3 space-y-1">
                  <label htmlFor="mint-tokens" className="text-xs font-medium text-slate-700">
                    {t('adm_vch_each_tok')}
                  </label>
                  <input
                    id="mint-tokens"
                    type="number"
                    min={1}
                    max={10000}
                    required
                    value={mintTokens}
                    onChange={(e) => setMintTokens(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="mint-count" className="text-xs font-medium text-slate-700">
                    {t('adm_vch_count')}
                  </label>
                  <input
                    id="mint-count"
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={mintCount}
                    onChange={(e) => setMintCount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-4 space-y-1">
                  <label htmlFor="mint-custom" className="text-xs font-medium text-slate-700">
                    {t('adm_vch_custom_pass')}
                  </label>
                  <input
                    id="mint-custom"
                    type="text"
                    disabled={Number(mintCount) > 1}
                    value={mintCustomPass}
                    onChange={(e) => setMintCustomPass(e.target.value)}
                    placeholder={t('adm_vch_custom_ph')}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={busyId === 'mint'}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {busyId === 'mint' ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    {t('adm_vch_create')}
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {t('adm_vch_total')}:{' '}
                {formatNum(Math.max(0, Math.floor(Number(mintTokens) || 0) * Math.floor(Number(mintCount) || 0)))} tok ·{' '}
                {formatUzs(Math.max(0, Math.floor(Number(mintTokens) || 0) * Math.floor(Number(mintCount) || 0)))}
              </p>
            </form>

            {justCreated.length > 0 && (
              <div className="p-5 bg-amber-50 border-b border-amber-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-amber-950">{t('adm_vch_once')}</p>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        'all',
                        justCreated.map((v) => `${v.serial} | ${v.tokens} tok | ${v.password}`).join('\n')
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-amber-950 bg-white border border-amber-300 rounded cursor-pointer"
                  >
                    {copiedId === 'all' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === 'all' ? t('btn_copied') : t('adm_vch_copy_all')}
                  </button>
                </div>
                <div className="divide-y divide-amber-200 bg-white border border-amber-200 rounded-lg max-h-56 overflow-y-auto">
                  {justCreated.map((v) => (
                    <div key={v.id} className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs font-mono">
                      <span className="text-slate-600 tabular-nums whitespace-nowrap">
                        {v.serial} · {v.tokens} tok
                      </span>
                      <span className="font-semibold text-slate-900 select-all">{v.password}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(v.id, v.password)}
                        className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                        aria-label={t('btn_copy')}
                      >
                        {copiedId === v.id ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Serial</th>
                    <th className="py-2.5 px-4 text-right">{t('ldg_col_token')}</th>
                    <th className="py-2.5 px-4 text-right">UZS</th>
                    <th className="py-2.5 px-4">{t('adm_pw_col')}</th>
                    <th className="py-2.5 px-4">{t('ldg_col_status')}</th>
                    <th className="py-2.5 px-4">{t('adm_vch_used_by')}</th>
                    <th className="py-2.5 px-4 text-right">{t('ldg_col_action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(overview?.vouchers ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 px-4 text-center text-slate-500">
                        {t('adm_vch_empty')}
                      </td>
                    </tr>
                  ) : (
                    (overview?.vouchers ?? []).map((v) => {
                      const shown = isSecretVisible(v.id);
                      return (
                        <tr key={v.id}>
                          <td className="py-2.5 px-4 font-mono font-medium text-slate-900">{v.serial}</td>
                          <td className="py-2.5 px-4 font-mono text-right tabular-nums">{formatNum(v.tokens)}</td>
                          <td className="py-2.5 px-4 font-mono text-right tabular-nums">{formatNum(v.price_uzs)}</td>
                          <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                            {v.password_plain ? (
                              <span className="inline-flex items-center gap-1">
                                <span className={shown ? 'text-slate-900 font-semibold select-all' : 'text-slate-400 tracking-wider'}>
                                  {shown ? v.password_plain : '••••••••••••'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleSecretVisible(v.id)}
                                  aria-label={shown ? t('adm_pw_hide') : t('adm_pw_show')}
                                  className="p-0.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                                >
                                  {shown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(`vrow_${v.id}`, v.password_plain!)}
                                  aria-label={t('btn_copy')}
                                  className="p-0.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                                >
                                  {copiedId === `vrow_${v.id}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </span>
                            ) : (
                              <span className="text-slate-400">{t('adm_pw_legacy')}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 font-mono font-medium">{v.status}</td>
                          <td className="py-2.5 px-4 text-slate-600">{v.redeemed_by_name ?? '—'}</td>
                          <td className="py-2.5 px-4 text-right">
                            {v.status === 'ACTIVE' ? (
                              <button
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => handleRevokeVoucher(v.id)}
                                className="px-2.5 py-1 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded cursor-pointer"
                              >
                                {t('btn_cancel')}
                              </button>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: Antifraud, Vault, Prizes & Withdrawals */}
      {section === 'antifraud' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-5">
            <div>
              <p className="text-sm font-semibold text-slate-900">{t('adm_prize_title')}</p>
              <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                {t('adm_prize_desc', { vault: formatNum(overview?.totals.vault_locked_tokens ?? 0) })}
              </p>
            </div>
            <button
              type="button"
              disabled={busyId === 'distribute'}
              onClick={handleDistributePrizes}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {busyId === 'distribute' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trophy className="w-3.5 h-3.5" />}
              {t('adm_prize_btn')}
            </button>
          </div>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">{t('adm_af_title')}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">{t('adm_col_user')}</th>
                    <th className="py-2.5 px-4 text-right">Active</th>
                    <th className="py-2.5 px-4 text-right">Withdrawable</th>
                    <th className="py-2.5 px-4 text-right">Vault</th>
                    <th className="py-2.5 px-4">{t('ldg_col_status')}</th>
                    <th className="py-2.5 px-4 text-right">{t('ldg_col_action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(overview?.users ?? []).map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{u.name}</p>
                        <p className="text-slate-500 font-mono">
                          ID: {u.public_id} · {u.email}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNum(u.active_tokens)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNum(u.withdrawable_tokens)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">{formatNum(u.vault_locked_tokens)}</td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        {u.fraud_status}
                        {u.banned_until && (
                          <span className="block text-slate-400">
                            {new Date(u.banned_until).toLocaleDateString()}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => handleQuarantine(u.id)}
                          className="px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded cursor-pointer"
                        >
                          {t('adm_btn_quarantine')}
                        </button>
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => handleSetStatus(u.id, 'CLEARED')}
                          className="px-2.5 py-1 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded cursor-pointer"
                        >
                          CLEARED
                        </button>
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => handleSetStatus(u.id, 'CONFIRMED_FRAUD')}
                          className="px-2.5 py-1 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded cursor-pointer"
                        >
                          FRAUD
                        </button>
                        {u.vault_locked_tokens > 0 && (
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => handleAdminRefund(u.id)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded cursor-pointer"
                          >
                            {t('adm_btn_refund')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">{t('adm_wd_title')}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">{t('adm_col_user')}</th>
                    <th className="py-2.5 px-4 text-right">{t('ldg_col_token')}</th>
                    <th className="py-2.5 px-4 text-right">UZS</th>
                    <th className="py-2.5 px-4">{t('w_col_account')}</th>
                    <th className="py-2.5 px-4">{t('ldg_col_status')}</th>
                    <th className="py-2.5 px-4 text-right">{t('adm_col_decision')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(overview?.withdrawals ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                        {t('adm_wd_empty')}
                      </td>
                    </tr>
                  ) : (
                    (overview?.withdrawals ?? []).map((w) => (
                      <tr key={w.id}>
                        <td className="py-3 px-4 font-medium text-slate-900">{w.user_name}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNum(w.amount_tokens)}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNum(w.amount_uzs)}</td>
                        <td className="py-3 px-4 font-mono">{w.destination_masked}</td>
                        <td className="py-3 px-4 font-mono">{w.status}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          {w.status === 'PENDING' ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => handleDecideWithdrawal(w.id, 'APPROVED')}
                                className="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded cursor-pointer"
                              >
                                {t('adm_confirm')}
                              </button>
                              <button
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => handleDecideWithdrawal(w.id, 'REJECTED')}
                                className="px-2.5 py-1 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded cursor-pointer"
                              >
                                {t('adm_reject')}
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-400">{t('adm_done')}</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
