// Game Shell Layout — Single Play Hub top bar with slide-over Settings & Rulebook drawers
import { useState } from 'react';
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Gamepad2,
  Settings,
  User,
  LogOut,
  X,
  Sun,
  Moon,
  Contrast,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { useAuth } from '../../hooks/useAuth';
import { useAppTheme, type AppThemeMode } from '../../services/appTheme';
import { getStoredAvatar } from '../../services/avatar';
import { SettingsDrawer } from './SettingsDrawer';
import { RulebookModal } from '../RulebookModal';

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
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'profile' | 'gameplay' | 'audio' | 'data'>('profile');
  const [showRulebook, setShowRulebook] = useState(false);
  const [guestName, setGuestName] = useState(() => user?.username || '');
  const isInGameRoute = location.pathname.startsWith('/game/');

  const storedAvatar = typeof localStorage !== 'undefined' ? getStoredAvatar() : null;

  const openSettings = (tab: 'profile' | 'gameplay' | 'audio' | 'data' = 'profile') => {
    setSettingsInitialTab(tab);
    setShowSettingsDrawer(true);
  };

  const handleBrandClick = (e: React.MouseEvent) => {
    if (location.pathname === '/') {
      e.preventDefault();
      if (location.hash) {
        navigate('/', { replace: true });
      }
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  // During active gameplay, let Game.tsx own the full viewport without extra chrome
  if (isInGameRoute) {
    return (
      <div className="gs-game-shell min-h-screen bg-[#071510] text-white">
        {children ?? <Outlet />}
      </div>
    );
  }

  return (
    <div
      className="gs-app-shell min-h-screen overflow-x-clip text-white flex flex-col"
      style={{
        backgroundColor: '#090d12',
        backgroundImage:
          'radial-gradient(55% 40% at 50% 0%, rgba(16, 185, 129, 0.08) 0%, transparent 72%)',
      }}
    >
      {/* Crisp Tabletop Arcade Top Bar (solid matte, zero blur overhead) */}
      <header className="gs-app-header sticky top-0 z-40 border-b border-[#1f2a37] bg-[#0d131a] overflow-x-clip">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <NavLink
            to="/"
            onClick={handleBrandClick}
            className="flex items-center gap-2 sm:gap-2.5 group shrink-0 min-w-0"
          >
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-red-500 via-red-600 to-red-800 border-2 border-amber-300/80 shadow-lg shadow-red-900/40 flex items-center justify-center transform group-hover:scale-105 transition-transform shrink-0">
              <span className="font-['Lilita_One',sans-serif] font-black text-amber-200 text-base sm:text-xl tracking-tight">
                G
              </span>
            </div>
            <div className="min-w-0">
              <span className="font-['Lilita_One',sans-serif] text-base sm:text-xl font-black tracking-wider text-white block leading-none">
                GREEDSTREET
              </span>
              <span className="text-[8px] sm:text-[10px] uppercase tracking-[0.16em] sm:tracking-[0.2em] text-amber-300/80 font-semibold block truncate">
                Online Board Game
              </span>
            </div>
          </NavLink>

          <div
            aria-label="Game controls"
            className="flex items-center gap-1 sm:gap-2 flex-shrink-0 whitespace-nowrap"
          >
            {currentGameId && (
              <NavLink
                to={`/game/${currentGameId}`}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shadow transition-colors whitespace-nowrap"
              >
                <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Resume Game</span>
                <span className="sm:hidden">Resume</span>
              </NavLink>
            )}

            <button
              type="button"
              onClick={() => setShowRulebook(true)}
              title="Rule Book"
              aria-label="Open rule book"
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg bg-[#161f2a] hover:bg-[#1e2938] border border-[#2a384a] text-[11px] font-bold text-slate-100 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="hidden md:inline">Rules</span>
            </button>

            <button
              type="button"
              onClick={cycleAppTheme}
              title={`Theme: ${appTheme.toUpperCase()} (Click to switch Dark / Light / AMOLED)`}
              aria-label={`Switch theme (current: ${appTheme})`}
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg bg-[#161f2a] hover:bg-[#1e2938] border border-[#2a384a] text-[11px] font-bold transition-colors"
            >
              {appTheme === 'light' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              ) : appTheme === 'amoled' ? (
                <Contrast className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              )}
              <span className="hidden md:inline uppercase">{appTheme}</span>
            </button>

            <button
              type="button"
              onClick={() => openSettings('gameplay')}
              title="Settings"
              aria-label="Open settings"
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg bg-[#161f2a] hover:bg-[#1e2938] border border-[#2a384a] text-[11px] font-bold text-slate-100 transition-colors"
            >
              <Settings className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span className="hidden md:inline">Settings</span>
            </button>

            {isAuthenticated && user ? (
              <div className="flex items-center gap-1.5 pl-1 pr-1.5 py-1 rounded-full bg-white/10 border border-white/20 whitespace-nowrap shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setGuestName(user.username);
                    setShowAuthModal(true);
                  }}
                  className="flex items-center gap-1.5 hover:opacity-90"
                  title="Edit Profile & Display Name"
                  aria-label="Edit profile"
                >
                  {storedAvatar ? (
                    <img
                      src={storedAvatar}
                      alt={user.username}
                      className="w-6 h-6 rounded-full object-cover border border-amber-300/70 shrink-0"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
                      {user.username.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden sm:inline text-xs font-bold text-white whitespace-nowrap max-w-[110px] truncate">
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
                aria-label="Guest Sign In"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-['Fredoka',sans-serif] font-bold text-white whitespace-nowrap shrink-0 transition-all"
              >
                <User className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="hidden sm:inline">Guest Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Slide-over Settings Drawer */}
      <SettingsDrawer
        open={showSettingsDrawer}
        onClose={() => setShowSettingsDrawer(false)}
        initialTab={settingsInitialTab}
      />

      {/* Rulebook Modal */}
      <RulebookModal open={showRulebook} onClose={() => setShowRulebook(false)} />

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
                PLAYER PROFILE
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
                Save &amp; Continue
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                setShowAuthModal(false);
                openSettings('profile');
              }}
              className="w-full py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-slate-200 transition-colors"
            >
              Upload Avatar / Open Profile Settings
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">{children ?? <Outlet />}</main>
    </div>
  );
}
