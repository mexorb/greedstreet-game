// Game Shell Layout
import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Gamepad2,
  Settings,
  User,
  LogOut,
  X,
  Sun,
  Moon,
  Contrast,
  Menu,
  Play,
  ChevronDown,
  BookOpen,
  Compass,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { useAuth } from '../../hooks/useAuth';
import { useAppTheme, type AppThemeMode } from '../../services/appTheme';
import clsx from 'clsx';

const HOW_TO_PLAY_SECTION = { label: 'How to Play', id: 'how-to-play' };
const EXPLORE_SECTIONS = [
  { label: 'Features', id: 'features' },
  { label: 'About', id: 'about' },
  { label: 'FAQ', id: 'faq' },
];
const EXPLORE_IDS = EXPLORE_SECTIONS.map((s) => s.id);
// Order matches the section order on the Home page so scroll-spy picks the last section passed.
const TRACKED_SECTION_IDS = ['how-to-play', 'features', 'about', 'faq'];

const scrollBehavior = (): ScrollBehavior =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth';

export function Layout({ children }: { children?: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const currentGameId = useGameStore((s) => s.currentGameId);
  const { user, isAuthenticated, guestLogin, logout } = useAuth();
  const [appTheme, setAppTheme] = useAppTheme();
  const cycleAppTheme = () => {
    const order: AppThemeMode[] = ['dark', 'light', 'amoled'];
    const next = order[(order.indexOf(appTheme) + 1) % order.length];
    setAppTheme(next);
  };
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const exploreRef = useRef<HTMLDivElement | null>(null);
  const exploreButtonRef = useRef<HTMLButtonElement | null>(null);
  const mobileToggleRef = useRef<HTMLButtonElement | null>(null);
  const [guestName, setGuestName] = useState(() => user?.username || '');
  const [activeSection, setActiveSection] = useState<string>(() =>
    location.pathname === '/' && location.hash ? location.hash.slice(1) : ''
  );
  const manualScrollUntilRef = useRef<number>(0);
  const desktopNavRef = useRef<HTMLElement | null>(null);
  const [pillRect, setPillRect] = useState<{ left: number; width: number } | null>(null);
  const isInGameRoute = location.pathname.startsWith('/game/');

  useEffect(() => {
    setMobileMenuOpen(false);
    setExploreOpen(false);
    if (location.pathname !== '/') {
      setActiveSection('');
    } else if (location.hash) {
      setActiveSection(location.hash.slice(1));
    } else {
      setActiveSection('');
    }
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (location.pathname !== '/' || !location.hash) return;
    const id = location.hash.slice(1);
    const el = document.getElementById(id);
    if (el) {
      manualScrollUntilRef.current = Date.now() + 900;
      el.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    }
  }, [location.pathname, location.hash]);

  // Scroll-spy so the colored pill glides across Home / About / Features / How to Play / Editions / FAQ.
  // Throttled to one measurement per animation frame to avoid layout thrash while scrolling.
  useEffect(() => {
    if (location.pathname !== '/' || typeof window === 'undefined') return;
    let frame = 0;
    const updateActiveFromScroll = () => {
      frame = 0;
      if (Date.now() < manualScrollUntilRef.current) return;
      if (window.scrollY < 160) {
        setActiveSection('');
        return;
      }
      const headerOffset = 140;
      let current = '';
      for (const id of TRACKED_SECTION_IDS) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= headerOffset) {
          current = id;
        }
      }
      setActiveSection(current);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(updateActiveFromScroll);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        mobileToggleRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const closeExplore = useCallback((restoreFocus: boolean) => {
    setExploreOpen(false);
    if (restoreFocus) exploreButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!exploreOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeExplore(true);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (exploreRef.current && !exploreRef.current.contains(e.target as Node)) closeExplore(false);
    };
    const onFocusIn = (e: FocusEvent) => {
      if (exploreRef.current && !exploreRef.current.contains(e.target as Node)) closeExplore(false);
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [exploreOpen, closeExplore]);

  const handleHomeNavigate = (e?: React.MouseEvent) => {
    setMobileMenuOpen(false);
    if (location.pathname === '/') {
      e?.preventDefault();
      manualScrollUntilRef.current = Date.now() + 900;
      setActiveSection('');
      if (location.hash) {
        navigate('/', { replace: true });
      }
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior: scrollBehavior() });
      }
    }
  };

  const handleSectionNavigate = (sectionId: string) => {
    setMobileMenuOpen(false);
    setExploreOpen(false);
    if (location.pathname === '/') {
      manualScrollUntilRef.current = Date.now() + 900;
      setActiveSection(sectionId);
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
      }
      navigate(`/#${sectionId}`, { replace: true });
      return;
    }
    navigate(`/#${sectionId}`);
  };

  // Measure active link inside desktop pill bar so the colored pill glides smoothly across all tabs.
  // Must stay before conditional early returns so React hook count never changes on route switches.
  useEffect(() => {
    if (isInGameRoute) return;
    const navEl = desktopNavRef.current;
    if (!navEl) return;
    const measure = () => {
      const activeEl = navEl.querySelector<HTMLElement>('.gs-nav-pill-active');
      if (activeEl && activeEl.offsetWidth > 0) {
        setPillRect({
          left: activeEl.getBoundingClientRect().left - navEl.getBoundingClientRect().left,
          width: activeEl.offsetWidth,
        });
      } else {
        setPillRect(null);
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [isInGameRoute, location.pathname, activeSection, currentGameId]);

  const basePrefix =
    (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';

  // Hash links would otherwise be rewritten by the router; move focus to <main> manually.
  const focusMainContent = (e: React.MouseEvent) => {
    e.preventDefault();
    const main = document.getElementById('main-content');
    main?.focus();
    main?.scrollIntoView?.({ block: 'start' });
  };

  // During active gameplay, let Game.tsx own the full viewport without extra chrome
  if (isInGameRoute) {
    return (
      <div className="gs-game-shell min-h-screen bg-[#071510] text-white">
        {children ?? <Outlet />}
      </div>
    );
  }

  const isSetupRoute = location.pathname === '/play' || location.pathname.startsWith('/play/');
  const onHome = location.pathname === '/';
  const howToPlayActive = onHome && activeSection === HOW_TO_PLAY_SECTION.id;
  const exploreActive = onHome && EXPLORE_IDS.includes(activeSection);
  const homeActive = onHome && !howToPlayActive && !exploreActive;

  return (
    <div className="gs-app-shell min-h-screen bg-[radial-gradient(ellipse_at_top,_#123524_0%,_#081710_55%,_#040c08_100%)] text-white flex flex-col">
      <a href="#main-content" className="gs-skip-link" onClick={focusMainContent}>
        Skip to main content
      </a>
      {/* Sleek Game Top Bar */}
      <header className="gs-app-header sticky top-0 z-40 border-b border-emerald-800/40 bg-[#07160f]/95">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <NavLink to="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-red-500 via-red-600 to-red-800 border-2 border-amber-300/80 shadow-lg shadow-red-900/40 flex items-center justify-center transform group-hover:scale-105 transition-transform">
              <span className="font-['Lilita_One',sans-serif] font-black text-amber-200 text-lg sm:text-xl tracking-tight">G</span>
            </div>
            <div>
              <span className="font-['Lilita_One',sans-serif] text-lg sm:text-xl font-black tracking-wider text-white block leading-none">
                GREEDSTREET
              </span>
              <span className="text-[9px] sm:text-[10px] uppercase tracking-[0.2em] text-amber-300/80 font-semibold">
                Online Board Game
              </span>
            </div>
          </NavLink>

          <nav
            ref={desktopNavRef}
            aria-label="Primary navigation"
            className="relative hidden lg:flex items-center gap-1 bg-emerald-950/60 border border-emerald-800/40 rounded-full p-1"
          >
            {pillRect && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-full bg-gradient-to-r from-red-600 to-red-700 shadow-md transition-[transform,width] duration-300 ease-out"
                style={{
                  transform: `translate3d(${pillRect.left}px, 0, 0)`,
                  width: `${pillRect.width}px`,
                }}
              />
            )}
            {(() => {
              const fallbackPill = !pillRect ? 'bg-gradient-to-r from-red-600 to-red-700 shadow-md' : '';
              const pillBase =
                'relative z-10 flex min-h-9 items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap';
              const pillIdle = 'text-emerald-100 hover:text-white hover:bg-emerald-900/40';
              const pillOn = `gs-nav-pill-active text-white ${fallbackPill}`;
              return (
                <>
                  <NavLink
                    to="/"
                    end
                    onClick={handleHomeNavigate}
                    aria-current={homeActive ? 'page' : undefined}
                    className={clsx(pillBase, homeActive ? pillOn : pillIdle)}
                  >
                    <Home className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Home</span>
                  </NavLink>
                  <a
                    href={`${basePrefix}#${HOW_TO_PLAY_SECTION.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      handleSectionNavigate(HOW_TO_PLAY_SECTION.id);
                    }}
                    aria-current={howToPlayActive ? 'location' : undefined}
                    className={clsx(pillBase, howToPlayActive ? pillOn : pillIdle)}
                  >
                    <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{HOW_TO_PLAY_SECTION.label}</span>
                  </a>
                  <div ref={exploreRef} className="relative z-10">
                    <button
                      ref={exploreButtonRef}
                      type="button"
                      aria-expanded={exploreOpen}
                      aria-controls="explore-menu"
                      onClick={() => setExploreOpen((open) => !open)}
                      className={clsx(pillBase, exploreActive ? pillOn : pillIdle)}
                    >
                      <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Explore</span>
                      <ChevronDown
                        aria-hidden="true"
                        className={clsx('w-3.5 h-3.5 transition-transform duration-200', exploreOpen && 'rotate-180')}
                      />
                    </button>
                    {exploreOpen && (
                      <ul
                        id="explore-menu"
                        className="gs-fade-in absolute left-0 top-full mt-2 w-48 list-none m-0 p-1.5 rounded-2xl border border-emerald-800/60 bg-[#07160f] shadow-xl"
                      >
                        {EXPLORE_SECTIONS.map((sec) => (
                          <li key={sec.id}>
                            <a
                              href={`${basePrefix}#${sec.id}`}
                              onClick={(e) => {
                                e.preventDefault();
                                handleSectionNavigate(sec.id);
                              }}
                              aria-current={onHome && activeSection === sec.id ? 'location' : undefined}
                              className={clsx(
                                'flex min-h-10 items-center rounded-xl px-3 text-sm font-semibold transition-colors',
                                onHome && activeSection === sec.id
                                  ? 'bg-red-700 text-white'
                                  : 'text-emerald-50 hover:bg-emerald-900/50'
                              )}
                            >
                              {sec.label}
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {currentGameId && (
                    <NavLink
                      to={`/game/${currentGameId}`}
                      className={({ isActive }) =>
                        clsx(
                          'relative z-10 flex min-h-9 items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap',
                          isActive
                            ? 'bg-amber-400 text-slate-950 shadow'
                            : 'text-amber-200 hover:bg-emerald-900/40'
                        )
                      }
                    >
                      <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Resume Game
                    </NavLink>
                  )}
                  <NavLink
                    to="/settings"
                    className={({ isActive }) => clsx(pillBase, isActive ? pillOn : pillIdle)}
                  >
                    <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Settings</span>
                  </NavLink>
                </>
              );
            })()}
          </nav>

          <div className="flex items-center gap-2 flex-shrink-0 whitespace-nowrap">
            {!isSetupRoute && (
              <Link
                to="/play"
                className="hidden sm:inline-flex min-h-10 items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-['Lilita_One',sans-serif] text-xs tracking-wide shadow transition-all"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                Set Up a Match
              </Link>
            )}
            <button
              type="button"
              onClick={cycleAppTheme}
              title={`Theme: ${appTheme.toUpperCase()} (Click to switch Dark / Light / AMOLED)`}
              aria-label={`Switch theme (current: ${appTheme})`}
              className="flex min-h-10 items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-[11px] font-bold whitespace-nowrap"
            >
              {appTheme === 'light' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : appTheme === 'amoled' ? (
                <Contrast className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-sky-300" />
              )}
              <span className="hidden md:inline uppercase">{appTheme}</span>
            </button>
            {isAuthenticated && user ? (
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 border border-white/20 whitespace-nowrap shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setGuestName(user.username);
                    setShowAuthModal(true);
                  }}
                  className="flex items-center gap-1.5 hover:opacity-90"
                  title="Edit Guest Display Name"
                >
                  <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
                    {user.username.charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden sm:inline text-xs font-bold text-white whitespace-nowrap">
                    {user.username}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={logout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="p-1 rounded-full hover:bg-white/15 text-slate-300 hover:text-white shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setGuestName(
                    (typeof localStorage !== 'undefined' && localStorage.getItem('greedstreet_player_name')) || ''
                  );
                  setShowAuthModal(true);
                }}
                className="inline-flex min-h-10 items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-['Fredoka',sans-serif] font-bold text-white whitespace-nowrap shrink-0 transition-all"
                aria-label="Guest sign in"
              >
                <User className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Guest Sign In</span>
              </button>
            )}
            <button
              ref={mobileToggleRef}
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
              className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            id="mobile-navigation"
            aria-label="Mobile navigation"
            className="gs-fade-in lg:hidden max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-emerald-800/40 bg-[#07160f] px-4 py-3"
          >
            {(() => {
              const itemBase =
                'flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-semibold transition-colors';
              const itemIdle = 'text-slate-100 hover:bg-white/10';
              const itemOn = 'gs-nav-pill-active bg-red-700 text-white';
              const sectionItem = (sec: { label: string; id: string }) => {
                const active = onHome && activeSection === sec.id;
                return (
                  <li key={sec.id}>
                    <a
                      href={`${basePrefix}#${sec.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        handleSectionNavigate(sec.id);
                      }}
                      aria-current={active ? 'location' : undefined}
                      className={clsx(itemBase, active ? itemOn : itemIdle)}
                    >
                      {sec.label}
                    </a>
                  </li>
                );
              };
              return (
                <ul className="list-none m-0 p-0 space-y-1">
                  {!isSetupRoute && (
                    <li className="sm:hidden pb-2">
                      <Link
                        to="/play"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-emerald-400 text-slate-950 font-['Lilita_One',sans-serif] text-base tracking-wide"
                      >
                        <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                        Set Up a Match
                      </Link>
                    </li>
                  )}
                  <li>
                    <NavLink
                      to="/"
                      end
                      onClick={handleHomeNavigate}
                      aria-current={homeActive ? 'page' : undefined}
                      className={clsx(itemBase, homeActive ? itemOn : itemIdle)}
                    >
                      <Home className="w-4 h-4" aria-hidden="true" />
                      Home
                    </NavLink>
                  </li>
                  {currentGameId && (
                    <li>
                      <NavLink
                        to={`/game/${currentGameId}`}
                        className={clsx(itemBase, 'text-amber-200 hover:bg-white/10')}
                      >
                        <Gamepad2 className="w-4 h-4" aria-hidden="true" />
                        Resume Game
                      </NavLink>
                    </li>
                  )}
                  <li>
                    <a
                      href={`${basePrefix}#${HOW_TO_PLAY_SECTION.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        handleSectionNavigate(HOW_TO_PLAY_SECTION.id);
                      }}
                      aria-current={howToPlayActive ? 'location' : undefined}
                      className={clsx(itemBase, howToPlayActive ? itemOn : itemIdle)}
                    >
                      <BookOpen className="w-4 h-4" aria-hidden="true" />
                      {HOW_TO_PLAY_SECTION.label}
                    </a>
                  </li>
                  <li>
                    <NavLink
                      to="/settings"
                      className={({ isActive }) => clsx(itemBase, isActive ? itemOn : itemIdle)}
                    >
                      <Settings className="w-4 h-4" aria-hidden="true" />
                      Settings
                    </NavLink>
                  </li>
                  <li className="pt-2">
                    <p id="mobile-explore-label" className="px-3 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      Explore
                    </p>
                    <ul aria-labelledby="mobile-explore-label" className="list-none m-0 mt-1 p-0 space-y-1">
                      {EXPLORE_SECTIONS.map(sectionItem)}
                    </ul>
                  </li>
                </ul>
              );
            })()}
          </nav>
        )}
      </header>

      {/* Guest (Name Only) Sign-In Modal — Google Sign-In commented out for now */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
          onClick={() => setShowAuthModal(false)}
        >
          <div
            className="gs-surface w-full max-w-md bg-[#1b223d] border-2 border-amber-300/60 rounded-3xl p-6 shadow-2xl space-y-4 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-['Lilita_One',sans-serif] text-2xl text-amber-300 tracking-wide">
                GUEST SIGN IN
              </h2>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                aria-label="Close sign in"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/*
              Google Sign-In temporarily commented out:
              <div ref={googleSsoContainerRef} ... />
              <button onClick={handleGoogleButtonClick}>Continue with Google SSO</button>
            */}

            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!guestName.trim()) return;
                await guestLogin(guestName.trim());
                setShowAuthModal(false);
              }}
            >
              <label className="block font-['Fredoka',sans-serif] text-xs font-bold text-slate-200">
                Display Name (synced across Solo, Friends &amp; Online Queue)
              </label>
              <input
                type="text"
                required
                maxLength={24}
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Enter your player name"
                className="w-full px-4 py-2.5 rounded-full bg-black/35 border border-white/25 text-white font-['Fredoka',sans-serif] text-sm focus:outline-none focus:border-amber-300"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-full bg-gradient-to-r from-emerald-400 to-green-500 text-slate-950 font-['Fredoka',sans-serif] text-sm font-bold border-b-4 border-green-700 shadow-lg hover:brightness-105"
              >
                Continue as Guest
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">{children ?? <Outlet />}</main>
    </div>
  );
}
