import { useEffect, type RefObject } from 'react';
import type { BoardEdition, RulesConfig } from '@greedstreet/shared';
import { generateRoomCode, ONLINE_MATCH_START_TIMEOUT_MS, TAB_CLIENT_ID,
  type OnlineQueueMember, type OnlineQueueStartPayload, type joinOnlineQueue } from '../services/friendLobby';
import { createLocalMatchState, type LocalPlayerConfig } from '../store/gameStore';

type MatchRules = Pick<RulesConfig, 'startingMoney' | 'freeParkingJackpot' | 'freeParkingJackpotAmount' |
  'auctionOnDecline' | 'freeParkingCollectsTaxes' | 'incomeTaxMode' | 'bailAmount'> & { boardEdition: BoardEdition };

type QuickMatchCountdownOptions = MatchRules & {
  queueAllReady: boolean;
  latestQueueReadyAt: number;
  queueSessionRef: RefObject<ReturnType<typeof joinOnlineQueue>>;
  queueMembersRef: RefObject<OnlineQueueMember[]>;
  enterQuickMatch: (payload: OnlineQueueStartPayload) => void;
  setQueueReady: (ready: boolean) => void;
  setQueueCountdown: (seconds: number | null) => void;
  setQueueError: (message: string | null) => void;
};

export function useQuickMatchCountdown({
  queueAllReady, latestQueueReadyAt, queueSessionRef, queueMembersRef, enterQuickMatch,
  setQueueCountdown, setQueueReady, setQueueError, startingMoney, freeParkingJackpot,
  freeParkingJackpotAmount, auctionOnDecline, freeParkingCollectsTaxes, incomeTaxMode, bailAmount, boardEdition,
}: QuickMatchCountdownOptions) {
  // Auto-start admin-less Online Queue with synchronized 60-second (1-minute) countdown when 2+ players are Ready
  useEffect(() => {
    if (!queueAllReady) {
      setQueueCountdown(null);
      return;
    }
    const session = queueSessionRef.current;
    if (!session) return;
    const syncStartAt = (latestQueueReadyAt || Date.now()) + 60_000;
    const failStart = () => {
      if (queueSessionRef.current !== session) return;
      session.updateMember({ isReady: false, readyAt: undefined });
      setQueueReady(false);
      setQueueError('The match could not start because not all players connected. Ready up to try again.');
    };
    let launched = false;
    let interval: ReturnType<typeof setInterval> | null = null;

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((syncStartAt - Date.now()) / 1000));
      setQueueCountdown(remaining);
      if (remaining === 0 && !launched) {
        launched = true;
        const membersSnapshot = queueMembersRef.current?.slice(0, 6) ?? [];
        // Deterministic coordinator (no admin UI) creates the match once for everyone
        const coordinator = [...membersSnapshot].sort((a, b) => a.id.localeCompare(b.id))[0];
        if (coordinator?.id === TAB_CLIENT_ID) {
          const matchCode = `QM-${generateRoomCode().slice(3)}`;
          const matchPlayers: LocalPlayerConfig[] = membersSnapshot.map((m) => ({
            name: m.name,
            isAI: false,
            color: m.color,
            clientId: m.id,
            avatarUrl: m.avatarUrl,
          }));
          const gameState = createLocalMatchState(matchPlayers, {
            startingMoney,
            freeParkingJackpot,
            freeParkingJackpotAmount,
            auctionOnDecline,
            freeParkingCollectsTaxes,
            incomeTaxMode,
            bailAmount,
            boardEdition,
          });
          const payload = {
            gameId: gameState.id,
            roomCode: matchCode,
            gameState,
            playerIds: membersSnapshot.map((m) => m.id),
          };
          void session.startMatch(payload).then((started) => {
            if (queueSessionRef.current !== session) return;
            if (started) enterQuickMatch(payload);
            else failStart();
          });
        }
      }
      if (Date.now() >= syncStartAt + ONLINE_MATCH_START_TIMEOUT_MS + 5_000) {
        if (interval) clearInterval(interval);
        failStart();
      }
    };

    interval = setInterval(tick, 500);
    tick();
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [
    queueAllReady,
    latestQueueReadyAt,
    enterQuickMatch,
    startingMoney,
    freeParkingJackpot,
    freeParkingJackpotAmount,
    auctionOnDecline,
    freeParkingCollectsTaxes,
    incomeTaxMode,
    boardEdition,
    bailAmount,
    queueSessionRef,
    queueMembersRef,
    setQueueCountdown,
    setQueueReady,
    setQueueError,
  ]);
}
