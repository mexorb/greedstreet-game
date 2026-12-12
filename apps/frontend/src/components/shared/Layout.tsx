// Game Shell Layout
import { useEffect, useState } from 'react';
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
  const { currentGameId } = useGameStore();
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
  const isInGameRoute = location.pathname.startsWith('/game/');

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (location.pathname !== '/' || !location.hash) return;
    const id = location.hash.slice(1);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.pathname, location.hash]);

  const handleSectionNavigate = (sectionId: string) => {
    setMobileMenuOpen(false);
    if (location.pathname === '/') {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    navigate(`/#${sectionId}`);
  };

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

  return (
    <div className="gs-app-shell min-h-screen bg-[radial-gradient(ellipse_at_top,_#123524_0%,_#081710_55%,_#040c08_100%)] text-white flex flex-col">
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

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1 bg-emerald-950/60 border border-emerald-800/40 rounded-full p-1">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap',
                  isActive && !location.hash
                    ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-md'
                    : 'text-emerald-100/80 hover:text-white hover:bg-emerald-900/40'
                )
              }
            >
              <Home className="w-3.5 h-3.5" />
              Home
            </NavLink>
            {sectionLinks.map((sec) => (
              <a
                key={sec.id}
                href={`/#${sec.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleSectionNavigate(sec.id);
                }}
                className={clsx(
                  'px-2.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap',
                  location.pathname === '/' && location.hash === `#${sec.id}`
                    ? 'bg-emerald-500/25 text-emerald-200'
                    : 'text-emerald-100/80 hover:text-white hover:bg-emerald-900/40'
                )}
              >
                {sec.label}
              </a>
            ))}
            {currentGameId && (
              <NavLink
                to={`/game/${currentGameId}`}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap',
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
                  'flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap',
                  isActive
                    ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-md'
                    : 'text-emerald-100/80 hover:text-white hover:bg-emerald-900/40'
                )
              }
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </NavLink>
          </nav>

          <div className="flex items-center gap-2 flex-shrink-0 whitespace-nowrap">
            <Link
              to="/play"
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-['Lilita_One',sans-serif] text-xs tracking-wide shadow transition-all"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              PLAY NOW
            </Link>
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
              className="lg:hidden p-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-emerald-800/40 bg-[#07160f]/98 px-4 py-3 space-y-2"
          >
            <div className="flex flex-wrap gap-1.5">
              {navItems.map((item) => (
                <NavLink
                  key={item.name}
                  to={item.href}
                  className={({ isActive }) =>
                    clsx(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors',
                      isActive
                        ? 'bg-red-600 text-white border-red-400'
                        : 'bg-white/5 text-slate-200 border-white/15'
                    )
                  }
                >
                  <item.icon className="w-3.5 h-3.5" />
                  {item.name}
                </NavLink>
              ))}
              {sectionLinks.map((sec) => (
                <a
                  key={sec.id}
                  href={`/#${sec.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleSectionNavigate(sec.id);
                  }}
                  className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold bg-white/5 text-slate-200 border border-white/15"
                >
                  {sec.label}
                </a>
              ))}
              <Link
                to="/play"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-400 text-slate-950 font-['Lilita_One',sans-serif] text-xs tracking-wide"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                PLAY NOW
              </Link>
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
