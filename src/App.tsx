import { useCallback, useEffect, useState } from 'react';
import {
  Sparkles,
  LayoutGrid,
  Swords,
  Globe,
  Briefcase,
  Wallet,
  LogOut,
  Shield,
} from 'lucide-react';
import { formatNum, type PrivateUserAccount } from './shared/catalog';
import {
  auth,
  ensureUserRecords,
  fetchUserAccount,
  isVerifiedAdminEmail,
  onAuthStateChanged,
  signOutFirebase,
  testConnection,
} from './lib/firebase';
import { LANG_OPTIONS, useI18n } from './lib/i18n';
import { StudioView } from './components/StudioView';
import { ModulesGridView } from './components/ModulesGridView';
import { DuelArenaView } from './components/DuelArenaView';
import { ShowcaseView } from './components/ShowcaseView';
import { CustomOrdersView } from './components/CustomOrdersView';
import { WalletView } from './components/WalletView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { AuthModal } from './components/AuthModal';

type TabKey = 'studio' | 'modules' | 'duel' | 'showcase' | 'orders' | 'wallet' | 'admin-vault';

interface NavItem {
  key: Exclude<TabKey, 'admin-vault'>;
  uz: string;
  ru: string;
  en: string;
  shortUz: string;
  shortRu: string;
  shortEn: string;
  icon: typeof Sparkles;
}

const NAV_ITEMS: NavItem[] = [
  {
    key: 'studio',
    uz: 'AeroX Studio',
    ru: 'AeroX Studio',
    en: 'AeroX Studio',
    shortUz: 'Studio',
    shortRu: 'Studio',
    shortEn: 'Studio',
    icon: Sparkles,
  },
  {
    key: 'modules',
    uz: 'AI Modullar',
    ru: 'AI Модули',
    en: 'AI Modules',
    shortUz: 'Modullar',
    shortRu: 'Модули',
    shortEn: 'Modules',
    icon: LayoutGrid,
  },
  {
    key: 'duel',
    uz: 'AI Duel Arena',
    ru: 'AI Дуэль Арена',
    en: 'AI Duel Arena',
    shortUz: 'Duel',
    shortRu: 'Дуэль',
    shortEn: 'Duel',
    icon: Swords,
  },
  {
    key: 'showcase',
    uz: 'Showcase Galereya',
    ru: 'Галерея Showcase',
    en: 'Showcase Gallery',
    shortUz: 'Showcase',
    shortRu: 'Галерея',
    shortEn: 'Showcase',
    icon: Globe,
  },
  {
    key: 'orders',
    uz: 'Buyurtma berish',
    ru: 'Заказать AI',
    en: 'Custom Orders',
    shortUz: 'Buyurtma',
    shortRu: 'Заказ',
    shortEn: 'Orders',
    icon: Briefcase,
  },
  {
    key: 'wallet',
    uz: 'Hamyon & Ledger',
    ru: 'Кошелёк и Ledger',
    en: 'Wallet & Ledger',
    shortUz: 'Hamyon',
    shortRu: 'Кошелёк',
    shortEn: 'Wallet',
    icon: Wallet,
  },
];

export default function App() {
  const { lang, setLang } = useI18n();
  const [activeTab, setActiveTab] = useState<TabKey>('studio');
  const [account, setAccount] = useState<PrivateUserAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [highlightShowcaseId, setHighlightShowcaseId] = useState<string | null>(null);
  const [adminToast, setAdminToast] = useState<string | null>(null);

  useEffect(() => {
    testConnection().catch(() => {});
    const params = new URLSearchParams(window.location.search);
    const sc = params.get('showcase');
    if (sc) {
      setHighlightShowcaseId(sc);
      setActiveTab('showcase');
    }

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const acc = await ensureUserRecords(fbUser);
          setAccount(acc);
        } catch {
          setAccount(null);
        }
      } else {
        setAccount(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const refreshAccount = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const fresh = await fetchUserAccount(auth.currentUser.uid);
      if (fresh) setAccount(fresh);
    } catch {
      // ignore
    }
  }, []);

  async function handleLogout() {
    await signOutFirebase();
    setAccount(null);
    if (activeTab === 'admin-vault') setActiveTab('studio');
  }

  function handleHiddenDotClick() {
    const isAdmin =
      account?.role === 'ADMIN' || isVerifiedAdminEmail(auth.currentUser);
    if (isAdmin && account) {
      setActiveTab('admin-vault');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (!account) {
      setAuthOpen(true);
    } else {
      setAdminToast('Ushbu bo‘lim faqat tasdiqlangan RBAC ADMIN hisobiga ochiladi.');
      setTimeout(() => setAdminToast(null), 2600);
    }
  }

  function navLabel(item: NavItem) {
    return lang === 'ru' ? item.ru : lang === 'en' ? item.en : item.uz;
  }

  function navShort(item: NavItem) {
    return lang === 'ru' ? item.shortRu : lang === 'en' ? item.shortEn : item.shortUz;
  }

  const totalTokens = account ? account.promoTokens + account.paidTokens : 0;

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex">
      {/* Desktop Linear-style Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#09090B] border-r border-[#27272A]">
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#27272A]">
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-zinc-100 cursor-pointer"
          >
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white">
              <Sparkles className="w-3.5 h-3.5" />
            </span>
            AeroX
            <span className="text-[10px] font-mono text-indigo-300 bg-indigo-500/10 border border-indigo-500/25 px-1.5 py-0.5 rounded">
              2.0
            </span>
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveTab(item.key);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-xl transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#18181B] text-white border border-[#27272A]'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-[#111114] border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-400' : 'text-zinc-500'}`} />
                {navLabel(item)}
              </button>
            );
          })}
          {activeTab === 'admin-vault' && (
            <button
              type="button"
              className="w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-xl bg-violet-500/15 text-violet-200 border border-violet-500/30"
            >
              <Shield className="w-4 h-4 shrink-0" />
              Admin Vault
            </button>
          )}
        </nav>

        <div className="p-3.5 border-t border-[#27272A] space-y-2.5">
          {account ? (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('wallet')}
                className="w-full text-left p-3 rounded-xl bg-[#111114] border border-[#27272A] hover:border-zinc-600 transition-colors cursor-pointer space-y-1"
              >
                <div className="text-xs font-semibold text-zinc-100 truncate">{account.name}</div>
                <div className="text-[11px] font-mono text-zinc-500 tabular-nums">
                  ID: {account.publicId} · {account.xp} XP
                </div>
                <div className="flex items-center justify-between pt-1 text-[11px] font-mono tabular-nums">
                  <span className="text-emerald-400">{formatNum(account.promoTokens)} promo</span>
                  <span className="text-indigo-400">{formatNum(account.paidTokens)} paid</span>
                </div>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs text-zinc-400 hover:text-zinc-100 bg-[#111114] border border-[#27272A] rounded-xl cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Chiqish
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={!authReady}
              onClick={() => setAuthOpen(true)}
              className="w-full min-h-[42px] py-2 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 rounded-xl disabled:opacity-50 cursor-pointer"
            >
              Google orqali kirish
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-12 lg:h-16 bg-[#09090B]/90 backdrop-blur-md border-b border-[#27272A] px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('studio')}
              className="lg:hidden inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-100 cursor-pointer shrink-0"
            >
              <span className="w-6 h-6 rounded-md bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              AeroX
            </button>
            <span className="hidden lg:inline-block text-sm font-medium text-zinc-300 truncate">
              {activeTab === 'admin-vault'
                ? 'Admin Vault / 500k Reserve'
                : navLabel(NAV_ITEMS.find((i) => i.key === activeTab) ?? NAV_ITEMS[0])}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center bg-[#111114] border border-[#27272A] rounded-lg p-0.5">
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLang(opt.code)}
                  className={`px-2 py-1 text-[11px] font-mono rounded-md transition-colors cursor-pointer ${
                    lang === opt.code
                      ? 'bg-[#27272A] text-white'
                      : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {account ? (
              <button
                type="button"
                onClick={() => setActiveTab('wallet')}
                className="px-2.5 py-1.5 text-xs font-mono bg-[#111114] border border-[#27272A] text-indigo-300 rounded-lg tabular-nums cursor-pointer"
              >
                {formatNum(totalTokens)} tok
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg cursor-pointer"
              >
                Kirish
              </button>
            )}
          </div>
        </header>

        {adminToast && (
          <div className="mx-3 sm:mx-6 lg:mx-8 mt-3 px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
            {adminToast}
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-7">
          {activeTab === 'studio' && (
            <StudioView
              account={account}
              onAccountUpdate={setAccount}
              onOpenAuth={() => setAuthOpen(true)}
              onOpenWallet={() => setActiveTab('wallet')}
              onOpenShowcaseItem={(id) => {
                setHighlightShowcaseId(id);
                setActiveTab('showcase');
              }}
            />
          )}
          {activeTab === 'modules' && (
            <ModulesGridView onLaunchStudio={() => setActiveTab('studio')} />
          )}
          {activeTab === 'duel' && (
            <DuelArenaView
              account={account}
              onAccountUpdate={setAccount}
              onOpenAuth={() => setAuthOpen(true)}
            />
          )}
          {activeTab === 'showcase' && (
            <ShowcaseView
              account={account}
              highlightedId={highlightShowcaseId}
              onClearHighlight={() => setHighlightShowcaseId(null)}
              onOpenAuth={() => setAuthOpen(true)}
            />
          )}
          {activeTab === 'orders' && (
            <CustomOrdersView account={account} onOpenAuth={() => setAuthOpen(true)} />
          )}
          {activeTab === 'wallet' && (
            <WalletView
              account={account}
              onOpenAuth={() => setAuthOpen(true)}
              onLogout={handleLogout}
            />
          )}
          {activeTab === 'admin-vault' &&
            account &&
            (account.role === 'ADMIN' || isVerifiedAdminEmail(auth.currentUser)) && (
              <AdminConsoleView account={account} onRefreshAccount={refreshAccount} />
            )}
        </main>

        {/* Footer with discrete RBAC admin dot (".") */}
        <footer className="border-t border-[#27272A] bg-[#09090B] px-4 lg:px-8 py-4 pb-20 lg:pb-4">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-zinc-500">
            <span className="inline-flex items-center">
              AeroX 2.0 AI-SaaS & Studio Ecosystem
              <button
                type="button"
                onClick={handleHiddenDotClick}
                aria-label="."
                className="inline-block w-3 h-4 leading-4 text-left text-zinc-500 focus:outline-none cursor-default"
              >
                .
              </button>
            </span>
            <span className="font-mono tabular-nums">
              1 token = 1,250 UZS · Firebase Firestore + SHA-256 Ledger
            </span>
          </div>
        </footer>
      </div>

      {/* Compact Mobile Bottom Navigation Bar (56px height) */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#09090B]/95 backdrop-blur-md border-t border-[#27272A] pb-[env(safe-area-inset-bottom)]"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-6 h-14">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveTab(item.key);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer ${
                  active ? 'text-indigo-400' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={active ? 2.3 : 1.7} />
                <span className="text-[9px] leading-none truncate max-w-full px-0.5">
                  {navShort(item)}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={(acc) => setAccount(acc)}
      />
    </div>
  );
}
