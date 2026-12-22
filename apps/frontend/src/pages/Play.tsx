import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, Play as PlayIcon, Globe2, BookOpen, Sparkles, Check, Users, Copy, Link2, Lock, Unlock, ChevronDown } from 'lucide-react';
import { Input } from '@greedstreet/ui-components';
import { AIDifficulty, DEFAULT_RULES_CONFIG, WORLD_EDITIONS, type BoardEdition } from '@greedstreet/shared';
import { GreedStreetBackdrop } from '../components/GreedStreetBackdrop';
import { RulebookModal } from '../components/RulebookModal';
import { useAuth } from '../hooks/useAuth';
import { pickFunnyPlayerName, pickRandomAIName, pickRandomAINames } from '../services/localAI';
import { getStoredAvatar, getStoredAvatarVersion, parseLocalAvatar } from '../services/avatar';
import { AvatarEditor } from '../components/AvatarEditor';
import { ProfileAvatar } from '../components/ProfileAvatar';
import {
  TAB_CLIENT_ID,
  generateRoomCode,
  getRoomShareUrl,
  loadRoomRoster,
  saveRoomRoster,
  loadRoomConfig,
  saveRoomConfig,
  saveRoomMeta,
  loadRoomMeta,
  openRoomChannel,
  closeRoomChannel,
  markRoomHost,
  isLocalRoomHost,
  subscribePublicRooms,
  unpublishPublicRoom,
  broadcastRoomMessage,
  deleteRoom,
  joinOnlineQueue,
  saveActiveRoomMatch,
  loadActiveRoomMatch,
  listActiveRoomMatches,
  listMyRooms,
  type ActiveRoomMatch,
  type FriendLobbyMember,
  type OnlineQueueMember,
  type OnlineQueueStartPayload,
  type RoomLobbyConfig,
  type RoomMeta,
} from '../services/friendLobby';
import { useQuickMatchCountdown } from '../hooks/useQuickMatchCountdown';
import { saveGameOffline } from '../services/storage';
import {
  DEFAULT_PLAYER_COLORS,
  PLAYER_COLOR_CATALOG,
  pickAvailablePlayerColor,
  useGameStore,
  type LocalPlayerConfig,
} from '../store/gameStore';

function allRoomMembersReady(members: FriendLobbyMember[]) {
  return members.length > 0 && members.every((member) => member.isReady);
}

export function Play() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isGuest, guestLogin, updateProfile } = useAuth();
  const startLocalGame = useGameStore((s) => s.startLocalGame);
  const setActiveRoomCode = useGameStore((s) => s.setActiveRoomCode);

  const invite = searchParams.get('room')?.trim().toUpperCase() || '';
  const initialRoom = /^GR-[A-Z0-9]{4,10}$/.test(invite) ? invite : '';
  const [roomCode, setRoomCode] = useState<string>(initialRoom);
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialRoom);
  const [isHost, setIsHost] = useState<boolean>(() =>
    initialRoom ? isLocalRoomHost(initialRoom) : false
  );
  const [peerStatus, setPeerStatus] = useState<'connecting' | 'ready' | 'error'>('connecting');
  const [pendingJoin, setPendingJoin] = useState<{ code: string; member: FriendLobbyMember; password?: string } | null>(null);
  const startingMatchRef = useRef(false);
  const [startingMatch, setStartingMatch] = useState(false);
  const [myReady, setMyReady] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const initialMode = searchParams.get('mode')?.trim().toLowerCase();
  const [showCreateRoom, setShowCreateRoom] = useState<boolean>(() => Boolean(!initialRoom && initialMode === 'friends'));
  const [roomVisibility, setRoomVisibility] = useState<'public' | 'private'>('public');
  const [newRoomName, setNewRoomName] = useState<string>('');
  const [newRoomPassword, setNewRoomPassword] = useState<string>('');
  const [joinPasswordInput, setJoinPasswordInput] = useState<string>('');
  const [lookingUpRoom, setLookingUpRoom] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(
    () => invite && !initialRoom ? 'This invite does not contain a valid room code.' : null
  );
  const [publicRooms, setPublicRooms] = useState<RoomMeta[]>([]);
  const [myRooms, setMyRooms] = useState<RoomMeta[]>(() => listMyRooms());
  const [activeMatches, setActiveMatches] = useState<ActiveRoomMatch[]>(() => listActiveRoomMatches());
  const [inOnlineQueue, setInOnlineQueue] = useState<boolean>(false);
  const [queueMembers, setQueueMembers] = useState<OnlineQueueMember[]>([]);
  const [queueReady, setQueueReady] = useState<boolean>(false);
  const [queueStatus, setQueueStatus] = useState<'connecting' | 'ready' | 'error'>('connecting');
  const [queueCountdown, setQueueCountdown] = useState<number | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);
  const queueSessionRef = useRef<ReturnType<typeof joinOnlineQueue> | null>(null);
  const [onlineNameInput, setOnlineNameInput] = useState<string>(
    () =>
      user?.username ||
      (typeof localStorage !== 'undefined' ? localStorage.getItem('greedstreet_player_name') : '') ||
      ''
  );
  const [joinedRoom, setJoinedRoom] = useState<boolean>(() =>
    Boolean(initialRoom && isLocalRoomHost(initialRoom))
  );
  const [roomMembers, setRoomMembers] = useState<FriendLobbyMember[]>(() =>
    initialRoom ? loadRoomRoster(initialRoom) : []
  );
  const [remoteRoomMeta, setRemoteRoomMeta] = useState<RoomMeta | null>(null);
  const [roomConfig, setRoomConfig] = useState<RoomLobbyConfig | null>(() =>
    initialRoom ? loadRoomConfig(initialRoom) : null
  );
  const [activeRoomMatchId, setActiveRoomMatchId] = useState<string | null>(() =>
    initialRoom ? loadActiveRoomMatch(initialRoom)?.gameId ?? null : null
  );
  const activeRoomMeta = roomCode ? (remoteRoomMeta ?? loadRoomMeta(roomCode)) : null;

  const [boardEdition, setBoardEdition] = useState<BoardEdition>(
    () => (typeof localStorage !== 'undefined' && (localStorage.getItem('greedstreet_edition') as BoardEdition)) || 'indian'
  );
  const [isEditionAccordionOpen, setIsEditionAccordionOpen] = useState<boolean>(false);
  const [isRulesAccordionOpen, setIsRulesAccordionOpen] = useState<boolean>(false);
  const [editionGroupsOpen, setEditionGroupsOpen] = useState({ country: true, city: false, classic: false });
  const [openColorPickerIdx, setOpenColorPickerIdx] = useState<number | null>(null);
  const selfLocalDraftRef = useRef<{ name?: string; color?: string; avatarUrl?: string; dirtyAt: number }>({
    dirtyAt: 0,
  });
  const memberSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (memberSyncTimerRef.current) clearTimeout(memberSyncTimerRef.current);
    };
  }, []);
  const [players, setPlayers] = useState<LocalPlayerConfig[]>(() => {
    const storedName =
      typeof localStorage !== 'undefined' ? localStorage.getItem('greedstreet_player_name')?.trim() : '';
    const humanName = user?.username || storedName || pickFunnyPlayerName();
    const [ai1, ai2, ai3] = pickRandomAINames(3, [humanName]);
    return [
      { name: humanName, isAI: false, color: '#10B981', avatarUrl: getStoredAvatar(), avatarVersion: getStoredAvatarVersion() },
      {
        name: ai1,
        isAI: true,
        aiDifficulty: AIDifficulty.MEDIUM,
        color: '#F59E0B',
      },
      {
        name: ai2,
        isAI: true,
        aiDifficulty: AIDifficulty.MEDIUM,
        color: '#2563EB',
      },
      {
        name: ai3,
        isAI: true,
        aiDifficulty: AIDifficulty.MEDIUM,
        color: '#EF4444',
      },
    ];
  });

  const [startingMoney, setStartingMoney] = useState(DEFAULT_RULES_CONFIG.startingMoney);
  const [freeParkingJackpot, setFreeParkingJackpot] = useState(false);
  const [freeParkingJackpotAmount, setFreeParkingJackpotAmount] = useState(500);
  const [auctionOnDecline, setAuctionOnDecline] = useState(
    DEFAULT_RULES_CONFIG.auctionOnDecline
  );
  const [freeParkingCollectsTaxes, setFreeParkingCollectsTaxes] = useState(false);
  const [incomeTaxMode, setIncomeTaxMode] = useState<'flat' | 'classic10Percent'>('flat');
  const [bailAmount, setBailAmount] = useState<number>(DEFAULT_RULES_CONFIG.bailAmount);
  const [goSalary, setGoSalary] = useState<number>(DEFAULT_RULES_CONFIG.goSalary);
  const [doublesRollAgain, setDoublesRollAgain] = useState<boolean>(
    Boolean(DEFAULT_RULES_CONFIG.doublesRollAgain)
  );
  const [doubleRollGetsOutOfJail, setDoubleRollGetsOutOfJail] = useState<boolean>(
    DEFAULT_RULES_CONFIG.doubleRollGetsOutOfJail !== false
  );
  const [mustBuildEvenly, setMustBuildEvenly] = useState<boolean>(
    DEFAULT_RULES_CONFIG.mustBuildEvenly
  );
  const [showRulebook, setShowRulebook] = useState(false);
  const [studioMode, setStudioMode] = useState<'solo' | 'friends' | 'online'>(() => {
    if (initialRoom || initialMode === 'friends') return 'friends';
    if (initialMode === 'online') return 'online';
    return 'solo';
  });
  const [showProfileEditor, setShowProfileEditor] = useState(false);

  useEffect(() => {
    if (roomCode) {
      setStudioMode('friends');
    }
  }, [roomCode]);

  const selectedEditionMeta =
    WORLD_EDITIONS.find((ed) => ed.id === boardEdition) ?? WORLD_EDITIONS[0];

  const publishHostRoomConfig = (
    playerList: LocalPlayerConfig[] = players,
    overrides?: Partial<RoomLobbyConfig>
  ) => {
    if (!roomCode || !isHost) return;
    const cfg: RoomLobbyConfig = {
      aiBots: playerList
        .filter((p) => p.isAI)
        .map((p) => ({
          name: p.name,
          color: p.color || '#F59E0B',
          aiDifficulty: p.aiDifficulty || AIDifficulty.MEDIUM,
        })),
      boardEdition: overrides?.boardEdition ?? boardEdition,
      startingMoney: overrides?.startingMoney ?? startingMoney,
      auctionOnDecline: overrides?.auctionOnDecline ?? auctionOnDecline,
      freeParkingJackpot: overrides?.freeParkingJackpot ?? freeParkingJackpot,
      freeParkingCollectsTaxes: overrides?.freeParkingCollectsTaxes ?? freeParkingCollectsTaxes,
      freeParkingJackpotAmount: overrides?.freeParkingJackpotAmount ?? freeParkingJackpotAmount,
      incomeTaxMode: overrides?.incomeTaxMode ?? incomeTaxMode,
      bailAmount: overrides?.bailAmount ?? bailAmount,
      goSalary: overrides?.goSalary ?? goSalary,
      doublesRollAgain: overrides?.doublesRollAgain ?? doublesRollAgain,
      doubleRollGetsOutOfJail: overrides?.doubleRollGetsOutOfJail ?? doubleRollGetsOutOfJail,
      mustBuildEvenly: overrides?.mustBuildEvenly ?? mustBuildEvenly,
    };
    saveRoomConfig(roomCode, cfg);
    setRoomConfig(cfg);
    broadcastRoomMessage(roomCode, { type: 'ROOM_CONFIG', config: cfg });
  };

  // Sync Guest Sign-In username changes from header or settings into Match Setup & Room inputs
  useEffect(() => {
    const guestName = user?.username?.trim();
    if (!guestName) return;
    setOnlineNameInput(guestName);
    setPlayers((prev) =>
      prev.map((p, idx) =>
        (!p.isAI && (p.clientId === TAB_CLIENT_ID || idx === 0))
          ? { ...p, name: guestName }
          : p
      )
    );
  }, [user?.username]);

  const addPlayer = () => {
    if (players.length >= 6) return;
    if (roomCode && !isHost) return;
    const nextPlayers = [
      ...players,
      {
        name: pickRandomAIName(players.map((p) => p.name)),
        isAI: true,
        aiDifficulty: AIDifficulty.MEDIUM,
        color: pickAvailablePlayerColor(players.map((p) => p.color)),
      },
    ];
    setPlayers(nextPlayers);
    if (roomCode && isHost) {
      publishHostRoomConfig(nextPlayers);
    }
  };

  const removePlayer = (index: number) => {
    if (players.length <= 2) return;
    if (roomCode && !isHost) return;
    const target = players[index];
    if (!target) return;
    if (roomCode && !target.isAI) return;
    const nextPlayers = players.filter((_, i) => i !== index);
    setPlayers(nextPlayers);
    if (roomCode && isHost) {
      publishHostRoomConfig(nextPlayers);
    }
  };

  const updatePlayer = (
    index: number,
    patch: Partial<LocalPlayerConfig> & { avatarCleared?: boolean; avatarVersion?: number }
  ) => {
    const target = players[index];
    if (!target) return;

    const cleanAvatarUrl = patch.avatarCleared ? undefined : patch.avatarUrl;
    const playerPatch: Partial<LocalPlayerConfig> = {
      ...patch,
      ...(patch.avatarCleared || patch.avatarUrl !== undefined ? { avatarUrl: cleanAvatarUrl } : {}),
    };

    // Prevent duplicate colors: block if another human owns it; auto-reassign if an AI owns it
    let nextPlayers = players.map((p, i) => (i === index ? { ...p, ...playerPatch } : p));
    if (patch.color) {
      const targetHex = patch.color.toLowerCase();
      const humanConflict = players.some(
        (p, i) => i !== index && !p.isAI && p.color?.toLowerCase() === targetHex
      );
      if (humanConflict) return;

      const aiConflictIdx = players.findIndex(
        (p, i) => i !== index && p.isAI && p.color?.toLowerCase() === targetHex
      );
      if (aiConflictIdx !== -1) {
        const usedColors = nextPlayers
          .filter((_, i) => i !== aiConflictIdx)
          .map((p) => p.color);
        const replacementColor = pickAvailablePlayerColor(usedColors);
        nextPlayers = nextPlayers.map((p, i) =>
          i === aiConflictIdx ? { ...p, color: replacementColor } : p
        );
      }
    }

    setPlayers(nextPlayers);
    if (roomCode && isHost && target.isAI) {
      publishHostRoomConfig(nextPlayers);
    }

    const isSelfSlot = Boolean(
      target.clientId === TAB_CLIENT_ID || (!target.isAI && index === 0)
    );
    if (isSelfSlot && patch.name !== undefined) {
      try {
        localStorage.setItem('greedstreet_player_name', patch.name);
      } catch {
        // ignore
      }
      const trimmed = patch.name.trim();
      if (trimmed) {
        if (isGuest) {
          void updateProfile({ username: trimmed }).catch(() => {});
        } else if (!user) {
          void guestLogin(trimmed).catch(() => {});
        }
      }
    }

    const isSelfInRoom = Boolean(
      roomCode &&
        (target.clientId === TAB_CLIENT_ID || (!target.isAI && index === 0 && isHost))
    );
    if (isSelfInRoom) {
      const memberPatch: Partial<
        Pick<FriendLobbyMember, 'name' | 'color' | 'avatarUrl' | 'avatarVersion' | 'avatarCleared'>
      > = {};
      if (patch.name !== undefined) {
        memberPatch.name = patch.name;
        selfLocalDraftRef.current.name = patch.name;
        selfLocalDraftRef.current.dirtyAt = Date.now();
      }
      if (patch.color !== undefined) {
        memberPatch.color = patch.color;
        selfLocalDraftRef.current.color = patch.color;
        selfLocalDraftRef.current.dirtyAt = Date.now();
      }
      if (patch.avatarCleared || patch.avatarUrl !== undefined) {
        const isCleared = Boolean(patch.avatarCleared || !patch.avatarUrl);
        memberPatch.avatarUrl = isCleared ? null : patch.avatarUrl;
        memberPatch.avatarCleared = isCleared;
        if (typeof patch.avatarVersion === 'number') {
          memberPatch.avatarVersion = patch.avatarVersion;
        }
        selfLocalDraftRef.current.avatarUrl = isCleared ? '' : patch.avatarUrl ?? undefined;
        selfLocalDraftRef.current.dirtyAt = Date.now();
      }
      if (Object.keys(memberPatch).length > 0) {
        setRoomMembers((prev) =>
          prev.map((m) =>
            m.id === TAB_CLIENT_ID
              ? {
                  ...m,
                  ...memberPatch,
                  avatarUrl: memberPatch.avatarCleared ? undefined : memberPatch.avatarUrl ?? m.avatarUrl,
                }
              : m
          )
        );
        if (memberSyncTimerRef.current) clearTimeout(memberSyncTimerRef.current);
        const syncDelay = patch.name !== undefined ? 320 : 0;
        memberSyncTimerRef.current = setTimeout(() => {
          const latestSelf = selfLocalDraftRef.current;
          const payloadPatch: Partial<
            Pick<FriendLobbyMember, 'name' | 'color' | 'avatarUrl' | 'avatarVersion' | 'avatarCleared'>
          > = {
            ...memberPatch,
            ...(latestSelf.name !== undefined ? { name: latestSelf.name } : {}),
            ...(latestSelf.color !== undefined ? { color: latestSelf.color } : {}),
            ...(latestSelf.avatarUrl !== undefined
              ? latestSelf.avatarUrl === ''
                ? { avatarUrl: null, avatarCleared: true }
                : { avatarUrl: latestSelf.avatarUrl, avatarCleared: false }
              : {}),
          };
          if (isHost) {
            setRoomMembers((curr) => {
              const next = curr.map((m) =>
                m.id === TAB_CLIENT_ID
                  ? {
                      ...m,
                      ...payloadPatch,
                      avatarUrl: payloadPatch.avatarCleared
                        ? undefined
                        : payloadPatch.avatarUrl ?? m.avatarUrl,
                    }
                  : m
              );
              saveRoomRoster(roomCode, next);
              broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: next });
              return next;
            });
          } else {
            broadcastRoomMessage(roomCode, {
              type: 'MEMBER_UPDATE',
              memberId: TAB_CLIENT_ID,
              patch: payloadPatch,
            });
          }
        }, syncDelay);
      }
    }
    if (inOnlineQueue && !target.isAI && index === 0 && queueSessionRef.current) {
      const qPatch: Partial<Pick<OnlineQueueMember, 'name' | 'color' | 'avatarUrl'>> = {};
      if (patch.name !== undefined) qPatch.name = patch.name;
      if (patch.color !== undefined) qPatch.color = patch.color;
      if (patch.avatarUrl !== undefined || patch.avatarCleared) {
        qPatch.avatarUrl = patch.avatarCleared ? undefined : patch.avatarUrl ?? undefined;
      }
      if (Object.keys(qPatch).length > 0) {
        queueSessionRef.current.updateMember(qPatch);
      }
    }
  };

  // Subscribe to global live Open Public Rooms directory
  useEffect(() => {
    const unsub = subscribePublicRooms((rooms) => {
      setPublicRooms(rooms);
    });
    return unsub;
  }, []);

  // Subscribe to live friend room updates when a room code is active
  useEffect(() => {
    if (!roomCode) return;
    setRoomMembers(isHost ? loadRoomRoster(roomCode) : []);

    const unsubscribe = openRoomChannel(
      roomCode,
      async (msg, envelope) => {
        const trustedHostId = loadRoomMeta(roomCode)?.hostClientId;
        if (msg.type === 'ROOM_META') {
          saveRoomMeta(msg.meta);
          setRemoteRoomMeta(msg.meta);
        } else if (msg.type === 'ROOM_CONFIG') {
          saveRoomConfig(roomCode, msg.config);
          setRoomConfig(msg.config);
          if (msg.config.boardEdition) setBoardEdition(msg.config.boardEdition as BoardEdition);
          if (typeof msg.config.startingMoney === 'number') setStartingMoney(msg.config.startingMoney);
          if (typeof msg.config.auctionOnDecline === 'boolean') setAuctionOnDecline(msg.config.auctionOnDecline);
          if (typeof msg.config.freeParkingJackpot === 'boolean') setFreeParkingJackpot(msg.config.freeParkingJackpot);
          if (typeof msg.config.freeParkingCollectsTaxes === 'boolean') setFreeParkingCollectsTaxes(msg.config.freeParkingCollectsTaxes);
          if (typeof msg.config.freeParkingJackpotAmount === 'number') setFreeParkingJackpotAmount(msg.config.freeParkingJackpotAmount);
          if (msg.config.incomeTaxMode) setIncomeTaxMode(msg.config.incomeTaxMode);
          if (typeof msg.config.bailAmount === 'number') setBailAmount(msg.config.bailAmount);
          if (typeof msg.config.goSalary === 'number') setGoSalary(msg.config.goSalary);
          if (typeof msg.config.doublesRollAgain === 'boolean') setDoublesRollAgain(msg.config.doublesRollAgain);
          if (typeof msg.config.doubleRollGetsOutOfJail === 'boolean') setDoubleRollGetsOutOfJail(msg.config.doubleRollGetsOutOfJail);
          if (typeof msg.config.mustBuildEvenly === 'boolean') setMustBuildEvenly(msg.config.mustBuildEvenly);
        } else if (msg.type === 'LOBBY_ROSTER') {
          // Preserve local user's recently edited name/color/avatar so MQTT echoes never overwrite typing backwards
          const draft = selfLocalDraftRef.current;
          const recentlyEdited = Date.now() - draft.dirtyAt < 2500;
          const mergedMembers = msg.members.map((m) => {
            if (m.id === TAB_CLIENT_ID && recentlyEdited) {
              return {
                ...m,
                ...(draft.name !== undefined ? { name: draft.name } : {}),
                ...(draft.color !== undefined ? { color: draft.color } : {}),
                ...(draft.avatarUrl !== undefined ? { avatarUrl: draft.avatarUrl } : {}),
              };
            }
            return m;
          });
          const me = mergedMembers.find((m) => m.id === TAB_CLIENT_ID);
          setRoomMembers(me ? mergedMembers : []);
          saveRoomRoster(roomCode, me ? mergedMembers : []);
          setJoinedRoom(Boolean(me));
          if (me) {
            setPendingJoin(null);
            setRoomError(null);
            setLookingUpRoom(false);
            setJoinPasswordInput('');
            setMyReady(Boolean(me.isReady));
          }
        } else if (msg.type === 'JOIN_REQUEST' && isHost) {
          const meta = loadRoomMeta(roomCode);
          const currentRoster = loadRoomRoster(roomCode);
          const existingMember = currentRoster.find((m) => m.id === msg.member.id);
          const rejectJoin = (reason: string) => broadcastRoomMessage(roomCode, {
            type: 'JOIN_REJECTED', targetId: msg.member.id, reason,
          });
          if (!meta || startingMatchRef.current || loadActiveRoomMatch(roomCode)) {
            rejectJoin('This room is no longer accepting players.');
            return;
          }
          if (
            !existingMember && meta.visibility === 'private' &&
            (meta.password ?? '').trim() !== (msg.password ?? '').trim()
          ) {
            rejectJoin('Incorrect room password. Please check with the host.');
            return;
          }
          if (!existingMember && currentRoster.length >= 6) {
            rejectJoin('This room is full (6 players).');
            return;
          }
          const otherColors = currentRoster.map((m) => m.color);
          const next = existingMember ? currentRoster : [...currentRoster, {
            ...msg.member,
            color: otherColors.some((c) => c.toLowerCase() === msg.member.color.toLowerCase())
              ? pickAvailablePlayerColor(otherColors)
              : msg.member.color,
            isHost: false,
            isReady: false,
            readyAt: undefined,
            joinedAt: Date.now(),
          }];
          saveRoomRoster(roomCode, next);
          setRoomMembers(next);
          broadcastRoomMessage(roomCode, {
            type: 'ROOM_META',
            meta: { ...meta, playerCount: next.length, password: meta.visibility === 'private' ? '***' : undefined },
          });
          broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: next });
          const latestCfg = loadRoomConfig(roomCode);
          if (latestCfg) {
            broadcastRoomMessage(roomCode, { type: 'ROOM_CONFIG', config: latestCfg });
          }
        } else if (msg.type === 'MEMBER_LEAVE' && isHost) {
          const currentRoster = loadRoomRoster(roomCode);
          const next = currentRoster.filter((m) => m.isHost || m.id !== msg.memberId);
          if (next.length !== currentRoster.length) {
            saveRoomRoster(roomCode, next);
            setRoomMembers(next);
            broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: next });
          }
        } else if (msg.type === 'READY_TOGGLE' && isHost) {
          const currentRoster = loadRoomRoster(roomCode);
          if (startingMatchRef.current || !currentRoster.some((member) => member.id === msg.memberId)) return;
          const next = currentRoster.map((member) => member.id === msg.memberId
            ? { ...member, isReady: msg.isReady, readyAt: msg.isReady ? Date.now() : undefined }
            : member);
          saveRoomRoster(roomCode, next);
          setRoomMembers(next);
          broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: next });
        } else if (msg.type === 'MEMBER_UPDATE' && isHost) {
          if (envelope && envelope.transportSender !== msg.memberId) return;
          setRoomMembers((prev) => {
            const otherColors = prev
              .filter((m) => m.id !== msg.memberId)
              .map((m) => m.color.toLowerCase());
            const safePatch = { ...msg.patch };
            if (safePatch.color && otherColors.includes(safePatch.color.toLowerCase())) {
              delete safePatch.color;
            }
            const clearAvatar = Boolean(safePatch.avatarCleared || safePatch.avatarUrl === null || safePatch.avatarUrl === '');
            const next = prev.map((m) =>
              m.id === msg.memberId
                ? (() => {
                    if ((safePatch.avatarVersion ?? 0) <= (m.avatarVersion ?? 0)) {
                      return { ...m, name: safePatch.name ?? m.name, color: safePatch.color ?? m.color };
                    }
                    return { ...m, ...safePatch, avatarUrl: clearAvatar ? undefined : safePatch.avatarUrl ?? m.avatarUrl };
                  })()
                : m
            );
            saveRoomRoster(roomCode, next);
            broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: next });
            return next;
          });
        } else if (msg.type === 'SYNC_REQUEST' && isHost) {
          const meta = loadRoomMeta(roomCode);
          if (meta) {
            const safeMeta: RoomMeta = {
              ...meta,
              password: meta.visibility === 'private' ? '***' : undefined,
            };
            broadcastRoomMessage(roomCode, { type: 'ROOM_META', meta: safeMeta });
          }
          const latestRoster = loadRoomRoster(roomCode);
          if (latestRoster.length > 0) {
            broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: latestRoster });
          }
          const latestCfg = loadRoomConfig(roomCode);
          if (latestCfg) {
            broadcastRoomMessage(roomCode, { type: 'ROOM_CONFIG', config: latestCfg });
          }
        } else if (msg.type === 'JOIN_REJECTED' && msg.targetId === TAB_CLIENT_ID) {
          setPendingJoin(null);
          setJoinedRoom(false);
          setRoomError(msg.reason);
        } else if (msg.type === 'ROOM_CLOSED') {
          if (envelope && trustedHostId && envelope.transportSender !== trustedHostId) return;
          closeRoomChannel(roomCode);
          deleteRoom(roomCode);
          markRoomHost(roomCode, false);
          setRoomCode('');
          setPendingJoin(null);
          setRemoteRoomMeta(null);
          setJoinCodeInput('');
          setIsHost(false);
          setJoinedRoom(false);
          setRoomMembers([]);
          setActiveRoomCode(null);
          setActiveRoomMatchId(null);
          resetSeatsToLocal();
          setMyRooms(listMyRooms());
          setActiveMatches(listActiveRoomMatches());
          setSearchParams({});
          setRoomError('This room was deleted by the host.');
        } else if (msg.type === 'START_GAME') {
          if (envelope && trustedHostId && envelope.transportSender !== trustedHostId) return;
          if (trustedHostId && msg.gameState?.hostClientId && msg.gameState.hostClientId !== trustedHostId) return;
          if (!msg.gameState.players.some((player) => player.clientId === TAB_CLIENT_ID)) return;
          if (startingMatchRef.current) return;
          startingMatchRef.current = true;
          await saveGameOffline(msg.gameState.id, msg.gameState).catch(() => {
            setRoomError('Could not save this match locally. Use Rejoin Live Match to reconnect.');
          });
          saveActiveRoomMatch(roomCode, msg.gameId);
          setActiveRoomMatchId(msg.gameId);
          setActiveRoomCode(roomCode);
          navigate(`/game/${msg.gameId}?room=${encodeURIComponent(roomCode)}`);
        } else if (msg.type === 'STATE_SYNC' && msg.gameState?.id) {
          if (trustedHostId && msg.senderTabId !== trustedHostId) return;
          if (envelope && envelope.transportSender !== msg.senderTabId) return;
          await saveGameOffline(msg.gameState.id, msg.gameState).catch(() => {
            setRoomError('Could not save the latest match locally.');
          });
          saveActiveRoomMatch(roomCode, msg.gameState.id);
          setActiveRoomMatchId(msg.gameState.id);
        }
      },
      { isHost, onPeerStatus: setPeerStatus }
    );

    return () => {
      unsubscribe();
      startingMatchRef.current = false;
    };
  }, [roomCode, isHost, navigate, setActiveRoomCode]);

  // A broker connection is not a join; only a live roster from the host confirms membership.
  useEffect(() => {
    if (!roomCode || isHost || joinedRoom || peerStatus !== 'ready') return;
    const requestRoster = () => broadcastRoomMessage(roomCode, { type: 'SYNC_REQUEST', senderId: TAB_CLIENT_ID });
    requestRoster();
    if (!loadRoomRoster(roomCode).some((member) => member.id === TAB_CLIENT_ID)) return;
    const retry = setInterval(requestRoster, 2500);
    return () => clearInterval(retry);
  }, [roomCode, isHost, joinedRoom, peerStatus]);

  useEffect(() => {
    if (!pendingJoin || pendingJoin.code !== roomCode) return;
    const timer = setTimeout(() => {
      setPendingJoin(null);
      setRoomError('The room host did not respond. Check the code or ask the host to reopen the room.');
    }, 12_000);
    return () => clearTimeout(timer);
  }, [pendingJoin, roomCode]);

  useEffect(() => {
    if (!pendingJoin || pendingJoin.code !== roomCode || peerStatus !== 'ready') return;
    const requestJoin = () => broadcastRoomMessage(roomCode, {
      type: 'JOIN_REQUEST', member: pendingJoin.member, password: pendingJoin.password,
    });
    requestJoin();
    const retry = setInterval(requestJoin, 2500);
    return () => clearInterval(retry);
  }, [pendingJoin, roomCode, peerStatus]);

  // Sync joined room members AND Admin AI bots into the Players list cleanly for everyone
  useEffect(() => {
    if (!roomCode || roomMembers.length === 0) return;
    const adminMember = roomMembers.find((m) => m.isHost);
    if (!adminMember) return;
    const guestMembers = roomMembers.filter((m) => m.id !== adminMember.id);

    setPlayers((prev) => {
      const sourceAIs: LocalPlayerConfig[] =
        !isHost && roomConfig?.aiBots
          ? roomConfig.aiBots.map((b) => ({
              name: b.name,
              isAI: true,
              aiDifficulty: (b.aiDifficulty as AIDifficulty) || AIDifficulty.MEDIUM,
              color: b.color,
            }))
          : prev.filter((p) => p.isAI && !roomMembers.some((m) => m.id === p.clientId));
      const draft = selfLocalDraftRef.current;
      const keepSelfDraft = Date.now() - draft.dirtyAt < 2500;
      const adminName =
        adminMember.id === TAB_CLIENT_ID && keepSelfDraft && draft.name !== undefined
          ? draft.name
          : adminMember.name;
      const adminColor =
        adminMember.id === TAB_CLIENT_ID && keepSelfDraft && draft.color !== undefined
          ? draft.color
          : adminMember.color;
      const adminSlot: LocalPlayerConfig = {
        name: adminName,
        isAI: false,
        color: adminColor,
        clientId: adminMember.id,
        avatarUrl: adminMember.avatarUrl,
        avatarVersion: adminMember.avatarVersion,
        avatarCleared: adminMember.avatarCleared,
      };
      const friendSlots: LocalPlayerConfig[] = guestMembers.map((m) => {
        const useDraft = m.id === TAB_CLIENT_ID && keepSelfDraft;
        return {
          name: useDraft && draft.name !== undefined ? draft.name : m.name,
          isAI: false,
          color: useDraft && draft.color !== undefined ? draft.color : m.color,
          clientId: m.id,
          avatarUrl: useDraft && draft.avatarUrl !== undefined ? draft.avatarUrl || null : m.avatarUrl,
          avatarVersion: m.avatarVersion,
          avatarCleared: m.avatarCleared,
        };
      });
      const usedByHumans: string[] = [adminSlot.color!, ...friendSlots.map((f) => f.color!)];
      const humanCount = 1 + friendSlots.length;
      const aiSlotsNeeded = Math.max(0, Math.min(sourceAIs.length, 6 - humanCount));
      const cleanAIs: LocalPlayerConfig[] = [];
      for (const ai of sourceAIs.slice(0, aiSlotsNeeded)) {
        const aiHex =
          ai.color && !usedByHumans.some((c) => c.toLowerCase() === ai.color!.toLowerCase())
            ? ai.color
            : pickAvailablePlayerColor(usedByHumans);
        usedByHumans.push(aiHex);
        cleanAIs.push({ ...ai, color: aiHex });
      }
      const merged = [adminSlot, ...friendSlots, ...cleanAIs];
      if (merged.length < 2 && (isHost || !roomConfig)) {
        merged.push({
          name: pickRandomAIName(merged.map((p) => p.name)),
          isAI: true,
          aiDifficulty: AIDifficulty.MEDIUM,
          color: pickAvailablePlayerColor(usedByHumans),
        });
      }
      return merged.slice(0, 6);
    });
  }, [roomCode, roomMembers, roomConfig, isHost]);

  const handleCreateFriendRoom = () => {
    if (roomCode || queueSessionRef.current) return;
    setRoomError(null);
    if (roomVisibility === 'private' && (!newRoomName.trim() || !newRoomPassword.trim())) {
      setRoomError('Private rooms require both a Room Name and a Password.');
      return;
    }
    const code = generateRoomCode();
    const hostName = (players[0]?.name?.trim() || user?.username || pickFunnyPlayerName()).slice(0, 40);
    const meta: RoomMeta = {
      code,
      name: (newRoomName.trim() || `${hostName}'s Table`).slice(0, 64),
      visibility: roomVisibility,
      password: roomVisibility === 'private' ? newRoomPassword.trim() : undefined,
      hostName,
      hostClientId: TAB_CLIENT_ID,
      playerCount: 1,
      createdAt: Date.now(),
    };
    saveRoomMeta(meta);
    setRemoteRoomMeta(meta);
    setMyRooms(listMyRooms());

    const hostMember: FriendLobbyMember = {
      id: TAB_CLIENT_ID,
      name: hostName,
      color: players[0]?.color || '#10B981',
      avatarUrl: players[0]?.avatarUrl || getStoredAvatar() || undefined,
      avatarVersion: getStoredAvatarVersion(),
      isHost: true,
      isReady: false,
      joinedAt: Date.now(),
    };
    const nextRoster = [hostMember];
    const initialCfg: RoomLobbyConfig = {
      aiBots: players
        .filter((p) => p.isAI)
        .map((p) => ({
          name: p.name,
          color: p.color || '#F59E0B',
          aiDifficulty: p.aiDifficulty || AIDifficulty.MEDIUM,
        })),
      boardEdition,
      startingMoney,
      auctionOnDecline,
      freeParkingJackpot,
      freeParkingCollectsTaxes,
      freeParkingJackpotAmount,
      incomeTaxMode,
      bailAmount,
    };
    markRoomHost(code, true);
    saveRoomConfig(code, initialCfg);
    setRoomConfig(initialCfg);
    setRoomCode(code);
    setJoinCodeInput(code);
    setIsHost(true);
    setMyReady(false);
    setJoinedRoom(true);
    setShowCreateRoom(false);
    setRoomMembers(nextRoster);
    saveRoomRoster(code, nextRoster);
    setSearchParams({ room: code });
  };

  const requestFriendJoin = useCallback((code: string, password?: string) => {
    const existing = loadRoomRoster(code);
    const myName = (user?.username?.trim() || onlineNameInput.trim() ||
      pickFunnyPlayerName(existing.map((member) => member.name))).slice(0, 40);
    const myMember: FriendLobbyMember = {
      id: TAB_CLIENT_ID,
      name: myName,
      color: pickAvailablePlayerColor(existing.filter((member) => member.id !== TAB_CLIENT_ID).map((member) => member.color)),
      avatarUrl: getStoredAvatar() || undefined,
      avatarVersion: getStoredAvatarVersion(),
      isHost: false,
      isReady: false,
      joinedAt: Date.now(),
    };
    setLookingUpRoom(false);
    setPendingJoin({ code, member: myMember, password });
  }, [user?.username, onlineNameInput]);

  const roomVisibilityForJoin = activeRoomMeta?.visibility;
  useEffect(() => {
    if (!lookingUpRoom || !roomCode) return;
    if (roomVisibilityForJoin === 'private') {
      setLookingUpRoom(false);
      return;
    }
    if (roomVisibilityForJoin === 'public') {
      requestFriendJoin(roomCode);
      return;
    }
    const timeout = setTimeout(() => {
      setLookingUpRoom(false);
      setRoomError('Room unavailable. Check the code or ask the host to reopen the room.');
    }, 12_000);
    return () => clearTimeout(timeout);
  }, [lookingUpRoom, roomCode, roomVisibilityForJoin, requestFriendJoin]);

  const handleJoinFriendRoom = (targetCode?: string) => {
    if (pendingJoin || queueSessionRef.current) return;
    setRoomError(null);
    const cleanCode = (targetCode ?? joinCodeInput).trim().toUpperCase();
    if (!/^GR-[A-Z0-9]{4,10}$/.test(cleanCode)) {
      setRoomError('Enter a valid room code (for example, GR-4F8K).');
      return;
    }
    if (cleanCode !== roomCode) {
      setPeerStatus('connecting');
      setRemoteRoomMeta(null);
      setActiveRoomMatchId(null);
      setJoinPasswordInput('');
    }

    if (isLocalRoomHost(cleanCode)) {
      const existingRoster = loadRoomRoster(cleanCode);
      const meHost = existingRoster.find((m) => m.id === TAB_CLIENT_ID);
      const savedCfg = loadRoomConfig(cleanCode);
      if (savedCfg) setRoomConfig(savedCfg);
      setRoomCode(cleanCode);
      setJoinCodeInput(cleanCode);
      setIsHost(true);
      setMyReady(Boolean(meHost?.isReady));
      setJoinedRoom(true);
      setRoomMembers(existingRoster);
      setActiveRoomMatchId(loadActiveRoomMatch(cleanCode)?.gameId ?? null);
      setSearchParams({ room: cleanCode });
      return;
    }

    const meta = cleanCode === roomCode ? activeRoomMeta : loadRoomMeta(cleanCode);
    setRoomCode(cleanCode);
    setJoinCodeInput(cleanCode);
    setIsHost(false);
    setMyReady(false);
    setJoinedRoom(false);
    setSearchParams({ room: cleanCode });
    if (meta?.visibility === 'private') {
      if (cleanCode === roomCode && joinPasswordInput.trim()) requestFriendJoin(cleanCode, joinPasswordInput.trim());
    } else if (meta?.visibility === 'public') {
      requestFriendJoin(cleanCode);
    } else {
      setLookingUpRoom(true);
    }
  };

  const handleCopyShareLink = async () => {
    if (!roomCode) return;
    const url = getRoomShareUrl(roomCode);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  const resetSeatsToLocal = () => {
    const localSeat = players.find((p) => !p.isAI && p.clientId === TAB_CLIENT_ID);
    const localName =
      user?.username?.trim() ||
      (typeof localStorage !== 'undefined' && localStorage.getItem('greedstreet_player_name')?.trim()) ||
      localSeat?.name ||
      pickFunnyPlayerName();
    const localColor = localSeat?.color || DEFAULT_PLAYER_COLORS[0];
    const used = [localColor.toLowerCase()];
    const aiNames = pickRandomAINames(3, [localName]);
    const aiColors = DEFAULT_PLAYER_COLORS.filter((c) => !used.includes(c.toLowerCase()));
    setPlayers([
      { name: localName, isAI: false, color: localColor, avatarUrl: getStoredAvatar() || undefined },
      ...aiNames.map((name, i) => ({
        name,
        isAI: true,
        aiDifficulty: AIDifficulty.MEDIUM,
        color: aiColors[i % aiColors.length] || DEFAULT_PLAYER_COLORS[(i + 1) % DEFAULT_PLAYER_COLORS.length],
      })),
    ]);
  };

  const handleDeleteFriendRoom = () => {
    if (!roomCode) return;
    deleteRoom(roomCode);
    setRemoteRoomMeta(null);
    setRoomCode('');
    setJoinCodeInput('');
    setNewRoomName('');
    setNewRoomPassword('');
    setIsHost(false);
    setJoinedRoom(false);
    setRoomMembers([]);
    setActiveRoomCode(null);
    setActiveRoomMatchId(null);
    resetSeatsToLocal();
    setSearchParams({});
    setMyRooms(listMyRooms());
    setActiveMatches(listActiveRoomMatches());
    setRoomError(null);
  };

  const handleLeaveFriendRoom = () => {
    if (roomCode) {
      if (joinedRoom && !isHost) {
        broadcastRoomMessage(roomCode, { type: 'MEMBER_LEAVE', memberId: TAB_CLIENT_ID });
        saveRoomRoster(roomCode, loadRoomRoster(roomCode).filter((m) => m.id !== TAB_CLIENT_ID));
      }
      closeRoomChannel(roomCode);
    }
    setPendingJoin(null);
    setLookingUpRoom(false);
    setJoinPasswordInput('');
    setRoomCode('');
    resetSeatsToLocal();
    setRemoteRoomMeta(null);
    setJoinCodeInput('');
    setIsHost(false);
    setMyReady(false);
    setJoinedRoom(false);
    setRoomMembers([]);
    setActiveRoomCode(null);
    setSearchParams({});
    setMyRooms(listMyRooms());
    setActiveMatches(listActiveRoomMatches());
    setRoomError(null);
  };

  const handleLeaveOnlineQueue = () => {
    queueSessionRef.current?.leave();
    queueSessionRef.current = null;
    setInOnlineQueue(false);
    setQueueMembers([]);
    setQueueReady(false);
    setQueueCountdown(null);
  };

  useEffect(() => {
    return () => {
      queueSessionRef.current?.leave();
      queueSessionRef.current = null;
    };
  }, []);

  const handleQuickOnlineMatch = () => {
    if (roomCode) return;
    setRoomError(null);
    setQueueError(null);
    if (inOnlineQueue) {
      handleLeaveOnlineQueue();
      return;
    }
    const chosenName = (
      onlineNameInput.trim() ||
      user?.username?.trim() ||
      pickFunnyPlayerName(queueMembers.map((m) => m.name))
    ).slice(0, 40);
    setOnlineNameInput(chosenName);
    try {
      localStorage.setItem('greedstreet_player_name', chosenName);
    } catch {
      // ignore
    }
    const myColor = pickAvailablePlayerColor(queueMembers.map((m) => m.color));
    const myAvatar = players[0]?.avatarUrl || getStoredAvatar() || undefined;
    setInOnlineQueue(true);
    setQueueReady(false);
    setQueueCountdown(null);
    queueSessionRef.current = joinOnlineQueue(
      {
        id: TAB_CLIENT_ID,
        name: chosenName,
        color: myColor,
        avatarUrl: myAvatar,
        isReady: false,
        joinedAt: Date.now(),
      },
      {
        onQueueChange: (members) => setQueueMembers(members),
        onStatus: (status) => setQueueStatus(status),
        onMatchStart: enterQuickMatch,
      }
    );
  };

  const handleToggleQueueReady = () => {
    if (!queueSessionRef.current || queueStatus !== 'ready') return;
    setQueueError(null);
    const next = !queueReady;
    setQueueReady(next);
    queueSessionRef.current.updateMember({
      isReady: next,
      readyAt: next ? Date.now() : undefined,
    });
  };

  const queueMembersRef = useRef<OnlineQueueMember[]>(queueMembers);
  queueMembersRef.current = queueMembers;
  const enterQuickMatch = useCallback((payload: OnlineQueueStartPayload) => {
    const session = queueSessionRef.current;
    if (!session) return;
    queueSessionRef.current = null;
    session.leave();
    setInOnlineQueue(false);
    setQueueMembers([]);
    setQueueReady(false);
    setQueueCountdown(null);
    if (payload.gameState.hostClientId === TAB_CLIENT_ID) markRoomHost(payload.roomCode, true);
    useGameStore.getState().adoptOnlineMatch(payload.gameState);
    saveActiveRoomMatch(payload.roomCode, payload.gameId);
    setActiveRoomCode(payload.roomCode);
    navigate(`/game/${payload.gameId}?room=${encodeURIComponent(payload.roomCode)}`);
  }, [navigate, setActiveRoomCode]);
  const queueAllReady =
    inOnlineQueue &&
    queueStatus === 'ready' &&
    queueMembers.length >= 2 &&
    queueMembers.every((m) => Boolean(m.isReady));
  const latestQueueReadyAt = queueAllReady
    ? Math.max(...queueMembers.map((m) => m.readyAt || 0))
    : 0;

  useQuickMatchCountdown({
    queueAllReady, latestQueueReadyAt, queueSessionRef, queueMembersRef, enterQuickMatch,
    setQueueCountdown, setQueueReady, setQueueError, startingMoney, freeParkingJackpot,
    freeParkingJackpotAmount, auctionOnDecline, freeParkingCollectsTaxes, incomeTaxMode, bailAmount, boardEdition,
  });

  const handleToggleReady = () => {
    if (!roomCode || !joinedRoom || peerStatus !== 'ready' || startingMatchRef.current) return;
    const nextReady = !myReady;
    const readyTs = nextReady ? Date.now() : undefined;
    setMyReady(nextReady);
    if (isHost) {
      const next = loadRoomRoster(roomCode).map((member) =>
        member.id === TAB_CLIENT_ID ? { ...member, isReady: nextReady, readyAt: readyTs } : member);
      saveRoomRoster(roomCode, next);
      setRoomMembers(next);
      broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: next });
      return;
    }
    setRoomMembers((prev) =>
      prev.map((m) => (m.id === TAB_CLIENT_ID ? { ...m, isReady: nextReady, readyAt: readyTs } : m))
    );
    broadcastRoomMessage(roomCode, {
      type: 'READY_TOGGLE',
      memberId: TAB_CLIENT_ID,
      isReady: nextReady,
      readyAt: readyTs,
    });
  };

  const handleStart = async () => {
    const roster = roomCode ? loadRoomRoster(roomCode) : [];
    if (startingMatchRef.current || inOnlineQueue ||
      (roomCode && (!isHost || peerStatus !== 'ready' || activeRoomMatchId || loadActiveRoomMatch(roomCode)))) return;
    if (roomCode && !allRoomMembersReady(roster)) {
      setRoomError('Everyone, including the host, must be ready to start.');
      return;
    }
    startingMatchRef.current = true;
    setStartingMatch(true);
    try {
    let finalPlayers = players;
    if (roomCode) {
      const friendHumans: LocalPlayerConfig[] = roster.map((m) => ({
        name: m.name,
        isAI: false,
        color: m.color,
        clientId: m.id,
        avatarUrl: m.avatarUrl || undefined,
        avatarVersion: m.avatarVersion,
        avatarCleared: m.avatarCleared,
      }));
      const aiFillers = players.filter((p) => p.isAI);
      finalPlayers = [...friendHumans, ...aiFillers].slice(0, 6);
      if (finalPlayers.length < 2) {
        finalPlayers.push({
          name: pickRandomAIName(finalPlayers.map((p) => p.name)),
          isAI: true,
          aiDifficulty: AIDifficulty.MEDIUM,
          color: '#F59E0B',
        });
      }
      setActiveRoomCode(roomCode);
    } else {
      setActiveRoomCode(null);
    }

    const gameId = await startLocalGame(finalPlayers, {
      startingMoney,
      goSalary,
      freeParkingJackpot,
      freeParkingJackpotAmount,
      auctionOnDecline,
      freeParkingCollectsTaxes,
      incomeTaxMode,
      bailAmount,
      doublesRollAgain,
      doubleRollGetsOutOfJail,
      mustBuildEvenly,
      boardEdition,
    });

    if (roomCode) {
      const createdState = useGameStore.getState().gameState;
      if (!createdState || !broadcastRoomMessage(roomCode, {
          type: 'START_GAME',
          gameId,
          gameState: createdState,
          senderClientId: TAB_CLIENT_ID,
      })) throw new Error('Room relay unavailable');
      saveActiveRoomMatch(roomCode, gameId);
      unpublishPublicRoom(roomCode);
      navigate(`/game/${gameId}?room=${encodeURIComponent(roomCode)}`);
      return;
    }

    navigate(`/game/${gameId}`);
    } catch {
      setRoomError('Could not start the game. Please try again.');
      startingMatchRef.current = false;
      setStartingMatch(false);
    }
  };

  const startDisabled = inOnlineQueue || startingMatch ||
    Boolean(roomCode && (peerStatus !== 'ready' || activeRoomMatchId || !allRoomMembersReady(roomMembers)));
  const waitingForReady = isHost && !activeRoomMatchId && !allRoomMembersReady(roomMembers);
  const localPlayerIndex = Math.max(
    0,
    players.findIndex((p) => !p.isAI && (roomCode ? p.clientId === TAB_CLIENT_ID : true))
  );
  const localPlayer = players[localPlayerIndex] ?? players[0];
  const localProfileImage =
    (parseLocalAvatar(getStoredAvatar()) ?? localPlayer?.avatarUrl) || undefined;
  const localActiveHex =
    localPlayer?.color || DEFAULT_PLAYER_COLORS[localPlayerIndex % DEFAULT_PLAYER_COLORS.length];

  return (
    <div className="relative min-h-[calc(100vh-64px)] py-4 pb-24 lg:pb-8 px-3 sm:px-5 overflow-x-hidden">
      <GreedStreetBackdrop />
      <RulebookModal open={showRulebook} onClose={() => setShowRulebook(false)} />

      <div className="relative z-10 max-w-4xl mx-auto space-y-3">
        {/* Compact Header: Title + Profile Chip */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h1 className="font-['Lilita_One',sans-serif] text-2xl sm:text-3xl tracking-wide text-amber-300 leading-none">
            MATCH SETUP
          </h1>
          <button
            type="button"
            onClick={() => setShowProfileEditor((open) => !open)}
            className="gs-tabletop-card inline-flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-xl hover:brightness-110 transition-all text-left max-w-full"
          >
            <span
              className="w-8 h-8 rounded-full border-2 border-white flex items-center justify-center shrink-0 overflow-hidden"
              style={{ backgroundColor: localActiveHex }}
            >
              <ProfileAvatar
                url={localProfileImage}
                size={28}
                fallback={
                  <span className="font-['Lilita_One',sans-serif] text-xs text-white">
                    {(localPlayer?.name || 'P').charAt(0).toUpperCase()}
                  </span>
                }
              />
            </span>
            <div className="min-w-0 leading-tight">
              <div className="font-['Plus_Jakarta_Sans',sans-serif] text-xs font-extrabold text-white truncate max-w-[140px]">
                {localPlayer?.name || 'Player 1'}
              </div>
              <div className="text-[10px] font-semibold text-emerald-300 truncate">
                {localProfileImage ? 'Avatar Ready • Click to change' : 'Upload Photo / GIF Avatar'}
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-bold text-slate-200 shrink-0">
              {showProfileEditor ? 'Hide' : 'Edit'}
            </span>
          </button>
        </div>

        {/* Expandable Inline Profile Editor */}
        {showProfileEditor && (
          <div className="gs-surface gs-tabletop-card gs-fade-in rounded-xl p-3 space-y-2.5">
            <Input
              value={localPlayer?.name || ''}
              aria-label="Your display name"
              onChange={(e) => {
                const nextName = e.target.value;
                setOnlineNameInput(nextName);
                updatePlayer(localPlayerIndex, { name: nextName });
              }}
              placeholder="Your display name"
            />
            <AvatarEditor
              value={localProfileImage}
              onChange={(url, version) =>
                updatePlayer(localPlayerIndex, {
                  avatarUrl: url ?? undefined,
                  avatarVersion: version,
                  avatarCleared: !url,
                })
              }
            />
          </div>
        )}

        {/* Single Horizontal Mode Switcher with Smooth Sliding Pill */}
        <div
          role="group"
          aria-label="Game mode"
          className="gs-tabletop-card relative grid grid-cols-3 p-1 rounded-xl"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg bg-emerald-500 shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
            style={{
              width: 'calc((100% - 0.5rem) / 3)',
              transform: `translate3d(${
                studioMode === 'solo' ? 0 : studioMode === 'friends' ? 100 : 200
              }%, 0, 0)`,
            }}
          />
          {([
            {
              id: 'solo' as const,
              title: 'Solo vs AI',
              subtitle: 'Instant bots',
              disabled: Boolean(roomCode || inOnlineQueue),
            },
            {
              id: 'friends' as const,
              title: 'Play With Friends',
              subtitle: 'Public / Private',
              disabled: Boolean(inOnlineQueue),
            },
            {
              id: 'online' as const,
              title: 'Online Quick Match',
              subtitle: 'Worldwide',
              disabled: Boolean(roomCode),
            },
          ]).map((modeItem) => {
            const active = studioMode === modeItem.id;
            return (
              <button
                key={modeItem.id}
                type="button"
                aria-pressed={active}
                disabled={modeItem.disabled}
                onClick={() => setStudioMode(modeItem.id)}
                className={`relative z-10 min-w-0 flex items-center justify-center gap-1 px-1.5 sm:px-2.5 py-2 rounded-lg text-center transition-colors duration-200 ${
                  active
                    ? 'text-slate-950 font-extrabold'
                    : 'text-slate-300 hover:text-white font-bold'
                } ${modeItem.disabled ? 'opacity-45 cursor-not-allowed' : ''}`}
              >
                <span className="font-['Plus_Jakarta_Sans',sans-serif] text-[11px] sm:text-sm leading-tight truncate">
                  {modeItem.title}
                </span>
                <span className={`hidden sm:inline text-[10px] ${active ? 'text-slate-900/75' : 'text-slate-400'}`}>
                  · {modeItem.subtitle}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Content Stack (Full width, compact, smooth fade on mode switch) */}
        <div key={studioMode} className="gs-fade-in space-y-3 min-w-0">
          {/* Worldwide Online Multiplayer Queue (Admin-less Quick Match) */}
          {studioMode === 'online' && !roomCode && (
            <section className="order-1 lg:order-none gs-surface gs-tabletop-card border-emerald-400/40 rounded-2xl p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Globe2 className="w-4 h-4 text-emerald-300 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="font-['Fredoka',sans-serif] text-xs sm:text-sm font-bold uppercase tracking-wider text-emerald-300 leading-tight">
                      Online Multiplayer (Worldwide)
                    </h2>
                    <p className="text-[10px] text-slate-300 truncate">
                      Quick Match queue — auto-starts once everyone is Ready
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleQuickOnlineMatch}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-['Fredoka',sans-serif] text-xs font-bold border-b-2 shadow hover:brightness-105 whitespace-nowrap ${
                    inOnlineQueue
                      ? 'bg-rose-500/25 border-rose-400 text-rose-200 border'
                      : 'bg-gradient-to-r from-emerald-400 to-green-500 text-slate-950 border-green-700'
                  }`}
                >
                  <Globe2 className="w-3.5 h-3.5" />
                  {inOnlineQueue ? 'Leave Queue' : 'Play Online (Quick Match)'}
                </button>
              </div>

              {!inOnlineQueue && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={onlineNameInput}
                    onChange={(e) => setOnlineNameInput(e.target.value)}
                    placeholder="Your Name (leave blank for funny random name)"
                    className="flex-1 min-w-[200px] px-3.5 py-1.5 rounded-full bg-black/30 border border-white/20 text-white font-['Fredoka',sans-serif] text-xs focus:outline-none focus:border-emerald-400"
                  />
                </div>
              )}

              {inOnlineQueue ? (
                <div className="space-y-2.5 bg-black/25 border border-emerald-400/35 rounded-2xl p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-200">
                      Matchmaking Queue ({queueMembers.length}/6 players)
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          queueStatus === 'ready'
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                            : queueStatus === 'error'
                              ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                              : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                        }`}
                      >
                        {queueStatus === 'ready' ? 'Queue Live' : queueStatus === 'error' ? 'Retrying...' : 'Connecting...'}
                      </span>
                      <button
                        type="button"
                        onClick={handleToggleQueueReady}
                        className={`px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-wide border transition-all ${
                          queueReady
                            ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow'
                            : 'bg-amber-400 text-slate-950 border-amber-200 shadow hover:brightness-105'
                        }`}
                      >
                        {queueReady ? '✓ Ready!' : 'Ready Up'}
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {queueMembers.map((qm) => (
                      <span
                        key={qm.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-bold text-white"
                      >
                        <ProfileAvatar url={qm.avatarUrl} size={16} fallback={<span
                            className="w-2.5 h-2.5 rounded-full border border-white"
                            style={{ backgroundColor: qm.color }}
                          />} />
                        {qm.name}
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase ${
                            qm.isReady
                              ? 'bg-emerald-400/25 text-emerald-200 border border-emerald-400/40'
                              : 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                          }`}
                        >
                          {qm.isReady ? 'READY' : 'WAITING'}
                        </span>
                      </span>
                    ))}
                  </div>
                  {queueCountdown !== null && queueCountdown > 0 ? (
                    <p className="text-xs font-extrabold text-emerald-300 text-center animate-pulse">
                      All players ready! Starting online match in {queueCountdown}s...
                    </p>
                  ) : queueCountdown === 0 ? (
                    <p role="status" className="text-xs font-bold text-emerald-300 text-center">
                      Confirming match with the selected players...
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-300">
                      Waiting for at least 2 players to Ready Up. No admin — match starts automatically for everyone!
                    </p>
                  )}
                  {queueError && <p role="alert" className="text-xs text-rose-200">{queueError}</p>}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Click <strong>Play Online (Quick Match)</strong> to enter the worldwide queue. Match starts automatically once all queued players are ready.
                </p>
              )}
            </section>
          )}

          {/* Play With Friends (Private / Public Custom Rooms & Share Link) */}
          {studioMode === 'friends' && (
          <section className="gs-surface gs-tabletop-card border-sky-400/40 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="w-4 h-4 text-sky-300 shrink-0" />
                <div className="min-w-0">
                  <h2 className="font-['Fredoka',sans-serif] text-xs sm:text-sm font-bold uppercase tracking-wider text-sky-300 leading-tight">
                    Play With Friends (Public &amp; Private Rooms)
                  </h2>
                  <p className="text-[10px] text-slate-300 truncate">
                    Public table or password Private room with invite link
                  </p>
                </div>
              </div>
              {!roomCode ? (
                <button
                  type="button"
                  onClick={() => {
                    setRoomError(null);
                    setShowCreateRoom((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-sky-400 to-blue-500 text-slate-950 font-['Fredoka',sans-serif] text-xs font-bold border-b-2 border-blue-700 shadow hover:brightness-105 whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  {showCreateRoom ? 'Close' : 'Create Room'}
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-300 text-emerald-200 font-['Fredoka',sans-serif] text-xs font-bold whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedLink ? 'Link Copied!' : `Copy Link (${roomCode})`}
                  </button>
                  {isHost ? (
                    <button
                      type="button"
                      onClick={handleDeleteFriendRoom}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/60 text-rose-200 font-['Fredoka',sans-serif] text-xs font-bold whitespace-nowrap"
                      title="Delete this room"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Room
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleLeaveFriendRoom}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-slate-200 font-['Fredoka',sans-serif] text-xs font-bold whitespace-nowrap"
                    >
                      {joinedRoom ? 'Leave Room' : 'Back to Rooms'}
                    </button>
                  )}
                </div>
              )}
            </div>

            {roomError && (
              <p role="alert" className="text-xs font-bold text-rose-300 bg-rose-500/15 border border-rose-400/40 rounded-xl px-3 py-1.5">
                {roomError}
              </p>
            )}

            {!roomCode && showCreateRoom && (
              <div className="bg-black/30 border border-sky-400/35 rounded-2xl p-3 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRoomVisibility('public');
                      setRoomError(null);
                    }}
                    className={`py-1.5 px-3 rounded-full font-['Fredoka',sans-serif] text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                      roomVisibility === 'public'
                        ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow'
                        : 'bg-white/10 text-slate-200 border-white/15'
                    }`}
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    Public (Open)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRoomVisibility('private');
                      setRoomError(null);
                    }}
                    className={`py-1.5 px-3 rounded-full font-['Fredoka',sans-serif] text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                      roomVisibility === 'private'
                        ? 'bg-amber-400 text-slate-950 border-amber-200 shadow'
                        : 'bg-white/10 text-slate-200 border-white/15'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Private (Name + Pass)
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    placeholder={
                      roomVisibility === 'private'
                        ? 'Private Room Name (Required)'
                        : 'Room Name (Optional)'
                    }
                    className="flex-1 min-w-[150px] px-3.5 py-1.5 rounded-full bg-black/35 border border-white/20 text-white text-xs focus:outline-none focus:border-sky-400"
                  />
                  {roomVisibility === 'private' && (
                    <input
                      type="password"
                      value={newRoomPassword}
                      maxLength={128}
                      onChange={(e) => setNewRoomPassword(e.target.value)}
                      placeholder="Room Password (Required)"
                      className="flex-1 min-w-[150px] px-3.5 py-1.5 rounded-full bg-black/35 border border-amber-300/40 text-white text-xs focus:outline-none focus:border-amber-300"
                    />
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleCreateFriendRoom}
                    className="px-4 py-1.5 rounded-full bg-gradient-to-r from-emerald-400 to-green-500 text-slate-950 font-['Fredoka',sans-serif] text-xs font-bold border-b-2 border-green-700"
                  >
                    Launch {roomVisibility === 'private' ? 'Private' : 'Public'} Room
                  </button>
                </div>
              </div>
            )}

            {!joinedRoom && !showCreateRoom ? (
              <div className="space-y-2">
                <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => {
                  event.preventDefault();
                  handleJoinFriendRoom();
                }}>
                  <input
                    type="text"
                    value={joinCodeInput}
                    aria-label="Room code"
                    disabled={Boolean(pendingJoin)}
                    onChange={(e) => {
                      setJoinCodeInput(e.target.value.toUpperCase());
                      setLookingUpRoom(false);
                      setJoinPasswordInput('');
                      setRoomError(null);
                    }}
                    placeholder="Room code (e.g. GR-4F8K)"
                    className="flex-1 min-w-[150px] px-3.5 py-1.5 rounded-full bg-black/30 border border-white/20 text-white font-['Fredoka',sans-serif] text-xs focus:outline-none focus:border-sky-400"
                  />
                  {roomCode && roomCode === joinCodeInput.trim() && roomVisibilityForJoin === 'private' && (
                    <div className="basis-full flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/40 bg-black/35 p-2">
                    <label htmlFor="join-room-password" className="basis-full text-xs font-bold text-amber-200">
                      Password for {activeRoomMeta?.name || roomCode}
                    </label>
                    <input
                      id="join-room-password"
                      type="password"
                      autoFocus
                      required
                      maxLength={128}
                      disabled={Boolean(pendingJoin)}
                      value={joinPasswordInput}
                      onChange={(e) => setJoinPasswordInput(e.target.value)}
                      placeholder="Room Password"
                      className="min-w-[130px] flex-1 px-3.5 py-1.5 rounded-full bg-black/35 border border-amber-300/40 text-white text-xs"
                    />
                    <button type="submit" disabled={Boolean(pendingJoin) || !joinPasswordInput.trim()}
                      className="px-4 py-1.5 rounded-full bg-emerald-400 text-slate-950 text-xs font-bold disabled:opacity-50">
                      {pendingJoin ? 'Waiting for Host...' : 'Join Room'}
                    </button>
                    </div>
                  )}
                  {!(roomCode && roomCode === joinCodeInput.trim() && roomVisibilityForJoin === 'private') && (
                    <button type="submit" disabled={lookingUpRoom || Boolean(pendingJoin)}
                      className="px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold disabled:opacity-50">
                      {pendingJoin ? 'Waiting for Host...' : lookingUpRoom ? 'Checking room...' : 'Join Room'}
                    </button>
                  )}
                </form>

                {activeMatches.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] font-bold uppercase text-emerald-300">
                      Rejoin Live Match:
                    </span>
                    {activeMatches.slice(0, 4).map((m) => (
                      <button
                        key={m.gameId}
                        type="button"
                        onClick={() => {
                          const code = m.displayCode || m.roomCode;
                          setActiveRoomCode(code);
                          navigate(`/game/${m.gameId}?room=${encodeURIComponent(code)}`);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/60 text-[11px] font-bold text-emerald-100"
                      >
                        <PlayIcon className="w-3 h-3 fill-current text-emerald-300" />
                        <span>{m.roomName || `Match ${m.displayCode || m.roomCode}`}</span>
                      </button>
                    ))}
                  </div>
                )}

                {myRooms.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] font-bold uppercase text-amber-200/90">
                      Your Rooms:
                    </span>
                    {myRooms.slice(0, 6).map((rm) => {
                      const canDelete = rm.hostClientId === TAB_CLIENT_ID || isLocalRoomHost(rm.code);
                      return (
                        <div
                          key={`my-${rm.code}`}
                          className="inline-flex items-center rounded-full bg-amber-500/15 border border-amber-400/45 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => handleJoinFriendRoom(rm.code)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 hover:bg-amber-500/25 text-[11px] font-bold text-amber-100"
                          >
                            {rm.visibility === 'private' ? (
                              <Lock className="w-3 h-3 text-amber-300" />
                            ) : (
                              <Unlock className="w-3 h-3 text-emerald-300" />
                            )}
                            <span>{rm.name}</span>
                            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/35 text-amber-200">
                              {rm.code}
                            </span>
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => {
                                deleteRoom(rm.code);
                                setMyRooms(listMyRooms());
                              }}
                              title={`Delete ${rm.name}`}
                              aria-label={`Delete your room ${rm.name}`}
                              className="px-2 py-1 hover:bg-rose-500/35 text-rose-300 border-l border-amber-400/30"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {publicRooms.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] font-bold uppercase text-sky-200/80">
                      Open Friend Lobbies:
                    </span>
                    {publicRooms.slice(0, 8).map((rm) => {
                      const canDelete = rm.hostClientId === TAB_CLIENT_ID || isLocalRoomHost(rm.code);
                      return (
                        <div
                          key={rm.code}
                          className="inline-flex items-center rounded-full bg-sky-500/15 border border-sky-400/45 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => handleJoinFriendRoom(rm.code)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 hover:bg-sky-500/25 text-[11px] font-bold text-sky-100"
                          >
                            <Unlock className="w-3 h-3 text-sky-300" />
                            <span>{rm.name}</span>
                            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/35 text-sky-200">
                              {rm.playerCount ?? 1}/6
                            </span>
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => {
                                deleteRoom(rm.code);
                              }}
                              title={`Delete ${rm.name}`}
                              aria-label={`Delete room ${rm.name}`}
                              className="px-2 py-1 hover:bg-rose-500/35 text-rose-300 border-l border-sky-400/30"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : roomCode ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-black/25 border border-white/10 rounded-xl px-3 py-2">
                  <span className="font-bold text-white flex items-center gap-1.5 min-w-0">
                    {activeRoomMeta?.visibility === 'private' ? (
                      <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    )}
                    <span className="truncate">{activeRoomMeta?.name || `Room ${roomCode}`}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-white/10 text-slate-200 uppercase shrink-0">
                      {activeRoomMeta?.visibility ?? 'public'}
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        peerStatus === 'ready'
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                          : peerStatus === 'error'
                            ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                            : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      }`}
                    >
                      {peerStatus === 'ready'
                        ? joinedRoom ? 'Room Connected' : 'Relay Ready — Not Joined'
                        : peerStatus === 'error'
                          ? 'Relay Retrying...'
                          : 'Connecting Relay...'}
                    </span>
                    {waitingForReady && (
                      <span className="text-[11px] font-semibold text-amber-200">
                        Waiting for everyone to ready up
                      </span>
                    )}
                  </div>
                </div>
                {roomCode && activeRoomMatchId && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/50">
                    <span className="text-xs font-bold text-emerald-200">
                      Live match in progress for this room!
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRoomCode(roomCode);
                          useGameStore.getState().setSpectatorMode(false);
                          navigate(`/game/${activeRoomMatchId}?room=${encodeURIComponent(roomCode)}`);
                        }}
                        className="px-3 py-1 rounded-lg bg-emerald-400 text-slate-950 text-xs font-extrabold hover:brightness-105"
                      >
                        Rejoin Live Match
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRoomCode(roomCode);
                          useGameStore.getState().setSpectatorMode(true);
                          navigate(
                            `/game/${activeRoomMatchId}?room=${encodeURIComponent(roomCode)}&spectator=1`
                          );
                        }}
                        className="px-3 py-1 rounded-lg bg-sky-400/20 border border-sky-300/60 text-sky-100 text-xs font-bold hover:bg-sky-400/30"
                      >
                        Watch as Spectator
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </section>
          )}

          {(studioMode === 'solo' || studioMode === 'friends') && (
          <div className="gs-surface gs-tabletop-card rounded-2xl p-4 sm:p-5 flex flex-col gap-4">

            <section className={`order-3 bg-white/[0.03] border border-white/10 rounded-2xl p-3.5 ${roomCode && !isHost ? 'opacity-85' : ''}`}>
              <button
                type="button"
                aria-expanded={isRulesAccordionOpen}
                aria-controls="step4-rules-panel"
                onClick={() => setIsRulesAccordionOpen((open) => !open)}
                className="w-full flex items-center justify-between gap-2 text-left rounded-2xl px-1.5 py-1 hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                  <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-amber-300 truncate">
                    HOUSE RULES
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold text-slate-200">
                    ${startingMoney} • {bailAmount === 100 ? '$100 Bail' : '$50 Bail'}
                    {freeParkingJackpot ? ' • Jackpot' : ''}
                  </span>
                  {roomCode && !isHost && (
                    <span className="text-[10px] font-bold text-slate-300 px-2 py-0.5 rounded-full bg-white/10">
                      Admin
                    </span>
                  )}
                  <ChevronDown
                    className={`w-4 h-4 text-amber-300 transition-transform duration-200 ${
                      isRulesAccordionOpen ? 'rotate-180' : ''
                    }`}
                  />
                </div>
              </button>

              {isRulesAccordionOpen && (
                <div
                  id="step4-rules-panel"
                  role="region"
                  aria-label="House Rules Options"
                  className="pt-3 mt-2 border-t border-white/10 space-y-2"
                >

              <div className={`grid grid-cols-1 sm:grid-cols-2 gap-2 ${roomCode && !isHost ? 'pointer-events-none' : ''}`}>
                <div className="flex items-center justify-between bg-black/25 border border-white/15 rounded-xl px-2.5 py-1.5">
                  <span className="text-[11px] font-semibold text-slate-200">Starting Cash</span>
                  <div className="w-20">
                    <Input
                      type="number"
                      value={startingMoney}
                      min={500}
                      max={5000}
                      step={100}
                      onChange={(e) => {
                        const v = Number(e.target.value) || 1500;
                        setStartingMoney(v);
                        publishHostRoomConfig(players, { startingMoney: v });
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between bg-black/25 border border-white/15 rounded-xl px-2.5 py-1.5">
                  <span className="text-[11px] font-semibold text-slate-200">Jail Bail</span>
                  <div className="flex gap-1">
                    {[100, 50].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setBailAmount(amt);
                          publishHostRoomConfig(players, { bailAmount: amt });
                        }}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-all ${
                          bailAmount === amt
                            ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                            : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/20'
                        }`}
                      >
                        ${amt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className={`grid grid-cols-1 sm:grid-cols-2 gap-2 ${roomCode && !isHost ? 'pointer-events-none' : ''}`}>
                <label className="flex items-center justify-between bg-black/25 border border-white/15 rounded-xl px-2.5 py-1.5 cursor-pointer">
                  <span className="font-['Fredoka',sans-serif] text-[11px] font-semibold text-slate-200">Free Parking Jackpot</span>
                  <input
                    type="checkbox"
                    checked={freeParkingJackpot}
                    onChange={(e) => {
                      setFreeParkingJackpot(e.target.checked);
                      publishHostRoomConfig(players, { freeParkingJackpot: e.target.checked });
                    }}
                    className="w-4 h-4 accent-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between bg-black/25 border border-white/15 rounded-xl px-2.5 py-1.5 cursor-pointer">
                  <span className="text-[11px] font-semibold text-slate-200">Taxes to Free Parking</span>
                  <input
                    type="checkbox"
                    checked={freeParkingCollectsTaxes}
                    onChange={(e) => {
                      setFreeParkingCollectsTaxes(e.target.checked);
                      publishHostRoomConfig(players, { freeParkingCollectsTaxes: e.target.checked });
                    }}
                    className="w-4 h-4 accent-emerald-500"
                  />
                </label>
              </div>

              {freeParkingJackpot && (
                <div className={`bg-black/30 border border-amber-300/30 rounded-xl px-2.5 py-2 space-y-1.5 ${roomCode && !isHost ? 'pointer-events-none' : ''}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-['Fredoka',sans-serif] text-[11px] font-semibold text-amber-200">
                      Starting Jackpot Pot
                    </span>
                    <span className="text-[11px] font-extrabold text-amber-300">
                      ${freeParkingJackpotAmount}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[0, 250, 500, 1000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setFreeParkingJackpotAmount(amt);
                          publishHostRoomConfig(players, { freeParkingJackpotAmount: amt });
                        }}
                        className={`py-1 rounded-full font-['Fredoka',sans-serif] text-[11px] font-bold border transition-all ${
                          freeParkingJackpotAmount === amt
                            ? 'bg-amber-400 text-slate-950 border-amber-200 shadow'
                            : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/20'
                        }`}
                      >
                        {amt === 0 ? '$0' : `$${amt}`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <label className={`flex items-center justify-between gap-2 bg-black/25 border border-white/15 rounded-xl px-2.5 py-1.5 cursor-pointer ${roomCode && !isHost ? 'pointer-events-none' : ''}`}>
                <span className="text-[11px] font-semibold text-slate-200">
                  Live Auction on Decline (Official $10+ bidding)
                </span>
                <input
                  type="checkbox"
                  checked={auctionOnDecline}
                  onChange={(e) => {
                    setAuctionOnDecline(e.target.checked);
                    publishHostRoomConfig(players, { auctionOnDecline: e.target.checked });
                  }}
                  className="w-4 h-4 accent-emerald-500 shrink-0"
                />
              </label>

              <div className={`flex items-center justify-between gap-2 bg-black/25 border border-white/15 rounded-xl px-2.5 py-1.5 ${roomCode && !isHost ? 'pointer-events-none' : ''}`}>
                <span className="font-['Fredoka',sans-serif] text-[11px] font-semibold text-slate-200">
                  Income Tax Rule
                </span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIncomeTaxMode('flat');
                      publishHostRoomConfig(players, { incomeTaxMode: 'flat' });
                    }}
                    className={`py-1 px-2.5 rounded-full font-['Fredoka',sans-serif] text-[10px] font-bold border transition-all ${
                      incomeTaxMode === 'flat'
                        ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow'
                        : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/20'
                    }`}
                  >
                    Flat $200
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIncomeTaxMode('classic10Percent');
                      publishHostRoomConfig(players, { incomeTaxMode: 'classic10Percent' });
                    }}
                    className={`py-1 px-2.5 rounded-full font-['Fredoka',sans-serif] text-[10px] font-bold border transition-all ${
                      incomeTaxMode === 'classic10Percent'
                        ? 'bg-amber-400 text-slate-950 border-amber-200 shadow'
                        : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/20'
                    }`}
                  >
                    10% Worth
                  </button>
                </div>
              </div>

              <div className={`flex items-center justify-between gap-2 bg-black/25 border border-white/15 rounded-xl px-2.5 py-1.5 ${roomCode && !isHost ? 'pointer-events-none' : ''}`}>
                <span className="text-[11px] font-semibold text-slate-200">GO Pass Salary</span>
                <div className="flex gap-1">
                  {[100, 200, 300, 400].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setGoSalary(amt);
                        publishHostRoomConfig(players, { goSalary: amt });
                      }}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors ${
                        goSalary === amt
                          ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                          : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/20'
                      }`}
                    >
                      ${amt}
                    </button>
                  ))}
                </div>
              </div>

              <div className={`grid grid-cols-1 sm:grid-cols-3 gap-2 ${roomCode && !isHost ? 'pointer-events-none' : ''}`}>
                <label className="flex items-center justify-between gap-2 bg-black/25 border border-white/15 rounded-xl px-2.5 py-1.5 cursor-pointer">
                  <span className="text-[11px] font-semibold text-slate-200">Doubles Roll Again</span>
                  <input
                    type="checkbox"
                    checked={doublesRollAgain}
                    onChange={(e) => {
                      setDoublesRollAgain(e.target.checked);
                      publishHostRoomConfig(players, { doublesRollAgain: e.target.checked });
                    }}
                    className="w-4 h-4 accent-emerald-500 shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 bg-black/25 border border-white/15 rounded-xl px-2.5 py-1.5 cursor-pointer">
                  <span className="text-[11px] font-semibold text-slate-200">Doubles Escape Jail</span>
                  <input
                    type="checkbox"
                    checked={doubleRollGetsOutOfJail}
                    onChange={(e) => {
                      setDoubleRollGetsOutOfJail(e.target.checked);
                      publishHostRoomConfig(players, { doubleRollGetsOutOfJail: e.target.checked });
                    }}
                    className="w-4 h-4 accent-emerald-500 shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 bg-black/25 border border-white/15 rounded-xl px-2.5 py-1.5 cursor-pointer">
                  <span className="text-[11px] font-semibold text-slate-200">Even Build Rule</span>
                  <input
                    type="checkbox"
                    checked={mustBuildEvenly}
                    onChange={(e) => {
                      setMustBuildEvenly(e.target.checked);
                      publishHostRoomConfig(players, { mustBuildEvenly: e.target.checked });
                    }}
                    className="w-4 h-4 accent-emerald-500 shrink-0"
                  />
                </label>
              </div>
              </div>
              )}
            </section>

            {/* Board Theme / Edition Accordion */}
                <section className={`order-2 bg-white/[0.03] border border-white/10 rounded-2xl p-3.5 ${roomCode && !isHost ? 'opacity-85' : ''}`}>
                  <button
                    type="button"
                    aria-expanded={isEditionAccordionOpen}
                    aria-controls="step2-edition-panel"
                    onClick={() => setIsEditionAccordionOpen((open) => !open)}
                    className="w-full flex items-center justify-between gap-2 text-left rounded-xl px-1 py-0.5 hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Globe2 className="w-4 h-4 text-sky-300 shrink-0" />
                      <h2 className="font-['Fredoka',sans-serif] text-xs font-extrabold uppercase tracking-wider text-sky-300 truncate">
                        <span className="sr-only">Step 2 • </span>Board Edition
                      </h2>
                    </div>
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0 max-w-[58%] sm:max-w-none">
                      <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full bg-sky-500/15 border border-sky-300/35 text-[11px] sm:text-xs font-bold text-white min-w-0">
                        <span className="shrink-0">{selectedEditionMeta.flag}</span>
                        <span className="truncate">
                          {selectedEditionMeta.label} — {selectedEditionMeta.subtitle}
                          {selectedEditionMeta.id === 'indian' ? ' (Default)' : ''}
                        </span>
                      </span>
                      {roomCode && !isHost && (
                        <span className="hidden sm:inline-block text-[10px] font-bold text-slate-300 px-2 py-0.5 rounded-full bg-white/10">
                          Admin Selected
                        </span>
                      )}
                      <ChevronDown
                        className={`w-4 h-4 text-sky-300 transition-transform duration-200 ${
                          isEditionAccordionOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {isEditionAccordionOpen && (
                    <div
                      id="step2-edition-panel"
                      role="region"
                      aria-label="Board Theme and Edition Selector"
                      className="pt-3 mt-2 border-t border-white/10 space-y-2.5"
                    >
                      {(
                        [
                          { key: 'country', title: 'Country Editions' },
                          { key: 'city', title: 'City Editions' },
                          { key: 'classic', title: 'Classic Edition' },
                        ] as const
                      ).map((group) => (
                        <div key={group.key} className="space-y-1.5">
                          <button
                            type="button"
                            aria-expanded={editionGroupsOpen[group.key]}
                            aria-controls={`edition-group-${group.key}`}
                            onClick={() => setEditionGroupsOpen((open) => ({ ...open, [group.key]: !open[group.key] }))}
                            className="flex w-full items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-300 hover:bg-white/10"
                          >
                            {group.title}
                            <ChevronDown className={`h-4 w-4 ${editionGroupsOpen[group.key] ? 'rotate-180' : ''}`} aria-hidden />
                          </button>
                          <div id={`edition-group-${group.key}`} className={editionGroupsOpen[group.key] ? 'grid grid-cols-2 gap-2 sm:grid-cols-3' : undefined} hidden={!editionGroupsOpen[group.key]}>
                            {editionGroupsOpen[group.key] && WORLD_EDITIONS.filter((ed) => ed.category === group.key).map((ed) => (
                              <button
                                key={ed.id}
                                type="button"
                                aria-pressed={boardEdition === ed.id}
                                disabled={Boolean(roomCode && !isHost)}
                                onClick={() => {
                                  setBoardEdition(ed.id);
                                  publishHostRoomConfig(players, { boardEdition: ed.id });
                                }}
                                className={`p-2 rounded-2xl border-2 text-left transition-all ${
                                  boardEdition === ed.id
                                    ? 'bg-gradient-to-br from-sky-500/40 to-amber-500/35 border-amber-300 ring-2 ring-amber-300/40'
                                    : 'bg-black/25 border-white/15 hover:bg-white/10'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 mb-0.5">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-sm leading-none shrink-0">{ed.flag}</span>
                                    <p className="font-['Fredoka',sans-serif] text-xs font-bold text-white truncate">{ed.label}</p>
                                  </div>
                                  {ed.id === 'indian' && (
                                    <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded-full bg-emerald-400/25 text-emerald-200 shrink-0">
                                      Default
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-300 truncate">{ed.subtitle}</p>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

          <section className="order-1 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-['Plus_Jakarta_Sans',sans-serif] text-xs font-extrabold uppercase tracking-[0.12em] text-amber-300">
                  <span className="sr-only">Step 3 • Players — </span>TABLE SEATS ({players.length} / 6)
                </h2>
                {(!roomCode || isHost) && players.length < 6 && (
                  <button
                    type="button"
                    onClick={addPlayer}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add AI Bot
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(!roomCode || isHost) && (
                  <div className="hidden sm:flex items-center gap-1 bg-black/25 border border-white/15 rounded-full p-0.5">
                    {[
                      {
                        label: 'Classic',
                        apply: () => {
                          setStartingMoney(1500);
                          setBailAmount(100);
                          setFreeParkingJackpot(false);
                          setIncomeTaxMode('flat');
                          publishHostRoomConfig(players, {
                            startingMoney: 1500,
                            bailAmount: 100,
                            freeParkingJackpot: false,
                            incomeTaxMode: 'flat',
                          });
                        },
                        active: startingMoney === 1500 && !freeParkingJackpot && incomeTaxMode === 'flat',
                      },
                      {
                        label: 'Turbo',
                        apply: () => {
                          setStartingMoney(2000);
                          setBailAmount(50);
                          setFreeParkingJackpot(false);
                          setIncomeTaxMode('flat');
                          publishHostRoomConfig(players, {
                            startingMoney: 2000,
                            bailAmount: 50,
                            freeParkingJackpot: false,
                            incomeTaxMode: 'flat',
                          });
                        },
                        active: startingMoney === 2000 && !freeParkingJackpot,
                      },
                      {
                        label: 'High Stakes',
                        apply: () => {
                          setStartingMoney(1500);
                          setBailAmount(100);
                          setFreeParkingJackpot(true);
                          setFreeParkingJackpotAmount(500);
                          setIncomeTaxMode('classic10Percent');
                          publishHostRoomConfig(players, {
                            startingMoney: 1500,
                            bailAmount: 100,
                            freeParkingJackpot: true,
                            freeParkingJackpotAmount: 500,
                            incomeTaxMode: 'classic10Percent',
                          });
                        },
                        active: freeParkingJackpot && incomeTaxMode === 'classic10Percent',
                      },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={preset.apply}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all ${
                          preset.active
                            ? 'bg-amber-400 text-slate-950 shadow'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {players.map((player, index) => {
                const isLocalPlayer = !player.isAI && (roomCode ? player.clientId === TAB_CLIENT_ID : index === 0);
                const profileImage = (isLocalPlayer ? parseLocalAvatar(getStoredAvatar()) : null) ?? player.avatarUrl;
                const activeHex =
                  player.color || DEFAULT_PLAYER_COLORS[index % DEFAULT_PLAYER_COLORS.length];
                const isPickerOpen = openColorPickerIdx === index;
                const memberInfo = roomCode
                  ? roomMembers.find((m) => m.id === player.clientId)
                  : undefined;
                const isLockedRemote = Boolean(
                  roomCode && memberInfo && memberInfo.id !== TAB_CLIENT_ID
                );
                return (
                <div
                  key={index}
                  className="gs-seat-row relative flex items-center gap-2.5 px-2.5 py-2 rounded-xl border transition-colors"
                  style={{
                    borderColor: `${activeHex}66`,
                    boxShadow: `inset 3px 0 0 ${activeHex}`,
                  }}
                >
                  {/* Pawn / Avatar Swatch */}
                  <button
                    type="button"
                    onClick={() => setOpenColorPickerIdx(isPickerOpen ? null : index)}
                    title="Choose pawn color or custom player logo"
                    aria-label={`Choose pawn color for ${player.name || `Player ${index + 1}`}`}
                    className="w-9 h-9 rounded-full border-2 border-white flex-shrink-0 flex items-center justify-center hover:scale-105 transition-transform overflow-hidden"
                    style={{ backgroundColor: activeHex }}
                  >
                    <ProfileAvatar
                      url={profileImage}
                      size={32}
                      fallback={
                        <span className="font-['Lilita_One',sans-serif] text-sm text-white">
                          {(player.name || `P${index + 1}`).charAt(0).toUpperCase()}
                        </span>
                      }
                    />
                  </button>

                  {isPickerOpen && (
                    <div className="gs-surface gs-tabletop-card absolute left-2 top-12 z-30 w-64 p-3 rounded-xl border-amber-300/70 shadow-2xl space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-['Plus_Jakarta_Sans',sans-serif] text-xs font-bold text-amber-200">
                          Pick Pawn Color
                        </span>
                        <button
                          type="button"
                          onClick={() => setOpenColorPickerIdx(null)}
                          className="text-[11px] font-bold text-slate-300 hover:text-white px-2 py-0.5 rounded-md bg-white/10"
                        >
                          Done
                        </button>
                      </div>
                      <div className="grid grid-cols-6 gap-2">
                        {PLAYER_COLOR_CATALOG.map((swatch) => {
                          const isSelected = activeHex.toLowerCase() === swatch.hex.toLowerCase();
                          const takenBy = players.find(
                            (p, pi) => pi !== index && p.color?.toLowerCase() === swatch.hex.toLowerCase()
                          );
                          return (
                            <button
                              key={swatch.hex}
                              type="button"
                              disabled={Boolean(takenBy)}
                              title={takenBy ? `${swatch.name} (Locked — used by ${takenBy.name})` : swatch.name}
                              onClick={() => {
                                updatePlayer(index, { color: swatch.hex });
                                setOpenColorPickerIdx(null);
                              }}
                              className={`relative w-8 h-8 rounded-full border-2 flex items-center justify-center transition-transform ${
                                isSelected
                                  ? 'border-white ring-2 ring-amber-300 scale-110'
                                  : takenBy
                                    ? 'border-rose-300/60 opacity-30 cursor-not-allowed'
                                    : 'border-white/80 hover:scale-110'
                              }`}
                              style={{ backgroundColor: swatch.hex }}
                            >
                              {isSelected ? (
                                <Check className="w-4 h-4 text-white drop-shadow" />
                              ) : takenBy ? (
                                <span className="text-[9px] font-black text-white drop-shadow">✕</span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                      <label className="flex items-center justify-between pt-1.5 border-t border-white/10 cursor-pointer">
                        <span className="text-[11px] text-slate-300">
                          Custom Color
                        </span>
                        <input
                          type="color"
                          value={activeHex}
                          onChange={(e) => updatePlayer(index, { color: e.target.value })}
                          className="w-8 h-6 rounded cursor-pointer bg-transparent border-0"
                        />
                      </label>
                    </div>
                  )}

                  {/* Name + Role Meta */}
                  <div className="min-w-0 flex-1 flex flex-col">
                    <input
                      type="text"
                      value={player.name}
                      disabled={isLockedRemote}
                      onChange={(e) => updatePlayer(index, { name: e.target.value })}
                      placeholder={`Player ${index + 1}`}
                      aria-label={`Name for seat ${index + 1}`}
                      className="w-full min-w-0 bg-transparent hover:bg-black/25 focus:bg-black/40 border border-transparent focus:border-white/25 rounded-md px-1.5 py-0.5 font-['Plus_Jakarta_Sans',sans-serif] text-xs sm:text-sm font-bold text-white focus:outline-none truncate"
                    />
                    <div className="flex items-center gap-1.5 px-1.5">
                      {!roomCode ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (player.isAI) {
                              updatePlayer(index, { isAI: false });
                            } else {
                              const isGeneric =
                                !player.name.trim() || /^(player|ai bot|mr\. bot)/i.test(player.name.trim());
                              updatePlayer(index, {
                                isAI: true,
                                name: isGeneric ? pickRandomAIName(players.map((p) => p.name)) : player.name,
                                aiDifficulty: player.aiDifficulty || AIDifficulty.MEDIUM,
                              });
                            }
                          }}
                          className="text-[10px] font-bold text-slate-400 hover:text-white transition-colors"
                          title="Switch between Human and AI"
                        >
                          {player.isAI ? 'AI' : index === 0 ? 'YOU • HOST' : 'Human'}
                        </button>
                      ) : (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {player.isAI ? 'AI Bot' : memberInfo?.isHost ? 'ADMIN' : 'FRIEND'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Quick Control: Difficulty / Ready + Remove */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {player.isAI && (!roomCode || isHost) && (
                      <select
                        value={player.aiDifficulty || AIDifficulty.MEDIUM}
                        aria-label={`AI difficulty for ${player.name || `Bot ${index + 1}`}`}
                        onChange={(e) =>
                          updatePlayer(index, {
                            aiDifficulty: e.target.value as AIDifficulty,
                          })
                        }
                        className="bg-black/35 border border-white/15 text-slate-200 text-[10px] font-bold rounded-lg px-2 py-1 focus:outline-none focus:border-emerald-400"
                      >
                        <option value={AIDifficulty.EASY}>Easy</option>
                        <option value={AIDifficulty.MEDIUM}>Medium</option>
                        <option value={AIDifficulty.HARD}>Hard</option>
                      </select>
                    )}
                    {roomCode && !player.isAI && memberInfo && (
                      memberInfo.id === TAB_CLIENT_ID ? (
                        <button
                          type="button"
                          onClick={handleToggleReady}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wide border transition-colors ${
                            memberInfo.isReady
                              ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                              : 'bg-amber-400/20 hover:bg-amber-400/35 text-amber-200 border-amber-300/50'
                          }`}
                        >
                          {memberInfo.isReady ? '✓ READY' : 'READY UP'}
                        </button>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
                            memberInfo.isReady
                              ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/45'
                              : 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                          }`}
                        >
                          {memberInfo.isReady ? '✓ READY' : 'WAITING'}
                        </span>
                      )
                    )}
                    {players.length > 2 && (!roomCode || (isHost && player.isAI)) && (
                      <button
                        type="button"
                        onClick={() => removePlayer(index)}
                        aria-label="Remove player"
                        className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </section>

          {/* Desktop Primary Start / Ready CTA */}
          <div className="order-4 hidden lg:block pt-0.5">
            {!roomCode || isHost ? (
              <button
                type="button"
                disabled={startDisabled}
                onClick={handleStart}
                className={`gs-btn-tactile w-full inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-emerald-500 border border-emerald-300/60 border-b-emerald-800 text-slate-950 font-['Lilita_One',sans-serif] text-base tracking-wide transition-colors ${
                  startDisabled
                    ? 'opacity-45 cursor-not-allowed grayscale'
                    : 'hover:bg-emerald-400'
                }`}
              >
                <PlayIcon className="w-4 h-4 fill-current" />
                {roomCode && roomMembers.length > 1
                  ? `START MATCH ON ${selectedEditionMeta.label.toUpperCase()} BOARD (${roomMembers.filter((m) => m.isReady).length}/${roomMembers.length} READY)`
                  : `START MATCH ON ${selectedEditionMeta.label.toUpperCase()} BOARD`}
              </button>
            ) : joinedRoom ? (
              <button
                type="button"
                onClick={handleToggleReady}
                className={`gs-btn-tactile w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border font-['Lilita_One',sans-serif] text-base tracking-wide transition-colors ${
                  myReady
                    ? 'bg-emerald-500 border-emerald-300/60 border-b-emerald-800 text-slate-950'
                    : 'bg-amber-400 border-amber-200/70 border-b-amber-700 text-slate-950'
                }`}
              >
                <Check className="w-4 h-4" />
                {myReady ? 'READY! (WAITING FOR ADMIN)' : 'CLICK TO READY UP'}
              </button>
            ) : (
              <div className="w-full text-center py-2.5 rounded-xl bg-white/5 border border-white/15 text-amber-200 text-xs font-bold">
                Enter your name above to join the room
              </div>
            )}
          </div>
          </div>
          )}
        </div>
      </div>

      {/* Mobile & Tablet Bottom Quick-Action Bar (solid matte, zero blur overhead) */}
      <div className="gs-mobile-bottom-bar fixed bottom-0 inset-x-0 z-40 lg:hidden bg-[#0d131a] border-t border-[#1f2a37] px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] flex items-center gap-2">
        <button
          type="button"
          onClick={() => setShowRulebook(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white font-['Fredoka',sans-serif] text-xs font-bold shrink-0"
        >
          <BookOpen className="w-4 h-4 text-amber-300" />
          Rules
        </button>
        {!roomCode || isHost ? (
          <button
            type="button"
            disabled={startDisabled}
            onClick={handleStart}
            className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-gradient-to-r from-emerald-400 to-green-500 text-slate-950 font-['Lilita_One',sans-serif] text-sm tracking-wide border-2 border-slate-950 border-b-4 shadow-xl ${
              startDisabled ? 'opacity-45 cursor-not-allowed grayscale' : ''
            }`}
          >
            <PlayIcon className="w-4 h-4 fill-current" />
            {inOnlineQueue
              ? 'ONLINE QUEUE (AUTO)'
              : roomCode && roomMembers.length > 1
                ? `START (${roomMembers.filter((m) => m.isReady).length}/${roomMembers.length} READY)`
                : 'START MATCH'}
          </button>
        ) : joinedRoom ? (
          <button
            type="button"
            onClick={handleToggleReady}
            className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full font-['Lilita_One',sans-serif] text-sm tracking-wide border-2 border-slate-950 border-b-4 shadow-xl ${
              myReady
                ? 'bg-gradient-to-r from-emerald-400 to-green-500 text-slate-950'
                : 'bg-gradient-to-r from-amber-300 to-orange-400 text-slate-950'
            }`}
          >
            <Check className="w-4 h-4" />
            {myReady ? 'READY!' : 'READY UP'}
          </button>
        ) : (
          <span className="flex-1 text-center text-xs font-bold text-amber-200">
            Use the room code above to join
          </span>
        )}
      </div>
    </div>
  );
}
