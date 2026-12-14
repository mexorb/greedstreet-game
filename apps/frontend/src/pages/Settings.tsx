import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Volume2, VolumeX, Sparkles, Globe2, Trash2, Save, RotateCcw, Check, Palette, Camera, Gauge, Zap } from 'lucide-react';
import { WORLD_EDITIONS, type BoardEdition } from '@monopoly/shared';
import { GreedStreetBackdrop } from '../components/GreedStreetBackdrop';
import { useAuth } from '../hooks/useAuth';
import { useGameStore } from '../store/gameStore';
import { TAB_CLIENT_ID } from '../services/friendLobby';
import { useAppTheme, type AppThemeMode } from '../services/appTheme';
import { compressAvatarFile, getStoredAvatar, saveStoredAvatar } from '../services/avatar';
import { pickFunnyPlayerName } from '../services/localAI';
import {
  playPropertyNoteSound,
  playChanceCardSound,
  playTaxSound,
  playAuctionBidSound,
  playChatMessageSound,
  playTurnStartSound,
  playGoToJailSound,
  playBuildHouseSound,
  playBankruptcySound,
} from '../services/sound';

export type AISpeedMode = 'slowest' | 'slow' | 'medium' | 'fast';

export function Settings() {
  const { user, isGuest, guestLogin, updateProfile } = useAuth();
  const [muted, setMuted] = useState(
    () => localStorage.getItem('greedstreet_muted') === 'true'
  );
  const [playerName, setPlayerName] = useState(
    () => user?.username || localStorage.getItem('greedstreet_player_name') || pickFunnyPlayerName()
  );
  useEffect(() => {
    if (user?.username) {
      setPlayerName(user.username);
    }
  }, [user?.username]);
  const [defaultEdition, setDefaultEdition] = useState<BoardEdition>(
    () => (localStorage.getItem('greedstreet_edition') as BoardEdition) || 'indian'
  );
  const [aiSpeed, setAiSpeed] = useState<AISpeedMode>(
    () => (localStorage.getItem('greedstreet_ai_speed') as AISpeedMode) || 'slowest'
  );
  const [animationsEnabled, setAnimationsEnabled] = useState(
    () => localStorage.getItem('greedstreet_animations') !== 'false'
  );
  const [reduceMotion, setReduceMotion] = useState(
    () => localStorage.getItem('greedstreet_reduce_motion') === 'true'
  );
  const [autoFlipCards, setAutoFlipCards] = useState(
    () => localStorage.getItem('greedstreet_autoflip') !== 'false'
  );
  const [autoEndTurn, setAutoEndTurn] = useState(
    () => localStorage.getItem('greedstreet_auto_end_turn') === 'true'
  );
  const [appTheme, setAppTheme] = useAppTheme();
  const isLight = appTheme === 'light';
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => getStoredAvatar());
  const [pendingAvatarPreview, setPendingAvatarPreview] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(null), 2600);
  };

  const handleSave = () => {
    const cleanName = playerName.trim() || pickFunnyPlayerName();
    localStorage.setItem('greedstreet_muted', String(muted));
    localStorage.setItem('greedstreet_player_name', cleanName);
    if (isGuest) {
      void updateProfile({ username: cleanName }).catch(() => {});
    } else if (!user) {
      void guestLogin(cleanName).catch(() => {});
    }
    localStorage.setItem('greedstreet_edition', defaultEdition);
    localStorage.setItem('greedstreet_ai_speed', aiSpeed);
    localStorage.setItem('greedstreet_animations', String(animationsEnabled));
    localStorage.setItem('greedstreet_reduce_motion', String(reduceMotion));
    localStorage.setItem('greedstreet_autoflip', String(autoFlipCards));
    localStorage.setItem('greedstreet_auto_end_turn', String(autoEndTurn));
    const store = useGameStore.getState();
    if (store.gameState && !store.isSpectator) {
      const localSeat = store.gameState.players.find(
        (p) => !p.isAI && (!p.clientId || p.clientId === TAB_CLIENT_ID)
      );
      if (localSeat) {
        store.updatePlayerProfile(localSeat.id, {
          name: cleanName,
          ...(avatarUrl ? { avatarUrl } : { avatarUrl: null, avatarCleared: true }),
        });
      }
    }
    showToast('Settings saved!');
  };

  const handleReset = () => {
    setMuted(false);
    setPlayerName(pickFunnyPlayerName());
    setDefaultEdition('indian');
    setAiSpeed('slowest');
    setAnimationsEnabled(true);
    setReduceMotion(false);
    setAutoFlipCards(true);
    setAutoEndTurn(false);
    localStorage.removeItem('greedstreet_muted');
    localStorage.removeItem('greedstreet_player_name');
    localStorage.removeItem('greedstreet_edition');
    localStorage.removeItem('greedstreet_ai_speed');
    localStorage.removeItem('greedstreet_animations');
    localStorage.removeItem('greedstreet_reduce_motion');
    localStorage.removeItem('greedstreet_autoflip');
    localStorage.removeItem('greedstreet_auto_end_turn');
    showToast('Settings reset to defaults');
  };

  const handleClearSavedGames = async () => {
    try {
      if (typeof indexedDB !== 'undefined') {
        indexedDB.deleteDatabase('greedstreet-game');
      }
      showToast('Offline saved games cleared!');
    } catch {
      showToast('Unable to clear offline storage');
    }
  };

  return (
    <div className="relative min-h-[calc(100vh-64px)] py-6 px-4 overflow-hidden">
      <GreedStreetBackdrop />

      <div className="relative z-10 max-w-3xl mx-auto space-y-5">
        <motion.div
          className="flex flex-wrap items-center justify-between gap-3"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div>
            <h1 className="font-['Lilita_One',sans-serif] text-3xl sm:text-4xl tracking-wide text-amber-300 drop-shadow-[0_3px_0_#0f172a]">
              GAME SETTINGS
            </h1>
            <p className="font-['Fredoka',sans-serif] text-xs sm:text-sm text-slate-200">
              Customize GREEDSTREET sound effects, board defaults, and visuals.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {savedToast && (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400 text-emerald-200 font-['Fredoka',sans-serif] text-xs font-bold">
                <Check className="w-3.5 h-3.5" />
                {savedToast}
              </span>
            )}
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-emerald-400 to-green-500 hover:brightness-105 text-slate-950 font-['Lilita_One',sans-serif] text-sm tracking-wide border-2 border-slate-950 border-b-4 shadow-xl active:translate-y-0.5 transition-all"
            >
              <Save className="w-4 h-4" />
              SAVE SETTINGS
            </button>
          </div>
        </motion.div>

        {/* Audio & Sound Effects */}
        <section className="gs-surface bg-[#1b223d]/95 border-2 border-white/20 rounded-3xl p-5 space-y-4 shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {muted ? (
                <VolumeX className="w-5 h-5 text-rose-400" />
              ) : (
                <Volume2 className="w-5 h-5 text-emerald-400" />
              )}
              <div>
                <h2 className="font-['Fredoka',sans-serif] text-base font-bold text-white">
                  Audio &amp; Sound Effects
                </h2>
                <p className="text-xs text-slate-300">
                  RE4 journal note flips, Chance chimes, and Tax stamp audio
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                localStorage.setItem('greedstreet_muted', String(next));
              }}
              className={`px-4 py-1.5 rounded-full font-['Fredoka',sans-serif] text-xs font-bold border-b-2 transition-all ${
                muted
                  ? 'bg-rose-500 border-rose-700 text-white'
                  : 'bg-emerald-500 border-emerald-700 text-slate-950'
              }`}
            >
              {muted ? 'Muted' : 'Sound On'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => playTurnStartSound(muted)}
              className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 font-['Fredoka',sans-serif] text-xs font-bold text-lime-200 transition-all"
            >
              Your Turn Chime
            </button>
            <button
              type="button"
              onClick={() => playPropertyNoteSound(muted)}
              className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 font-['Fredoka',sans-serif] text-xs font-bold text-amber-200 transition-all"
            >
              Property Note
            </button>
            <button
              type="button"
              onClick={() => playChanceCardSound(muted)}
              className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 font-['Fredoka',sans-serif] text-xs font-bold text-sky-200 transition-all"
            >
              Chance / Chest
            </button>
            <button
              type="button"
              onClick={() => playBuildHouseSound(muted)}
              className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 font-['Fredoka',sans-serif] text-xs font-bold text-emerald-200 transition-all"
            >
              Build House
            </button>
            <button
              type="button"
              onClick={() => playAuctionBidSound(muted)}
              className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 font-['Fredoka',sans-serif] text-xs font-bold text-orange-200 transition-all"
            >
              Auction Gavel
            </button>
            <button
              type="button"
              onClick={() => playGoToJailSound(muted)}
              className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 font-['Fredoka',sans-serif] text-xs font-bold text-rose-200 transition-all"
            >
              Go To Jail
            </button>
            <button
              type="button"
              onClick={() => playTaxSound(muted)}
              className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 font-['Fredoka',sans-serif] text-xs font-bold text-pink-200 transition-all"
            >
              Tax Stamp
            </button>
            <button
              type="button"
              onClick={() => playBankruptcySound(muted)}
              className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 font-['Fredoka',sans-serif] text-xs font-bold text-red-200 transition-all"
            >
              Bankruptcy
            </button>
            <button
              type="button"
              onClick={() => playChatMessageSound(muted)}
              className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 font-['Fredoka',sans-serif] text-xs font-bold text-purple-200 transition-all"
            >
              Chat Bubble
            </button>
          </div>
        </section>

        {/* Player & Board Defaults */}
        <section className="gs-surface bg-[#1b223d]/95 border-2 border-white/20 rounded-3xl p-5 space-y-4 shadow-2xl">
          <div className="flex items-center gap-2">
            <Globe2 className="w-5 h-5 text-sky-300" />
            <h2 className="font-['Fredoka',sans-serif] text-base font-bold text-white">
              Player &amp; Board Preferences
            </h2>
          </div>

          <div className="space-y-1.5">
            <label className="block font-['Fredoka',sans-serif] text-xs font-bold text-slate-300">
              Material You Theme Mode
            </label>
            <div className="grid grid-cols-3 gap-2 max-w-md">
              {(
                [
                  { id: 'dark', label: 'Dark Mode' },
                  { id: 'light', label: 'Light Mode' },
                  { id: 'amoled', label: 'AMOLED Black' },
                ] as { id: AppThemeMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAppTheme(m.id)}
                  className={`py-2 px-3 rounded-full font-['Fredoka',sans-serif] text-xs font-bold border transition-all ${
                    appTheme === m.id
                      ? 'bg-amber-400 text-slate-950 border-amber-200 shadow'
                      : 'bg-black/25 border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-['Fredoka',sans-serif] text-xs font-bold text-slate-300">
              Custom Profile Image (PNG, JPG, WebP or Animated GIF)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-black/35 border-2 border-amber-300/70 overflow-hidden flex items-center justify-center flex-shrink-0">
                {(pendingAvatarPreview ?? avatarUrl) ? (
                  <img
                    src={pendingAvatarPreview ?? avatarUrl!}
                    alt="Profile"
                    onError={() => {
                      setPendingAvatarPreview(null);
                      setAvatarUrl(null);
                    }}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Palette className="w-5 h-5 text-amber-300" />
                )}
              </div>
              {pendingAvatarPreview ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const confirmed = pendingAvatarPreview;
                      saveStoredAvatar(confirmed);
                      setAvatarUrl(confirmed);
                      setPendingAvatarPreview(null);
                      setAvatarError(null);
                      const store = useGameStore.getState();
                      if (store.gameState && !store.isSpectator) {
                        const localSeat = store.gameState.players.find(
                          (p) => !p.isAI && (!p.clientId || p.clientId === TAB_CLIENT_ID)
                        );
                        if (localSeat) {
                          store.updatePlayerProfile(localSeat.id, { avatarUrl: confirmed, avatarCleared: false });
                        }
                      }
                      showToast('Profile image saved!');
                    }}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Confirm Avatar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingAvatarPreview(null);
                      setAvatarError(null);
                    }}
                    className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-bold text-white">
                    <Camera className="w-3.5 h-3.5 text-amber-300" />
                    Upload Photo / GIF
                    <input
                      type="file"
                      accept="image/gif,image/png,image/jpeg,image/webp,.gif,.png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const prepared = await compressAvatarFile(file);
                          setAvatarError(null);
                          setPendingAvatarPreview(prepared);
                        } catch (err) {
                          const msg = err instanceof Error ? err.message : 'Invalid image file';
                          setAvatarError(msg);
                          showToast(msg);
                        }
                      }}
                    />
                  </label>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        saveStoredAvatar(null);
                        setAvatarUrl(null);
                        setPendingAvatarPreview(null);
                        setAvatarError(null);
                        const store = useGameStore.getState();
                        if (store.gameState && !store.isSpectator) {
                          const localSeat = store.gameState.players.find(
                            (p) => !p.isAI && (!p.clientId || p.clientId === TAB_CLIENT_ID)
                          );
                          if (localSeat) {
                            store.updatePlayerProfile(localSeat.id, {
                              avatarUrl: null,
                              avatarCleared: true,
                            });
                          }
                        }
                        showToast('Profile image removed');
                      }}
                      className="px-3 py-1.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-bold"
                    >
                      Remove
                    </button>
                  )}
                </>
              )}
            </div>
            {avatarError && (
              <p className="text-[11px] font-bold text-rose-300">{avatarError}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block font-['Fredoka',sans-serif] text-xs font-bold text-slate-300">
              Default Player Name
            </label>
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="w-full max-w-xs px-4 py-2 rounded-full bg-black/30 border border-white/20 text-white font-['Fredoka',sans-serif] text-sm focus:outline-none focus:border-amber-300"
              placeholder="Sir Tax Evader"
            />
          </div>

          <div className="space-y-2">
            <label className="block font-['Fredoka',sans-serif] text-xs font-bold text-slate-300">
              Favorite World Edition
            </label>
            <div className="space-y-2">
              {(
                [
                  { key: 'country', label: 'Countries' },
                  { key: 'city', label: 'Cities' },
                  { key: 'classic', label: 'Classic' },
                ] as const
              ).map((group) => (
                <div key={group.key} className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 w-16 shrink-0">
                    {group.label}
                  </span>
                  {WORLD_EDITIONS.filter((ed) => ed.category === group.key).map((ed) => (
                    <button
                      key={ed.id}
                      type="button"
                      onClick={() => setDefaultEdition(ed.id)}
                      className={`px-3 py-1 rounded-full font-['Fredoka',sans-serif] text-xs font-bold border transition-all ${
                        defaultEdition === ed.id
                          ? 'bg-sky-500 border-white text-white shadow'
                          : 'bg-black/25 border-white/15 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {ed.flag} {ed.label}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 font-['Fredoka',sans-serif] text-xs font-bold text-slate-300">
              <Gauge className="w-4 h-4 text-emerald-300" />
              AI Bot Speed
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-lg">
              {(
                [
                  { id: 'slowest', label: 'Slowest (Default)' },
                  { id: 'slow', label: 'Slow' },
                  { id: 'medium', label: 'Medium' },
                  { id: 'fast', label: 'Fast' },
                ] as { id: AISpeedMode; label: string }[]
              ).map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => {
                    setAiSpeed(sp.id);
                    localStorage.setItem('greedstreet_ai_speed', sp.id);
                    showToast(`AI Speed: ${sp.label}`);
                  }}
                  className={`py-2 px-3 rounded-full font-['Fredoka',sans-serif] text-xs font-bold border transition-all ${
                    aiSpeed === sp.id
                      ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow'
                      : 'bg-black/25 border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {sp.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            <label className="flex items-center justify-between bg-black/25 border border-white/15 rounded-2xl px-4 py-3 cursor-pointer">
              <span className="font-['Fredoka',sans-serif] text-xs font-semibold text-slate-200 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-300" />
                3D Dice &amp; Token Animations
              </span>
              <input
                type="checkbox"
                checked={animationsEnabled}
                onChange={(e) => {
                  setAnimationsEnabled(e.target.checked);
                  localStorage.setItem('greedstreet_animations', String(e.target.checked));
                }}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between bg-black/25 border border-white/15 rounded-2xl px-4 py-3 cursor-pointer">
              <span className="font-['Fredoka',sans-serif] text-xs font-semibold text-slate-200 flex items-center gap-2">
                <Zap className="w-4 h-4 text-sky-300" />
                Mobile Smooth Mode (Low Blur)
              </span>
              <input
                type="checkbox"
                checked={reduceMotion}
                onChange={(e) => {
                  setReduceMotion(e.target.checked);
                  localStorage.setItem('greedstreet_reduce_motion', String(e.target.checked));
                }}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between bg-black/25 border border-white/15 rounded-2xl px-4 py-3 cursor-pointer">
              <span className="font-['Fredoka',sans-serif] text-xs font-semibold text-slate-200">
                Auto-Flip Chance &amp; Chest Cards
              </span>
              <input
                type="checkbox"
                checked={autoFlipCards}
                onChange={(e) => {
                  setAutoFlipCards(e.target.checked);
                  localStorage.setItem('greedstreet_autoflip', String(e.target.checked));
                }}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between bg-black/25 border border-white/15 rounded-2xl px-4 py-3 cursor-pointer">
              <span className="font-['Fredoka',sans-serif] text-xs font-semibold text-slate-200">
                Auto-End Turn When Done
              </span>
              <input
                type="checkbox"
                checked={autoEndTurn}
                onChange={(e) => {
                  setAutoEndTurn(e.target.checked);
                  localStorage.setItem('greedstreet_auto_end_turn', String(e.target.checked));
                }}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>
          </div>
          {isLight && (
            <p className="text-[11px] font-medium text-amber-200/90">
              Tip: Light Mode uses high-contrast surfaces across menus &amp; boards.
            </p>
          )}
        </section>

        {/* Reset & Storage */}
        <section className="gs-surface bg-[#1b223d]/95 border-2 border-white/20 rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3 shadow-2xl">
          <div>
            <h2 className="font-['Fredoka',sans-serif] text-sm font-bold text-white">
              Storage &amp; Reset
            </h2>
            <p className="text-xs text-slate-300">
              Manage local browser saves or restore default preferences.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleClearSavedGames}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 font-['Fredoka',sans-serif] text-xs font-bold transition-all"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Saved Games
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-slate-200 font-['Fredoka',sans-serif] text-xs font-bold transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
