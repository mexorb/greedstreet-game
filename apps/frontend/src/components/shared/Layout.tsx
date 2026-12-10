// Game Shell Layout
import { useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { Home, PlusCircle, Gamepad2, Settings, User, LogOut, X, Sun, Moon, Contrast } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { useAuth } from '../../hooks/useAuth';
import { useAppTheme, type AppThemeMode } from '../../services/appTheme';
import clsx from 'clsx';

export function Layout({ children }: { children?: React.ReactNode }) {
  const location = useLocation();
  const { currentGameId } = useGameStore();
  const { user, isAuthenticated, isGuest, guestLogin, googleLogin, logout } = useAuth();
  const [appTheme, setAppTheme] = useAppTheme();
  const cycleAppTheme = () => {
    const order: AppThemeMode[] = ['dark', 'light', 'amoled'];
    const next = order[(order.indexOf(appTheme) + 1) % order.length];
    setAppTheme(next);
  };
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [guestName, setGuestName] = useState('');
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
  const isInGameRoute = location.pathname.startsWith('/game/');

  const decodeGoogleJwt = (credential: string): { name?: string; email?: string } | null => {
    try {
      const part = credential.split('.')[1];
      if (!part) return null;
      const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
      const json = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => `%${(`00${c.charCodeAt(0).toString(16)}`).slice(-2)}`)
          .join('')
      );
      return JSON.parse(json) as { name?: string; email?: string };
    } catch {
      return null;
    }
  };

  const getGoogleClientId = () => {
    const envId = (import.meta as { env?: Record<string, string> }).env?.VITE_GOOGLE_CLIENT_ID || '';
    const savedId =
      typeof window !== 'undefined' ? window.localStorage.getItem('greedstreet_google_client_id') || '' : '';
    return (envId || savedId).trim();
  };

  const loadGoogleScript = () =>
    new Promise<void>((resolve, reject) => {
      const w = window as unknown as {
        google?: { accounts?: { oauth2?: { initTokenClient: (cfg: unknown) => { requestAccessToken: () => void } } } };
      };
      if (w.google?.accounts?.oauth2) {
        resolve();
        return;
      }
      const existing = document.querySelector<HTMLScriptElement>('script[data-gsi-client="1"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script.')), {
          once: true,
        });
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.gsiClient = '1';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load Google Sign-In script.'));
      document.head.appendChild(script);
    });

  const triggerGoogleOAuth = async (clientId: string) => {
    setGoogleError(null);
    setGoogleLoading(true);
    try {
      await loadGoogleScript();
      const w = window as unknown as {
        google?: {
          accounts?: {
            oauth2?: {
              initTokenClient: (cfg: {
                client_id: string;
                scope: string;
                callback: (resp: { access_token?: string; error?: string; error_description?: string }) => void;
              }) => { requestAccessToken: () => void };
            };
          };
        };
      };
      const oauth2 = w.google?.accounts?.oauth2;
      if (!oauth2) {
        throw new Error('Google OAuth client unavailable.');
      }
      const tokenClient = oauth2.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        callback: async (resp) => {
          if (resp.error || !resp.access_token) {
            setGoogleError(resp.error_description || resp.error || 'Google Sign-In was cancelled.');
            setGoogleLoading(false);
            return;
          }
          try {
            const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${resp.access_token}` },
            });
            if (!res.ok) throw new Error('Could not read Google profile.');
            const profile = (await res.json()) as { name?: string; email?: string };
            if (!profile.email) throw new Error('Google account did not return an email.');
            await googleLogin(profile.name || profile.email.split('@')[0], profile.email);
            setShowAuthModal(false);
            setAuthMode('choice');
          } catch (err) {
            setGoogleError(err instanceof Error ? err.message : 'Google Sign-In failed.');
          } finally {
            setGoogleLoading(false);
          }
        },
      });
      tokenClient.requestAccessToken();
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message : 'Could not start Google Sign-In.');
      setGoogleLoading(false);
    }
  };

  const handleGoogleButtonClick = () => {
    const clientId = getGoogleClientId();
    if (clientId) {
      void triggerGoogleOAuth(clientId);
      return;
    }
    setGoogleError(null);
    setAuthMode('google');
  };

  // Initialize official Google SSO (One Tap + Google Sign-In button) when a Client ID is available
  useEffect(() => {
    if (!showAuthModal || authMode !== 'choice') {
      setGoogleSsoReady(false);
      return;
    }
    const clientId = getGoogleClientId();
    if (!clientId) {
      setGoogleSsoReady(false);
      return;
    }
    let cancelled = false;
    void loadGoogleScript()
      .then(() => {
        if (cancelled) return;
        const w = window as unknown as {
          google?: {
            accounts?: {
              id?: {
                initialize: (cfg: {
                  client_id: string;
                  auto_select?: boolean;
                  callback: (resp: { credential?: string }) => void;
                }) => void;
                renderButton: (
                  parent: HTMLElement,
                  options: Record<string, string | number>
                ) => void;
                prompt: () => void;
              };
            };
          };
        };
        const gsiId = w.google?.accounts?.id;
        if (!gsiId || !googleSsoContainerRef.current) return;
        gsiId.initialize({
          client_id: clientId,
          auto_select: true,
          callback: async (resp) => {
            if (!resp.credential) return;
            const profile = decodeGoogleJwt(resp.credential);
            if (!profile?.email) {
              setGoogleError('Google SSO did not return an email address.');
              return;
            }
            await googleLogin(profile.name || profile.email.split('@')[0], profile.email);
            setShowAuthModal(false);
            setAuthMode('choice');
          },
        });
        googleSsoContainerRef.current.innerHTML = '';
        gsiId.renderButton(googleSsoContainerRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          width: 340,
        });
        setGoogleSsoReady(true);
        gsiId.prompt();
      })
      .catch(() => {
        if (!cancelled) setGoogleSsoReady(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showAuthModal, authMode, googleLogin]);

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
      <header className="gs-app-header sticky top-0 z-40 border-b border-emerald-800/40 bg-[#07160f]/85 backdrop-blur-md">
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
                {/* Google SSO (One Tap + Official Google Sign-In Button when Client ID is set) */}
                <div
                  ref={googleSsoContainerRef}
                  className={googleSsoReady ? 'flex justify-center' : 'hidden'}
                />
                {!googleSsoReady && (
                  <button
                    type="button"
                    disabled={googleLoading}
                    onClick={handleGoogleButtonClick}
                    className="w-full py-2.5 px-4 rounded-full bg-white text-slate-900 hover:bg-slate-100 disabled:opacity-60 font-['Fredoka',sans-serif] text-sm font-bold flex items-center justify-center gap-2.5 border-b-4 border-slate-300 shadow-lg transition-all"
                  >
                    <span className="w-5 h-5 rounded-full bg-gradient-to-tr from-blue-500 via-red-500 to-amber-400 text-white text-xs font-black flex items-center justify-center">
                      G
                    </span>
                    {googleLoading ? 'Connecting to Google SSO...' : 'Continue with Google SSO'}
                  </button>
                )}
                {googleError && (
                  <p className="text-[11px] text-rose-300 bg-rose-950/50 border border-rose-500/40 rounded-xl px-3 py-1.5 text-center">
                    {googleError}
                  </p>
                )}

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
              <div className="space-y-4">
                <div className="space-y-2 p-3 rounded-2xl bg-black/25 border border-white/15">
                  <p className="text-[11px] text-emerald-200 font-semibold">
                    One-Click Google OAuth Setup
                  </p>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Paste your Google OAuth 2.0 Web Client ID once (add{' '}
                    <span className="font-mono text-amber-200">https://mexorb.github.io</span> to Authorized JavaScript origins):
                  </p>
                  <input
                    type="text"
                    value={googleClientIdInput}
                    onChange={(e) => setGoogleClientIdInput(e.target.value)}
                    placeholder="1234567890-abc.apps.googleusercontent.com"
                    className="w-full px-3 py-1.5 rounded-full bg-black/40 border border-white/25 text-white text-xs font-mono focus:outline-none focus:border-amber-300"
                  />
                  <button
                    type="button"
                    disabled={googleLoading || !googleClientIdInput.trim()}
                    onClick={() => {
                      const trimmed = googleClientIdInput.trim();
                      window.localStorage.setItem('greedstreet_google_client_id', trimmed);
                      void triggerGoogleOAuth(trimmed);
                    }}
                    className="w-full py-2 rounded-full bg-white text-slate-950 font-['Fredoka',sans-serif] text-xs font-bold border-b-2 border-slate-300 disabled:opacity-50"
                  >
                    {googleLoading ? 'Opening Google...' : 'Save Client ID & Sign In with Google'}
                  </button>
                  {googleError && (
                    <p className="text-[11px] text-rose-300">{googleError}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest text-slate-400">
                  <span className="flex-1 h-px bg-white/15" />
                  or quick profile
                  <span className="flex-1 h-px bg-white/15" />
                </div>

                <form
                  className="space-y-2.5"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await googleLogin(googleName, googleEmail);
                    setGoogleName('');
                    setGoogleEmail('');
                    setShowAuthModal(false);
                    setAuthMode('choice');
                  }}
                >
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
                      className="flex-1 py-2 rounded-full bg-emerald-400 text-slate-950 font-['Fredoka',sans-serif] text-xs font-bold border-b-2 border-emerald-700"
                    >
                      Continue
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">{children ?? <Outlet />}</main>
    </div>
  );
}
