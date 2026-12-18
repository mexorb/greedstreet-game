// Game Shell Layout
import { useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  PlusCircle,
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
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { useAuth } from '../../hooks/useAuth';
import { useAppTheme, type AppThemeMode } from '../../services/appTheme';
import clsx from 'clsx';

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
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.pathname, location.hash]);

  // Scroll-spy so the colored pill glides across Home / About / Features / How to Play / Editions / FAQ.
  // Throttled to one measurement per animation frame to avoid layout thrash while scrolling.
  useEffect(() => {
    if (location.pathname !== '/' || typeof window === 'undefined') return;
    const trackedIds = ['about', 'features', 'how-to-play', 'editions', 'faq'];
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
      for (const id of trackedIds) {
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
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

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
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const handleSectionNavigate = (sectionId: string) => {
    setMobileMenuOpen(false);
    if (location.pathname === '/') {
      manualScrollUntilRef.current = Date.now() + 900;
      setActiveSection(sectionId);
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
        setPillRect({ left: activeEl.offsetLeft, width: activeEl.offsetWidth });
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

  // During active gameplay, let Game.tsx own the full viewport without extra chrome
  if (isInGameRoute) {
    return (
      <div className="gs-game-shell min-h-screen bg-[#071510] text-white">
        {children ?? <Outlet />}
      </div>
    );
  }

  const navItems = [
    { name: 'Home', href: '/', icon: Home },
    { name: 'New Game', href: '/play', icon: PlusCircle },
    ...(currentGameId
      ? [{ name: 'Resume Game', href: `/game/${currentGameId}`, icon: Gamepad2 }]
      : []),
    { name: 'Settings', href: '/settings', icon: Settings },
  ];

  const sectionLinks = [
    { label: 'About', id: 'about' },
    { label: 'Features', id: 'features' },
    { label: 'How to Play', id: 'how-to-play' },
    { label: 'Editions', id: 'editions' },
    { label: 'FAQ', id: 'faq' },
  ];

  const isHomeRoute = location.pathname === '/';

  return (
    <div
      className="gs-app-shell min-h-screen text-white flex flex-col"
      style={{
        backgroundColor: '#04070b',
        backgroundImage:
          'radial-gradient(62% 52% at 74% 14%, rgba(16, 185, 129, 0.20) 0%, rgba(16, 185, 129, 0.04) 50%, transparent 75%), radial-gradient(48% 44% at 16% 14%, rgba(251, 191, 36, 0.12) 0%, transparent 70%)',
      }}
    >
      {/* Frosted Apple / Material You Game Top Bar */}
      <header className="gs-app-header sticky top-0 z-40 border-b border-white/10 bg-[#060a0f]/75 backdrop-blur-xl">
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
              const homeActive = location.pathname === '/' && !activeSection;
              const fallbackPill = !pillRect ? 'bg-gradient-to-r from-red-600 to-red-700 shadow-md' : '';
              return (
                <>
                  <NavLink
                    to="/"
                    end
                    onClick={handleHomeNavigate}
                    className={clsx(
                      'relative z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap',
                      homeActive
                        ? `gs-nav-pill-active text-white ${fallbackPill}`
                        : 'text-emerald-100/80 hover:text-white hover:bg-emerald-900/40'
                    )}
                  >
                    <Home className="w-3.5 h-3.5" />
                    <span>Home</span>
                  </NavLink>
                  {isHomeRoute &&
                    sectionLinks.map((sec) => {
                      const secActive = location.pathname === '/' && activeSection === sec.id;
                      return (
                        <a
                          key={sec.id}
                          href={`${basePrefix}#${sec.id}`}
                          onClick={(e) => {
                            e.preventDefault();
                            handleSectionNavigate(sec.id);
                          }}
                          className={clsx(
                            'relative z-10 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap',
                            secActive
                              ? `gs-nav-pill-active text-white ${fallbackPill}`
                              : 'text-emerald-100/80 hover:text-white hover:bg-emerald-900/40'
                          )}
                        >
                          <span>{sec.label}</span>
                        </a>
                      );
                    })}
                  {currentGameId && (
                    <NavLink
                      to={`/game/${currentGameId}`}
                      className={({ isActive }) =>
                        clsx(
                          'relative z-10 flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap',
                          isActive
                            ? 'bg-amber-400 text-slate-950 shadow'
                            : 'text-amber-200 hover:bg-emerald-900/40'
                        )
                      }
                    >
                      <Gamepad2 className="w-3.5 h-3.5" />
                      Resume Game
                    </NavLink>
                  )}
                  <NavLink
                    to="/settings"
                    className={({ isActive }) =>
                      clsx(
                        'relative z-10 flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap',
                        isActive
                          ? `gs-nav-pill-active text-white ${fallbackPill}`
                          : 'text-emerald-100/80 hover:text-white hover:bg-emerald-900/40'
                      )
                    }
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Settings</span>
                  </NavLink>
                </>
              );
            })()}
          </nav>

          <div className="flex items-center gap-2 flex-shrink-0 whitespace-nowrap">
            {location.pathname !== '/play' && !location.pathname.startsWith('/play/') && (
              <Link
                to="/play"
                className="hidden sm:inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-['Lilita_One',sans-serif] text-xs tracking-wide shadow transition-all"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                PLAY NOW
              </Link>
            )}
            <button
              type="button"
              onClick={cycleAppTheme}
              title={`Theme: ${appTheme.toUpperCase()} (Click to switch Dark / Light / AMOLED)`}
              aria-label={`Switch theme (current: ${appTheme})`}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-[11px] font-bold whitespace-nowrap"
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-['Fredoka',sans-serif] font-bold text-white whitespace-nowrap shrink-0 transition-all"
              >
                <User className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="hidden sm:inline">Guest Sign In</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
              className="lg:hidden p-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            id="mobile-navigation"
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-emerald-800/40 bg-[#07160f]/98 px-4 py-3 space-y-2"
          >
            <div className="flex flex-wrap gap-1.5">
              {navItems.map((item) => (
                <NavLink
                  key={item.name}
                  to={item.href}
                  end={item.href === '/'}
                  onClick={item.href === '/' ? handleHomeNavigate : undefined}
                  className={({ isActive }) => {
                    const active =
                      item.href === '/'
                        ? isActive && !activeSection
                        : isActive;
                    return clsx(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors',
                      active
                        ? 'gs-nav-pill-active bg-red-600 text-white border-red-400'
                        : 'bg-white/5 text-slate-200 border-white/15'
                    );
                  }}
                >
                  <item.icon className="w-3.5 h-3.5" />
                  {item.name}
                </NavLink>
              ))}
              {isHomeRoute &&
                sectionLinks.map((sec) => {
                  const secActive = location.pathname === '/' && activeSection === sec.id;
                  return (
                    <a
                      key={sec.id}
                      href={`${basePrefix}#${sec.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        handleSectionNavigate(sec.id);
                      }}
                      className={clsx(
                        'inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors',
                        secActive
                          ? 'gs-nav-pill-active bg-red-600 text-white border-red-400'
                          : 'bg-white/5 text-slate-200 border-white/15'
                      )}
                    >
                      {sec.label}
                    </a>
                  );
                })}
              {location.pathname !== '/play' && !location.pathname.startsWith('/play/') && (
                <Link
                  to="/play"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-400 text-slate-950 font-['Lilita_One',sans-serif] text-xs tracking-wide"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  PLAY NOW
                </Link>
              )}
            </div>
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
      <main className="flex-1">{children ?? <Outlet />}</main>
    </div>
  );
}
