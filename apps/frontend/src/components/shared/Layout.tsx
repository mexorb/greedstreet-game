// Game Shell Layout
import { useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { Home, PlusCircle, Gamepad2, Settings, User, LogOut, X, Sun, Moon, Contrast } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { useAuth } from '../../hooks/useAuth';
import { useAppTheme, type AppThemeMode } from '../../services/appTheme';
import clsx from 'clsx';

export function Layout({ children }: { children?: React.ReactNode }) {
  const location = useLocation();
  const { currentGameId } = useGameStore();
  const { user, isAuthenticated, guestLogin, logout } = useAuth();
  const [appTheme, setAppTheme] = useAppTheme();
  const cycleAppTheme = () => {
    const order: AppThemeMode[] = ['dark', 'light', 'amoled'];
    const next = order[(order.indexOf(appTheme) + 1) % order.length];
    setAppTheme(next);
  };
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [guestName, setGuestName] = useState(() => user?.username || '');
  /* Google Sign-In temporarily commented out until backend OAuth / client config is enabled
  const [googleName, setGoogleName] = useState('');
  const [googleEmail, setGoogleEmail] = useState('');
  const [authMode, setAuthMode] = useState<'choice' | 'google'>('choice');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [googleClientIdInput, setGoogleClientIdInput] = useState(() =>
    typeof window !== 'undefined' ? window.localStorage.getItem('greedstreet_google_client_id') || '' : ''
  );
  const [googleSsoReady, setGoogleSsoReady] = useState(false);
  const googleSsoContainerRef = useRef<HTMLDivElement | null>(null);
  */
  const isInGameRoute = location.pathname.startsWith('/game/');

  /* Google Sign-In helpers temporarily commented out
  const decodeGoogleJwt = ...
  const getGoogleClientId = ...
  const loadGoogleScript = ...
  const triggerGoogleOAuth = ...
  const handleGoogleButtonClick = ...
  useEffect(() => { ... }, [showAuthModal, authMode, googleLogin]);
  */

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

  return (
    <div className="gs-app-shell min-h-screen bg-[radial-gradient(ellipse_at_top,_#123524_0%,_#081710_55%,_#040c08_100%)] text-white flex flex-col">
      {/* Sleek Game Top Bar */}
      <header className="gs-app-header sticky top-0 z-40 border-b border-emerald-800/40 bg-[#07160f]/95">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <NavLink to="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-500 via-red-600 to-red-800 border-2 border-amber-300/80 shadow-lg shadow-red-900/40 flex items-center justify-center transform group-hover:scale-105 transition-transform">
              <span className="font-['Lilita_One',sans-serif] font-black text-amber-200 text-xl tracking-tight">G</span>
            </div>
            <div>
              <span className="font-['Lilita_One',sans-serif] text-xl font-black tracking-wider text-white block leading-none">
                GREEDSTREET
              </span>
              <span className="text-[10px] uppercase tracking-[0.22em] text-amber-300/80 font-semibold">
                Classic 2.5D Edition
              </span>
            </div>
          </NavLink>

          <nav className="hidden md:flex items-center gap-1.5 bg-emerald-950/60 border border-emerald-800/40 rounded-full p-1">
            {navItems.map((item) => (
              <NavLink
                key={item.name}
                to={item.href}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-medium transition-all',
                    isActive
                      ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-md'
                      : 'text-emerald-100/75 hover:text-white hover:bg-emerald-900/40'
                  )
                }
              >
                <item.icon className="w-4 h-4" />
                {item.name}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 flex-shrink-0 whitespace-nowrap">
            <button
              type="button"
              onClick={cycleAppTheme}
              title={`Theme: ${appTheme.toUpperCase()} (Click to switch Dark / Light / AMOLED)`}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-[11px] font-bold whitespace-nowrap"
            >
              {appTheme === 'light' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : appTheme === 'amoled' ? (
                <Contrast className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-sky-300" />
              )}
              <span className="hidden sm:inline uppercase">{appTheme}</span>
            </button>
            {isAuthenticated && user ? (
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 whitespace-nowrap shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setGuestName(user.username);
                    setShowAuthModal(true);
                  }}
                  className="flex items-center gap-2 hover:opacity-90"
                  title="Edit Guest Display Name"
                >
                  <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
                    {user.username.charAt(0).toUpperCase()}
                  </span>
                  <span className="text-xs font-bold text-white whitespace-nowrap">
                    {user.username}
                  </span>
                  <span className="text-[10px] text-amber-300 font-semibold whitespace-nowrap">
                    (Guest)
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
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-['Fredoka',sans-serif] font-bold text-white whitespace-nowrap shrink-0 transition-all"
              >
                <User className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Guest Sign In</span>
              </button>
            )}
          </div>
        </div>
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
