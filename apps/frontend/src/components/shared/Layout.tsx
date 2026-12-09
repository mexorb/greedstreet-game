// Game Shell Layout
import { useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { Home, PlusCircle, Gamepad2, Settings, User, LogOut, X } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '@monopoly/ui-components';
import clsx from 'clsx';

export function Layout({ children }: { children?: React.ReactNode }) {
  const location = useLocation();
  const { currentGameId } = useGameStore();
  const { user, isAuthenticated, isGuest, guestLogin, googleLogin, logout } = useAuth();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [googleName, setGoogleName] = useState('');
  const [googleEmail, setGoogleEmail] = useState('');
  const [authMode, setAuthMode] = useState<'choice' | 'google'>('choice');
  const isInGameRoute = location.pathname.startsWith('/game/');

  // During active gameplay, let Game.tsx own the full viewport without extra chrome
  if (isInGameRoute) {
    return (
      <div className="min-h-screen bg-[#071510] text-white">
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
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#123524_0%,_#081710_55%,_#040c08_100%)] text-white flex flex-col">
      {/* Sleek Game Top Bar */}
      <header className="sticky top-0 z-40 border-b border-emerald-800/40 bg-[#07160f]/85 backdrop-blur-md">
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
            {isAuthenticated && user ? (
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 whitespace-nowrap shrink-0">
                <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
                  {user.username.charAt(0).toUpperCase()}
                </span>
                <span className="text-xs font-bold text-white whitespace-nowrap">
                  {user.username}
                </span>
                <span className="text-[10px] text-amber-300 font-semibold whitespace-nowrap">
                  ({isGuest ? 'Guest' : 'Google'})
                </span>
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
                  setAuthMode('choice');
                  setShowAuthModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-['Fredoka',sans-serif] font-bold text-white whitespace-nowrap shrink-0 transition-all"
              >
                <User className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Sign In</span>
              </button>
            )}

            <Button variant="primary" size="sm" asChild className="whitespace-nowrap shrink-0">
              <NavLink to="/play">Play Now</NavLink>
            </Button>
          </div>
        </div>
      </header>

      {/* Google & Guest (Name Only) Sign-In Modal */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setShowAuthModal(false)}
        >
          <div
            className="w-full max-w-md bg-[#1b223d] border-2 border-amber-300/60 rounded-3xl p-6 shadow-2xl space-y-4 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-['Lilita_One',sans-serif] text-2xl text-amber-300 tracking-wide">
                PLAYER SIGN IN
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

            {authMode === 'choice' ? (
              <div className="space-y-4">
                {/* Google Login */}
                <button
                  type="button"
                  onClick={() => setAuthMode('google')}
                  className="w-full py-2.5 px-4 rounded-full bg-white text-slate-900 hover:bg-slate-100 font-['Fredoka',sans-serif] text-sm font-bold flex items-center justify-center gap-2.5 border-b-4 border-slate-300 shadow-lg transition-all"
                >
                  <span className="w-5 h-5 rounded-full bg-gradient-to-tr from-blue-500 via-red-500 to-amber-400 text-white text-xs font-black flex items-center justify-center">
                    G
                  </span>
                  Continue with Google
                </button>

                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <div className="flex-1 h-px bg-white/15" />
                  <span>or</span>
                  <div className="flex-1 h-px bg-white/15" />
                </div>

                {/* Guest Login (Name Only) */}
                <form
                  className="space-y-2.5"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!guestName.trim()) return;
                    await guestLogin(guestName.trim());
                    setGuestName('');
                    setShowAuthModal(false);
                  }}
                >
                  <label className="block font-['Fredoka',sans-serif] text-xs font-bold text-slate-200">
                    Guest Login (Name Only)
                  </label>
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Enter your display name"
                    className="w-full px-4 py-2 rounded-full bg-black/35 border border-white/25 text-white font-['Fredoka',sans-serif] text-sm focus:outline-none focus:border-amber-300"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-full bg-gradient-to-r from-emerald-400 to-green-500 text-slate-950 font-['Fredoka',sans-serif] text-sm font-bold border-b-4 border-green-700 shadow-lg"
                  >
                    Continue as Guest
                  </button>
                </form>
              </div>
            ) : (
              <form
                className="space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  await googleLogin(googleName, googleEmail);
                  setGoogleName('');
                  setGoogleEmail('');
                  setShowAuthModal(false);
                }}
              >
                <p className="text-xs text-slate-300">
                  Enter your Google account display name &amp; Gmail for this browser session:
                </p>
                <input
                  type="text"
                  required
                  value={googleName}
                  onChange={(e) => setGoogleName(e.target.value)}
                  placeholder="Google Display Name"
                  className="w-full px-4 py-2 rounded-full bg-black/35 border border-white/25 text-white text-sm focus:outline-none focus:border-amber-300"
                />
                <input
                  type="email"
                  required
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full px-4 py-2 rounded-full bg-black/35 border border-white/25 text-white text-sm focus:outline-none focus:border-amber-300"
                />
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setAuthMode('choice')}
                    className="flex-1 py-2 rounded-full bg-white/10 text-white text-xs font-bold"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 rounded-full bg-white text-slate-950 font-['Fredoka',sans-serif] text-xs font-bold border-b-2 border-slate-300"
                  >
                    Sign In with Google
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">{children ?? <Outlet />}</main>
    </div>
  );
}
