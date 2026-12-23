import { useState, useEffect, useCallback } from 'react';
import {
  LayoutGrid,
  MessageSquareCode,
  Sparkles,
  Wallet,
  Trophy,
  ArrowDownToLine,
  LogOut,
  Swords,
  Globe,
  Briefcase,
  ShieldCheck,
  Database,
  ShoppingBag,
  Lock,
  Copy,
  Check,
} from 'lucide-react';
import {
  AI_MODULES,
  formatNum,
  type AiModuleSpec,
  type CreationCatalogItem,
  type PaymentSettings,
  type PrivateUserAccount,
  type PublicUser,
  type SiteGateRecord,
  type SiteGateSectionId,
  type TokenPackage,
} from './shared/catalog';
import {
  apiFetch,
  getAdminToken,
  getAuthToken,
  saveAccountRef,
  setAuthToken,
  setLastEmail,
} from './lib/api';
import {
  auth,
  ensureUserRecords,
  fetchSiteGates,
  fetchUserAccount,
  isVerifiedAdminEmail,
  onAuthStateChanged,
  signOutFirebase,
  subscribeUserAccount,
  testConnection,
} from './lib/firebase';
import { LANG_OPTIONS, localizeModule, useI18n, type MessageKey } from './lib/i18n';
import { CatalogView } from './components/CatalogView';
import { AiRunnerView } from './components/AiRunnerView';
import { StudioView } from './components/StudioView';
import { DuelArenaView } from './components/DuelArenaView';
import { ShowcaseView } from './components/ShowcaseView';
import { CustomOrdersView } from './components/CustomOrdersView';
import { LedgerView } from './components/LedgerView';
import { ReferralView } from './components/ReferralView';
import { WithdrawView } from './components/WithdrawView';
import { TokenStoreView } from './components/TokenStoreView';
import { CardWithdrawPanel } from './components/CardWithdrawPanel';
import { AdminView } from './components/AdminView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { AuthModal } from './components/AuthModal';
import { AdminGateModal } from './components/AdminGateModal';
import { SectionGateLock } from './components/SectionGateLock';

type TabKey =
  | 'catalog'
  | 'runner'
  | 'studio'
  | 'store'
  | 'duel'
  | 'showcase'
  | 'orders'
  | 'ledger'
  | 'referrals'
  | 'withdraw'
  | 'vault-console';

interface NavConfig {
  key: Exclude<TabKey, 'vault-console'>;
  labelKey?: MessageKey;
  shortKey?: MessageKey;
  fallbackLabel?: { uz: string; ru: string; en: string };
  fallbackShort?: { uz: string; ru: string; en: string };
  activeClass: string;
  mobileActiveText: string;
  icon: typeof LayoutGrid;
  showOnMobilePrimary?: boolean;
}

const NAV_ITEMS: NavConfig[] = [
  {
    key: 'catalog',
    labelKey: 'nav_catalog',
    shortKey: 'nav_short_catalog',
    activeClass: 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-sm',
    mobileActiveText: 'text-blue-600',
    icon: LayoutGrid,
    showOnMobilePrimary: true,
  },
  {
    key: 'runner',
    labelKey: 'nav_runner',
    shortKey: 'nav_short_runner',
    activeClass: 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm',
    mobileActiveText: 'text-indigo-600',
    icon: MessageSquareCode,
    showOnMobilePrimary: true,
  },
  {
    key: 'studio',
    fallbackLabel: { uz: 'AeroX Studio', ru: 'AeroX Studio', en: 'AeroX Studio' },
    fallbackShort: { uz: 'Studio', ru: 'Studio', en: 'Studio' },
    activeClass: 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm',
    mobileActiveText: 'text-violet-600',
    icon: Sparkles,
    showOnMobilePrimary: true,
  },
  {
    key: 'store',
    fallbackLabel: { uz: 'Token do‘koni', ru: 'Магазин', en: 'Token Store' },
    fallbackShort: { uz: 'Do‘kon', ru: 'Магазин', en: 'Store' },
    activeClass: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm',
    mobileActiveText: 'text-emerald-600',
    icon: ShoppingBag,
  },
  {
    key: 'duel',
    fallbackLabel: { uz: 'AI Duel Arena', ru: 'AI Дуэль Арена', en: 'AI Duel Arena' },
    fallbackShort: { uz: 'Duel', ru: 'Дуэль', en: 'Duel' },
    activeClass: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm',
    mobileActiveText: 'text-amber-600',
    icon: Swords,
  },
  {
    key: 'showcase',
    fallbackLabel: { uz: 'Showcase Galereya', ru: 'Showcase', en: 'Showcase' },
    fallbackShort: { uz: 'Showcase', ru: 'Галерея', en: 'Showcase' },
    activeClass: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm',
    mobileActiveText: 'text-emerald-600',
    icon: Globe,
  },
  {
    key: 'orders',
    fallbackLabel: { uz: 'Buyurtma berish', ru: 'Заказать AI', en: 'Custom Orders' },
    fallbackShort: { uz: 'Buyurtma', ru: 'Заказ', en: 'Orders' },
    activeClass: 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-sm',
    mobileActiveText: 'text-sky-600',
    icon: Briefcase,
  },
  {
    key: 'ledger',
    labelKey: 'nav_ledger',
    shortKey: 'nav_short_ledger',
    activeClass: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm',
    mobileActiveText: 'text-emerald-600',
    icon: Wallet,
    showOnMobilePrimary: true,
  },
  {
    key: 'referrals',
    labelKey: 'nav_referrals',
    shortKey: 'nav_short_halls',
    activeClass: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm',
    mobileActiveText: 'text-amber-600',
    icon: Trophy,
    showOnMobilePrimary: true,
  },
  {
    key: 'withdraw',
    labelKey: 'nav_withdraw',
    shortKey: 'nav_short_withdraw',
    activeClass: 'bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-sm',
    mobileActiveText: 'text-rose-600',
    icon: ArrowDownToLine,
  },
];

const EMPTY_PAY_SETTINGS: PaymentSettings = {
  receiver_name: 'AeroX Platformasi',
  card_number: '',
  click_url: '',
  payme_url: '',
  support_contact: '',
};

export default function App() {
  const { lang, setLang, t } = useI18n();
  const [activeTab, setActiveTab] = useState<TabKey>('catalog');
  const [modules, setModules] = useState<AiModuleSpec[]>(Array.from(AI_MODULES));
  const [tokenPackages, setTokenPackages] = useState<TokenPackage[]>([]);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(EMPTY_PAY_SETTINGS);
  const [selectedModuleId, setSelectedModuleId] = useState<string>(AI_MODULES[0].id);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [fbAccount, setFbAccount] = useState<PrivateUserAccount | null>(null);
  const [highlightShowcaseId, setHighlightShowcaseId] = useState<string | null>(null);
  const [studioPreset, setStudioPreset] = useState<CreationCatalogItem | null>(null);
  const [siteGates, setSiteGates] = useState<Record<string, SiteGateRecord>>({});
  const [unlockedGates, setUnlockedGates] = useState<Record<string, boolean>>({});
  const [adminPasscodeConfigured, setAdminPasscodeConfigured] = useState<boolean>(true);
  const [authOpen, setAuthOpen] = useState<boolean>(false);
  const [showLegacyPanels, setShowLegacyPanels] = useState<boolean>(false);
  const [copiedSidebarId, setCopiedSidebarId] = useState<boolean>(false);
  const [adminGateOpen, setAdminGateOpen] = useState<boolean>(false);
  const [webhooks, setWebhooks] = useState<{ payme: boolean; click: boolean; stripe: boolean } | null>(
    null
  );

  const refreshMeta = useCallback(async () => {
    try {
      const meta = await apiFetch<{
        admin_passcode_configured: boolean;
        payment_settings?: PaymentSettings;
        modules?: AiModuleSpec[];
        token_packages?: TokenPackage[];
      }>('/api/meta');
      setAdminPasscodeConfigured(meta.admin_passcode_configured);
      if (meta.payment_settings) setPaymentSettings(meta.payment_settings);
      if (Array.isArray(meta.token_packages)) setTokenPackages(meta.token_packages);
      if (meta.modules && meta.modules.length > 0) {
        setModules(meta.modules);
        setSelectedModuleId((curr) =>
          meta.modules!.some((m) => m.id === curr) ? curr : meta.modules![0].id
        );
      }
    } catch {
      // ignore initial meta error cleanly
    }
  }, []);

  useEffect(() => {
    refreshMeta();
    testConnection().catch(() => {});
    fetchSiteGates().then(setSiteGates).catch(() => {});
    fetch('/api/webhooks/status')
      .then((r) => r.json())
      .then((d) =>
        setWebhooks({
          payme: Boolean(d.payme),
          click: Boolean(d.click),
          stripe: Boolean(d.stripe),
        })
      )
      .catch(() => {});

    const params = new URLSearchParams(window.location.search);
    const sc = params.get('showcase');
    if (sc) {
      setHighlightShowcaseId(sc);
      setActiveTab('showcase');
    }

    if (getAuthToken()) {
      apiFetch<{ user: PublicUser }>('/api/auth/me')
        .then((res) => {
          setUser(res.user);
          if (res.user.email) setLastEmail(res.user.email);
        })
        .catch(() => {
          setAuthToken(null);
          setUser(null);
        });
    }

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const acc = await ensureUserRecords(fbUser);
          if (acc.email) {
            saveAccountRef({
              uid: acc.uid,
              publicId: acc.publicId,
              name: acc.name,
              email: acc.email,
            });
          }
          setFbAccount(acc);
        } catch {
          setFbAccount(null);
        }
      } else {
        setFbAccount(null);
      }
    });
    return () => unsub();
  }, [refreshMeta]);

  useEffect(() => {
    const uid = fbAccount?.uid;
    if (!uid) return;
    const unsub = subscribeUserAccount(uid, (fresh) => {
      setFbAccount(fresh);
    });
    return () => unsub();
  }, [fbAccount?.uid]);

  const refreshFbAccount = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const fresh = await fetchUserAccount(auth.currentUser.uid);
      if (fresh) setFbAccount(fresh);
    } catch {
      // ignore
    }
  }, []);

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    try {
      await signOutFirebase();
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setFbAccount(null);
    if (activeTab !== 'vault-console') setActiveTab('catalog');
  }

  function handleSelectModule(moduleId: string) {
    setSelectedModuleId(moduleId);
    setActiveTab('runner');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleNavClick(key: TabKey) {
    setActiveTab(key);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleHiddenDotClick() {
    if (getAdminToken()) {
      setActiveTab('vault-console');
    } else {
      setAdminGateOpen(true);
    }
  }

  function getNavLabel(item: NavConfig): string {
    if (item.labelKey) return t(item.labelKey);
    return item.fallbackLabel?.[lang] ?? item.key;
  }

  function getNavShort(item: NavConfig): string {
    if (item.shortKey) return t(item.shortKey);
    return item.fallbackShort?.[lang] ?? item.key;
  }

  function getHeaderTitle(): string {
    switch (activeTab) {
      case 'catalog':
        return t('title_catalog');
      case 'runner':
        return t('title_runner');
      case 'ledger':
        return t('title_ledger');
      case 'referrals':
        return t('title_referrals');
      case 'withdraw':
        return t('title_withdraw');
      case 'vault-console':
        return t('title_admin');
      case 'studio':
        return 'AeroX Studio / Model Router & Live Preview';
      case 'store':
        return 'Token do‘koni / Yaratish katalogi';
      case 'duel':
        return 'AI Duel Arena / XP & TOP-5 Liga';
      case 'showcase':
        return 'Showcase Galereya / Ommaviy ishlar';
      case 'orders':
        return 'Buyurtma berish / B2B & Escrow';
    }
  }

  const localizedModules = modules.map((m) => localizeModule(m, lang));
  const totalBalance =
    (user ? user.active_tokens : 0) +
    (fbAccount ? fbAccount.promoTokens + fbAccount.paidTokens : 0);
  const mobileQuickItems = NAV_ITEMS.filter((x) => x.showOnMobilePrimary);

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-900 flex">
      {/* Desktop Sidebar — preserves original AeroX look + adds Studio, Duel, Showcase, Buyurtma */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/90">
        <div className="h-16 px-5 flex items-center border-b border-slate-200/80">
          <button
            type="button"
            onClick={() => handleNavClick('catalog')}
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 via-teal-500 to-emerald-500 flex items-center justify-center text-white shadow-xs">
              <Sparkles className="w-4 h-4" />
            </span>
            AeroX
          </button>
        </div>

        <nav className="flex-1 p-3.5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            const gated = Boolean(siteGates[item.key]?.locked && !unlockedGates[item.key]);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.key)}
                className={`w-full min-h-[42px] flex items-center justify-between gap-2 px-3.5 py-2 text-sm font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? item.activeClass
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-3 min-w-0 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{getNavLabel(item)}</span>
                </span>
                {gated && <Lock className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white/80' : 'text-amber-500'}`} />}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200/80 space-y-3">
          {user || fbAccount ? (
            <>
              <div className="p-3 rounded-xl bg-gradient-to-br from-slate-50 to-blue-50/60 border border-slate-200/80 space-y-0.5 min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {fbAccount?.name || user?.name}
                </p>
                <p className="text-xs font-mono text-slate-500 truncate">
                  {fbAccount?.email || user?.email}
                </p>
                <div className="flex items-center justify-between gap-1 pt-0.5">
                  <span className="text-xs font-mono font-bold text-blue-700 tabular-nums">
                    ID: #{fbAccount?.publicId || user?.public_id}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const idVal = fbAccount?.publicId || user?.public_id || '';
                      if (idVal) navigator.clipboard?.writeText(idVal).catch(() => {});
                      setCopiedSidebarId(true);
                      setTimeout(() => setCopiedSidebarId(false), 1600);
                    }}
                    className="p-1 rounded-md hover:bg-blue-100/70 text-slate-500 hover:text-blue-700 cursor-pointer"
                    aria-label="ID nusxalash"
                  >
                    {copiedSidebarId ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                {fbAccount && (
                  <p className="text-[11px] font-mono text-emerald-700 tabular-nums pt-0.5">
                    Promo: {formatNum(fbAccount.promoTokens)} · Paid: {formatNum(fbAccount.paidTokens)}
                  </p>
                )}
                {user && !fbAccount && (
                  <p className="text-xs font-mono font-bold text-blue-700 tabular-nums pt-0.5">
                    Balans: {formatNum(user.active_tokens)} tok
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t('btn_logout')}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="w-full min-h-[44px] py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-teal-600 hover:from-blue-700 hover:to-teal-700 rounded-xl transition-colors cursor-pointer"
            >
              {t('btn_login_register')}
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-12 lg:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => handleNavClick('catalog')}
              className="lg:hidden inline-flex items-center gap-1.5 text-base font-bold tracking-tight text-slate-900 shrink-0 cursor-pointer"
              aria-label="AeroX"
            >
              <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-600 via-teal-500 to-emerald-500 flex items-center justify-center text-white">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              <span className="hidden xs:inline sm:inline">AeroX</span>
            </button>
            <p className="hidden lg:block text-sm font-semibold text-slate-800 truncate">
              {getHeaderTitle()}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div
              className="inline-flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5"
              role="group"
              aria-label="Language"
            >
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLang(opt.code)}
                  className={`px-2 py-1 text-[11px] font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap min-h-[28px] ${
                    lang === opt.code
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {user || fbAccount ? (
              <button
                type="button"
                onClick={() => handleNavClick('ledger')}
                className="min-h-[34px] px-3 py-1.5 text-xs font-mono font-bold text-blue-800 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
              >
                {formatNum(totalBalance)} tok
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="min-h-[34px] px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-teal-600 hover:from-blue-700 hover:to-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('btn_login')}
              </button>
            )}
          </div>
        </header>

        {/* Quick secondary pill bar on mobile/tablet to reach new AeroX 2.0 tabs easily */}
        <div className="lg:hidden bg-white border-b border-slate-200/80 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
          {(['store', 'studio', 'duel', 'showcase', 'orders', 'withdraw'] as const).map((k) => {
            const item = NAV_ITEMS.find((n) => n.key === k)!;
            const active = activeTab === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => handleNavClick(k)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {getNavShort(item)}
              </button>
            );
          })}
        </div>

        <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8">
          {activeTab === 'catalog' && (
            <div className="space-y-6">
              {/* Compact AeroX 2.0 Highlight Banner inside original Catalog */}
              <div className="bg-white border border-blue-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700">
                    <Database className="w-3.5 h-3.5" />
                    Yangilanish: Firebase Firestore + AeroX Studio + Duel + Showcase
                  </div>
                  <p className="text-xs text-slate-600">
                    Barcha ma’lumotlar doimiy bulutli bazada saqlanadi. Model Router, Live Preview, Duel Arena va B2B Buyurtma bo‘limlari qo‘shildi.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleNavClick('store')}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-xl cursor-pointer"
                  >
                    Token do‘koni
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('studio')}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 rounded-xl cursor-pointer"
                  >
                    AeroX Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('duel')}
                    className="px-3 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-xl cursor-pointer"
                  >
                    Duel Arena
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('orders')}
                    className="px-3 py-2 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-xl cursor-pointer"
                  >
                    Buyurtma
                  </button>
                </div>
              </div>

              <CatalogView
                modules={localizedModules}
                user={user}
                onSelectModule={handleSelectModule}
                onOpenTopup={() => handleNavClick('store')}
                onOpenAuth={() => (fbAccount ? handleNavClick('store') : setAuthOpen(true))}
                onOpenHalls={() => handleNavClick('referrals')}
              />
            </div>
          )}

          {activeTab === 'runner' && (
            <AiRunnerView
              modules={localizedModules}
              selectedModuleId={selectedModuleId}
              onSelectModule={setSelectedModuleId}
              user={user}
              onUserUpdate={setUser}
              onOpenAuth={() => setAuthOpen(true)}
              onOpenTopup={() => handleNavClick('ledger')}
            />
          )}

          {(() => {
            const currentGate =
              activeTab !== 'catalog' &&
              activeTab !== 'runner' &&
              activeTab !== 'referrals' &&
              activeTab !== 'vault-console'
                ? siteGates[activeTab as SiteGateSectionId]
                : undefined;
            if (currentGate?.locked && !unlockedGates[currentGate.sectionId]) {
              return (
                <SectionGateLock
                  gate={currentGate}
                  isAdmin={Boolean(
                    fbAccount?.role === 'ADMIN' || isVerifiedAdminEmail(auth.currentUser)
                  )}
                  onUnlocked={() =>
                    setUnlockedGates((prev) => ({ ...prev, [currentGate.sectionId]: true }))
                  }
                />
              );
            }
            return null;
          })()}

          {activeTab === 'studio' && (!siteGates.studio?.locked || unlockedGates.studio) && (
            <StudioView
              account={fbAccount}
              onAccountUpdate={setFbAccount}
              onOpenAuth={() => setAuthOpen(true)}
              onOpenWallet={() => handleNavClick('ledger')}
              onOpenShowcaseItem={(id) => {
                setHighlightShowcaseId(id);
                handleNavClick('showcase');
              }}
              preset={studioPreset}
              onPresetConsumed={() => setStudioPreset(null)}
            />
          )}

          {activeTab === 'store' && (!siteGates.store?.locked || unlockedGates.store) && (
            <TokenStoreView
              account={fbAccount}
              onOpenAuth={() => setAuthOpen(true)}
              onLaunchCreation={(item) => {
                setStudioPreset(item);
                handleNavClick('studio');
              }}
            />
          )}

          {activeTab === 'duel' && (!siteGates.duel?.locked || unlockedGates.duel) && (
            <DuelArenaView
              account={fbAccount}
              onAccountUpdate={setFbAccount}
              onOpenAuth={() => setAuthOpen(true)}
            />
          )}

          {activeTab === 'showcase' && (!siteGates.showcase?.locked || unlockedGates.showcase) && (
            <ShowcaseView
              account={fbAccount}
              highlightedId={highlightShowcaseId}
              onClearHighlight={() => setHighlightShowcaseId(null)}
              onOpenAuth={() => setAuthOpen(true)}
            />
          )}

          {activeTab === 'orders' && (!siteGates.orders?.locked || unlockedGates.orders) && (
            <CustomOrdersView account={fbAccount} onOpenAuth={() => setAuthOpen(true)} />
          )}

          {activeTab === 'ledger' && (!siteGates.ledger?.locked || unlockedGates.ledger) && (
            <div className="space-y-6">
              {/* Firestore Dual-Balance & Webhook Security Summary Strip */}
              <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    Firebase Dual Balance (promo_tokens / paid_tokens)
                  </div>
                  {webhooks && (
                    <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-mono">
                      {(['payme', 'click', 'stripe'] as const).map((gw) => (
                        <span
                          key={gw}
                          className={`px-2 py-0.5 rounded border uppercase font-semibold ${
                            webhooks[gw]
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-slate-50 border-slate-200 text-slate-500'
                          }`}
                        >
                          {gw}: {webhooks[gw] ? 'READY' : 'LOCKED'}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {fbAccount ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                      <div className="font-mono text-emerald-700">promo_tokens</div>
                      <div className="text-lg font-mono font-bold text-slate-900 tabular-nums">
                        {formatNum(fbAccount.promoTokens)} tok
                      </div>
                      <div className="text-[11px] text-slate-500">Bonus / duel · yechilmaydi</div>
                    </div>
                    <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200">
                      <div className="font-mono text-blue-700">paid_tokens</div>
                      <div className="text-lg font-mono font-bold text-slate-900 tabular-nums">
                        {formatNum(fbAccount.paidTokens)} tok
                      </div>
                      <div className="text-[11px] text-slate-500">Tasdiqlangan to‘lov</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="font-mono text-slate-600">Firebase ID / XP</div>
                      <div className="text-lg font-mono font-bold text-slate-900 tabular-nums">
                        #{fbAccount.publicId} · {fbAccount.xp} XP
                      </div>
                      <div className="text-[11px] text-slate-500">Streak: {fbAccount.streak} kun</div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
                    <span>
                      Studio, Duel, Showcase va Buyurtmalarning doimiy bulutli balansi uchun hisob oching yoki ID bilan kiring (+50 promo_tokens bonus).
                    </span>
                    <button
                      type="button"
                      onClick={() => setAuthOpen(true)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shrink-0 cursor-pointer"
                    >
                      Hisob ochish / ID
                    </button>
                  </div>
                )}
              </div>

              {user || !fbAccount || showLegacyPanels ? (
                <LedgerView
                  user={user}
                  paymentSettings={paymentSettings}
                  tokenPackages={tokenPackages}
                  onUserUpdate={setUser}
                  onOpenAuth={() => setAuthOpen(true)}
                  onLogout={handleLogout}
                />
              ) : (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setShowLegacyPanels(true)}
                    className="text-xs font-medium text-slate-500 hover:text-blue-600 underline underline-offset-4 cursor-pointer"
                  >
                    Eski email balansi va to‘lov tarixini ochish (ixtiyoriy)
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'referrals' && (
            <ReferralView
              user={user}
              onOpenAuth={() => setAuthOpen(true)}
              onEnterHallModule={handleSelectModule}
            />
          )}

          {activeTab === 'withdraw' && (!siteGates.withdraw?.locked || unlockedGates.withdraw) && (
            <div className="space-y-6">
              <CardWithdrawPanel
                account={fbAccount}
                onAccountUpdate={setFbAccount}
                onOpenAuth={() => setAuthOpen(true)}
              />
              {user || !fbAccount || showLegacyPanels ? (
                <WithdrawView user={user} onUserUpdate={setUser} onOpenAuth={() => setAuthOpen(true)} />
              ) : (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setShowLegacyPanels(true)}
                    className="text-xs font-medium text-slate-500 hover:text-blue-600 underline underline-offset-4 cursor-pointer"
                  >
                    Eski email hisobidan yechish bo‘limini ochish (ixtiyoriy)
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'vault-console' && getAdminToken() && (
            <div className="space-y-8">
              <AdminView
                user={user}
                onUserUpdate={setUser}
                onMetaChanged={refreshMeta}
                onLocked={() => handleNavClick('catalog')}
              />
              {fbAccount && (fbAccount.role === 'ADMIN' || isVerifiedAdminEmail(auth.currentUser)) && (
                <AdminConsoleView
                  account={fbAccount}
                  onRefreshAccount={refreshFbAccount}
                  onGatesChanged={setSiteGates}
                />
              )}
            </div>
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white px-4 lg:px-8 py-4 pb-20 lg:pb-4">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center">
              {t('footer_brand')}
              <button
                type="button"
                onClick={handleHiddenDotClick}
                aria-label="."
                className="inline-block w-3 h-4 leading-4 text-left text-slate-500 focus:outline-none cursor-default"
              >
                .
              </button>
            </span>
            <span className="tabular-nums">{t('footer_rate')}</span>
          </div>
        </footer>
      </div>

      {/* Original compact 5-icon Mobile Bottom Tab Bar */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 h-14">
          {mobileQuickItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.key)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
                  active ? item.mobileActiveText : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" strokeWidth={active ? 2.4 : 1.8} />
                <span
                  className={`text-[10px] leading-none truncate max-w-full px-0.5 ${
                    active ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {getNavShort(item)}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <AuthModal
        open={authOpen}
        hasAdmin={true}
        currentUser={user}
        currentFbAccount={fbAccount}
        onClose={() => setAuthOpen(false)}
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          if (loggedInUser.email) setLastEmail(loggedInUser.email);
          refreshMeta();
        }}
        onFirebaseSuccess={(acc) => {
          if (acc.email) setLastEmail(acc.email);
          setFbAccount(acc);
        }}
      />

      <AdminGateModal
        open={adminGateOpen}
        passcodeConfigured={adminPasscodeConfigured}
        onClose={() => setAdminGateOpen(false)}
        onUnlocked={() => {
          setAdminGateOpen(false);
          setAdminPasscodeConfigured(true);
          setActiveTab('vault-console');
        }}
      />
    </div>
  );
}
