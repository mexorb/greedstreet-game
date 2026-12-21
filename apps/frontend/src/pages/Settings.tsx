import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Sparkles, User, RotateCcw, Check, Gauge, Zap, Sliders, Database, ChevronDown } from 'lucide-react';
import { GreedStreetBackdrop } from '../components/GreedStreetBackdrop';
import { useAuth } from '../hooks/useAuth';
import { useGameStore } from '../store/gameStore';
import { TAB_CLIENT_ID } from '../services/friendLobby';
import { useAppTheme, type AppThemeMode } from '../services/appTheme';
import { getStoredAvatar } from '../services/avatar';
import { AvatarEditor } from '../components/AvatarEditor';
import { ClearSavesButton } from '../components/ClearSavesButton';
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
type SettingsTab = 'profile' | 'gameplay' | 'audio' | 'data';

const safeGetStorage = (key: string): string | null => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
};

const safeSetStorage = (key: string, value: string): void => {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  } catch {
    // ignore storage quota errors
  }
};

const safeRemoveStorage = (key: string): void => {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  } catch {
    // ignore
  }
};

export interface SettingsPanelProps {
  compact?: boolean;
  initialTab?: SettingsTab;
}

export function SettingsPanel({ compact = false, initialTab = 'profile' }: SettingsPanelProps) {
  const { user, isGuest, guestLogin, updateProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [showSoundPreviews, setShowSoundPreviews] = useState(false);

  const [muted, setMuted] = useState(
    () => safeGetStorage('greedstreet_muted') === 'true'
  );
  const [playerName, setPlayerName] = useState(
    () => user?.username || safeGetStorage('greedstreet_player_name') || pickFunnyPlayerName()
  );
  useEffect(() => {
    if (user?.username) {
      setPlayerName(user.username);
    }
  }, [user?.username]);
  const [aiSpeed, setAiSpeed] = useState<AISpeedMode>(
    () => (safeGetStorage('greedstreet_ai_speed') as AISpeedMode) || 'slowest'
  );
  const [animationsEnabled, setAnimationsEnabled] = useState(
    () => safeGetStorage('greedstreet_animations') !== 'false'
  );
  const [reduceMotion, setReduceMotion] = useState(
    () => safeGetStorage('greedstreet_reduce_motion') === 'true'
  );
  const [autoFlipCards, setAutoFlipCards] = useState(
    () => safeGetStorage('greedstreet_autoflip') !== 'false'
  );
  const [autoEndTurn, setAutoEndTurn] = useState(
    () => safeGetStorage('greedstreet_auto_end_turn') === 'true'
  );
  const [appTheme, setAppTheme] = useAppTheme();
  const isLight = appTheme === 'light';
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => getStoredAvatar());
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nameSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (nameSaveTimerRef.current) clearTimeout(nameSaveTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setSavedToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setSavedToast(null), 1800);
  };

  const persistName = (rawName: string) => {
    const cleanName = rawName.trim() || pickFunnyPlayerName();
    safeSetStorage('greedstreet_player_name', cleanName);
    if (isGuest) {
      void updateProfile({ username: cleanName }).catch(() => {});
    } else if (!user) {
      void guestLogin(cleanName).catch(() => {});
    }
    const store = useGameStore.getState();
    if (store.gameState && !store.isSpectator) {
      const localSeat = store.gameState.players.find(
        (p) => !p.isAI && (!p.clientId || p.clientId === TAB_CLIENT_ID)
      );
      if (localSeat) {
        store.updatePlayerProfile(localSeat.id, { name: cleanName });
      }
    }
    showToast('Saved');
  };

  const handleNameChange = (nextName: string) => {
    setPlayerName(nextName);
    if (nameSaveTimerRef.current) clearTimeout(nameSaveTimerRef.current);
    nameSaveTimerRef.current = setTimeout(() => persistName(nextName), 450);
  };

  const handleReset = () => {
    const freshName = pickFunnyPlayerName();
    setMuted(false);
    setPlayerName(freshName);
    setAiSpeed('slowest');
    setAnimationsEnabled(true);
    setReduceMotion(false);
    setAutoFlipCards(true);
    setAutoEndTurn(false);
    safeRemoveStorage('greedstreet_muted');
    safeRemoveStorage('greedstreet_player_name');
    safeRemoveStorage('greedstreet_ai_speed');
    safeRemoveStorage('greedstreet_animations');
    safeRemoveStorage('greedstreet_reduce_motion');
    safeRemoveStorage('greedstreet_autoflip');
    safeRemoveStorage('greedstreet_auto_end_turn');
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.reduceMotion = 'false';
    }
    showToast('Defaults restored');
  };

  const tabs: { id: SettingsTab; label: string; icon: typeof User }[] = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'gameplay', label: 'Gameplay', icon: Gauge },
    { id: 'audio', label: 'Audio & Visual', icon: Sliders },
    { id: 'data', label: 'Data', icon: Database },
  ];

  return (
    <div className={compact ? 'space-y-4' : 'max-w-3xl mx-auto space-y-5'}>
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-['Lilita_One',sans-serif] text-2xl sm:text-3xl tracking-wide text-amber-300 drop-shadow-[0_3px_0_#0f172a]">
              SETTINGS
            </h1>
            <p className="font-['Fredoka',sans-serif] text-xs sm:text-sm text-slate-300">
              All changes save automatically.
            </p>
          </div>
          {savedToast && (
            <span
              role="status"
              className="gs-fade-in inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 font-['Fredoka',sans-serif] text-xs font-bold"
            >
              <Check className="w-3.5 h-3.5" />
              {savedToast}
            </span>
          )}
        </div>
      )}
      {compact && savedToast && (
        <div className="flex justify-end">
          <span
            role="status"
            className="gs-fade-in inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 font-['Fredoka',sans-serif] text-xs font-bold"
          >
            <Check className="w-3.5 h-3.5" />
            {savedToast}
          </span>
        </div>
      )}

        {/* Clean 4-tab bar */}
        <div
          role="tablist"
          aria-label="Settings sections"
          className="gs-tabletop-card inline-flex flex-wrap items-center gap-1 p-1 rounded-xl"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition-all ${
                  active
                    ? 'bg-emerald-400 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab === 'profile' && (
          <section className="gs-surface gs-tabletop-card gs-fade-in rounded-2xl p-5 space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="settings-player-name" className="block font-['Fredoka',sans-serif] text-xs font-bold uppercase tracking-wider text-slate-300">
                Display Name
              </label>
              <input
                id="settings-player-name"
                type="text"
                value={playerName}
                onChange={(e) => handleNameChange(e.target.value)}
                onBlur={() => persistName(playerName)}
                className="w-full max-w-sm px-4 py-2.5 rounded-full bg-black/30 border border-white/20 text-white font-['Fredoka',sans-serif] text-sm focus:outline-none focus:border-emerald-400"
                placeholder="Sir Tax Evader"
              />
            </div>

            <div className="space-y-2 pt-3 border-t border-white/10">
              <p className="font-['Fredoka',sans-serif] text-xs font-bold uppercase tracking-wider text-slate-300">
                Profile Photo / GIF Avatar
              </p>
              <AvatarEditor
                value={avatarUrl}
                onChange={(url, version) => {
                  setAvatarUrl(url);
                  const store = useGameStore.getState();
                  const localSeat =
                    !store.isSpectator &&
                    store.gameState?.players.find(
                      (player) => !player.isAI && (!player.clientId || player.clientId === TAB_CLIENT_ID)
                    );
                  if (localSeat) {
                    store.updatePlayerProfile(localSeat.id, {
                      avatarUrl: url,
                      avatarVersion: version,
                      avatarCleared: !url,
                    });
                  }
                  showToast(url ? 'Avatar saved' : 'Avatar reset');
                }}
              />
            </div>
          </section>
        )}

        {activeTab === 'gameplay' && (
          <section className="gs-surface gs-tabletop-card gs-fade-in rounded-2xl p-5 space-y-5">
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 font-['Fredoka',sans-serif] text-xs font-bold uppercase tracking-wider text-slate-300">
                <Gauge className="w-4 h-4 text-emerald-300" />
                AI Bot Speed
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-lg">
                {(
                  [
                    { id: 'slowest', label: 'Slowest' },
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

            <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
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
                    showToast('Saved');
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
                    showToast('Saved');
                  }}
                  className="w-4 h-4 accent-emerald-500"
                />
              </label>
            </div>
          </section>
        )}

        {activeTab === 'audio' && (
          <section className="gs-surface gs-tabletop-card gs-fade-in rounded-2xl p-5 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {muted ? (
                  <VolumeX className="w-5 h-5 text-rose-400" />
                ) : (
                  <Volume2 className="w-5 h-5 text-emerald-400" />
                )}
                <div>
                  <h2 className="font-['Fredoka',sans-serif] text-sm font-bold text-white">
                    Sound Effects
                  </h2>
                  <p className="text-xs text-slate-400">
                    Dice, turn chimes, auctions, and cash sounds
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !muted;
                  setMuted(next);
                  localStorage.setItem('greedstreet_muted', String(next));
                  showToast(next ? 'Muted' : 'Sound On');
                }}
                className={`px-4 py-1.5 rounded-full font-['Fredoka',sans-serif] text-xs font-bold transition-all ${
                  muted
                    ? 'bg-rose-500 text-white'
                    : 'bg-emerald-400 text-slate-950'
                }`}
              >
                {muted ? 'Muted' : 'Sound On'}
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                aria-expanded={showSoundPreviews}
                onClick={() => setShowSoundPreviews((open) => !open)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300 hover:text-sky-200 transition-colors"
              >
                <span>Preview individual sounds</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showSoundPreviews ? 'rotate-180' : ''}`}
                />
              </button>
              {showSoundPreviews && (
                <div className="gs-fade-in flex flex-wrap gap-2 pt-1">
                  {[
                    { label: 'Your Turn Chime', fn: playTurnStartSound, cls: 'text-lime-200' },
                    { label: 'Property Note', fn: playPropertyNoteSound, cls: 'text-amber-200' },
                    { label: 'Chance / Chest', fn: playChanceCardSound, cls: 'text-sky-200' },
                    { label: 'Build House', fn: playBuildHouseSound, cls: 'text-emerald-200' },
                    { label: 'Auction Gavel', fn: playAuctionBidSound, cls: 'text-orange-200' },
                    { label: 'Go To Jail', fn: playGoToJailSound, cls: 'text-rose-200' },
                    { label: 'Tax Stamp', fn: playTaxSound, cls: 'text-pink-200' },
                    { label: 'Bankruptcy', fn: playBankruptcySound, cls: 'text-red-200' },
                    { label: 'Chat Bubble', fn: playChatMessageSound, cls: 'text-purple-200' },
                  ].map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => s.fn(muted)}
                      className={`px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 font-['Fredoka',sans-serif] text-xs font-bold transition-all ${s.cls}`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 pt-3 border-t border-white/10">
              <p className="font-['Fredoka',sans-serif] text-xs font-bold uppercase tracking-wider text-slate-300">
                App Theme
              </p>
              <div className="grid grid-cols-3 gap-2 max-w-md">
                {(
                  [
                    { id: 'amoled', label: 'AMOLED Black' },
                    { id: 'dark', label: 'Dark Mode' },
                    { id: 'light', label: 'Light Mode' },
                  ] as { id: AppThemeMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setAppTheme(m.id);
                      showToast(`Theme: ${m.label}`);
                    }}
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
              {isLight && (
                <p className="text-[11px] font-medium text-amber-200/90">
                  Light Mode uses high-contrast surfaces across menus &amp; boards.
                </p>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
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
                    showToast('Saved');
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
                    safeSetStorage('greedstreet_reduce_motion', String(e.target.checked));
                    if (typeof document !== 'undefined') {
                      document.documentElement.dataset.reduceMotion = e.target.checked ? 'true' : 'false';
                    }
                    showToast('Saved');
                  }}
                  className="w-4 h-4 accent-emerald-500"
                />
              </label>
            </div>
          </section>
        )}

        {activeTab === 'data' && (
          <section className="gs-surface gs-tabletop-card gs-fade-in rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-['Fredoka',sans-serif] text-sm font-bold text-white">
                Storage &amp; Reset
              </h2>
              <p className="text-xs text-slate-400">
                Manage saved browser matches or restore default preferences.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <ClearSavesButton
                label="Clear Saved Games"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 font-['Fredoka',sans-serif] text-xs font-bold transition-all"
              />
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
        )}
      </div>
  );
}

export function Settings() {
  return (
    <div className="relative min-h-[calc(100vh-64px)] py-6 px-4 overflow-hidden">
      <GreedStreetBackdrop />
      <div className="relative z-10">
        <SettingsPanel />
      </div>
    </div>
  );
}
