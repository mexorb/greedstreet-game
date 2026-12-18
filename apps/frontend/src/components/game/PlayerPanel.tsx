import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { formatMoney, type Player, type PropertyGroup } from '@greedstreet/shared';
import { ProfileAvatar } from '../ProfileAvatar';

interface PlayerPanelProps {
  player: Player;
  themeIdx: number;
  isActive: boolean;
  isLocal: boolean;
  ownedGroups: readonly PropertyGroup[];
  groupColors: Record<PropertyGroup, string>;
  uiProfile: string;
  avatarUrl?: string | null;
  rentPop: boolean;
  turnTimerKey: string;
  phaseDurationSeconds: number;
}

const TurnCountdownPill: React.FC<{
  resetKey: string;
  durationSeconds: number;
  variant: 'classic' | 'modern';
}> = React.memo(({ resetKey, durationSeconds, variant }) => {
  const [sec, setSec] = useState(durationSeconds);
  useEffect(() => {
    setSec(durationSeconds);
    const id = setInterval(() => {
      setSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [resetKey, durationSeconds]);

  return (
    <span
      className={`px-2 py-0.5 rounded-full text-[10px] font-black border border-white/40 ${sec <= 7
        ? 'bg-rose-600 text-white animate-pulse'
        : variant === 'classic'
          ? 'bg-slate-950/60 text-amber-300'
          : 'bg-amber-300 text-slate-950'
        }`}
    >
      {sec}s
    </span>
  );
});

const TurnCountdownBar: React.FC<{
  resetKey: string;
  durationSeconds: number;
}> = React.memo(({ resetKey, durationSeconds }) => (
  <div className="relative z-10 w-full h-1.5 rounded-full bg-black/30 overflow-hidden border border-white/20">
    <div
      key={resetKey}
      className="h-full w-full origin-left bg-gradient-to-r from-lime-300 via-amber-300 to-yellow-400 gs-timer-drain"
      style={{ animationDuration: `${durationSeconds}s` }}
    />
  </div>
));

const hexToRgba = (hex: string, alpha: number): string => {
  const clean = (hex || '#38bdf8').replace('#', '');
  if (clean.length !== 6) return `rgba(56, 189, 248, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const isLightHex = (hex: string): boolean => {
  const clean = (hex || '#38bdf8').replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.68;
};

export const PlayerPanel = React.memo(function PlayerPanel({
  player, themeIdx, isActive, isLocal, ownedGroups, groupColors, uiProfile,
  avatarUrl, rentPop, turnTimerKey, phaseDurationSeconds,
}: PlayerPanelProps) {
  const isModernProfile = uiProfile !== 'classic';
  const useDarkInk = isLightHex(player.color);

  if (isModernProfile) {
    const modernCardBg =
      uiProfile === 'cyber-neon'
        ? `linear-gradient(135deg, ${hexToRgba(player.color, isActive ? 0.34 : 0.16)} 0%, rgba(4, 7, 16, 0.94) 76%)`
        : uiProfile === 'royal-gold'
          ? `linear-gradient(135deg, ${hexToRgba(player.color, isActive ? 0.36 : 0.18)} 0%, rgba(28, 20, 6, 0.92) 78%)`
          : `linear-gradient(135deg, ${hexToRgba(player.color, isActive ? 0.36 : 0.18)} 0%, rgba(8, 12, 22, 0.92) 78%)`;
    const cashPillClass =
      uiProfile === 'royal-gold'
        ? 'bg-amber-400/25 border-yellow-300/55 text-yellow-200'
        : uiProfile === 'cyber-neon'
          ? 'bg-cyan-500/20 border-cyan-300/55 text-cyan-200'
          : uiProfile === 'cherry-pop'
            ? 'bg-pink-500/25 border-pink-300/55 text-pink-100'
            : 'bg-emerald-500/25 border-emerald-300/45 text-emerald-200';

    return (
      <div
        aria-current={isActive ? "true" : undefined}
        style={{
          background: modernCardBg,
          borderColor: hexToRgba(player.color, isActive ? 0.95 : 0.45),
          boxShadow: isActive
            ? `inset 0 1px 0 rgba(255,255,255,0.4), 0 8px 22px ${hexToRgba(player.color, 0.35)}`
            : 'inset 0 1px 0 rgba(255,255,255,0.22), 0 6px 14px rgba(0,0,0,0.28)',
        }}
        className={`gs-player-card relative overflow-hidden flex flex-col gap-1.5 pl-2.5 pr-3 py-2 rounded-2xl border-2 transition-colors ${player.isBankrupt ? 'opacity-45 grayscale' : ''
          }`}
      >
        <div
          className="absolute left-0 top-0 bottom-0 w-1.5 rounded-l-2xl"
          style={{ backgroundColor: player.color }}
        />
        <div className="relative z-10 flex items-center gap-2.5 pl-1">
          <div className={`relative flex-shrink-0 transition-transform duration-300 ${rentPop ? 'scale-125 -translate-y-1' : ''}`}>
            <ProfileAvatar url={avatarUrl} index={themeIdx} isAI={player.isAI} size={40} />
            {rentPop && (
              <span className="absolute -top-3 -left-2 z-20 px-1.5 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-black shadow-lg border border-white">
                💧💰
              </span>
            )}
            {isActive && (
              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-lime-400 border-2 border-slate-950" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <p className="font-['Fredoka',sans-serif] font-bold text-sm text-white leading-tight truncate flex items-center gap-1.5">
                <span className="truncate">{player.name}{isLocal && <span className="ml-1 text-[10px] opacity-80">(You)</span>}</span>
                {player.isBankrupt && (
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-rose-600/90 text-white border border-rose-300/50 flex-shrink-0">
                    BANKRUPT
                  </span>
                )}
                {player.inJail && <Lock className="w-3.5 h-3.5 text-amber-300 flex-shrink-0" />}
              </p>
              {isActive && (
                <TurnCountdownPill resetKey={turnTimerKey} durationSeconds={phaseDurationSeconds} variant="modern" />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1.5 mt-1 min-w-0">
              <span className={`inline-flex items-center px-2 py-0.5 rounded-lg border font-['Fredoka',sans-serif] text-sm font-bold leading-none shrink-0 ${cashPillClass}`}>
                {formatMoney(player.money)}
              </span>
              {ownedGroups.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 min-w-0 max-w-full">
                  {ownedGroups.map((g) => (
                    <span
                      key={g}
                      className="w-2 h-2 rounded-sm border border-white/70 shadow-sm shrink-0"
                      style={{ backgroundColor: groupColors[g] }}
                      title={g}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {isActive && <TurnCountdownBar resetKey={turnTimerKey} durationSeconds={phaseDurationSeconds} />}
      </div>
    );
  }

  return (
    <div
      aria-current={isActive ? "true" : undefined}
      style={{
        background: `linear-gradient(135deg, ${hexToRgba(player.color, isActive ? 0.96 : 0.86)} 0%, ${hexToRgba(player.color, isActive ? 0.78 : 0.65)} 100%)`,
        color: useDarkInk ? '#0f172a' : '#ffffff',
      }}
      className={`gs-player-card relative overflow-hidden flex flex-col gap-1 pl-1.5 pr-3 py-1.5 rounded-2xl border border-white/40 transition-colors ${isActive
        ? 'ring-2 ring-amber-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_10px_26px_rgba(251,191,36,0.38)]'
        : 'shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_6px_16px_rgba(0,0,0,0.3)] opacity-90'
        } ${player.isBankrupt ? 'opacity-45 grayscale' : ''}`}
    >
      {/* Glossy top sheen */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 rounded-t-2xl bg-gradient-to-b from-white/25 to-transparent" />

      <div className="relative z-10 flex items-center gap-2.5">
        <div className={`relative flex-shrink-0 transition-transform duration-300 ${rentPop ? 'scale-125 -translate-y-1' : ''}`}>
          <ProfileAvatar url={avatarUrl} index={themeIdx} isAI={player.isAI} size={42} />
          {isActive && (
            <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-lime-400 border-2 border-slate-950" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <p className="font-extrabold text-sm leading-tight truncate drop-shadow-sm flex items-center gap-1.5">
              <span
                className="inline-block w-3 h-3 rounded-full border-2 border-white shadow-[0_0_0_1px_#0f172a] flex-shrink-0"
                style={{ backgroundColor: player.color }}
                title="Pawn Color"
              />
              <span className="truncate">{player.name}{isLocal && <span className="ml-1 text-[10px] opacity-80">(You)</span>}</span>
            </p>
            {player.isBankrupt && (
              <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-rose-600/90 text-white border border-rose-300/50 flex-shrink-0">
                BANKRUPT
              </span>
            )}
            {isActive && (
              <TurnCountdownPill resetKey={turnTimerKey} durationSeconds={phaseDurationSeconds} variant="classic" />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5 mt-0.5 min-w-0">
            <p className="text-base font-black leading-tight drop-shadow-sm shrink-0">
              {formatMoney(player.money)}
            </p>
            {ownedGroups.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 min-w-0 max-w-full">
                {ownedGroups.map((g) => (
                  <span
                    key={g}
                    className="w-2 h-2 rounded-full border border-slate-950 shrink-0"
                    style={{ backgroundColor: groupColors[g] }}
                    title={g}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
        {player.inJail && <Lock className="w-4 h-4 text-amber-200 flex-shrink-0" />}
      </div>

      {/* Decreasing Turn Timer Bar inside Active Player Profile */}
      {isActive && <TurnCountdownBar resetKey={turnTimerKey} durationSeconds={phaseDurationSeconds} />}
    </div>
  );
});
