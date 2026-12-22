import { useState, useEffect, useCallback } from 'react';
import {
  LayoutGrid,
  MessageSquareCode,
  Wallet,
  Trophy,
  ArrowDownToLine,
  LogOut,
  Sparkles,
} from 'lucide-react';
import {
  AI_MODULES,
  formatNum,
  type AiModuleSpec,
  type PaymentSettings,
  type PublicUser,
  type TokenPackage,
} from './shared/catalog';
import { apiFetch, getAdminToken, setAuthToken } from './lib/api';
import { LANG_OPTIONS, localizeModule, useI18n, type MessageKey } from './lib/i18n';
import { CatalogView } from './components/CatalogView';
import { AiRunnerView } from './components/AiRunnerView';
import { LedgerView } from './components/LedgerView';
import { ReferralView } from './components/ReferralView';
import { WithdrawView } from './components/WithdrawView';
import { AdminView } from './components/AdminView';
import { AuthModal } from './components/AuthModal';
import { AdminGateModal } from './components/AdminGateModal';

type TabKey = 'catalog' | 'runner' | 'ledger' | 'referrals' | 'withdraw' | 'vault-console';

const NAV_ITEMS: Array<{
  key: Exclude<TabKey, 'vault-console'>;
  labelKey: MessageKey;
  shortKey: MessageKey;
  activeClass: string;
  mobileActiveText: string;
  icon: typeof LayoutGrid;
}> = [
  {
    key: 'catalog',
    labelKey: 'nav_catalog',
    shortKey: 'nav_short_catalog',
    activeClass: 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-sm',
    mobileActiveText: 'text-blue-600',
    icon: LayoutGrid,
  },
  {
    key: 'runner',
    labelKey: 'nav_runner',
    shortKey: 'nav_short_runner',
    activeClass: 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm',
    mobileActiveText: 'text-indigo-600',
    icon: MessageSquareCode,
  },
  {
    key: 'ledger',
    labelKey: 'nav_ledger',
    shortKey: 'nav_short_ledger',
    activeClass: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm',
    mobileActiveText: 'text-emerald-600',
    icon: Wallet,
  },
  {
    key: 'referrals',
    labelKey: 'nav_referrals',
    shortKey: 'nav_short_halls',
    activeClass: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm',
    mobileActiveText: 'text-amber-600',
    icon: Trophy,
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

const TAB_TITLE_KEYS: Record<TabKey, MessageKey> = {
  catalog: 'title_catalog',
  runner: 'title_runner',
  ledger: 'title_ledger',
  referrals: 'title_referrals',
  withdraw: 'title_withdraw',
  'vault-console': 'title_admin',
};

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
  const [adminPasscodeConfigured, setAdminPasscodeConfigured] = useState<boolean>(true);
  const [authOpen, setAuthOpen] = useState<boolean>(false);
  const [adminGateOpen, setAdminGateOpen] = useState<boolean>(false);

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
  }, [refreshMeta]);

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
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

  const localizedModules = modules.map((m) => localizeModule(m, lang));

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-900 flex">
      {/* Desktop Sidebar — Admin panel is completely hidden */}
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

        <nav className="flex-1 p-3.5 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.key)}
                className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 text-sm font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? item.activeClass
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {t(item.labelKey)}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200/80 space-y-3">
          {user ? (
            <>
              <div className="p-3 rounded-xl bg-gradient-to-br from-slate-50 to-blue-50/60 border border-slate-200/80 space-y-0.5 min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">{user.name}</p>
                <p className="text-xs font-mono text-slate-500 truncate">{user.email}</p>
                <p className="text-xs font-mono text-slate-600 tabular-nums">ID: {user.public_id}</p>
                <p className="text-sm font-mono font-bold text-blue-700 tabular-nums pt-1">
                  {formatNum(user.active_tokens)} tok
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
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
        {/* Compact sticky top header: 48px mobile / 64px desktop */}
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
              {t(TAB_TITLE_KEYS[activeTab])}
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

            {user ? (
              <button
                type="button"
                onClick={() => handleNavClick('ledger')}
                className="min-h-[34px] px-3 py-1.5 text-xs font-mono font-bold text-blue-800 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
              >
                {formatNum(user.active_tokens)} tok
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

        <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8">
          {activeTab === 'catalog' && (
            <CatalogView
              modules={localizedModules}
              user={user}
              onSelectModule={handleSelectModule}
              onOpenTopup={() => handleNavClick('ledger')}
              onOpenAuth={() => setAuthOpen(true)}
              onOpenHalls={() => handleNavClick('referrals')}
            />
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
          {activeTab === 'ledger' && (
            <LedgerView
              user={user}
              paymentSettings={paymentSettings}
              tokenPackages={tokenPackages}
              onUserUpdate={setUser}
              onOpenAuth={() => setAuthOpen(true)}
              onLogout={handleLogout}
            />
          )}
          {activeTab === 'referrals' && (
            <ReferralView
              user={user}
              onOpenAuth={() => setAuthOpen(true)}
              onEnterHallModule={handleSelectModule}
            />
          )}
          {activeTab === 'withdraw' && (
            <WithdrawView user={user} onUserUpdate={setUser} onOpenAuth={() => setAuthOpen(true)} />
          )}
          {activeTab === 'vault-console' && getAdminToken() && (
            <AdminView
              user={user}
              onUserUpdate={setUser}
              onMetaChanged={refreshMeta}
              onLocked={() => handleNavClick('catalog')}
            />
          )}
        </main>

        {/* Footer leaves breathing room above mobile bottom nav bar */}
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

      {/* Fixed Mobile Bottom Tab Bar — 56px height + safe-area inset (48+56=104px, ~12.8% of 812px phone) */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 h-14">
          {NAV_ITEMS.map((item) => {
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
                <span className={`text-[10px] leading-none truncate max-w-full px-0.5 ${active ? 'font-bold' : 'font-medium'}`}>
                  {t(item.shortKey)}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <AuthModal
        open={authOpen}
        hasAdmin={true}
        onClose={() => setAuthOpen(false)}
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          refreshMeta();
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
