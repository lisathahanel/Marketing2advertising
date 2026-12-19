import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bot,
  Briefcase,
  CheckCircle2,
  ChartLine,
  Download,
  ExternalLink,
  Film,
  Gamepad2,
  Globe2,
  Grid2X2,
  Info,
  Mail,
  Menu,
  Phone,
  PlaySquare,
  Radio,
  Tv,
  Wallet,
  X,
} from 'lucide-react';
import { MENU_LINKS, MenuIconKey } from '../data/menuLinks';
import { SUITES, SuiteId } from '../data/tools';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface AppMenuProps {
  activeSuiteId: SuiteId;
  onSelectSuite: (suiteId: SuiteId) => void;
}

function renderLinkIcon(key: MenuIconKey) {
  const cls = 'h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0';
  switch (key) {
    case 'tv':
      return <Tv className={cls} />;
    case 'film':
      return <Film className={cls} />;
    case 'apps':
      return <Grid2X2 className={cls} />;
    case 'bot':
      return <Bot className={cls} />;
    case 'mail':
      return <Mail className={cls} />;
    case 'gamepad':
      return <Gamepad2 className={cls} />;
    case 'briefcase':
      return <Briefcase className={cls} />;
    case 'video':
      return <PlaySquare className={cls} />;
    case 'radio':
      return <Radio className={cls} />;
    case 'chart-line':
      return <ChartLine className={cls} />;
    case 'wallet':
      return <Wallet className={cls} />;
    case 'globe':
      return <Globe2 className={cls} />;
    case 'info':
      return <Info className={cls} />;
    case 'phone':
      return <Phone className={cls} />;
  }
}

export default function AppMenu({ activeSuiteId, onSelectSuite }: AppMenuProps) {
  const [open, setOpen] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    if (!open && !showInstallGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setShowInstallGuide(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, showInstallGuide]);

  // Prevent background page scroll while drawer is open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const handleInstallClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        setOpen(false);
      }
      return;
    }
    setOpen(false);
    setShowInstallGuide(true);
  };

  const exploreLinks = MENU_LINKS.filter((l) => l.category === 'explore');
  const companyLinks = MENU_LINKS.filter((l) => l.category === 'company');

  const drawerOverlay =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
          >
            <nav
              id="main-navigation-drawer"
              aria-label="Site Menu"
              data-testid="site-menu-drawer"
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full max-w-sm flex-col bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 shadow-2xl"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3.5 shrink-0">
                <div>
                  <p className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Menu
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Apps, channels, utilities & support
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close navigation menu"
                  data-testid="close-menu-btn"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
                {/* Install App Card */}
                {!isInstalled ? (
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    data-testid="menu-install-app-btn"
                    className="flex w-full min-h-[48px] items-center justify-between gap-3 rounded-xl bg-teal-700 px-4 py-3 text-left text-white shadow-sm hover:bg-teal-800 active:bg-teal-900 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 shrink-0">
                        <Download className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold leading-tight">Install App</p>
                        <p className="text-xs text-teal-100 truncate">
                          {isInstallable
                            ? 'Add to home screen for offline use'
                            : isIOS
                              ? 'Tap for iPhone / iPad install steps'
                              : 'Add to device home screen or desktop'}
                        </p>
                      </div>
                    </div>
                  </button>
                ) : (
                  <div className="flex items-center gap-2.5 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 px-3.5 py-2.5 text-xs font-medium text-teal-800 dark:text-teal-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>App installed on this device</span>
                  </div>
                )}

                {/* Channels & Tools Links */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Channels & Tools
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {exploreLinks.map((item) => (
                      <a
                        key={item.id}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setOpen(false)}
                        className="flex min-h-[46px] items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 hover:border-teal-600 hover:bg-white dark:hover:bg-slate-900 transition-colors"
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          {renderLinkIcon(item.icon)}
                          <span className="truncate">{item.label}</span>
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>

                {/* Mobile Quick Suite Switcher */}
                <div className="space-y-2 lg:hidden">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Tool Suites
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SUITES.map((suite) => {
                      const active = suite.id === activeSuiteId;
                      return (
                        <button
                          key={suite.id}
                          type="button"
                          onClick={() => {
                            onSelectSuite(suite.id);
                            setOpen(false);
                          }}
                          className={`min-h-[44px] rounded-xl px-3 py-2 text-xs font-semibold text-left transition-colors ${
                            active
                              ? 'bg-teal-700 text-white'
                              : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {suite.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Company Links */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Information
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {companyLinks.map((item) => (
                      <a
                        key={item.id}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setOpen(false)}
                        className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-teal-600 transition-colors"
                      >
                        {renderLinkIcon(item.icon)}
                        <span>{item.label}</span>
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </nav>
          </div>,
          document.body
        )
      : null;

  const installModalOverlay =
    showInstallGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
            onClick={() => setShowInstallGuide(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="install-guide-title"
              data-testid="install-guide-modal"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xl space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="install-guide-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-white"
                >
                  Install marketing2advertising App
                </h2>
                <button
                  type="button"
                  onClick={() => setShowInstallGuide(false)}
                  aria-label="Close install guide"
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300 list-decimal pl-4">
                  <li>
                    Tap the <strong>Share</strong> icon in your Safari toolbar.
                  </li>
                  <li>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong>Add</strong> in the top-right corner to launch full-screen.
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300 list-decimal pl-4">
                  <li>
                    Open your browser menu (three dots) or the install icon in the address bar.
                  </li>
                  <li>
                    Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </li>
                  <li>
                    Launch marketing2advertising directly from your device home screen or desktop.
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                className="w-full min-h-[42px] rounded-lg bg-teal-700 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Got it
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div className="flex items-center gap-1.5">
        {!isInstalled && (
          <button
            type="button"
            onClick={handleInstallClick}
            data-testid="header-install-app-btn"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Install App</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="main-navigation-drawer"
          aria-label="Open navigation menu"
          data-testid="open-menu-btn"
          className="inline-flex min-h-[38px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Menu className="h-4 w-4" />
          <span>Menu</span>
        </button>
      </div>

      {drawerOverlay}
      {installModalOverlay}
    </>
  );
}
