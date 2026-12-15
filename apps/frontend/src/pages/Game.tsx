// Game Page - GREEDSTREET 3D Diorama & Responsive HUD
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { useAuth } from '../hooks/useAuth';
import {
  TAB_CLIENT_ID,
  openRoomChannel,
  broadcastRoomMessage,
  saveActiveRoomMatch,
  destroyActiveRoomMatch,
  deleteRoom,
  isLocalRoomHost,
  loadRoomMeta,
} from '../services/friendLobby';
import {
  SlidingRateLimiter,
  validateHostActionEnvelope,
} from '../services/roomProtocol';
import { useAppTheme, type AppThemeMode } from '../services/appTheme';
import {
  compressAvatarFile,
  getCachedPlayerAvatar,
  getStoredAvatar,
  saveStoredAvatar,
} from '../services/avatar';
import { RulebookModal } from '../components/RulebookModal';
import { generateAIChatReplies } from '../services/localAI';
import {
  HUMAN_EMOTES,
  createAIEmoteTracker,
  evaluateAIEmoteReactions,
  type AIEmoteTracker,
} from '../services/emotes';
import {
  Settings,
  Crown,
  Lock,
  Key,
  Volume2,
  VolumeX,
  BookOpen,
  Hammer,
  ArrowLeftRight,
  Maximize2,
  Minimize2,
  Plus,
  Minus,
  Palette,
  Smile,
  Camera,
  Trash2,
  MessageCircle,
  Send,
  Check,
} from 'lucide-react';
import { useGame } from '../hooks/useGame';
import {
  Board,
  PropertyDetail,
  Button,
  Modal,
  Input,
  PlayerAvatar,
  MiniHouse3D,
  MiniHotel3D,
  BOARD_THEMES,
  GreedyCashLoader,
  type BoardThemeId,
  type BoardRentAlert,
  type FlippedBoardCardType,
} from '@monopoly/ui-components';
import { AuctionModal } from '../components/game/AuctionModal';
import { TradeCenterModal } from '../components/game/TradeModals';
import type { AISpeedMode } from './Settings';
import { formatMoney, PropertyGroup, WORLD_EDITIONS, type BoardEdition, type GameState } from '@monopoly/shared';
import { pickFunnyPlayerName } from '../services/localAI';
import {
  playDiceRollSound,
  playMarbleStepSound,
  playCashChimeSound,
  playPropertyPurchasedSound,
  playPropertyNoteSound,
  playChanceCardSound,
  playTaxSound,
  playChatMessageSound,
  playAuctionBidSound,
  playAuctionWonSound,
  playTurnStartSound,
  playGoToJailSound,
  playBuildHouseSound,
  playMortgageSound,
  playTradeOfferSound,
  playBankruptcySound,
} from '../services/sound';

const GROUP_BADGE_COLORS: Record<PropertyGroup, string> = {
  [PropertyGroup.BROWN]: '#7C3F1D',
  [PropertyGroup.LIGHT_BLUE]: '#38BDF8',
  [PropertyGroup.PINK]: '#EC4899',
  [PropertyGroup.ORANGE]: '#F97316',
  [PropertyGroup.RED]: '#EF4444',
  [PropertyGroup.YELLOW]: '#FACC15',
  [PropertyGroup.GREEN]: '#16A34A',
  [PropertyGroup.DARK_BLUE]: '#1D4ED8',
  [PropertyGroup.RAILROAD]: '#1E293B',
  [PropertyGroup.UTILITY]: '#0EA5E9',
};

const GROUP_LIGHT_TEXT_SETS = new Set<PropertyGroup>([
  PropertyGroup.LIGHT_BLUE,
  PropertyGroup.YELLOW,
]);

const GROUP_ORDER: Record<string, number> = {
  brown: 1,
  lightBlue: 2,
  pink: 3,
  orange: 4,
  red: 5,
  yellow: 6,
  green: 7,
  darkBlue: 8,
  railroad: 9,
  utility: 10,
};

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

/** Isolated so typing chat messages never re-renders the Board or Player HUD */
const TableChatForm: React.FC<{ onSend: (text: string) => void }> = React.memo(({ onSend }) => {
  const [text, setText] = useState('');
  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        const trimmed = text.trim();
        if (!trimmed) return;
        setText('');
        onSend(trimmed);
      }}
    >
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Message players..."
        maxLength={140}
        className="flex-1 min-w-0 px-3 py-1.5 rounded-full bg-black/35 border border-white/20 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
      />
      <button
        type="submit"
        aria-label="Send chat message"
        className="w-7 h-7 rounded-full bg-sky-400 hover:bg-sky-300 text-slate-950 flex items-center justify-center flex-shrink-0"
      >
        <Send className="w-3.5 h-3.5" />
      </button>
    </form>
  );
});

export function Game() {
  const { gameId } = useParams<{ gameId: string }>();
  const navigate = useNavigate();
  const {
    gameState,
    currentPlayer,
    currentPlayerId,
    isMyTurn,
    possibleActions,
    selectedPropertyId,
    showPropertyDetail,
    showTradeModal,
    activeTrade,
    showAuctionModal,
    activeAuction,
    auctionOpenBidding,
    auctionPassedPlayerIds,
    aiTradeStatusMsg,
    isSpectator,
    roomTransportStatus,
    setRoomTransportStatus,
    setFocusedTradeId,
    updatePlayerProfile,
    connectionError,
    clearError,
    diceRolling,
    isMovePending,
    joinGame,
    leaveGame,
    rollDice,
    buyProperty,
    startOpenAuction,
    passAuction,
    auctionBid,
    payJailBail,
    useGetOutOfJailFree,
    buildHouse,
    sellHouse,
    mortgageProperty,
    unmortgageProperty,
    proposeTrade,
    acceptTrade,
    rejectTrade,
    clearTradeStatus,
    endTurn,
    collectRent,
    expireRent,
    declareBankruptcy,
    selectProperty,
    setShowPropertyDetail,
    setShowTradeModal,
    setShowAuctionModal,
  } = useGame();

  const { user, isGuest, guestLogin, updateProfile } = useAuth();
  const [showSettings, setShowSettings] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showBuildModal, setShowBuildModal] = useState(false);
  const [showProposeTrade, setShowProposeTrade] = useState(false);
  const [tradeTargetId, setTradeTargetId] = useState<string>('');
  const [offerCash, setOfferCash] = useState<string>('0');
  const [requestCash, setRequestCash] = useState<string>('0');
  const [offerProps, setOfferProps] = useState<string[]>([]);
  const [requestProps, setRequestProps] = useState<string[]>([]);
  const [muted, setMuted] = useState(() => localStorage.getItem('greedstreet_muted') === 'true');
  const [uiProfile, setUiProfile] = useState<
    'monopoly-modern' | 'classic' | 'royal-gold' | 'cyber-neon' | 'emerald-mint' | 'cherry-pop'
  >(() => {
    const saved = localStorage.getItem('greedstreet_ui_profile');
    if (
      saved === 'monopoly-modern' ||
      saved === 'classic' ||
      saved === 'royal-gold' ||
      saved === 'cyber-neon' ||
      saved === 'emerald-mint' ||
      saved === 'cherry-pop'
    )
      return saved;
    return 'classic';
  });
  const [boardTheme, setBoardTheme] = useState<BoardThemeId>(() => {
    const saved = localStorage.getItem('greedstreet_board_theme') as BoardThemeId | null;
    return BOARD_THEMES.some((t) => t.id === saved) && saved ? saved : 'mint-classic';
  });
  const [showThemeModal, setShowThemeModal] = useState(false);

  const selectUiProfile = (
    next: 'monopoly-modern' | 'classic' | 'royal-gold' | 'cyber-neon' | 'emerald-mint' | 'cherry-pop'
  ) => {
    setUiProfile(next);
    localStorage.setItem('greedstreet_ui_profile', next);
  };

  const uiProfileShortLabel =
    uiProfile === 'monopoly-modern'
      ? 'Luxe'
      : uiProfile === 'royal-gold'
        ? 'Gold'
        : uiProfile === 'cyber-neon'
          ? 'Neon'
          : uiProfile === 'emerald-mint'
            ? 'Mint'
            : uiProfile === 'cherry-pop'
              ? 'Pop'
              : 'Retro';

  const selectBoardTheme = (next: BoardThemeId) => {
    setBoardTheme(next);
    localStorage.setItem('greedstreet_board_theme', next);
  };
  const [boardNotification, setBoardNotification] = useState<{
    id: string;
    text: string;
    tone: 'chance' | 'chest' | 'tax';
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [flippedDeck, setFlippedDeck] = useState<FlippedBoardCardType | null>(null);
  const [ownedFilter, setOwnedFilter] = useState<'all' | 'buildable' | 'mortgaged'>('all');
  const [feedExpanded, setFeedExpanded] = useState(false);
  const [feedTab, setFeedTab] = useState<'feed' | 'chat'>('feed');
  const [chatMessages, setChatMessages] = useState<
    Array<{ id: string; playerId?: string; playerName: string; color: string; text: string; ts: number }>
  >([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [appTheme, setAppTheme] = useAppTheme();
  const [animationsEnabled, setAnimationsEnabled] = useState(
    () => localStorage.getItem('greedstreet_animations') !== 'false'
  );
  const [reduceMotion, setReduceMotion] = useState(
    () => localStorage.getItem('greedstreet_reduce_motion') === 'true'
  );
  const [aiSpeed, setAiSpeed] = useState<AISpeedMode>(
    () => (localStorage.getItem('greedstreet_ai_speed') as AISpeedMode) || 'slowest'
  );
  const [autoEndTurn, setAutoEndTurn] = useState(
    () => localStorage.getItem('greedstreet_auto_end_turn') === 'true'
  );
  const [tradeModalTab, setTradeModalTab] = useState<'propose' | 'active'>('propose');
  const [autoFlipCards, setAutoFlipCards] = useState(
    () => localStorage.getItem('greedstreet_autoflip') !== 'false'
  );
  const [myAvatarUrl, setMyAvatarUrl] = useState<string | null>(() => getStoredAvatar());
  const [pendingGameAvatarPreview, setPendingGameAvatarPreview] = useState<string | null>(null);
  const [gameAvatarError, setGameAvatarError] = useState<string | null>(null);
  const [prefPlayerName, setPrefPlayerName] = useState<string>(
    () => user?.username || localStorage.getItem('greedstreet_player_name') || ''
  );
  const [defaultEdition, setDefaultEdition] = useState<BoardEdition>(
    () => (localStorage.getItem('greedstreet_edition') as BoardEdition) || 'indian'
  );
  const [activeEmotes, setActiveEmotes] = useState<Record<string, { emoji: string; ts: number }>>({});
  const [rentPopPlayerId, setRentPopPlayerId] = useState<string | null>(null);
  const [showEmoteBar, setShowEmoteBar] = useState(false);
  const [confirmBankrupt, setConfirmBankrupt] = useState(false);
  const [floatingCashEvents, setFloatingCashEvents] = useState<{ id: string; text: string; tone?: 'gain' | 'loss' }[]>([]);
  const [animatedPositions, setAnimatedPositions] = useState<Record<string, number>>({});
  const [isPawnMoving, setIsPawnMoving] = useState<boolean>(false);
  const [activeRentAlerts, setActiveRentAlerts] = useState<BoardRentAlert[]>([]);
  const rentAlertTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>[]>>({});
  const prevMoneyMapRef = useRef<Record<string, number>>({});
  const prevPosMapRef = useRef<Record<string, number>>({});
  const prevInJailMapRef = useRef<Record<string, boolean>>({});
  const prevPropCountMapRef = useRef<Record<string, number>>({});
  const prevChanceCountRef = useRef<number | null>(null);
  const prevChestCountRef = useRef<number | null>(null);
  const seenRentIdsRef = useRef<Set<string>>(new Set());
  const collectedNotifiedIdsRef = useRef<Set<string>>(new Set());
  const moveFinishAtRef = useRef<number>(0);
  const lastCashChimeAtRef = useRef<number>(0);
  const lastPeerSyncAtRef = useRef<number>(Date.now());
  const lastHostHeartbeatRef = useRef<number>(Date.now());
  const lastHostHeartbeatTsRef = useRef<number>(0);
  const chatEmoteLimiterRef = useRef<SlidingRateLimiter>(new SlidingRateLimiter(12, 8000));
  const requestedAvatarsRef = useRef<Set<string>>(new Set());
  const recentHostAcksRef = useRef<Map<string, { result: any; gameState?: any }>>(new Map());
  const missedTurnsRef = useRef<Record<string, number>>({});
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [failedAvatarUrls, setFailedAvatarUrls] = useState<Record<string, string>>({});
  const pawnMoveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>[]>>({});
  const chanceTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const boardNotificationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const floatingCashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearBoardNotificationTimer = useCallback(() => {
    if (boardNotificationTimerRef.current) {
      clearTimeout(boardNotificationTimerRef.current);
      boardNotificationTimerRef.current = null;
    }
  }, []);

  const showBoardNotification = useCallback(
    (
      notification: { id: string; text: string; tone: 'chance' | 'chest' | 'tax' },
      durationMs = 4200
    ) => {
      clearBoardNotificationTimer();
      setBoardNotification(notification);
      boardNotificationTimerRef.current = setTimeout(() => {
        boardNotificationTimerRef.current = null;
        setBoardNotification((curr) => (curr?.id === notification.id ? null : curr));
      }, durationMs);
    },
    [clearBoardNotificationTimer]
  );

  const dismissBoardNotification = useCallback(() => {
    clearBoardNotificationTimer();
    setBoardNotification(null);
  }, [clearBoardNotificationTimer]);

  const emoteTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const seenEmoteKeysRef = useRef<Set<string>>(new Set());
  const prevGameStateForEmoteRef = useRef<GameState | null>(null);
  const aiEmoteTrackerRef = useRef<AIEmoteTracker | null>(null);
  const desktopEmoteBtnRef = useRef<HTMLButtonElement | null>(null);
  const desktopEmotePickerRef = useRef<HTMLDivElement | null>(null);
  const mobileEmoteBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileEmoteDrawerRef = useRef<HTMLDivElement | null>(null);

  const triggerPlayerEmote = useCallback((playerId: string, emoji: string, ts: number) => {
    const existingTimer = emoteTimersRef.current[playerId];
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    setActiveEmotes((curr) => ({ ...curr, [playerId]: { emoji, ts } }));
    emoteTimersRef.current[playerId] = setTimeout(() => {
      delete emoteTimersRef.current[playerId];
      setActiveEmotes((curr) => {
        if (curr[playerId]?.ts !== ts) return curr;
        const next = { ...curr };
        delete next[playerId];
        return next;
      });
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      for (const t of Object.values(emoteTimersRef.current)) {
        clearTimeout(t);
      }
      emoteTimersRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (!showEmoteBar) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        desktopEmotePickerRef.current?.contains(target) ||
        mobileEmoteDrawerRef.current?.contains(target) ||
        desktopEmoteBtnRef.current?.contains(target) ||
        mobileEmoteBtnRef.current?.contains(target)
      ) {
        return;
      }
      setShowEmoteBar(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowEmoteBar(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showEmoteBar]);

  const deckOpenModeRef = useRef<'manual' | 'auto' | null>(null);
  const autoDeckRollsLeftRef = useRef<number>(0);
  const prevDiceRollRef = useRef<unknown>(null);
  const lastManualRollAtRef = useRef<number>(0);
  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;
  const autoFlipRef = useRef<boolean>(autoFlipCards);
  autoFlipRef.current = autoFlipCards;
  const animationsEnabledRef = useRef<boolean>(animationsEnabled && !reduceMotion);
  animationsEnabledRef.current = animationsEnabled && !reduceMotion;

  const boardHandlersRef = useRef({
    onCollectRent: (_rentId?: string) => { },
    onFlippedDeckChange: (_deck: FlippedBoardCardType | null) => { },
    onActionClick: (_action: string, _data?: any) => { },
    onPropertyClick: (_property: any) => { },
  });
  const stableOnCollectRent = useCallback(
    (rentId?: string) => boardHandlersRef.current.onCollectRent(rentId),
    []
  );
  const stableOnFlippedDeckChange = useCallback(
    (deck: FlippedBoardCardType | null) => boardHandlersRef.current.onFlippedDeckChange(deck),
    []
  );
  const stableOnActionClick = useCallback(
    (action: string, data?: any) => boardHandlersRef.current.onActionClick(action, data),
    []
  );
  const stableOnPropertyClick = useCallback(
    (property: any) => boardHandlersRef.current.onPropertyClick(property),
    []
  );

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => { });
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => { });
      setIsFullscreen(false);
    }
  };

  const [searchParams] = useSearchParams();
  const roomCode = searchParams.get('room')?.trim().toUpperCase() || null;
  const spectatorQueryParam = searchParams.get('spectator') === '1';
  const setActiveRoomCode = useGameStore((s) => s.setActiveRoomCode);
  const setSpectatorMode = useGameStore((s) => s.setSpectatorMode);
  const applyRemoteGameState = useGameStore((s) => s.applyRemoteGameState);

  useEffect(() => {
    setSpectatorMode(spectatorQueryParam);
  }, [spectatorQueryParam, setSpectatorMode]);

  const pendingLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (pendingLeaveTimerRef.current) {
      clearTimeout(pendingLeaveTimerRef.current);
      pendingLeaveTimerRef.current = null;
    }
    if (gameId) {
      void joinGame(gameId, Boolean(roomCode));
    }
    return () => {
      pendingLeaveTimerRef.current = setTimeout(() => {
        pendingLeaveTimerRef.current = null;
        leaveGame();
      }, 60);
    };
  }, [gameId, joinGame, leaveGame, roomCode]);

  useEffect(() => {
    setActiveRoomCode(roomCode);
    if (!roomCode) return;
    const unsubscribe = openRoomChannel(
      roomCode,
      async (msg, envelope) => {
        if (!envelope) return;
        const store = useGameStore.getState();
        const curState = store.gameState;
        const trustedHostId =
          curState?.hostClientId || loadRoomMeta(roomCode)?.hostClientId;

        if (msg.type === 'STATE_SYNC' && msg.senderTabId !== TAB_CLIENT_ID) {
          if (msg.gameState.id !== gameId) return;
          if (envelope.transportSender !== msg.senderTabId) return;
          if (trustedHostId && msg.senderTabId !== trustedHostId) {
            return;
          }
          if (store.roomTransportStatus === 'host_offline' || store.roomTransportStatus === 'reconnecting') {
            setRoomTransportStatus('recovering');
          }
          lastPeerSyncAtRef.current = Date.now();
          lastHostHeartbeatRef.current = Date.now();
          applyRemoteGameState(msg.gameState, msg.senderTabId);
          setRoomTransportStatus('connected');
          if (msg.gameState?.id) {
            saveActiveRoomMatch(roomCode, msg.gameState.id);
          }
          // Request out-of-band avatars once for any unknown non-cleared avatarVersion
          for (const rp of msg.gameState?.players ?? []) {
            if (rp.avatarVersion && rp.avatarVersion > 0 && !rp.avatarUrl && !rp.avatarCleared) {
              const cached = getCachedPlayerAvatar(rp.id, rp.avatarVersion);
              const reqKey = `${rp.id}:${rp.avatarVersion}`;
              if (!cached && !requestedAvatarsRef.current.has(reqKey)) {
                requestedAvatarsRef.current.add(reqKey);
                broadcastRoomMessage(roomCode, {
                  type: 'AVATAR_REQUEST',
                  requesterClientId: TAB_CLIENT_ID,
                  playerId: rp.id,
                  avatarVersion: rp.avatarVersion,
                });
              }
            }
          }
        } else if (msg.type === 'PEER_HEARTBEAT' && msg.senderClientId !== TAB_CLIENT_ID) {
          if (envelope.transportSender !== msg.senderClientId) return;
          lastPeerSyncAtRef.current = Date.now();
          if (msg.isHost) {
            if (trustedHostId && msg.senderClientId !== trustedHostId) return;
            if (msg.ts <= lastHostHeartbeatTsRef.current) return;
            lastHostHeartbeatTsRef.current = msg.ts;
            lastHostHeartbeatRef.current = Date.now();
            if (store.roomTransportStatus === 'host_offline' || store.roomTransportStatus === 'reconnecting') {
              setRoomTransportStatus('recovering');
              broadcastRoomMessage(roomCode, { type: 'SYNC_REQUEST', senderId: TAB_CLIENT_ID });
            }
          }
        } else if (msg.type === 'ROOM_CLOSED' && msg.senderClientId !== TAB_CLIENT_ID) {
          if (trustedHostId && msg.senderClientId && msg.senderClientId !== trustedHostId) {
            return;
          }
          setRoomTransportStatus('room_ended');
        } else if (msg.type === 'SYNC_REQUEST' && msg.senderId !== TAB_CLIENT_ID) {
          lastPeerSyncAtRef.current = Date.now();
          const latest = useGameStore.getState().gameState;
          if (latest && isLocalRoomHost(roomCode)) {
            broadcastRoomMessage(roomCode, {
              type: 'STATE_SYNC',
              gameState: latest,
              senderTabId: TAB_CLIENT_ID,
            });
          }
        } else if (msg.type === 'SPECTATOR_JOIN' && isLocalRoomHost(roomCode)) {
          if (msg.spectator?.clientId && msg.spectator.clientId !== TAB_CLIENT_ID) {
            store.registerSpectator(msg.spectator);
          }
        } else if (msg.type === 'SPECTATOR_LEAVE' && isLocalRoomHost(roomCode)) {
          store.removeSpectator(msg.spectatorId);
        } else if (msg.type === 'ACTION_REQUEST' && isLocalRoomHost(roomCode)) {
          lastPeerSyncAtRef.current = Date.now();
          const cachedAck = recentHostAcksRef.current.get(msg.requestId);
          if (cachedAck) {
            broadcastRoomMessage(roomCode, {
              type: 'ACTION_ACK',
              requestId: msg.requestId,
              targetClientId: msg.senderClientId,
              result: cachedAck.result,
              gameState: cachedAck.gameState ?? curState ?? undefined,
            });
            return;
          }

          if (store.roomTransportStatus === 'room_ended') {
            broadcastRoomMessage(roomCode, {
              type: 'ACTION_ACK',
              requestId: msg.requestId,
              targetClientId: msg.senderClientId,
              result: {
                status: 'rejected',
                error: 'Room session has ended.',
                reasonCode: 'ROOM_ENDED',
                requestId: msg.requestId,
              },
            });
            return;
          }

          const envelopeCheck = validateHostActionEnvelope(curState, {
            ...envelope,
            payload: msg,
          });
          if (!envelopeCheck.ok) {
            broadcastRoomMessage(roomCode, {
              type: 'ACTION_ACK',
              requestId: msg.requestId,
              targetClientId: msg.senderClientId,
              result: {
                status: 'rejected',
                error: envelopeCheck.error,
                reasonCode: envelopeCheck.reasonCode,
                requestId: msg.requestId,
              },
              gameState: envelopeCheck.includeState ? curState ?? undefined : undefined,
            });
            return;
          }

          const result = await store.makeMove({
            ...msg.move,
            id: msg.requestId,
            actionId: msg.requestId,
          });
          const latestState = useGameStore.getState().gameState ?? undefined;
          recentHostAcksRef.current.set(msg.requestId, { result, gameState: latestState });
          if (recentHostAcksRef.current.size > 80) {
            const firstKey = recentHostAcksRef.current.keys().next().value;
            if (firstKey) recentHostAcksRef.current.delete(firstKey);
          }
          broadcastRoomMessage(roomCode, {
            type: 'ACTION_ACK',
            requestId: msg.requestId,
            targetClientId: msg.senderClientId,
            result,
            gameState: latestState,
          });
        } else if (msg.type === 'PROFILE_UPDATE' && msg.senderClientId !== TAB_CLIENT_ID) {
          if (envelope.transportSender !== msg.senderClientId) return;
          updatePlayerProfile(
            msg.playerId,
            {
              name: msg.name,
              avatarUrl: msg.avatarUrl,
              avatarVersion: msg.avatarVersion,
              avatarCleared: msg.avatarCleared,
            },
            true,
            msg.senderClientId
          );
        } else if (msg.type === 'AVATAR_SYNC' && msg.senderClientId !== TAB_CLIENT_ID) {
          if (envelope.transportSender !== msg.senderClientId) return;
          store.applyAvatarSync(
            msg.playerId,
            msg.avatarVersion,
            msg.avatarUrl,
            msg.senderClientId,
            msg.avatarCleared
          );
        } else if (msg.type === 'AVATAR_REQUEST' && msg.requesterClientId !== TAB_CLIENT_ID) {
          const target = curState?.players.find((p) => p.id === msg.playerId);
          if (target && !target.avatarCleared) {
            const ver = msg.avatarVersion ?? target.avatarVersion ?? 1;
            const imgData = target.avatarUrl || getCachedPlayerAvatar(target.id, ver);
            const isLocalOrHost =
              target.clientId === TAB_CLIENT_ID ||
              (!target.clientId && isLocalRoomHost(roomCode)) ||
              isLocalRoomHost(roomCode);
            if (imgData && isLocalOrHost) {
              broadcastRoomMessage(roomCode, {
                type: 'AVATAR_SYNC',
                senderClientId: TAB_CLIENT_ID,
                playerId: target.id,
                avatarVersion: ver,
                avatarUrl: imgData,
                avatarCleared: false,
              });
            }
          }
        } else if (msg.type === 'EMOTE') {
          if (envelope.transportSender !== msg.senderId) return;
          const isRemoteSpec = curState?.spectators?.some((s) => s.clientId === msg.senderId);
          if (isRemoteSpec) return;
          const claimed = curState?.players.find((p) => p.id === msg.playerId);
          if (claimed?.isAI && trustedHostId && msg.senderId !== trustedHostId) {
            return;
          }
          if (
            claimed &&
            !claimed.isAI &&
            claimed.clientId &&
            claimed.clientId !== msg.senderId &&
            msg.senderId !== trustedHostId
          ) {
            return;
          }
          const dedupeKey = `${msg.senderId}:${msg.playerId}:${msg.ts}:${msg.emoji}`;
          if (seenEmoteKeysRef.current.has(dedupeKey)) {
            return;
          }
          seenEmoteKeysRef.current.add(dedupeKey);
          if (seenEmoteKeysRef.current.size > 160) {
            const firstKey = seenEmoteKeysRef.current.values().next().value;
            if (firstKey) seenEmoteKeysRef.current.delete(firstKey);
          }
          if (msg.senderId !== TAB_CLIENT_ID && !chatEmoteLimiterRef.current.allow(`emote:${msg.playerId}`)) {
            return;
          }
          triggerPlayerEmote(msg.playerId, msg.emoji, msg.ts);
        } else if (msg.type === 'CHAT' && msg.senderId !== TAB_CLIENT_ID) {
          if (envelope.transportSender !== msg.senderId) return;
          const isRemoteSpec = curState?.spectators?.some((s) => s.clientId === msg.senderId);
          if (isRemoteSpec) return;
          const claimed = curState?.players.find((p) => p.id === msg.playerId);
          if (claimed && !claimed.isAI && claimed.clientId && claimed.clientId !== msg.senderId && msg.senderId !== trustedHostId) {
            return;
          }
          if (!chatEmoteLimiterRef.current.allow(`chat:${msg.senderId}`)) {
            return;
          }
          playChatMessageSound(muted);
          setChatMessages((prev) => [
            ...prev.slice(-49),
            {
              id: `${msg.senderId}-${msg.ts}`,
              playerId: msg.playerId,
              playerName: msg.playerName,
              color: msg.color,
              text: msg.text,
              ts: msg.ts,
            },
          ]);
          setUnreadChatCount((c) => c + 1);
        }
      },
      {
        gameId,
        onPeerStatus: (status) => {
          const currStatus = useGameStore.getState().roomTransportStatus;
          if (currStatus === 'room_ended') return;
          if (status === 'error') {
            setRoomTransportStatus('reconnecting');
            return;
          }
          if (status === 'connecting') {
            setRoomTransportStatus('connecting');
            return;
          }
          const amHost = isLocalRoomHost(roomCode);
          if (status === 'ready') {
            lastHostHeartbeatRef.current = Date.now();
            setRoomTransportStatus(
              amHost ? 'connected' : 'recovering'
            );
            broadcastRoomMessage(roomCode, { type: 'SYNC_REQUEST', senderId: TAB_CLIENT_ID });
            if (useGameStore.getState().isSpectator) {
              broadcastRoomMessage(roomCode, {
                type: 'SPECTATOR_JOIN',
                spectator: {
                  id: TAB_CLIENT_ID,
                  name: prefPlayerName || 'Spectator',
                  clientId: TAB_CLIENT_ID,
                  joinedAt: Date.now(),
                },
              });
            }
          }
        },
      }
    );
    const heartbeatTimer = setInterval(() => {
      const amHost = isLocalRoomHost(roomCode);
      const currStatus = useGameStore.getState().roomTransportStatus;
      if (currStatus === 'room_ended') return;
      if (amHost) {
        broadcastRoomMessage(roomCode, {
          type: 'PEER_HEARTBEAT',
          senderClientId: TAB_CLIENT_ID,
          isHost: true,
          ts: Date.now(),
        });
      } else if (
        navigator.onLine &&
        Date.now() - lastHostHeartbeatRef.current > 18000 &&
        currStatus !== 'host_offline'
      ) {
        setRoomTransportStatus('host_offline');
      }
    }, 5000);
    const onOnline = () => {
      setIsOnline(true);
      requestSyncNow();
    };
    const onOffline = () => {
      setIsOnline(false);
    };
    const requestSyncNow = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      broadcastRoomMessage(roomCode, { type: 'SYNC_REQUEST', senderId: TAB_CLIENT_ID });
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', requestSyncNow);
    return () => {
      clearInterval(heartbeatTimer);
      if (useGameStore.getState().isSpectator) {
        broadcastRoomMessage(roomCode, {
          type: 'SPECTATOR_LEAVE',
          spectatorId: TAB_CLIENT_ID,
          clientId: TAB_CLIENT_ID,
        });
      }
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', requestSyncNow);
      unsubscribe();
      setActiveRoomCode(null);
    };
  }, [gameId, roomCode, setActiveRoomCode, applyRemoteGameState, updatePlayerProfile, setRoomTransportStatus, prefPlayerName, muted]);

  // Automatic background sweep for expired pending trade offers (runs cleanly even without recipient click)
  useEffect(() => {
    if (!gameState || gameState.phase === 'gameOver') return;
    if (roomCode && !isLocalRoomHost(roomCode)) return;
    const sweepTimer = setInterval(() => {
      const cur = useGameStore.getState().gameState;
      if (!cur || !cur.pendingTrades?.length) return;
      const now = Date.now();
      const hasExpired = cur.pendingTrades.some(
        (t) => t.status === 'pending' && t.expiresAt > 0 && now > t.expiresAt
      );
      if (hasExpired && !useGameStore.getState().isMovePending) {
        void useGameStore.getState().expireTrade();
      }
    }, 4000);
    return () => clearInterval(sweepTimer);
  }, [roomCode, gameState?.id, gameState?.phase]);

  // Destroy idle multiplayer live match if no other player joins/syncs within 10 minutes
  useEffect(() => {
    if (!roomCode || !gameState || gameState.phase === 'gameOver') return;
    const humanCount = gameState.players.filter((p) => !p.isAI).length;
    if (humanCount < 2) return;
    lastPeerSyncAtRef.current = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - lastPeerSyncAtRef.current >= 10 * 60 * 1000) {
        clearInterval(timer);
        destroyActiveRoomMatch(roomCode);
        deleteRoom(roomCode);
        navigate('/play');
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [roomCode, gameState?.id, gameState?.phase, navigate]);

  const clearTimersForRent = useCallback((rentId: string) => {
    const timers = rentAlertTimersRef.current[rentId];
    if (timers) {
      timers.forEach(clearTimeout);
      delete rentAlertTimersRef.current[rentId];
    }
  }, []);

  // Reset per-match rent trackers cleanly if starting/switching to a different match
  const trackedRentGameIdRef = useRef<string | null>(null);
  useEffect(() => {
    const gid = gameState?.id ?? null;
    if (trackedRentGameIdRef.current !== gid) {
      trackedRentGameIdRef.current = gid;
      Object.values(rentAlertTimersRef.current).flat().forEach(clearTimeout);
      rentAlertTimersRef.current = {};
      seenRentIdsRef.current.clear();
      collectedNotifiedIdsRef.current.clear();
      setActiveRentAlerts([]);
    }
  }, [gameState?.id]);

  // Surface any rejected move or connection error via board toast cleanly
  useEffect(() => {
    if (!connectionError) return;
    showBoardNotification({
      id: `err-${Date.now()}`,
      tone: 'tax',
      text: connectionError,
    });
    clearError();
  }, [connectionError, clearError, showBoardNotification]);

  // 16-second concurrent yellow "COLLECT RENT" popups for BOTH Human & AI owners
  // Multiple visitors landing on the same or different properties track and collect independently
  useEffect(() => {
    if (!gameState) return;
    const rawEvents = [
      ...(gameState.rentEvents ?? []),
      ...(gameState.lastRentEvent &&
        !(gameState.rentEvents ?? []).some((r) => r.id === gameState.lastRentEvent!.id)
        ? [gameState.lastRentEvent]
        : []),
    ];
    if (rawEvents.length === 0) return;

    const resolvedIds = new Set<string>();
    for (const ev of rawEvents) {
      if (ev.expired || ev.collected || ev.acknowledged) {
        resolvedIds.add(ev.id);
        clearTimersForRent(ev.id);
        if (ev.collected && !collectedNotifiedIdsRef.current.has(ev.id)) {
          collectedNotifiedIdsRef.current.add(ev.id);
          const owner = gameState.players.find((p) => p.id === ev.ownerId);
          if (owner) {
            setRentPopPlayerId(owner.id);
            const popT = setTimeout(
              () => setRentPopPlayerId((curr) => (curr === owner.id ? null : curr)),
              950
            );
            rentAlertTimersRef.current[`pop-${ev.id}`] = [popT];
            playCashChimeSound(mutedRef.current);
            showBoardNotification({
              id: `rent-collected-${ev.id}`,
              tone: owner.isAI ? 'tax' : 'chance',
              text: `${owner.name} collected ${formatMoney(ev.amount)} rent from ${ev.visitorName}!`,
            });
          }
        }
      }
    }
    if (resolvedIds.size > 0) {
      setActiveRentAlerts((prev) =>
        prev.some((a) => resolvedIds.has(a.id))
          ? prev.filter((a) => !resolvedIds.has(a.id))
          : prev
      );
    }

    const baseWaitMs = Math.max(0, moveFinishAtRef.current - Date.now());
    for (const rentEv of rawEvents) {
      if (seenRentIdsRef.current.has(rentEv.id)) continue;
      seenRentIdsRef.current.add(rentEv.id);

      const owner = gameState.players.find((p) => p.id === rentEv.ownerId);
      const isAI = Boolean(owner?.isAI);
      if (rentEv.expired || rentEv.collected || rentEv.acknowledged) continue;

      const ownerCanCollect = Boolean(
        owner && !owner.isAI && (!roomCode || !owner.clientId || owner.clientId === TAB_CLIENT_ID)
      );
      const alertObj: BoardRentAlert = {
        id: rentEv.id,
        propertyId: rentEv.propertyId,
        boardPosition: rentEv.boardPosition,
        visitorName: rentEv.visitorName,
        ownerId: rentEv.ownerId,
        ownerName: owner?.name ?? 'Owner',
        ownerIsAI: isAI,
        amount: rentEv.amount,
        canCollect: ownerCanCollect,
        isExpiring: false,
      };

      const windowMs = rentEv.expiresAt ? Math.max(1500, rentEv.expiresAt - Date.now()) : 16000;
      const expireAtMs = Math.max(baseWaitMs + 1500, windowMs);
      const grayAtMs = Math.max(baseWaitMs + 500, expireAtMs - 3000);

      const timers: ReturnType<typeof setTimeout>[] = [];
      timers.push(
        setTimeout(() => {
          setActiveRentAlerts((prev) =>
            prev.some((a) => a.id === rentEv.id) ? prev : [...prev, alertObj]
          );
          if (ownerCanCollect) {
            lastCashChimeAtRef.current = Date.now();
            playCashChimeSound(mutedRef.current);
          }
          showBoardNotification({
            id: `rent-${rentEv.id}`,
            tone: isAI ? 'tax' : 'chance',
            text: `${rentEv.visitorName} landed on ${rentEv.propertyName} — ${owner?.name ?? 'Owner'} can collect ${formatMoney(rentEv.amount)} rent!`,
          });
        }, baseWaitMs)
      );

      timers.push(
        setTimeout(() => {
          setActiveRentAlerts((prev) =>
            prev.map((a) => (a.id === rentEv.id ? { ...a, isExpiring: true } : a))
          );
        }, grayAtMs)
      );

      timers.push(
        setTimeout(() => {
          setActiveRentAlerts((prev) => prev.filter((a) => a.id !== rentEv.id));
          clearTimersForRent(rentEv.id);
          void expireRent(rentEv.id);
        }, expireAtMs)
      );

      rentAlertTimersRef.current[rentEv.id] = timers;
    }
  }, [gameState?.id, gameState?.rentEvents, gameState?.lastRentEvent, roomCode, expireRent, showBoardNotification, clearTimersForRent]);

  const handleCollectRent = async (rentId?: string) => {
    const targetAlert = rentId
      ? activeRentAlerts.find((a) => a.id === rentId)
      : activeRentAlerts.find((a) => a.canCollect);
    if (!targetAlert || !targetAlert.canCollect || isSpectator) return;
    const collectorId = targetAlert.ownerId;
    const alertId = targetAlert.id;
    const result = await collectRent(alertId);
    if (result.status !== 'committed') {
      showBoardNotification({
        id: `rent-err-${alertId}-${Date.now()}`,
        tone: 'tax',
        text: result.error || 'Could not collect rent yet. Retry or verify owner status.',
      });
      return;
    }
    lastCashChimeAtRef.current = Date.now();
    playCashChimeSound(muted);
    collectedNotifiedIdsRef.current.add(alertId);
    clearTimersForRent(alertId);
    if (collectorId) {
      setRentPopPlayerId(collectorId);
      const popTimer = setTimeout(
        () => setRentPopPlayerId((curr) => (curr === collectorId ? null : curr)),
        950
      );
      rentAlertTimersRef.current[`pop-${alertId}`] = [popTimer];
    }
    showBoardNotification({
      id: `rent-collected-${alertId}`,
      tone: 'chance',
      text: `${targetAlert.ownerName} collected ${formatMoney(targetAlert.amount)} rent from ${targetAlert.visitorName}!`,
    });
    setActiveRentAlerts((prev) => prev.filter((a) => a.id !== alertId));
  };

  // Surface AI trade evaluations / counter-offer messages cleanly on the board
  useEffect(() => {
    if (!aiTradeStatusMsg) return;
    showBoardNotification(
      {
        id: `trade-${Date.now()}`,
        tone: 'chance',
        text: aiTradeStatusMsg,
      },
      3600
    );
    const t = setTimeout(() => {
      clearTradeStatus();
    }, 3600);
    return () => clearTimeout(t);
  }, [aiTradeStatusMsg, clearTradeStatus, showBoardNotification]);

  // Phase-specific decreasing timer: 60s (1 minute) per turn / buy / live auction
  // Timer badges & bars run locally in isolated components so <Game /> stays at 0 re-renders/sec!
  const isAuctionPhase = Boolean(gameState?.phase === 'auction' && activeAuction && !isPawnMoving && !diceRolling);
  const canRollNow = possibleActions.includes('rollDice');
  const canEndTurnNow = possibleActions.includes('endTurn');
  const turnTimerKey = `${gameState?.turn ?? 0}-${gameState?.currentPlayerIndex ?? 0}-${gameState?.phase ?? 'init'}-${isAuctionPhase ? 'auc' : 'turn'}-${canRollNow ? 'r' : 'n'}-${canEndTurnNow ? 'e' : 'w'}`;
  const turnTimerExpireRef = useRef<() => void>(() => { });
  turnTimerExpireRef.current = () => {
    if (!gameState || isPawnMoving) return;
    if (isAuctionPhase) {
      passAuction(true);
      return;
    }
    if (!currentPlayer || currentPlayer.isAI) return;
    // Never advance turns or penalize AFK simply because connection dropped or is recovering
    if (!isOnline || (Boolean(roomCode) && roomTransportStatus !== 'connected')) {
      return;
    }
    const hostRecoveringRemoteTurn = Boolean(
      roomCode && isLocalRoomHost(roomCode) && !isMyTurn
    );
    if (roomCode && !isMyTurn && !hostRecoveringRemoteTurn) return;
    if (!roomCode && !isMyTurn) return;

    if (roomCode) {
      const nextMissed = (missedTurnsRef.current[currentPlayer.id] ?? 0) + 1;
      missedTurnsRef.current[currentPlayer.id] = nextMissed;
      if (nextMissed >= 3) {
        showBoardNotification({
          id: `afk-${Date.now()}`,
          tone: 'tax',
          text: `${currentPlayer.name} missed 3 rounds and was disconnected from the match.`,
        });
        void declareBankruptcy(currentPlayer.id, true);
        return;
      }
      showBoardNotification({
        id: `wait-${Date.now()}`,
        tone: 'tax',
        text: `${hostRecoveringRemoteTurn ? 'Host timer recovery: ' : ''}Waiting for ${currentPlayer.name} (${nextMissed}/3 missed rounds)...`,
      });
    }

    if (hostRecoveringRemoteTurn) {
      if (canEndTurnNow) {
        void endTurn();
      } else if (canRollNow && !diceRolling) {
        playDiceRollSound(mutedRef.current);
        void rollDice();
      }
      return;
    }

    if (canRollNow && !diceRolling && Date.now() - lastManualRollAtRef.current >= 1500) {
      lastManualRollAtRef.current = Date.now();
      playDiceRollSound(mutedRef.current);
      void rollDice();
    } else if (canEndTurnNow) {
      void endTurn();
    }
  };

  useEffect(() => {
    if (!gameState || gameState.phase === 'gameOver' || isPawnMoving) return;
    const timeoutId = setTimeout(() => {
      turnTimerExpireRef.current();
    }, 60 * 1000);
    return () => clearTimeout(timeoutId);
  }, [turnTimerKey, isPawnMoving, gameState?.phase]);

  // Detect cash gain or deduction cleanly: red (-loss) vs green (+gain), never masking a rent charge with AI gain
  useEffect(() => {
    if (!gameState) return;
    const prevMap = prevMoneyMapRef.current;
    const rawChanges: { player: (typeof gameState.players)[number]; diff: number }[] = [];
    const localOwnerId =
      gameState.players.find((p) => p.clientId === TAB_CLIENT_ID)?.id ??
      gameState.players.find((p) => !p.isAI)?.id;
    for (const p of gameState.players) {
      const prev = prevMap[p.id];
      if (prev !== undefined && p.money !== prev) {
        rawChanges.push({ player: p, diff: p.money - prev });
      }
      prevMap[p.id] = p.money;
    }

    const viewerLost = rawChanges.some((c) => c.player.id === localOwnerId && c.diff < 0);
    const newEvents: { id: string; text: string; tone: 'gain' | 'loss' }[] = [];
    for (const { player: p, diff } of rawChanges) {
      // When the local human just paid an AI, show the human's red deduction without overlaying a green AI +$ badge
      if (viewerLost && p.isAI && diff > 0) continue;
      const sign = diff > 0 ? '+' : '-';
      const tone: 'gain' | 'loss' = diff > 0 ? 'gain' : 'loss';
      newEvents.push({
        id: `${p.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: `${p.name} ${sign}${formatMoney(Math.abs(diff))}`,
        tone,
      });
      if (diff > 0 && p.id === localOwnerId && Date.now() - lastCashChimeAtRef.current > 250) {
        lastCashChimeAtRef.current = Date.now();
        playCashChimeSound(mutedRef.current);
      }
    }
    if (newEvents.length > 0) {
      setFloatingCashEvents((curr) => [...curr.slice(-2), ...newEvents]);
      if (floatingCashTimerRef.current) clearTimeout(floatingCashTimerRef.current);
      floatingCashTimerRef.current = setTimeout(() => {
        floatingCashTimerRef.current = null;
        setFloatingCashEvents((curr) =>
          curr.filter((e) => !newEvents.some((n) => n.id === e.id))
        );
      }, 1450);
    }
  }, [gameState?.players]);

  // Clean up pawn, chance, rent, chat, and board notification timers cleanly on unmount
  useEffect(() => {
    return () => {
      Object.values(pawnMoveTimersRef.current).flat().forEach(clearTimeout);
      pawnMoveTimersRef.current = {};
      chanceTimersRef.current.forEach(clearTimeout);
      Object.values(rentAlertTimersRef.current).flat().forEach(clearTimeout);
      rentAlertTimersRef.current = {};
      chatTimersRef.current.forEach(clearTimeout);
      if (boardNotificationTimerRef.current) clearTimeout(boardNotificationTimerRef.current);
      if (floatingCashTimerRef.current) clearTimeout(floatingCashTimerRef.current);
    };
  }, []);

  // Safety guard: never leave isPawnMoving or stale animatedPositions blocking a turn transition
  useEffect(() => {
    if (!isPawnMoving) return;
    const remaining = Math.min(1400, Math.max(0, moveFinishAtRef.current - Date.now()));
    const guard = setTimeout(() => {
      setIsPawnMoving(false);
    }, remaining + 80);
    return () => clearTimeout(guard);
  }, [isPawnMoving, gameState?.turn, gameState?.currentPlayerIndex, possibleActions]);

  // Step-by-step per-player marble/pawn movement (timers isolated per player so turns never cancel each other)
  useEffect(() => {
    if (!gameState) return;

    const clearPlayerTimers = (pid: string) => {
      const existing = pawnMoveTimersRef.current[pid];
      if (existing) {
        existing.forEach(clearTimeout);
        delete pawnMoveTimersRef.current[pid];
      }
    };

    for (const p of gameState.players) {
      const prevPos = prevPosMapRef.current[p.id];
      const prevInJail = prevInJailMapRef.current[p.id] ?? false;
      const targetPos = p.position;
      prevPosMapRef.current[p.id] = targetPos;
      prevInJailMapRef.current[p.id] = p.inJail;

      if (prevPos === undefined) {
        setAnimatedPositions((curr) => ({ ...curr, [p.id]: targetPos }));
        continue;
      }

      if (prevPos !== targetPos) {
        clearPlayerTimers(p.id);
        const timers: ReturnType<typeof setTimeout>[] = [];

        const steps = (targetPos - prevPos + 40) % 40;
        const landedSpace = gameState.board.find((b) => b.boardPosition === targetPos);
        const landedLower = landedSpace?.name.toLowerCase() ?? '';
        const isIncomeTax = landedLower.includes('income tax');
        const isLuxuryTax = landedLower.includes('luxury tax');

        // If sent directly to jail, play Jail SFX, announce clearly (no $200 GO salary) & settle pawn
        if (p.inJail && !prevInJail && targetPos === 10) {
          setIsPawnMoving(true);
          moveFinishAtRef.current = Date.now() + 260;
          setAnimatedPositions((curr) => ({ ...curr, [p.id]: targetPos }));
          playGoToJailSound(muted);
          showBoardNotification({
            id: `jail-${Date.now()}-${p.id}`,
            tone: 'tax',
            text: `${p.name} was sent directly to JAIL! (Turn ends, no $200 GO salary)`,
          });
          timers.push(setTimeout(() => setIsPawnMoving(false), 260));
          pawnMoveTimersRef.current[p.id] = timers;
        } else if (!animationsEnabled || reduceMotion) {
          moveFinishAtRef.current = Date.now();
          setAnimatedPositions((curr) => ({ ...curr, [p.id]: targetPos }));
          setIsPawnMoving(false);
          if (isIncomeTax || isLuxuryTax) {
            const deckType: FlippedBoardCardType = isIncomeTax ? 'incomeTax' : 'luxuryTax';
            if (autoFlipCards) {
              deckOpenModeRef.current = 'auto';
              autoDeckRollsLeftRef.current = 2;
              setFlippedDeck(deckType);
            }
            playTaxSound(muted);
            const taxInfo = gameState.lastTaxPaid;
            const recipient = taxInfo?.toFreeParking ? 'Free Parking Pot' : 'Bank';
            const paidAmt =
              taxInfo?.amount ??
              (isIncomeTax
                ? gameState.rulesConfig.incomeTaxAmount
                : gameState.rulesConfig.luxuryTaxAmount);
            const taxLabel = isIncomeTax ? 'Income Tax' : 'Luxury Tax';
            showBoardNotification({
              id: `${Date.now()}-${p.id}`,
              tone: 'tax',
              text: `${p.name} paid $${paidAmt} ${taxLabel} to ${recipient}!`,
            });
          }
        } else {
          // Sequence dice spin (~320ms) -> smooth step-by-step pawn travel -> brief settle on landed tile
          const diceWaitMs = 320;
          const waypoints: number[] = [];
          if (steps <= 12) {
            for (let s = 1; s <= steps; s++) {
              waypoints.push((prevPos + s) % 40);
            }
          } else {
            const corners = [10, 20, 30, 0].filter((corner) =>
              prevPos < targetPos
                ? corner > prevPos && corner < targetPos
                : corner > prevPos || corner < targetPos
            );
            for (const c of corners) {
              if (!waypoints.includes(c)) waypoints.push(c);
            }
            if (waypoints[waypoints.length - 1] !== targetPos) {
              waypoints.push(targetPos);
            }
          }
          const stepMs = steps <= 12 ? 78 : 180;
          const settleMs = 240;
          const finishMs = diceWaitMs + waypoints.length * stepMs + settleMs;
          setIsPawnMoving(true);
          moveFinishAtRef.current = Date.now() + finishMs;

          waypoints.forEach((wp, idx) => {
            const t = setTimeout(() => {
              setAnimatedPositions((curr) => ({ ...curr, [p.id]: wp }));
              playMarbleStepSound(idx, mutedRef.current);

              if (idx === waypoints.length - 1 && (isIncomeTax || isLuxuryTax)) {
                const deckType: FlippedBoardCardType = isIncomeTax ? 'incomeTax' : 'luxuryTax';
                if (autoFlipRef.current) {
                  deckOpenModeRef.current = 'auto';
                  autoDeckRollsLeftRef.current = 2;
                  setFlippedDeck(deckType);
                }
                playTaxSound(mutedRef.current);
                const taxInfo = gameState.lastTaxPaid;
                const recipient = taxInfo?.toFreeParking ? 'Free Parking Pot' : 'Bank';
                const paidAmt = taxInfo?.amount ?? (isIncomeTax ? gameState.rulesConfig.incomeTaxAmount : gameState.rulesConfig.luxuryTaxAmount);
                const taxLabel = isIncomeTax ? 'Income Tax' : 'Luxury Tax';
                showBoardNotification({
                  id: `${Date.now()}-${p.id}`,
                  tone: 'tax',
                  text: `${p.name} paid $${paidAmt} ${taxLabel} to ${recipient}!`,
                });
              }
            }, diceWaitMs + idx * stepMs);
            timers.push(t);
          });

          timers.push(
            setTimeout(() => {
              delete pawnMoveTimersRef.current[p.id];
              setIsPawnMoving(false);
            }, finishMs)
          );
          pawnMoveTimersRef.current[p.id] = timers;
        }
      }
    }
  }, [gameState?.players, gameState?.lastTaxPaid]);

  // Whenever a turn advances cleanly, clear lingering isPawnMoving state so human Roll Dice renders immediately
  useEffect(() => {
    setIsPawnMoving(false);
    if (!gameState) return;
    setAnimatedPositions((curr) => {
      let changed = false;
      const next = { ...curr };
      for (const p of gameState.players) {
        if (!pawnMoveTimersRef.current[p.id] && next[p.id] !== p.position) {
          next[p.id] = p.position;
          changed = true;
        }
      }
      return changed ? next : curr;
    });
  }, [gameState?.turn, gameState?.currentPlayerIndex]);

  // Reliable Chance & Community Chest draw detector (waits for pawn arrival, works even on movement cards!)
  useEffect(() => {
    if (!gameState) return;
    const chanceLen = gameState.chanceDiscard.length;
    const chestLen = gameState.communityChestDiscard.length;

    if (prevChanceCountRef.current === null) {
      prevChanceCountRef.current = chanceLen;
    }
    if (prevChestCountRef.current === null) {
      prevChestCountRef.current = chestLen;
    }

    const actor = gameState.players[gameState.currentPlayerIndex];
    const waitMs = Math.max(0, moveFinishAtRef.current - Date.now());

    if (chanceLen > prevChanceCountRef.current) {
      chanceTimersRef.current.forEach(clearTimeout);
      chanceTimersRef.current = [];
      const drawn = gameState.chanceDiscard[chanceLen - 1];
      chanceTimersRef.current.push(
        setTimeout(() => {
          if (autoFlipCards) {
            deckOpenModeRef.current = 'auto';
            autoDeckRollsLeftRef.current = 2;
            setFlippedDeck('chance');
          }
          playChanceCardSound(muted);
          showBoardNotification({
            id: `chance-${Date.now()}`,
            tone: 'chance',
            text: drawn
              ? `${actor?.name ?? 'Player'} drew Chance: ${drawn.text}`
              : `${actor?.name ?? 'Player'} drew a Chance card!`,
          }, 4500);
        }, waitMs)
      );
    } else if (chestLen > prevChestCountRef.current) {
      chanceTimersRef.current.forEach(clearTimeout);
      chanceTimersRef.current = [];
      const drawn = gameState.communityChestDiscard[chestLen - 1];
      chanceTimersRef.current.push(
        setTimeout(() => {
          if (autoFlipCards) {
            deckOpenModeRef.current = 'auto';
            autoDeckRollsLeftRef.current = 2;
            setFlippedDeck('communityChest');
          }
          playChanceCardSound(muted);
          showBoardNotification({
            id: `chest-${Date.now()}`,
            tone: 'chest',
            text: drawn
              ? `${actor?.name ?? 'Player'} drew Community Chest: ${drawn.text}`
              : `${actor?.name ?? 'Player'} drew a Community Chest card!`,
          }, 4500);
        }, waitMs)
      );
    }

    prevChanceCountRef.current = chanceLen;
    prevChestCountRef.current = chestLen;
  }, [gameState?.chanceDiscard.length, gameState?.communityChestDiscard.length, muted, showBoardNotification]);

  // Play Turn Start chime ONLY for the player whose turn it actually is (never for AI or other devices)
  const prevTurnSpeakerRef = useRef<string | null>(null);
  useEffect(() => {
    if (!gameState || gameState.phase === 'gameOver') return;
    const key = `${gameState.turn}-${gameState.currentPlayerIndex}`;
    if (prevTurnSpeakerRef.current === null) {
      prevTurnSpeakerRef.current = key;
      return;
    }
    if (prevTurnSpeakerRef.current !== key) {
      prevTurnSpeakerRef.current = key;
      const activeP = gameState.players[gameState.currentPlayerIndex];
      const isActiveLocalHuman = Boolean(
        activeP &&
        !activeP.isAI &&
        (!roomCode || !activeP.clientId || activeP.clientId === TAB_CLIENT_ID)
      );
      if (isActiveLocalHuman) {
        playTurnStartSound(muted);
      }
    }
  }, [gameState?.turn, gameState?.currentPlayerIndex, gameState?.phase, roomCode, muted]);

  // Trade offer arrival chime (targeted player only) & Bankruptcy sound
  const prevTradeIdRef = useRef<string | null>(null);
  useEffect(() => {
    const tr = gameState?.activeTrade;
    if (tr && tr.id !== prevTradeIdRef.current) {
      prevTradeIdRef.current = tr.id;
      const targetP = gameState?.players.find((p) => p.id === tr.toPlayerId);
      if (targetP && !targetP.isAI && (!roomCode || !targetP.clientId || targetP.clientId === TAB_CLIENT_ID)) {
        playTradeOfferSound(muted);
      }
    } else if (!tr) {
      prevTradeIdRef.current = null;
    }
  }, [gameState?.activeTrade, gameState?.players, roomCode, muted]);

  const prevBankruptCountRef = useRef<number>(0);
  useEffect(() => {
    if (!gameState) return;
    const count = gameState.players.filter((p) => p.isBankrupt).length;
    if (count > prevBankruptCountRef.current) {
      playBankruptcySound(muted);
    }
    prevBankruptCountRef.current = count;
  }, [gameState?.players, muted]);

  // Announce who won an auction & took the property deed
  const lastSeenAuctionResultIdRef = useRef<string | null>(null);
  useEffect(() => {
    const res = gameState?.lastAuctionResult;
    if (!res || res.id === lastSeenAuctionResultIdRef.current) return;
    lastSeenAuctionResultIdRef.current = res.id;
    showBoardNotification(
      {
        id: `auc-res-${res.id}`,
        tone: 'chance',
        text: res.winnerName
          ? `🔨 SOLD! ${res.winnerName} won ${res.propertyName} for ${formatMoney(res.amount)}!`
          : `🔨 Auction closed — ${res.propertyName} remains with the Bank.`,
      },
      4400
    );
  }, [gameState?.lastAuctionResult, showBoardNotification]);

  // Allow Escape key to dismiss non-Modal PropertyDetail overlay cleanly
  useEffect(() => {
    if (!showPropertyDetail || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowPropertyDetail(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showPropertyDetail, setShowPropertyDetail]);

  // Optional Auto-End Turn setting once human finishes actions
  useEffect(() => {
    if (
      !autoEndTurn ||
      !isMyTurn ||
      !canEndTurnNow ||
      isPawnMoving ||
      isAuctionPhase ||
      showAuctionModal ||
      showTradeModal ||
      showProposeTrade ||
      showBuildModal ||
      Boolean(gameState?.activeDebt && gameState.activeDebt.remainingAmount > 0)
    ) {
      return;
    }
    const t = setTimeout(() => {
      endTurn();
    }, 900);
    return () => clearTimeout(t);
  }, [
    autoEndTurn,
    isMyTurn,
    canEndTurnNow,
    isPawnMoving,
    isAuctionPhase,
    showAuctionModal,
    showTradeModal,
    showProposeTrade,
    showBuildModal,
    currentPlayer?.money,
    endTurn,
  ]);

  // Play purchase sound whenever any player buys a property (and auction gavel SFX on auction bids)
  const prevAuctionBidRef = useRef<{ id: string; bid: number; hadWinner: boolean } | null>(null);
  useEffect(() => {
    const auc = gameState?.activeAuction;
    if (auc) {
      const prev = prevAuctionBidRef.current;
      if (auc.currentBid > 0 && (!prev || prev.id !== auc.id || auc.currentBid > prev.bid)) {
        playAuctionBidSound(muted);
      }
      prevAuctionBidRef.current = {
        id: auc.id,
        bid: auc.currentBid,
        hadWinner: Boolean(auc.currentBidderId),
      };
    } else if (prevAuctionBidRef.current?.hadWinner) {
      playAuctionWonSound(muted);
      prevAuctionBidRef.current = null;
    } else {
      prevAuctionBidRef.current = null;
    }
  }, [gameState?.activeAuction, muted]);

  useEffect(() => {
    if (!gameState) return;
    let purchased = false;
    for (const p of gameState.players) {
      const prevCount = prevPropCountMapRef.current[p.id];
      if (prevCount !== undefined && p.properties.length > prevCount) {
        purchased = true;
      }
      prevPropCountMapRef.current[p.id] = p.properties.length;
    }
    if (purchased) {
      playPropertyPurchasedSound(muted);
    }
  }, [gameState?.players, muted]);

  // Auto-close Chance / Community Chest / Tax card after 2 subsequent dice rolls & play dice SFX on AI/remote rolls
  useEffect(() => {
    const roll = gameState?.diceRoll;
    if (!roll || roll === prevDiceRollRef.current) return;
    prevDiceRollRef.current = roll;

    if (Date.now() - lastManualRollAtRef.current > 800) {
      playDiceRollSound(muted);
    }

    if (deckOpenModeRef.current === 'auto' && flippedDeck !== null) {
      autoDeckRollsLeftRef.current -= 1;
      if (autoDeckRollsLeftRef.current <= 0) {
        setFlippedDeck(null);
        deckOpenModeRef.current = null;
      }
    }
  }, [gameState?.diceRoll, flippedDeck]);

  // Prevent stale popups from getting stuck when phase or turn changes
  useEffect(() => {
    if (!gameState) return;
    if (gameState.phase !== 'auction' && !possibleActions.includes('buyProperty')) {
      setShowAuctionModal(false);
    }
  }, [gameState?.phase, possibleActions, setShowAuctionModal]);

  useEffect(() => {
    setShowPropertyDetail(false);
  }, [gameState?.turn, gameState?.currentPlayerIndex, setShowPropertyDetail]);

  // Allow closing any open popup anytime with Escape key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showPropertyDetail) setShowPropertyDetail(false);
      if (showAuctionModal) setShowAuctionModal(false);
      if (showTradeModal) setShowTradeModal(false);
      if (showProposeTrade) setShowProposeTrade(false);
      if (showRules) setShowRules(false);
      if (showThemeModal) setShowThemeModal(false);
      if (flippedDeck) setFlippedDeck(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    showPropertyDetail,
    showAuctionModal,
    showTradeModal,
    showProposeTrade,
    showRules,
    showThemeModal,
    flippedDeck,
    setShowPropertyDetail,
    setShowAuctionModal,
    setShowTradeModal,
  ]);

  const handleFlippedDeckChange = (deck: FlippedBoardCardType | null) => {
    deckOpenModeRef.current = deck ? 'manual' : null;
    autoDeckRollsLeftRef.current = 0;
    if (deck === 'chance' || deck === 'communityChest') {
      playChanceCardSound(muted);
    } else if (deck === 'incomeTax' || deck === 'luxuryTax') {
      playTaxSound(muted);
    }
    setFlippedDeck(deck);
  };

  const highlightedProperties = useMemo(
    () => (selectedPropertyId ? [selectedPropertyId] : []),
    [selectedPropertyId]
  );

  const humanPlayers = gameState ? gameState.players.filter((p) => !p.isAI) : [];
  const localViewerPlayer = gameState
    ? gameState.players.find((p) => p.clientId === TAB_CLIENT_ID) ??
    (currentPlayer && !currentPlayer.isAI
      ? currentPlayer
      : humanPlayers[0] ?? currentPlayer)
    : undefined;

  const myPurchasedProps = useMemo(() => {
    if (!gameState || !localViewerPlayer) return [];
    return gameState.board
      .filter((p) => p.ownerId === localViewerPlayer.id)
      .sort((a, b) => {
        const ga = a.group ? (GROUP_ORDER[a.group] ?? 99) : 99;
        const gb = b.group ? (GROUP_ORDER[b.group] ?? 99) : 99;
        if (ga !== gb) return ga - gb;
        return a.boardPosition - b.boardPosition;
      });
  }, [gameState, localViewerPlayer?.id]);

  useEffect(() => {
    if (isSpectator) setShowEmoteBar(false);
  }, [isSpectator]);

  const handleSendEmote = (emoji: string) => {
    if (!gameState || isSpectator || useGameStore.getState().isSpectator) return;
    const senderPlayer = roomCode
      ? gameState.players.find((p) => p.clientId === TAB_CLIENT_ID)
      : (!currentPlayer?.isAI ? currentPlayer : gameState.players.find((p) => !p.isAI)) ||
        currentPlayer;
    if (!senderPlayer) return;
    if (!chatEmoteLimiterRef.current.allow(`emote:${senderPlayer.id}`)) {
      setShowEmoteBar(false);
      return;
    }
    const ts = Date.now();
    seenEmoteKeysRef.current.add(`${TAB_CLIENT_ID}:${senderPlayer.id}:${ts}:${emoji}`);
    triggerPlayerEmote(senderPlayer.id, emoji, ts);
    if (roomCode) {
      broadcastRoomMessage(roomCode, {
        type: 'EMOTE',
        senderId: TAB_CLIENT_ID,
        playerId: senderPlayer.id,
        playerName: senderPlayer.name,
        emoji,
        ts,
      });
    }
    setShowEmoteBar(false);
  };

  // Host-authoritative, transition-driven AI emote reactions (zero game-state mutation)
  useEffect(() => {
    if (!gameState) {
      prevGameStateForEmoteRef.current = null;
      aiEmoteTrackerRef.current = null;
      return;
    }
    const prevState = prevGameStateForEmoteRef.current;
    if (!aiEmoteTrackerRef.current || !prevState || prevState.id !== gameState.id) {
      aiEmoteTrackerRef.current = createAIEmoteTracker(gameState);
      prevGameStateForEmoteRef.current = gameState;
      return;
    }
    const isAuthority = !roomCode || isLocalRoomHost(roomCode);
    if (!isAuthority) {
      prevGameStateForEmoteRef.current = gameState;
      return;
    }
    const reactions = evaluateAIEmoteReactions(
      prevState,
      gameState,
      aiEmoteTrackerRef.current,
      Date.now()
    );
    prevGameStateForEmoteRef.current = gameState;
    for (const r of reactions) {
      seenEmoteKeysRef.current.add(`${TAB_CLIENT_ID}:${r.playerId}:${r.ts}:${r.emoji}`);
      triggerPlayerEmote(r.playerId, r.emoji, r.ts);
      if (roomCode) {
        broadcastRoomMessage(roomCode, {
          type: 'EMOTE',
          senderId: TAB_CLIENT_ID,
          playerId: r.playerId,
          playerName: r.playerName,
          emoji: r.emoji,
          ts: r.ts,
        });
      }
    }
  }, [gameState, roomCode, triggerPlayerEmote]);

  const handleSendChat = useCallback((trimmed: string) => {
    if (!trimmed || useGameStore.getState().isSpectator) return;
    const latestState = useGameStore.getState().gameState;
    const activeCurr = latestState?.players[latestState.currentPlayerIndex];
    const senderPlayer = roomCode
      ? latestState?.players.find((p) => p.clientId === TAB_CLIENT_ID)
      : latestState?.players.find((p) => p.clientId === TAB_CLIENT_ID) ??
      latestState?.players.find((p) => !p.isAI) ??
      activeCurr;
    if (!senderPlayer) return;
    const ts = Date.now();
    playChatMessageSound(mutedRef.current);
    setChatMessages((prev) => [
      ...prev.slice(-49),
      {
        id: `${TAB_CLIENT_ID}-${ts}`,
        playerId: senderPlayer.id,
        playerName: senderPlayer.name,
        color: senderPlayer.color,
        text: trimmed,
        ts,
      },
    ]);
    if (roomCode) {
      broadcastRoomMessage(roomCode, {
        type: 'CHAT',
        senderId: TAB_CLIENT_ID,
        playerId: senderPlayer.id,
        playerName: senderPlayer.name,
        color: senderPlayer.color,
        text: trimmed,
        ts,
      });
    }

    // Dynamic sarcastic/funny AI chat responses (when AI players are in the match)
    if (latestState && (!roomCode || isLocalRoomHost(roomCode))) {
      const latestLog = latestState.moveLog[latestState.moveLog.length - 1];
      const latestSummary =
        latestLog?.data && typeof (latestLog.data as Record<string, unknown>).summary === 'string'
          ? String((latestLog.data as Record<string, unknown>).summary)
          : undefined;
      const replies = generateAIChatReplies(
        trimmed,
        latestState.players,
        senderPlayer.name,
        chatMessages.slice(-6),
        latestSummary
      );
      for (const reply of replies) {
        const ct = setTimeout(() => {
          playChatMessageSound(mutedRef.current);
          const replyTs = Date.now();
          setChatMessages((prev) => [
            ...prev.slice(-49),
            {
              id: `${reply.playerId}-${replyTs}`,
              playerId: reply.playerId,
              playerName: reply.playerName,
              color: reply.color,
              text: reply.text,
              ts: replyTs,
            },
          ]);
          setUnreadChatCount((c) => c + 1);
          if (roomCode) {
            broadcastRoomMessage(roomCode, {
              type: 'CHAT',
              senderId: TAB_CLIENT_ID,
              playerId: reply.playerId,
              playerName: reply.playerName,
              color: reply.color,
              text: reply.text,
              ts: replyTs,
            });
          }
        }, reply.delayMs);
        chatTimersRef.current.push(ct);
      }
    }
  }, [roomCode, chatMessages]);

  const handleRollWithSound = (useBonusRoll = false) => {
    if (isSpectator || diceRolling || (gameState?.diceRoll && !useBonusRoll)) return;
    if (currentPlayer) missedTurnsRef.current[currentPlayer.id] = 0;
    lastManualRollAtRef.current = Date.now();
    playDiceRollSound(muted);
    void rollDice(useBonusRoll);
  };

  if (!gameState || !currentPlayer) {
    return (
      <div className="gs-game-shell min-h-screen bg-[#071510] flex items-center justify-center p-4">
        <div className="text-center space-y-4 gs-modal-pop-in">
          <GreedyCashLoader size={92} />
          <p className="text-amber-200 font-['Fredoka',sans-serif] text-base font-bold">
            {roomCode ? 'Waiting for the host to send the game state...' : 'Counting the cash & setting up the board...'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/play')}
            className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-xs font-bold text-slate-200"
          >
            Back to Match Setup
          </button>
        </div>
      </div>
    );
  }

  const hasPendingPawnMove = gameState.players.some((p) => {
    if (p.isBankrupt) return false;
    const anim = animatedPositions[p.id];
    return anim !== undefined && anim !== p.position;
  });
  const blockPopupsForMove = diceRolling || isPawnMoving || hasPendingPawnMove;

  const handleActionClick = (action: string, data?: any) => {
    if (isSpectator && action !== 'inspectCurrentProperty') {
      return;
    }
    const ownedProp =
      data?.propertyId
        ? gameState.board.find((p) => p.id === data.propertyId)
        : undefined;
    switch (action) {
      case 'rollDice':
        if (!isMyTurn || isSpectator) return;
        handleRollWithSound(false);
        break;
      case 'rollBonusDice':
        if (!isMyTurn || isSpectator) return;
        handleRollWithSound(true);
        break;
      case 'buyProperty':
        if (!isMyTurn) return;
        buyProperty(data.propertyId);
        break;
      case 'bid':
        auctionBid(activeAuction!.id, data.amount);
        break;
      case 'pass':
        passAuction();
        break;
      case 'payBail':
        if (!isMyTurn) return;
        payJailBail();
        break;
      case 'useGOOJF':
        if (!isMyTurn) return;
        // eslint-disable-next-line react-hooks/rules-of-hooks -- store action method, not a React Hook
        useGetOutOfJailFree();
        break;
      case 'endTurn':
        if (!isMyTurn) return;
        endTurn();
        break;
      case 'inspectCurrentProperty': {
        if (currentSpace && gameState.declinedPropertyIdThisTurn === currentSpace.id) {
          break;
        }
        const canReopenBuy =
          isMyTurn &&
          possibleActions.includes('buyProperty') &&
          currentSpace &&
          !currentSpace.ownerId &&
          (currentSpace.type === 'street' ||
            currentSpace.type === 'railroad' ||
            currentSpace.type === 'utility');
        const targetAuction =
          activeAuction ??
          gameState.activeAuction ??
          (canReopenBuy && currentSpace
            ? {
              id: `buy-${currentSpace.id}`,
              propertyId: currentSpace.id,
              currentBid: 0,
              currentBidderId: null,
              isOpenBidding: false,
              bidders: gameState.players.filter((p) => !p.isBankrupt).map((p) => p.id),
              startedAt: Date.now(),
              endsAt: Date.now() + 25000,
              status: 'active' as const,
            }
            : null);
        if (targetAuction && (targetAuction.isOpenBidding || (targetAuction.currentBid ?? 0) > 0 || isMyTurn)) {
          setIsPawnMoving(false);
          setShowAuctionModal(true, targetAuction);
        } else if (currentSpace) {
          playPropertyNoteSound(muted);
          selectProperty(currentSpace.id);
          setShowPropertyDetail(true);
        }
        break;
      }
      case 'buildHouse':
        if (!isMyTurn || !ownedProp || ownedProp.ownerId !== currentPlayer.id) return;
        playBuildHouseSound(muted);
        buildHouse(data.propertyId);
        break;
      case 'sellHouse':
        if (!isMyTurn || !ownedProp || ownedProp.ownerId !== currentPlayer.id) return;
        playMortgageSound(muted);
        sellHouse(data.propertyId);
        break;
      case 'mortgageProperty':
        if (!isMyTurn || !ownedProp || ownedProp.ownerId !== currentPlayer.id) return;
        playMortgageSound(muted);
        mortgageProperty(data.propertyId);
        break;
      case 'unmortgageProperty':
        if (!isMyTurn || !ownedProp || ownedProp.ownerId !== currentPlayer.id) return;
        playMortgageSound(muted);
        unmortgageProperty(data.propertyId);
        break;
      case 'acceptTrade':
        playTradeOfferSound(muted);
        acceptTrade(activeTrade!.id);
        break;
      case 'rejectTrade':
        rejectTrade(activeTrade!.id);
        break;
    }
  };

  const handlePropertyClick = (property: any) => {
    playPropertyNoteSound(muted);
    const matchingAuction =
      activeAuction && activeAuction.propertyId === property.id
        ? activeAuction
        : gameState.activeAuction && gameState.activeAuction.propertyId === property.id
          ? gameState.activeAuction
          : possibleActions.includes('buyProperty') && currentSpace?.id === property.id
            ? {
              id: `buy-${property.id}`,
              propertyId: property.id,
              currentBid: 0,
              currentBidderId: null,
              isOpenBidding: false,
              bidders: gameState.players.filter((p) => !p.isBankrupt).map((p) => p.id),
              startedAt: Date.now(),
              endsAt: Date.now() + 25000,
              status: 'active' as const,
            }
            : null;
    const isOpenAuctionMatch = Boolean(
      matchingAuction && (matchingAuction.isOpenBidding || matchingAuction.currentBid > 0 || isMyTurn)
    );
    if (matchingAuction && isOpenAuctionMatch) {
      setIsPawnMoving(false);
      setShowAuctionModal(true, matchingAuction);
      return;
    }
    selectProperty(property.id);
    setShowPropertyDetail(true);
  };

  const currentSpace = gameState.board.find(
    (p) => p.boardPosition === currentPlayer.position
  );
  const viewerPlayer = localViewerPlayer ?? currentPlayer;
  const pendingTradesList =
    gameState.pendingTrades && gameState.pendingTrades.length > 0
      ? gameState.pendingTrades
      : activeTrade && activeTrade.status === 'pending'
        ? [activeTrade]
        : [];
  const getGroupProgress = (prop: (typeof myPurchasedProps)[number]) => {
    if (!prop.group) return { owned: 1, total: 1, fullSet: false };
    const groupProps = gameState.board.filter((p) => p.group === prop.group);
    const owned = groupProps.filter((p) => p.ownerId === viewerPlayer.id).length;
    const fullSet =
      groupProps.length > 0 &&
      groupProps.every((p) => p.ownerId === viewerPlayer.id && !p.isMortgaged);
    return { owned, total: groupProps.length, fullSet };
  };
  const myPortfolioValue = myPurchasedProps.reduce(
    (sum, p) => sum + p.price + p.houses * p.houseCost,
    0
  );
  const iphoneGlassBtn =
    'bg-white/15 hover:bg-white/25 active:scale-[0.98] border border-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_6px_14px_rgba(0,0,0,0.22)] transition-transform';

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

  const renderPlayerCard = (player: typeof currentPlayer, themeIdx: number) => {
    const isActive = player.id === currentPlayerId;
    const ownedProps = gameState.board.filter((p) => p.ownerId === player.id);
    const ownedGroups = Array.from(
      new Set(ownedProps.map((p) => p.group).filter(Boolean))
    ) as PropertyGroup[];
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
          key={player.id}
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
            className="absolute left-0 top-0 bottom-0 w-1.5"
            style={{ backgroundColor: player.color }}
          />
          <div className="relative z-10 flex items-center gap-2.5 pl-1">
            <div className={`relative flex-shrink-0 transition-transform duration-300 ${rentPopPlayerId === player.id ? 'scale-125 -translate-y-1' : ''}`}>
              {player.avatarUrl && failedAvatarUrls[player.id] !== player.avatarUrl ? (
                <img
                  src={player.avatarUrl}
                  alt={player.name}
                  onError={() =>
                    setFailedAvatarUrls((prev) => ({ ...prev, [player.id]: player.avatarUrl! }))
                  }
                  className="w-10 h-10 rounded-full object-cover border-2 border-white shadow-md"
                />
              ) : (
                <PlayerAvatar index={themeIdx} isAI={player.isAI} size={40} />
              )}
              {rentPopPlayerId === player.id && (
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
                  <span className="truncate">{player.name}</span>
                  {player.isBankrupt && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-rose-600/90 text-white border border-rose-300/50 flex-shrink-0">
                      BANKRUPT
                    </span>
                  )}
                  {player.inJail && <Lock className="w-3.5 h-3.5 text-amber-300 flex-shrink-0" />}
                </p>
                {isActive && (
                  <TurnCountdownPill resetKey={turnTimerKey} durationSeconds={60} variant="modern" />
                )}
              </div>

              <div className="flex items-center justify-between gap-2 mt-1">
                <span className={`inline-flex items-center px-2 py-0.5 rounded-lg border font-['Fredoka',sans-serif] text-sm font-bold leading-none ${cashPillClass}`}>
                  {formatMoney(player.money)}
                </span>
                {ownedGroups.length > 0 && (
                  <div className="flex items-center gap-1">
                    {ownedGroups.map((g) => (
                      <span
                        key={g}
                        className="w-2.5 h-2.5 rounded-sm border border-white/70 shadow-sm"
                        style={{ backgroundColor: GROUP_BADGE_COLORS[g] }}
                        title={g}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {isActive && <TurnCountdownBar resetKey={turnTimerKey} durationSeconds={60} />}
        </div>
      );
    }

    return (
      <div
        key={player.id}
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
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />

        <div className="relative z-10 flex items-center gap-2.5">
          <div className={`relative flex-shrink-0 transition-transform duration-300 ${rentPopPlayerId === player.id ? 'scale-125 -translate-y-1' : ''}`}>
            {player.avatarUrl && failedAvatarUrls[player.id] !== player.avatarUrl ? (
              <img
                src={player.avatarUrl}
                alt={player.name}
                onError={() =>
                  setFailedAvatarUrls((prev) => ({ ...prev, [player.id]: player.avatarUrl! }))
                }
                className="w-[42px] h-[42px] rounded-full object-cover border-2 border-white shadow-md"
              />
            ) : (
              <PlayerAvatar index={themeIdx} isAI={player.isAI} size={42} />
            )}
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
                <span className="truncate">{player.name}</span>
              </p>
              {player.isBankrupt && (
                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-rose-600/90 text-white border border-rose-300/50 flex-shrink-0">
                  BANKRUPT
                </span>
              )}
              {isActive && (
                <TurnCountdownPill resetKey={turnTimerKey} durationSeconds={60} variant="classic" />
              )}
            </div>
            <div className="flex items-center justify-between gap-2 mt-0.5">
              <p className="text-base font-black leading-tight drop-shadow-sm">
                {formatMoney(player.money)}
              </p>
              {ownedGroups.length > 0 && (
                <div className="flex items-center gap-1">
                  {ownedGroups.map((g) => (
                    <span
                      key={g}
                      className="w-2.5 h-2.5 rounded-full border border-slate-950"
                      style={{ backgroundColor: GROUP_BADGE_COLORS[g] }}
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
        {isActive && <TurnCountdownBar resetKey={turnTimerKey} durationSeconds={60} />}
      </div>
    );
  };

  boardHandlersRef.current = {
    onCollectRent: handleCollectRent,
    onFlippedDeckChange: handleFlippedDeckChange,
    onActionClick: handleActionClick,
    onPropertyClick: handlePropertyClick,
  };

  return (
    <div className="min-h-screen bg-transparent text-white relative overflow-x-hidden pb-20 lg:pb-1">
      {/* Main Full-Screen 16:9 3-Column Layout (Board Maximized to Full Viewport Height) */}
      <main className="relative z-10 max-w-[1640px] mx-auto px-2 sm:px-3 py-2">
        {(isSpectator ||
          (!isOnline && Boolean(roomCode)) ||
          (Boolean(roomCode) &&
            (roomTransportStatus === 'host_offline' ||
              roomTransportStatus === 'reconnecting' ||
              roomTransportStatus === 'recovering' ||
              roomTransportStatus === 'room_ended'))) && (
            <div className="mb-2 px-3.5 py-2 rounded-2xl bg-slate-950/85 border border-sky-400/50 text-xs flex flex-wrap items-center justify-between gap-2 shadow-lg">
              <div className="flex flex-wrap items-center gap-2">
                {isSpectator && (
                  <span className="px-2.5 py-0.5 rounded-full bg-sky-400 text-slate-950 font-black uppercase text-[10px]">
                    SPECTATOR MODE (READ-ONLY)
                  </span>
                )}
                {!isOnline && roomCode && (
                  <span className="text-amber-200 font-bold">
                    Offline — multiplayer room actions paused until network reconnects. Local solo vs AI remains playable.
                  </span>
                )}
                {isOnline && roomCode && (roomTransportStatus === 'host_offline' || roomTransportStatus === 'room_ended') && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-rose-200 font-bold">
                      {roomTransportStatus === 'room_ended'
                        ? 'Room Ended — Host closed this multiplayer session.'
                        : 'Host Disconnected — Mutating actions are locked to prevent split-brain conflicts.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRoomCode(null);
                        setRoomTransportStatus('local');
                        navigate(`/game/${gameState.id}`, { replace: true });
                      }}
                      className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px]"
                    >
                      Continue Offline Solo
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/play')}
                      className="px-2.5 py-0.5 rounded-full bg-white/15 text-white font-bold text-[10px]"
                    >
                      Back to Lobby
                    </button>
                  </div>
                )}
                {isOnline && roomCode && (roomTransportStatus === 'reconnecting' || roomTransportStatus === 'recovering') && (
                  <span className="text-amber-200 font-bold">
                    {roomTransportStatus === 'recovering'
                      ? 'Recovering — Syncing verified game state with host...'
                      : 'Reconnecting to P2P room relay...'}
                  </span>
                )}
              </div>
            </div>
          )}
        {gameState.phase === 'gameOver' && (
          <div className="mb-2 p-4 bg-slate-950/90 border-2 border-amber-300 rounded-2xl flex flex-wrap items-center justify-between gap-4 shadow-xl gs-modal-pop-in">
            <div className="flex items-center gap-3">
              <Crown className="w-7 h-7 text-amber-300" />
              <div>
                <h2 className="text-xl font-black text-white">
                  {gameState.players.find((p) => p.id === gameState.winnerId)?.name ||
                    currentPlayer.name}{' '}
                  Wins!
                </h2>
                <p className="text-xs text-amber-200/90">
                  Game completed in {gameState.turn} turns.
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              onClick={() => {
                navigate('/play');
              }}
            >
              Play Again
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[210px_minmax(0,1fr)_228px] xl:grid-cols-[248px_minmax(0,1fr)_264px] gap-2.5 items-start">
          {/* LEFT SIDE: GREEDSTREET Badge + ALL Players + Live Feed (unwrapped via contents on < lg so Live Feed sits below Owned Cards on mobile) */}
          <aside className="contents lg:block lg:space-y-2.5 lg:order-1">
            <div className="order-1 lg:order-none flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                title="Menu / Settings"
                className="relative overflow-hidden px-2.5 py-1 sm:px-3.5 sm:py-1.5 rounded-xl sm:rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-amber-400/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_8px_20px_rgba(0,0,0,0.45)] text-left shrink-0"
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/15 to-transparent" />
                <span className="block font-['Fredoka',sans-serif] text-xs sm:text-base font-bold tracking-[0.1em] sm:tracking-[0.12em] bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-500 bg-clip-text text-transparent leading-none">
                  GREEDSTREET
                </span>
                <span className="block text-[7px] sm:text-[8px] font-extrabold tracking-[0.15em] sm:tracking-[0.2em] text-sky-300 mt-0.5 max-w-[126px] sm:max-w-[200px] truncate">
                  {uiProfile === 'classic' ? 'RETRO TABLETOP' : uiProfileShortLabel.toUpperCase()} • {(BOARD_THEMES.find((t) => t.id === boardTheme)?.name ?? 'Mint Classic').toUpperCase()}
                </span>
              </button>

              {/* Mobile & Tablet top-right utility buttons (full feature parity with PC) */}
              <div className="flex lg:hidden items-center gap-1 sm:gap-1.5 flex-wrap justify-end">
                <button
                  type="button"
                  onClick={() => setShowThemeModal(true)}
                  title="Themes & Board Studio"
                  className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-full text-white font-bold text-[11px] sm:text-xs ${iphoneGlassBtn}`}
                >
                  <Palette className="w-3.5 h-3.5 text-amber-300" />
                  <span className="hidden xs:inline">Themes</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRules(true)}
                  className={`px-2 sm:px-2.5 py-1.5 rounded-full text-white font-bold text-[11px] sm:text-xs ${iphoneGlassBtn}`}
                >
                  RULES
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !muted;
                    setMuted(next);
                    try {
                      localStorage.setItem('greedstreet_muted', String(next));
                    } catch {
                      // ignore
                    }
                  }}
                  className={`w-8 h-8 rounded-full text-white flex items-center justify-center ${iphoneGlassBtn}`}
                  aria-label="Toggle audio"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className={`w-8 h-8 rounded-full text-white hidden sm:flex items-center justify-center ${iphoneGlassBtn}`}
                  aria-label="Toggle fullscreen"
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSettings(true)}
                  className={`w-8 h-8 rounded-full text-white flex items-center justify-center ${iphoneGlassBtn}`}
                  aria-label="Game settings"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* ALL Players on Left Side (Phone: 2-col, Tablet: 3/4-col, Desktop: vertical stack) */}
            <div className="order-3 lg:order-none grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-1 gap-2">
              {gameState.players.map((p, idx) => renderPlayerCard(p, idx))}
            </div>

            {/* Live Feed & Player Chat Switcher */}
            <div
              className={`gs-surface order-5 lg:order-none pb-20 lg:pb-2.5 mb-0 rounded-2xl p-2.5 transition-colors ${uiProfile === 'monopoly-modern'
                ? 'bg-slate-900/75 border border-white/30 shadow-lg'
                : 'bg-gradient-to-br from-indigo-950/90 to-slate-900/95 border border-white/20 shadow-lg'
                }`}
            >
              <div className="flex items-center justify-between gap-1 mb-2">
                <div className="inline-flex items-center gap-1 p-0.5 rounded-full bg-black/30 border border-white/15">
                  <button
                    type="button"
                    onClick={() => setFeedTab('feed')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors ${feedTab === 'feed'
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-200 hover:text-white'
                      }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Live Feed
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFeedTab('chat');
                      setUnreadChatCount(0);
                    }}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors ${feedTab === 'chat'
                      ? 'bg-sky-400 text-slate-950 shadow-sm'
                      : 'text-slate-200 hover:text-white'
                      }`}
                  >
                    <MessageCircle className="w-3 h-3" />
                    Chat
                    {unreadChatCount > 0 && feedTab !== 'chat' && (
                      <span className="px-1 rounded-full bg-rose-500 text-white text-[9px] font-black">
                        {unreadChatCount}
                      </span>
                    )}
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <span className="px-2 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-['Fredoka',sans-serif] font-bold text-emerald-200">
                    T{gameState.turn}
                  </span>
                  {feedTab === 'feed' && gameState.moveLog.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setFeedExpanded((v) => !v)}
                      className="px-1.5 py-0.5 rounded-full bg-white/10 hover:bg-white/25 text-[9px] font-bold text-slate-200"
                    >
                      {feedExpanded ? 'Less' : 'More'}
                    </button>
                  )}
                </div>
              </div>

              {feedTab === 'feed' ? (
                <div className={`space-y-1.5 overflow-y-auto text-[11px] text-slate-100 pr-0.5 ${feedExpanded ? 'max-h-56' : 'max-h-36'}`}>
                  {gameState.moveLog.length === 0 ? (
                    <p className="text-slate-200/80 text-center py-2">Roll dice in the center to begin!</p>
                  ) : (
                    gameState.moveLog
                      .slice(feedExpanded ? -20 : -8)
                      .reverse()
                      .map((m) => {
                        const actor = gameState.players.find((p) => p.id === m.playerId);
                        const d = (m.data ?? {}) as Record<string, unknown>;
                        const propId = typeof d.propertyId === 'string' ? d.propertyId : undefined;
                        const relatedProp = propId
                          ? gameState.board.find((p) => p.id === propId)
                          : undefined;
                        const describeMove = () => {
                          if (typeof d.summary === 'string' && d.summary.trim().length > 0) {
                            return d.summary;
                          }
                          switch (String(m.action)) {
                            case 'rollDice': {
                              const dice = d.dice as [number, number] | undefined;
                              return dice
                                ? `Rolled ${dice[0]} + ${dice[1]} = ${dice[0] + dice[1]}${dice[0] === dice[1] ? ' (Doubles!)' : ''}`
                                : 'Rolled dice';
                            }
                            case 'buyProperty':
                              return relatedProp
                                ? `Bought ${relatedProp.name} (${formatMoney(relatedProp.price)})`
                                : 'Bought property';
                            case 'auctionBid':
                              return `Bid ${formatMoney(Number(d.amount ?? 0))}${relatedProp ? ` on ${relatedProp.name}` : ''}`;
                            case 'passAuction':
                              return 'Passed on auction';
                            case 'proposeTrade':
                              return 'Proposed a trade';
                            case 'acceptTrade':
                              return 'Accepted trade';
                            case 'rejectTrade':
                              return 'Declined trade';
                            case 'buildHouse':
                              return relatedProp ? `Built on ${relatedProp.name}` : 'Built house';
                            case 'sellHouse':
                              return relatedProp ? `Sold building on ${relatedProp.name}` : 'Sold building';
                            case 'mortgageProperty':
                              return relatedProp ? `Mortgaged ${relatedProp.name}` : 'Mortgaged property';
                            case 'unmortgageProperty':
                              return relatedProp ? `Unmortgaged ${relatedProp.name}` : 'Unmortgaged property';
                            case 'payJailBail':
                              return `Paid ${formatMoney(gameState.rulesConfig.bailAmount)} Jail bail`;
                            case 'useGetOutOfJailFree':
                              return 'Used Jail Free card';
                            case 'declareBankruptcy':
                              return 'Declared bankruptcy';
                            case 'endTurn':
                              return 'Ended turn';
                            default:
                              return m.action.replace(/([A-Z])/g, ' $1').trim();
                          }
                        };
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              if (relatedProp) handlePropertyClick(relatedProp);
                            }}
                            className={`w-full text-left flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl border transition-colors ${relatedProp ? 'cursor-pointer hover:bg-white/15' : 'cursor-default'} ${uiProfile === 'monopoly-modern'
                              ? 'bg-slate-950/35 border-white/20'
                              : 'bg-white/5 border-white/10'
                              }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-white/70 flex-shrink-0"
                                style={{ backgroundColor: actor?.color ?? '#38bdf8' }}
                              />
                              <span className="line-clamp-2 leading-snug">
                                <strong className="font-['Fredoka',sans-serif] text-white mr-1">
                                  {actor?.name ?? 'Player'}
                                </strong>
                                <span className="text-[10px] text-amber-200/95">
                                  {describeMove()}
                                </span>
                              </span>
                            </span>
                            <span className="text-[9px] font-bold text-slate-300 flex-shrink-0">
                              T{m.turn}
                            </span>
                          </button>
                        );
                      })
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="space-y-1.5 max-h-36 overflow-y-auto text-[11px] pr-0.5">
                    {chatMessages.length === 0 ? (
                      <p className="text-slate-300/80 text-center py-3">
                        No messages yet. Say hi to the table!
                      </p>
                    ) : (
                      chatMessages.map((cm) => {
                        const senderObj = cm.playerId
                          ? gameState.players.find((p) => p.id === cm.playerId)
                          : gameState.players.find((p) => p.name === cm.playerName);
                        const cmAvatar = senderObj?.avatarUrl;
                        return (
                          <div
                            key={cm.id}
                            className="px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/15 flex items-start gap-1.5"
                          >
                            {cmAvatar && failedAvatarUrls[senderObj!.id] !== cmAvatar ? (
                              <img
                                src={cmAvatar}
                                alt={cm.playerName}
                                className="w-4 h-4 rounded-full object-cover mt-0.5 flex-shrink-0 border border-white/50"
                              />
                            ) : (
                              <span
                                className="w-2.5 h-2.5 rounded-full mt-1 flex-shrink-0"
                                style={{ backgroundColor: cm.color }}
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <span className="font-bold text-amber-200 mr-1.5">{cm.playerName}:</span>
                              <span className="text-white break-words">{cm.text}</span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  {isSpectator ? (
                    <p className="text-[10px] font-bold text-sky-200/90 text-center py-1">
                      Spectator View — Chat sending is disabled.
                    </p>
                  ) : (
                    <TableChatForm onSend={handleSendChat} />
                  )}
                </div>
              )}
            </div>
          </aside>

          {/* CENTER: Straight-On 2.5D Square Board (Right below mobile header for instant playability!) */}
          <div className="order-2 lg:order-2 min-w-0 flex justify-center relative">
            {/* Spectating AI Match Banner when all humans are bankrupt */}
            {!gameState.players.some((p) => !p.isAI && !p.isBankrupt) &&
              gameState.phase !== 'gameOver' && (
                <div className="absolute top-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-slate-950/90 border border-amber-300/70 shadow-xl text-xs font-bold text-amber-200 whitespace-nowrap">
                  <span>Spectating AI Match — Bots Playing</span>
                  <button
                    type="button"
                    onClick={() => {
                      leaveGame();
                      navigate('/play');
                    }}
                    className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-extrabold text-[11px]"
                  >
                    New Match
                  </button>
                </div>
              )}

            <Board
              gameState={gameState}
              currentPlayer={currentPlayer}
              onPropertyClick={stableOnPropertyClick}
              onActionClick={stableOnActionClick}
              highlightedProperties={highlightedProperties}
              showAnimations={animationsEnabled && !reduceMotion}
              diceRolling={diceRolling}
              floatingCashEvents={floatingCashEvents}
              externalFlippedDeck={flippedDeck}
              onFlippedDeckChange={stableOnFlippedDeckChange}
              animatedPositions={animatedPositions}
              canRollDice={possibleActions.includes('rollDice') && !diceRolling}
              canEndTurn={possibleActions.includes('endTurn') && !blockPopupsForMove}
              canPayBail={possibleActions.includes('payBail') && !blockPopupsForMove}
              bailAmount={gameState.rulesConfig.bailAmount}
              canUseJailCard={possibleActions.includes('useGOOJF') && !blockPopupsForMove}
              canInspectProperty={
                !blockPopupsForMove &&
                !showPropertyDetail &&
                !showAuctionModal &&
                ((auctionOpenBidding && (Boolean(activeAuction) || Boolean(gameState.activeAuction))) ||
                  (isMyTurn &&
                    !possibleActions.includes('rollDice') &&
                    Boolean(
                      currentSpace &&
                      gameState.declinedPropertyIdThisTurn !== currentSpace.id &&
                      !currentSpace.ownerId &&
                      (currentSpace.type === 'street' ||
                        currentSpace.type === 'railroad' ||
                        currentSpace.type === 'utility') &&
                      (Boolean(activeAuction) ||
                        Boolean(gameState.activeAuction) ||
                        possibleActions.includes('buyProperty'))
                    )))
              }
              inspectPropertyLabel={auctionOpenBidding && (activeAuction || gameState.activeAuction) ? 'LIVE AUCTION' : 'BUY / PASS'}
              isMyTurn={isMyTurn}
              isSpectator={isSpectator}
              boardNotification={boardNotification}
              onDismissNotification={dismissBoardNotification}
              debtResolutionOverlay={
                gameState.activeDebt &&
                  gameState.activeDebt.status === 'active' &&
                  gameState.activeDebt.remainingAmount > 0 &&
                  gameState.phase !== 'gameOver'
                  ? (() => {
                    const debt = gameState.activeDebt;
                    const debtor = gameState.players.find((p) => p.id === debt.debtorId);
                    const creditor = debt.creditorId
                      ? gameState.players.find((p) => p.id === debt.creditorId)
                      : null;
                    const canResolve =
                      Boolean(debtor && !debtor.isAI) &&
                      (!roomCode || !debtor?.clientId || debtor.clientId === TAB_CLIENT_ID);
                    return (
                      <div className="w-full rounded-2xl bg-rose-950/95 border-2 border-rose-400/85 px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-2xl text-[10px] sm:text-xs text-rose-50 flex flex-col items-center gap-1.5 text-center backdrop-blur-sm">
                        <div className="leading-tight">
                          <p className="font-['Fredoka',sans-serif] font-bold text-rose-200 uppercase tracking-wide">
                            Debt Resolution: {debtor?.name ?? 'Player'} owes{' '}
                            <span className="text-amber-300">{formatMoney(debt.remainingAmount)}</span> to{' '}
                            {creditor?.name ?? (debt.toFreeParking ? 'Free Parking' : 'Bank')}
                          </p>
                          <p className="text-[9px] sm:text-[10px] text-rose-100/85">
                            Paid {formatMoney(debt.paidAmount)} / {formatMoney(debt.originalAmount)} • Cash{' '}
                            {formatMoney(debtor?.money ?? 0)}
                          </p>
                        </div>
                        {canResolve && (
                          <div className="flex flex-wrap items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => setShowBuildModal(true)}
                              className="px-2.5 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-[10px] shadow"
                            >
                              Sell / Mortgage
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const firstOpp = gameState.players.find(
                                  (p) => p.id !== debtor?.id && !p.isBankrupt
                                );
                                if (firstOpp) setTradeTargetId(firstOpp.id);
                                setOfferCash('0');
                                setTradeModalTab('propose');
                                setShowProposeTrade(true);
                              }}
                              className="px-2.5 py-1 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-[10px] shadow"
                            >
                              Trade for Cash
                            </button>
                            <button
                              type="button"
                              disabled={isMovePending}
                              onClick={() => declareBankruptcy(debt.debtorId)}
                              className="px-2.5 py-1 rounded-full bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-extrabold text-[10px] shadow"
                            >
                              Bankrupt
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()
                  : null
              }
              activeRentAlerts={activeRentAlerts}
              onCollectRent={stableOnCollectRent}
              boardTheme={boardTheme}
              activeEmotes={activeEmotes}
            />

            {/* Table Popup for Unbought / Inspected Property (Lightweight CSS Entrance, always closable) */}
            {showPropertyDetail && selectedPropertyId && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowPropertyDetail(false)}
                  aria-hidden="true"
                />
                <div
                  key={selectedPropertyId}
                  className="fixed lg:absolute right-3 bottom-20 lg:bottom-4 lg:right-4 w-[calc(100vw-24px)] max-w-[280px] z-50 gs-modal-pop-in"
                >
                  <PropertyDetail
                    property={gameState.board.find((p) => p.id === selectedPropertyId)!}
                    gameState={gameState}
                    currentPlayer={currentPlayer}
                    isSpectator={isSpectator}
                    onClose={() => setShowPropertyDetail(false)}
                    onAction={handleActionClick}
                  />
                </div>
              </>
            )}
          </div>

          {/* RIGHT SIDE: Top Utility Controls + Colored Table Actions + Full-Color OWNED CARDS */}
          <aside className="order-4 lg:order-3 space-y-2.5">
            {/* Desktop Top-Right Glass Controls (Single-Line OG RULES) */}
            <div className="hidden lg:flex items-center justify-end gap-1 flex-nowrap whitespace-nowrap">
              <button
                type="button"
                onClick={() => setShowThemeModal(true)}
                title="Open Themes & Board Studio"
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-white font-bold text-[11px] whitespace-nowrap flex-shrink-0 ${iphoneGlassBtn}`}
              >
                <Palette className="w-3.5 h-3.5 text-amber-300" />
                <span>{uiProfileShortLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowRules(true)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-white font-bold text-[11px] whitespace-nowrap flex-shrink-0 ${iphoneGlassBtn}`}
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-300" />
                <span>OG RULES</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !muted;
                  setMuted(next);
                  try {
                    localStorage.setItem('greedstreet_muted', String(next));
                  } catch {
                    // ignore
                  }
                }}
                className={`w-8 h-8 rounded-full text-white flex items-center justify-center ${iphoneGlassBtn}`}
                aria-label="Toggle audio"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className={`w-8 h-8 rounded-full text-white flex items-center justify-center ${iphoneGlassBtn}`}
                aria-label="Expand fullscreen"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className={`w-8 h-8 rounded-full text-white flex items-center justify-center ${iphoneGlassBtn}`}
                aria-label="Game settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>

            {/* Colored Table Actions with Crisp Lightweight Surface */}
            <div className="gs-surface hidden lg:flex flex-col gap-2.5 bg-slate-900/80 border border-white/30 rounded-3xl p-3.5 shadow-xl">
              <span className="font-['Lilita_One',sans-serif] text-xs tracking-[0.14em] bg-gradient-to-b from-yellow-200 via-amber-300 to-orange-400 bg-clip-text text-transparent text-center drop-shadow-[0_1px_1px_rgba(15,23,42,0.7)]">
                TABLE ACTIONS
              </span>

              <button
                type="button"
                disabled={isSpectator}
                onClick={() => {
                  if (!isSpectator) setShowBuildModal(true);
                }}
                className="w-full py-2.5 px-4 rounded-full bg-gradient-to-b from-rose-500 to-red-600 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] border border-white/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_8px_20px_rgba(225,29,72,0.35)] text-white font-['Lilita_One',sans-serif] text-base tracking-wider flex items-center justify-center gap-2 transition-transform"
              >
                <Hammer className="w-4 h-4" />
                <span>BUILD</span>
                {myPurchasedProps.some((p) => p.type === 'street' && p.houses < 5) && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white/25 text-[10px] font-['Fredoka',sans-serif] font-black">
                    {myPurchasedProps.filter((p) => p.type === 'street' && p.houses < 5).length}
                  </span>
                )}
              </button>

              <div className="space-y-1.5">
                <button
                  type="button"
                  disabled={isSpectator || (viewerPlayer.isBankrupt && pendingTradesList.length === 0)}
                  onClick={() => {
                    if (isSpectator) return;
                    if (pendingTradesList.length > 0) {
                      setTradeModalTab('active');
                      setShowTradeModal(true, pendingTradesList[0]);
                    } else if (!viewerPlayer.isBankrupt) {
                      const firstOpponent = gameState.players.find(
                        (p) => p.id !== viewerPlayer.id && !p.isBankrupt
                      );
                      if (firstOpponent) setTradeTargetId(firstOpponent.id);
                      setTradeModalTab('propose');
                      setShowProposeTrade(true);
                    }
                  }}
                  title={
                    isSpectator
                      ? 'Spectators cannot initiate trades'
                      : viewerPlayer.isBankrupt
                        ? 'Bankrupt players cannot propose new trades'
                        : 'Open Trade Center'
                  }
                  className="relative w-full py-2.5 px-4 rounded-full bg-gradient-to-b from-amber-400 to-orange-600 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] border border-white/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_8px_20px_rgba(234,88,12,0.35)] text-white font-['Lilita_One',sans-serif] text-base tracking-wider flex items-center justify-center gap-2 transition-transform"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  <span>{pendingTradesList.length > 0 ? 'ACTIVE TRADES' : 'TRADE'}</span>
                  {pendingTradesList.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black border border-white/60">
                      {pendingTradesList.length}
                    </span>
                  )}
                </button>
                {pendingTradesList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setTradeModalTab('active');
                      setShowTradeModal(true, pendingTradesList[0]);
                    }}
                    className="w-full px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/50 text-amber-100 text-[11px] font-bold flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="truncate">
                      Pending ({pendingTradesList.length}):{' '}
                      {gameState.players.find((p) => p.id === pendingTradesList[0].fromPlayerId)?.name ?? 'Player'} →{' '}
                      {gameState.players.find((p) => p.id === pendingTradesList[0].toPlayerId)?.name ?? 'Player'}
                    </span>
                    <span className="text-[10px] font-black text-amber-300 flex-shrink-0">VIEW ▾</span>
                  </button>
                )}
              </div>

              <button
                ref={desktopEmoteBtnRef}
                type="button"
                disabled={isSpectator}
                aria-expanded={showEmoteBar}
                onClick={() => {
                  if (!isSpectator) setShowEmoteBar((v) => !v);
                }}
                className={`w-full py-1.5 px-3 rounded-full text-amber-200 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-45 ${iphoneGlassBtn}`}
              >
                <Smile className="w-3.5 h-3.5" />
                <span>EMOTES</span>
              </button>

              {showEmoteBar && !isSpectator && (
                <div
                  ref={desktopEmotePickerRef}
                  role="dialog"
                  aria-label="Choose live reaction emote"
                  className="grid grid-cols-4 gap-1 p-2 rounded-2xl bg-slate-950/90 border border-white/25 max-h-56 overflow-y-auto shadow-xl"
                >
                  {HUMAN_EMOTES.map((em) => (
                    <button
                      key={em.emoji}
                      type="button"
                      title={em.label}
                      aria-label={`${em.label} (${em.emoji})`}
                      onClick={() => handleSendEmote(em.emoji)}
                      className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl bg-white/10 hover:bg-white/25 active:scale-95 text-white transition-all"
                    >
                      <span className="text-base leading-none">{em.emoji}</span>
                      <span className="truncate max-w-full text-[9px] font-bold text-slate-200">{em.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {possibleActions.includes('payBail') && (
                <button
                  type="button"
                  disabled={!isMyTurn}
                  onClick={payJailBail}
                  className={`w-full py-2 px-3 rounded-full text-amber-200 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-45 ${iphoneGlassBtn}`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>BAIL ({formatMoney(gameState.rulesConfig.bailAmount)})</span>
                </button>
              )}
              {possibleActions.includes('useGOOJF') && (
                <button
                  type="button"
                  disabled={!isMyTurn}
                  onClick={useGetOutOfJailFree}
                  className={`w-full py-2 px-3 rounded-full text-emerald-200 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-45 ${iphoneGlassBtn}`}
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>JAIL CARD</span>
                </button>
              )}
            </div>

            {/* GREEDSTREET Title-Deed OWNED CARDS (Lightweight High-FPS Cards) */}
            <div
              className={`gs-surface rounded-2xl p-3 transition-colors ${uiProfile === 'monopoly-modern'
                ? 'bg-slate-900/75 border border-white/30 shadow-lg'
                : 'bg-slate-900/85 border border-white/25 shadow-lg'
                }`}
            >
              <div className="flex items-center justify-between border-b border-white/20 pb-2 mb-2.5">
                <div>
                  <span className="block font-['Lilita_One',sans-serif] text-sm tracking-wider text-amber-200 drop-shadow-sm">
                    OWNED CARDS
                  </span>
                  <span className="text-[10px] text-emerald-200 font-bold">
                    Portfolio: {formatMoney(myPortfolioValue)}
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-300 text-slate-950 font-['Fredoka',sans-serif] text-xs font-black shadow">
                  {myPurchasedProps.length}
                </span>
              </div>

              {myPurchasedProps.length === 0 ? (
                <div className="rounded-xl bg-black/20 border border-white/15 p-4 text-center">
                  <p className="text-xs text-slate-200 font-semibold">
                    No deeds owned yet.
                  </p>
                  <p className="text-[10px] text-slate-300 mt-0.5">
                    Roll dice in the center to start buying!
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-1 mb-2">
                    {(
                      [
                        { id: 'all', label: `All (${myPurchasedProps.length})` },
                        { id: 'buildable', label: 'Streets' },
                        { id: 'mortgaged', label: 'Mortgaged' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setOwnedFilter(tab.id)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-colors ${ownedFilter === tab.id
                          ? 'bg-amber-300 text-slate-950'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                          }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                    {myPurchasedProps
                      .filter((prop) => {
                        if (ownedFilter === 'buildable') return prop.type === 'street';
                        if (ownedFilter === 'mortgaged') return prop.isMortgaged;
                        return true;
                      })
                      .map((prop) => {
                        const cardColor = prop.group ? GROUP_BADGE_COLORS[prop.group] : '#475569';
                        const useDarkText = prop.group ? GROUP_LIGHT_TEXT_SETS.has(prop.group) : false;
                        const isSelected = selectedPropertyId === prop.id;
                        const currentRent = prop.isMortgaged
                          ? 0
                          : prop.rent[prop.houses] ?? prop.rent[0] ?? 0;
                        const visitors = gameState.players.filter(
                          (p) =>
                            !p.isBankrupt &&
                            p.id !== prop.ownerId &&
                            (animatedPositions[p.id] ?? p.position) === prop.boardPosition
                        );
                        const matchingAlerts = activeRentAlerts.filter(
                          (a) => a.propertyId === prop.id && !a.ownerIsAI
                        );
                        const primaryAlert = matchingAlerts[0];
                        const isRecentRent = matchingAlerts.length > 0;
                        const visitorLabel =
                          visitors.length > 0
                            ? visitors.map((v) => v.name).join(', ')
                            : matchingAlerts.map((a) => a.visitorName).join(', ');
                        const totalPendingAmount = matchingAlerts.reduce(
                          (sum, a) => sum + a.amount,
                          0
                        );

                        const { owned, total, fullSet } = getGroupProgress(prop);

                        if (uiProfile !== 'classic') {
                          return (
                            <button
                              key={prop.id}
                              type="button"
                              onClick={() => handlePropertyClick(prop)}
                              className={`w-full rounded-xl overflow-hidden text-left border-2 transition-transform duration-150 hover:scale-[1.015] active:scale-[0.98] shadow-md ${isSelected
                                ? 'border-amber-300 ring-2 ring-amber-300/70'
                                : 'border-slate-950/85'
                                } ${prop.isMortgaged ? 'opacity-65 grayscale' : ''}`}
                            >
                              <div
                                style={{ backgroundColor: cardColor }}
                                className={`relative px-2.5 py-1.5 flex items-center justify-between gap-1.5 border-b-2 border-slate-950/85 ${useDarkText ? 'text-slate-950' : 'text-white'
                                  }`}
                              >
                                <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent" />
                                <span className="relative z-10 font-['Fredoka',sans-serif] text-xs font-bold truncate drop-shadow-sm">
                                  {prop.name}
                                </span>
                                <span className="relative z-10 px-1.5 py-0.2 rounded-full bg-black/30 text-[9px] font-black text-white flex-shrink-0">
                                  {owned}/{total}{fullSet ? ' ✓' : ''}
                                </span>
                                {prop.houses > 0 && (
                                  <span className="relative z-10 inline-flex items-center gap-0.5 flex-shrink-0">
                                    {prop.houses === 5 ? (
                                      <MiniHotel3D size={13} />
                                    ) : (
                                      Array.from({ length: prop.houses }, (_, idx) => (
                                        <MiniHouse3D key={idx} size={11} />
                                      ))
                                    )}
                                  </span>
                                )}
                              </div>
                              <div className="bg-[#fffdf5] text-slate-950 px-2.5 py-1.5">
                                <div className="flex items-center justify-between text-[10px] font-extrabold">
                                  <span className="text-slate-600">DEED {formatMoney(prop.price)}</span>
                                  <span className={prop.isMortgaged ? 'text-rose-600' : 'text-emerald-700'}>
                                    {prop.isMortgaged
                                      ? 'MORTGAGED'
                                      : currentRent > 0
                                        ? `RENT ${formatMoney(currentRent)}`
                                        : 'RAIL / UTIL'}
                                  </span>
                                </div>
                                {(visitors.length > 0 || isRecentRent) && (
                                  <div className="mt-1 px-2 py-0.5 rounded-full bg-amber-300 border border-slate-950/30 text-slate-950 text-[9px] font-black flex items-center justify-between gap-1">
                                    <span className="truncate">Visitor: {visitorLabel}</span>
                                    {primaryAlert && <span>+{formatMoney(totalPendingAmount)}</span>}
                                  </div>
                                )}
                              </div>
                            </button>
                          );
                        }

                        return (
                          <button
                            key={prop.id}
                            type="button"
                            onClick={() => handlePropertyClick(prop)}
                            style={{ backgroundColor: cardColor }}
                            className={`relative overflow-hidden w-full rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-left border transition-transform duration-150 hover:scale-[1.015] active:scale-[0.98] shadow-md ${isSelected
                              ? 'border-white ring-2 ring-amber-300'
                              : 'border-white/40'
                              } ${useDarkText ? 'text-slate-950' : 'text-white'} ${prop.isMortgaged ? 'opacity-60 grayscale' : ''
                              }`}
                          >
                            <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
                            <div className="relative z-10 min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <p className="text-xs font-extrabold truncate">
                                  {prop.name}
                                </p>
                                {prop.houses > 0 && (
                                  <span className="inline-flex items-center gap-0.5 flex-shrink-0">
                                    {prop.houses === 5 ? (
                                      <MiniHotel3D size={13} />
                                    ) : (
                                      Array.from({ length: prop.houses }, (_, idx) => (
                                        <MiniHouse3D key={idx} size={11} />
                                      ))
                                    )}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center justify-between text-[10px] font-bold opacity-90 mt-0.5">
                                <span>Value {formatMoney(prop.price)}</span>
                                <span>
                                  {prop.isMortgaged
                                    ? 'MORTGAGED'
                                    : currentRent > 0
                                      ? `Rent ${formatMoney(currentRent)}`
                                      : 'Utility / Rail'}
                                </span>
                              </div>
                              {(visitors.length > 0 || isRecentRent) && (
                                <div className="mt-1 px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[9px] font-black flex items-center justify-between gap-1 shadow">
                                  <span className="truncate">Visitor: {visitorLabel}</span>
                                  {primaryAlert && (
                                    <span>+{formatMoney(totalPendingAmount)}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>
      </main>

      {/* Mobile & Tablet Floating Emote Picker Drawer (< lg) */}
      {showEmoteBar && !isSpectator && (
        <div ref={mobileEmoteDrawerRef} className="fixed bottom-16 left-3 right-3 z-40 lg:hidden max-w-md mx-auto">
          <div
            role="dialog"
            aria-label="Choose live reaction emote"
            className="gs-surface bg-slate-950/95 border border-white/30 rounded-2xl p-2.5 shadow-2xl grid grid-cols-5 gap-1.5 max-h-56 overflow-y-auto"
          >
            {HUMAN_EMOTES.map((em) => (
              <button
                key={em.emoji}
                type="button"
                title={em.label}
                aria-label={`${em.label} (${em.emoji})`}
                onClick={() => handleSendEmote(em.emoji)}
                className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 text-white transition-all"
              >
                <span className="text-lg leading-none">{em.emoji}</span>
                <span className="text-[9px] font-bold text-slate-200 truncate max-w-full">{em.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mobile Bottom Colored Table Actions (< lg, safe-area aware) */}
      <div className="fixed bottom-2 inset-x-2 z-30 lg:hidden pb-[env(safe-area-inset-bottom)]">
        <div className="gs-surface bg-slate-900/95 border border-white/30 rounded-full px-3 py-1.5 shadow-xl flex items-center justify-center gap-2">
          <button
            ref={mobileEmoteBtnRef}
            type="button"
            disabled={isSpectator}
            aria-expanded={showEmoteBar}
            onClick={() => {
              if (!isSpectator) setShowEmoteBar((v) => !v);
            }}
            className={`px-3 py-1.5 rounded-full border text-xs font-extrabold disabled:opacity-45 flex items-center justify-center gap-1 transition-colors ${showEmoteBar
              ? 'bg-amber-400 border-white text-slate-950'
              : 'bg-white/15 border-white/30 text-amber-200'
              }`}
            aria-label="Send emote"
          >
            <Smile className="w-3.5 h-3.5" />
            <span className="text-[11px] font-bold">Emote</span>
          </button>
          <button
            type="button"
            disabled={isSpectator}
            onClick={() => {
              if (!isSpectator) setShowBuildModal(true);
            }}
            className="flex-1 py-1.5 rounded-full bg-gradient-to-b from-rose-500/90 to-red-600/90 disabled:opacity-45 border border-white/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
          >
            <Hammer className="w-3.5 h-3.5" />
            BUILD
          </button>
          <button
            type="button"
            disabled={isSpectator || (viewerPlayer.isBankrupt && pendingTradesList.length === 0)}
            onClick={() => {
              if (isSpectator) return;
              if (pendingTradesList.length > 0) {
                setTradeModalTab('active');
                setShowTradeModal(true, pendingTradesList[0]);
              } else if (!viewerPlayer.isBankrupt) {
                const firstOpponent = gameState.players.find(
                  (p) => p.id !== viewerPlayer.id && !p.isBankrupt
                );
                if (firstOpponent) setTradeTargetId(firstOpponent.id);
                setTradeModalTab('propose');
                setShowProposeTrade(true);
              }
            }}
            className="flex-1 py-1.5 rounded-full bg-gradient-to-b from-orange-400/90 to-orange-600/90 disabled:opacity-45 border border-white/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>{pendingTradesList.length > 0 ? 'ACTIVE TRADES' : 'TRADE'}</span>
            {pendingTradesList.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[9px] font-black border border-white/70">
                {pendingTradesList.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Unified GreedStreet Rule Book */}
      {showRules && (
        <RulebookModal
          open={true}
          onClose={() => setShowRules(false)}
          rulesConfig={gameState.rulesConfig}
        />
      )}

      {/* Modern Build & Portfolio Manager Modal */}
      {showBuildModal && (
        <Modal
          isOpen={true}
          onClose={() => setShowBuildModal(false)}
          size="lg"
          title="Build & Manage Properties"
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-white/5 border border-white/15">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Available Cash
              </span>
              <div className="flex items-center gap-3">
                {gameState.activeDebt &&
                  gameState.activeDebt.debtorId === viewerPlayer.id &&
                  gameState.activeDebt.status === 'active' &&
                  gameState.activeDebt.remainingAmount > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/60 text-rose-200 text-xs font-black">
                      Debt Owed: {formatMoney(gameState.activeDebt.remainingAmount)}
                    </span>
                  )}
                <span className="text-base font-black text-emerald-400">
                  {formatMoney(viewerPlayer.money)}
                </span>
              </div>
            </div>

            {myPurchasedProps.length === 0 ? (
              <div className="rounded-2xl bg-white/5 border border-white/10 p-6 text-center">
                <p className="text-sm font-semibold text-slate-300">
                  You don&apos;t own any properties yet.
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Roll the dice and buy properties on the board to build houses and hotels!
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {myPurchasedProps.map((prop) => {
                  const barColor = prop.group ? GROUP_BADGE_COLORS[prop.group] : '#475569';
                  const useDarkText = prop.group ? GROUP_LIGHT_TEXT_SETS.has(prop.group) : false;
                  const isStreet = prop.houseCost > 0;
                  const { owned, total, fullSet } = getGroupProgress(prop);
                  return (
                    <div
                      key={prop.id}
                      style={{ backgroundColor: barColor }}
                      className={`relative overflow-hidden flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl border-2 border-white/45 shadow-md ${useDarkText ? 'text-slate-950' : 'text-white'
                        } ${prop.isMortgaged ? 'opacity-70 grayscale' : ''}`}
                    >
                      <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
                      <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-['Lilita_One',sans-serif] text-base tracking-wide truncate drop-shadow-sm">
                              {prop.name}
                            </p>
                            {isStreet && prop.houses > 0 && (
                              <span className="inline-flex items-center gap-0.5 flex-shrink-0">
                                {prop.houses === 5 ? (
                                  <MiniHotel3D size={15} />
                                ) : (
                                  Array.from({ length: prop.houses }, (_, idx) => (
                                    <MiniHouse3D key={idx} size={13} />
                                  ))
                                )}
                              </span>
                            )}
                          </div>
                          <p className={`text-xs font-bold ${useDarkText ? 'text-slate-900/85' : 'text-white/90'}`}>
                            {prop.isMortgaged
                              ? 'Mortgaged'
                              : isStreet
                                ? `${prop.houses === 5 ? 'Hotel' : `${prop.houses} Houses`} • Set ${owned}/${total}${fullSet ? ' ✓' : ''} • Build ${formatMoney(prop.houseCost)}`
                                : `${formatMoney(prop.price)} • Set ${owned}/${total}`}
                          </p>
                        </div>
                      </div>

                      <div className="relative z-10 flex items-center gap-1.5">
                        {isStreet && !prop.isMortgaged && prop.houses < 5 && (
                          <button
                            type="button"
                            disabled={!fullSet}
                            title={
                              fullSet
                                ? 'Build House / Hotel'
                                : `Need all ${total} cards in this color set (${owned}/${total} owned)`
                            }
                            onClick={() => {
                              playBuildHouseSound(muted);
                              buildHouse(prop.id);
                            }}
                            className={`px-3 py-1.5 rounded-full border border-white/40 text-white text-xs font-extrabold flex items-center gap-1 shadow ${fullSet
                              ? 'bg-gradient-to-b from-emerald-400 to-emerald-600'
                              : 'bg-slate-600/70 opacity-45 grayscale cursor-not-allowed'
                              }`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            {fullSet ? 'Build' : `Need ${total - owned}`}
                          </button>
                        )}
                        {isStreet && prop.houses > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              playMortgageSound(muted);
                              sellHouse(prop.id);
                            }}
                            className="px-3 py-1.5 rounded-full bg-white/15 border border-white/30 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <Minus className="w-3.5 h-3.5" />
                            Sell
                          </button>
                        )}
                        {prop.houses === 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              playMortgageSound(muted);
                              if (prop.isMortgaged) {
                                unmortgageProperty(prop.id);
                              } else {
                                mortgageProperty(prop.id);
                              }
                            }}
                            className={`px-3 py-1.5 rounded-full border border-white/35 text-xs font-extrabold ${prop.isMortgaged
                              ? 'bg-sky-500/80 text-white'
                              : 'bg-rose-500/80 text-white'
                              }`}
                          >
                            {prop.isMortgaged ? 'Unmortgage' : 'Mortgage'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Unified Trade Center Modal (Propose Trade + Active Trades, self-trade prevented) */}
      <TradeCenterModal
        open={showProposeTrade || showTradeModal}
        initialTab={tradeModalTab}
        gameState={gameState}
        localPlayer={viewerPlayer}
        activeTrade={activeTrade}
        tradeTargetId={tradeTargetId}
        offerCash={offerCash}
        requestCash={requestCash}
        offerProps={offerProps}
        requestProps={requestProps}
        groupColors={GROUP_BADGE_COLORS}
        glassButtonClass={iphoneGlassBtn}
        onChangeTargetId={(id) => {
          setTradeTargetId(id);
          setRequestProps([]);
        }}
        onChangeOfferCash={setOfferCash}
        onChangeRequestCash={setRequestCash}
        onToggleOfferProp={(id) =>
          setOfferProps((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
          )
        }
        onToggleRequestProp={(id) =>
          setRequestProps((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
          )
        }
        onClose={() => {
          setShowProposeTrade(false);
          setShowTradeModal(false);
        }}
        onSubmitPropose={async () => {
          const opponents = gameState.players.filter(
            (p) => p.id !== viewerPlayer.id && !p.isBankrupt
          );
          const target = opponents.find((p) => p.id === tradeTargetId) || opponents[0];
          if (!target || target.id === viewerPlayer.id) return;
          await proposeTrade(
            {
              fromPlayerId: viewerPlayer.id,
              toPlayerId: target.id,
              offeredMoney: Math.max(0, Number(offerCash) || 0),
              requestedMoney: Math.max(0, Number(requestCash) || 0),
              offeredProperties: offerProps,
              requestedProperties: requestProps,
              offeredGetOutOfJailFree: 0,
              requestedGetOutOfJailFree: 0,
            },
            viewerPlayer.id
          );
          setShowProposeTrade(false);
          setOfferCash('0');
          setRequestCash('0');
          setOfferProps([]);
          setRequestProps([]);
        }}
        onAccept={(tradeId, toPlayerId) => acceptTrade(tradeId, toPlayerId)}
        onReject={(tradeId, toPlayerId) => rejectTrade(tradeId, toPlayerId)}
        onCounter={(trade) => {
          setTradeTargetId(trade.fromPlayerId);
          setOfferCash(String(trade.requestedMoney));
          setRequestCash(String(trade.offeredMoney));
          setOfferProps(trade.requestedProperties);
          setRequestProps(trade.offeredProperties);
          rejectTrade(trade.id, trade.toPlayerId);
          setTradeModalTab('propose');
          setShowProposeTrade(true);
        }}
        onSelectTrade={(trade) => setFocusedTradeId(trade.id)}
        isSpectator={isSpectator}
      />

      {/* Buy Property & Live AI/Human Auction Modal */}
      <AuctionModal
        open={Boolean(showAuctionModal && !blockPopupsForMove)}
        gameState={gameState}
        currentPlayer={currentPlayer}
        localPlayerId={viewerPlayer.id}
        activeAuction={activeAuction}
        auctionOpenBidding={auctionOpenBidding}
        auctionPassedPlayerIds={auctionPassedPlayerIds}
        isMyTurn={isMyTurn}
        isSpectator={isSpectator}
        timerResetKey={turnTimerKey}
        durationSeconds={60}
        isActionPending={isMovePending}
        glassButtonClass={iphoneGlassBtn}
        onMinimize={() => setShowAuctionModal(false)}
        onBuyProperty={(propertyId) => buyProperty(propertyId)}
        onStartOpenAuction={() => startOpenAuction()}
        onAuctionBid={(auctionId, amount, bidderId) => auctionBid(auctionId, amount, bidderId)}
        onPassAuction={(forceFinalize, bidderId) => passAuction(forceFinalize, bidderId)}
      />

      {/* Game Over Victory Modal */}
      {gameState.phase === 'gameOver' && (
        <Modal
          isOpen={true}
          onClose={() => {
            navigate('/play');
          }}
          size="md"
          title="Match Complete!"
        >
          <div className="space-y-4 text-center py-2">
            <p className="font-['Lilita_One',sans-serif] text-3xl text-amber-300">
              {gameState.players.find((p) => p.id === gameState.winnerId)?.name ??
                'Winner'}{' '}
              WINS!
            </p>
            <p className="text-sm text-slate-200">
              Last solvent mogul standing on GREEDSTREET.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  navigate('/play');
                }}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-emerald-400 to-green-500 text-slate-950 font-['Fredoka',sans-serif] font-bold text-sm border-2 border-slate-950 border-b-4 shadow-xl"
              >
                Play New Match
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Theme & Board Studio Modal */}
      {showThemeModal && (
        <Modal
          isOpen={true}
          onClose={() => setShowThemeModal(false)}
          size="lg"
          title="Theme & Board Studio"
        >
          <div className="space-y-4">
            {/* Top Description Banner */}
            <div className="rounded-2xl bg-emerald-500/20 border border-emerald-300/45 px-4 py-2.5 text-xs text-emerald-50 leading-relaxed">
              <span className="font-['Fredoka',sans-serif] font-bold text-emerald-200">
                Customize Your Table:
              </span>{' '}
              Pick a <strong>HUD UI Profile</strong> for your player cards, live feed &amp; owned deeds, and choose a <strong>Mint / Glass / Vertical Landmark Board Theme</strong> below — changes apply live and save automatically.
            </div>

            <div>
              <h4 className="font-['Lilita_One',sans-serif] text-sm tracking-wider uppercase text-amber-300 mb-2">
                HUD UI Profiles (6 Styles)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {[
                  {
                    id: 'monopoly-modern' as const,
                    title: 'Monopoly Luxe',
                    desc: 'Title-Deed Owned Cards, cash-bill badges & live ticker',
                  },
                  {
                    id: 'royal-gold' as const,
                    title: 'Royal Gold',
                    desc: 'VIP gold-trimmed player cards & warm luxury badges',
                  },
                  {
                    id: 'cyber-neon' as const,
                    title: 'Cyber Neon',
                    desc: 'Smoked slate HUD with glowing cyan & neon accents',
                  },
                  {
                    id: 'emerald-mint' as const,
                    title: 'Emerald Mint',
                    desc: 'Fresh mint-emerald frosted glass cards & ticker',
                  },
                  {
                    id: 'cherry-pop' as const,
                    title: 'Cherry Pop 90s',
                    desc: 'Vibrant magenta-berry arcade cards & pop highlights',
                  },
                  {
                    id: 'classic' as const,
                    title: 'Retro Tabletop',
                    desc: 'Classic 90s full-color player & owned property cards',
                  },
                ].map((prof) => {
                  const selected = uiProfile === prof.id;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => selectUiProfile(prof.id)}
                      className={`p-2.5 rounded-2xl text-left border-2 transition-all ${selected
                        ? 'bg-emerald-500/25 border-amber-300 shadow-lg'
                        : 'bg-white/10 border-white/25 hover:bg-white/15'
                        }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-['Fredoka',sans-serif] font-bold text-white text-xs flex items-center gap-1.5">
                          {prof.title}
                          {prof.id === 'classic' && (
                            <span className="px-1.5 py-0.2 rounded-full bg-white/15 text-slate-200 text-[9px] font-bold">
                              Default
                            </span>
                          )}
                        </span>
                        {selected && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[9px] font-black">
                            ON
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-200 mt-1 leading-snug">{prof.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Whole Mint-Colored Board Themes Section */}
            <div className="rounded-3xl bg-gradient-to-br from-emerald-900/55 via-teal-900/50 to-emerald-950/65 border-2 border-emerald-300/50 p-3.5 shadow-[inset_0_1px_0_rgba(167,243,208,0.45)]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <h4 className="font-['Lilita_One',sans-serif] text-sm tracking-wider uppercase text-emerald-200">
                  Mint Board Theme Gallery (Classic, Glass, Pastel &amp; Animated)
                </h4>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-300 text-emerald-950 text-[10px] font-black">
                  {BOARD_THEMES.length} THEMES
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {BOARD_THEMES.map((theme) => {
                  const active = boardTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => selectBoardTheme(theme.id)}
                      className={`p-3 rounded-2xl text-left border-2 transition-all flex flex-col gap-2 ${active
                        ? 'bg-emerald-400/30 border-emerald-200 ring-2 ring-amber-300 shadow-lg scale-[1.01]'
                        : 'bg-emerald-500/15 border-emerald-300/35 hover:bg-emerald-400/25'
                        }`}
                    >
                      <div
                        className="w-full h-9 rounded-xl border border-emerald-100/50 shadow-inner relative"
                        style={{ background: theme.swatch }}
                      >
                        {theme.id === 'mint-classic' && (
                          <span className="absolute top-1 right-1.5 px-1.5 py-0.2 rounded-full bg-slate-950/75 text-emerald-200 text-[9px] font-bold">
                            Default
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-['Fredoka',sans-serif] font-bold text-emerald-50 text-xs truncate">
                          {theme.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-950/75 border border-emerald-300/40 text-emerald-200 text-[9px] font-extrabold uppercase">
                          {theme.tag}
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-100/90 leading-snug">
                        {theme.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Settings Modal (Top Quick Match Actions + Synced Menu Settings) */}
      {showSettings && (
        <Modal
          isOpen={true}
          onClose={() => {
            setConfirmBankrupt(false);
            setShowSettings(false);
          }}
          size="md"
          title="Game Settings"
        >
          <div className="space-y-4">
            {/* Top Quick Match Actions: Leave Game & Self Bankruptcy */}
            <div className="rounded-2xl bg-black/25 border border-white/15 p-3 space-y-2">
              <span className="block font-['Fredoka',sans-serif] text-[11px] font-bold text-amber-300 uppercase tracking-wider">
                Match Actions
              </span>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  className="flex-1 text-xs"
                  onClick={() => {
                    setConfirmBankrupt(false);
                    setShowSettings(false);
                    navigate('/play');
                  }}
                >
                  Leave Game
                </Button>
                {(() => {
                  const selfPlayer =
                    (roomCode
                      ? gameState.players.find((p) => p.clientId === TAB_CLIENT_ID && !p.isBankrupt)
                      : undefined) ||
                    (!currentPlayer.isAI && !currentPlayer.isBankrupt
                      ? currentPlayer
                      : gameState.players.find((p) => !p.isAI && !p.isBankrupt));
                  if (!selfPlayer || isSpectator) return null;
                  if (!confirmBankrupt) {
                    return (
                      <Button
                        variant="danger"
                        className="flex-1 text-xs"
                        onClick={() => setConfirmBankrupt(true)}
                      >
                        Declare Bankruptcy
                      </Button>
                    );
                  }
                  return (
                    <div className="w-full flex items-center gap-2 pt-1">
                      <Button
                        variant="danger"
                        className="flex-1 text-xs"
                        onClick={() => {
                          setIsPawnMoving(false);
                          setShowAuctionModal(false);
                          setShowTradeModal(false);
                          setShowProposeTrade(false);
                          declareBankruptcy(selfPlayer.id);
                          setConfirmBankrupt(false);
                          setShowSettings(false);
                        }}
                      >
                        Confirm Bankruptcy ({selfPlayer.name})
                      </Button>
                      <button
                        type="button"
                        onClick={() => setConfirmBankrupt(false)}
                        className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-200"
                      >
                        Cancel
                      </button>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Material You Theme Mode */}
            <div className="space-y-1.5">
              <span className="block font-['Fredoka',sans-serif] text-xs font-bold text-slate-300 uppercase tracking-wider">
                Material You Theme
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'dark', label: 'Dark' },
                    { id: 'light', label: 'Light' },
                    { id: 'amoled', label: 'AMOLED' },
                  ] as { id: AppThemeMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setAppTheme(m.id)}
                    className={`py-1.5 px-2.5 rounded-full font-['Fredoka',sans-serif] text-xs font-bold border transition-all ${appTheme === m.id
                      ? 'bg-amber-400 text-slate-950 border-amber-200 shadow'
                      : 'bg-white/10 border-white/15 text-slate-200 hover:bg-white/20'
                      }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Audio & SFX Tests */}
            <div className="space-y-2 rounded-2xl bg-black/20 border border-white/15 p-3">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-sm font-bold text-white">Sound Effects</span>
                <input
                  type="checkbox"
                  checked={!muted}
                  onChange={(e) => {
                    const nextMuted = !e.target.checked;
                    setMuted(nextMuted);
                    localStorage.setItem('greedstreet_muted', String(nextMuted));
                  }}
                  className="w-4 h-4 accent-emerald-500"
                />
              </label>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => playTurnStartSound(muted)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-lime-200"
                >
                  Turn SFX
                </button>
                <button
                  type="button"
                  onClick={() => playPropertyNoteSound(muted)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-amber-200"
                >
                  Note SFX
                </button>
                <button
                  type="button"
                  onClick={() => playChanceCardSound(muted)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-sky-200"
                >
                  Chance/Chest
                </button>
                <button
                  type="button"
                  onClick={() => playBuildHouseSound(muted)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-emerald-200"
                >
                  Build SFX
                </button>
                <button
                  type="button"
                  onClick={() => playAuctionBidSound(muted)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-orange-200"
                >
                  Auction SFX
                </button>
                <button
                  type="button"
                  onClick={() => playGoToJailSound(muted)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-rose-200"
                >
                  Jail SFX
                </button>
                <button
                  type="button"
                  onClick={() => playTaxSound(muted)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-pink-200"
                >
                  Tax SFX
                </button>
                <button
                  type="button"
                  onClick={() => playBankruptcySound(muted)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-red-200"
                >
                  Bankrupt
                </button>
                <button
                  type="button"
                  onClick={() => playChatMessageSound(muted)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-purple-200"
                >
                  Chat SFX
                </button>
              </div>
            </div>

            {/* AI Speed Selector */}
            <div className="space-y-1.5">
              <span className="block font-['Fredoka',sans-serif] text-xs font-bold text-slate-300 uppercase tracking-wider">
                AI Bot Speed
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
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
                    }}
                    className={`py-1.5 px-2.5 rounded-full font-['Fredoka',sans-serif] text-xs font-bold border transition-all ${aiSpeed === sp.id
                      ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow'
                      : 'bg-white/10 border-white/15 text-slate-200 hover:bg-white/20'
                      }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Gameplay & Visual Toggles */}
            <div className="grid sm:grid-cols-2 gap-2">
              <label className="flex items-center justify-between bg-black/20 border border-white/15 rounded-xl px-3 py-2 cursor-pointer">
                <span className="text-xs font-semibold text-slate-200">3D Animations</span>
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
              <label className="flex items-center justify-between bg-black/20 border border-white/15 rounded-xl px-3 py-2 cursor-pointer">
                <span className="text-xs font-semibold text-slate-200">Mobile Smooth Mode</span>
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
              <label className="flex items-center justify-between bg-black/20 border border-white/15 rounded-xl px-3 py-2 cursor-pointer">
                <span className="text-xs font-semibold text-slate-200">Auto-Flip Cards</span>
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
              <label className="flex items-center justify-between bg-black/20 border border-white/15 rounded-xl px-3 py-2 cursor-pointer">
                <span className="text-xs font-semibold text-slate-200">Auto-End Turn</span>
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

            {/* Default Player Name & Favorite World Edition (Synced with Menu Settings) */}
            <div className="space-y-2 rounded-2xl bg-black/20 border border-white/15 p-3">
              <div className="space-y-1">
                <label className="block font-['Fredoka',sans-serif] text-xs font-bold text-slate-300">
                  Default Player Name
                </label>
                <input
                  type="text"
                  value={prefPlayerName}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setPrefPlayerName(nextVal);
                    localStorage.setItem('greedstreet_player_name', nextVal);
                    if (isGuest && nextVal.trim()) {
                      void updateProfile({ username: nextVal.trim() }).catch(() => { });
                    } else if (!user && nextVal.trim()) {
                      void guestLogin(nextVal.trim()).catch(() => { });
                    }
                  }}
                  placeholder={pickFunnyPlayerName()}
                  className="w-full px-3.5 py-1.5 rounded-full bg-black/30 border border-white/20 text-white text-xs focus:outline-none focus:border-amber-300"
                />
              </div>
              <div className="space-y-1">
                <span className="block font-['Fredoka',sans-serif] text-xs font-bold text-slate-300">
                  Favorite World Edition
                </span>
                <div className="space-y-1.5">
                  {(
                    [
                      { key: 'country', label: 'Countries' },
                      { key: 'city', label: 'Cities' },
                      { key: 'classic', label: 'Classic' },
                    ] as const
                  ).map((group) => (
                    <div key={group.key} className="flex flex-wrap items-center gap-1">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 w-14 shrink-0">
                        {group.label}
                      </span>
                      {WORLD_EDITIONS.filter((ed) => ed.category === group.key).map((ed) => (
                        <button
                          key={ed.id}
                          type="button"
                          onClick={() => {
                            setDefaultEdition(ed.id);
                            localStorage.setItem('greedstreet_edition', ed.id);
                          }}
                          className={`px-2 py-0.5 rounded-full font-['Fredoka',sans-serif] text-[11px] font-bold border transition-all ${defaultEdition === ed.id
                            ? 'bg-sky-500 border-white text-white shadow'
                            : 'bg-white/10 border-white/15 text-slate-200 hover:bg-white/20'
                            }`}
                        >
                          {ed.flag} {ed.label}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Local Profile Photo (Upload GIF/Photo + Live Preview + Remove) */}
            <div className="bg-black/20 border border-white/15 rounded-2xl px-3 py-2 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-white/10 border border-amber-300/60 overflow-hidden flex items-center justify-center flex-shrink-0">
                    {(pendingGameAvatarPreview ?? myAvatarUrl) ? (
                      <img
                        src={pendingGameAvatarPreview ?? myAvatarUrl!}
                        alt="Avatar"
                        onError={() => {
                          setPendingGameAvatarPreview(null);
                          setMyAvatarUrl(null);
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Camera className="w-4 h-4 text-amber-300" />
                    )}
                  </div>
                  <span className="text-xs font-bold text-white">Profile Photo / GIF</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {pendingGameAvatarPreview ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const confirmed = pendingGameAvatarPreview;
                          saveStoredAvatar(confirmed);
                          setMyAvatarUrl(confirmed);
                          setPendingGameAvatarPreview(null);
                          setGameAvatarError(null);
                          if (viewerPlayer) {
                            updatePlayerProfile(viewerPlayer.id, {
                              avatarUrl: confirmed,
                              avatarCleared: false,
                            });
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-400 text-slate-950 text-xs font-extrabold"
                      >
                        <Check className="w-3 h-3" />
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingGameAvatarPreview(null);
                          setGameAvatarError(null);
                        }}
                        className="px-2.5 py-1 rounded-full bg-white/15 text-slate-200 text-xs font-bold"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <label className={`px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-amber-200 ${isSpectator ? 'opacity-45 pointer-events-none' : 'cursor-pointer hover:bg-white/25'}`}>
                        Upload
                        <input
                          type="file"
                          accept="image/gif,image/png,image/jpeg,image/webp,.gif,.png,.jpg,.jpeg,.webp"
                          disabled={isSpectator}
                          className="hidden"
                          onChange={async (e) => {
                            if (isSpectator) return;
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            try {
                              const prepared = await compressAvatarFile(file);
                              setGameAvatarError(null);
                              setPendingGameAvatarPreview(prepared);
                            } catch (err) {
                              setGameAvatarError(err instanceof Error ? err.message : 'Invalid image file.');
                            }
                          }}
                        />
                      </label>
                      {myAvatarUrl && !isSpectator && (
                        <button
                          type="button"
                          onClick={() => {
                            saveStoredAvatar(null);
                            setMyAvatarUrl(null);
                            setPendingGameAvatarPreview(null);
                            setGameAvatarError(null);
                            if (viewerPlayer) {
                              updatePlayerProfile(viewerPlayer.id, {
                                avatarUrl: null,
                                avatarCleared: true,
                              });
                            }
                          }}
                          className="px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-bold"
                        >
                          Remove
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
              {gameAvatarError && (
                <p className="text-[11px] font-bold text-rose-300">{gameAvatarError}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    if (typeof indexedDB !== 'undefined') {
                      indexedDB.deleteDatabase('greedstreet-game');
                    }
                  } catch {
                    // ignore
                  }
                }}
                className="py-2 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Saves
              </button>
              <button
                type="button"
                onClick={() => {
                  setMuted(false);
                  setAiSpeed('slowest');
                  setAnimationsEnabled(true);
                  setReduceMotion(false);
                  setAutoFlipCards(true);
                  setAutoEndTurn(false);
                  setDefaultEdition('indian');
                  setPrefPlayerName('');
                  localStorage.removeItem('greedstreet_muted');
                  localStorage.removeItem('greedstreet_ai_speed');
                  localStorage.removeItem('greedstreet_animations');
                  localStorage.removeItem('greedstreet_reduce_motion');
                  localStorage.removeItem('greedstreet_autoflip');
                  localStorage.removeItem('greedstreet_auto_end_turn');
                  localStorage.removeItem('greedstreet_edition');
                  localStorage.removeItem('greedstreet_player_name');
                }}
                className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                Reset Defaults
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
