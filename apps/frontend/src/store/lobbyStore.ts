import { create } from 'zustand';
import type { Lobby, LobbyPlayer, LobbyCode, UUID, RulesConfig } from '@monopoly/shared';
import { DEFAULT_RULES_CONFIG, LobbyStatus, createUUID, createLobbyCode } from '@monopoly/shared';
import { MOCK_LOBBIES, getMockLobbyById, createMockPlayer } from '../mocks/mockData';

interface LobbyState {
  // Current lobby
  currentLobby: Lobby | null;
  isHost: boolean;
  myPlayerId: UUID | null;

  // Lobby list
  lobbies: Lobby[];
  isLoadingLobbies: boolean;

  // Creating/joining
  isCreating: boolean;
  isJoining: boolean;
  createError: string | null;
  joinError: string | null;

  // Rules config for new lobby
  newLobbyRules: RulesConfig;

  // Actions
  setCurrentLobby: (lobby: Lobby | null) => void;
  setMyPlayerId: (playerId: UUID | null) => void;
  updateLobby: (lobby: Lobby) => void;
  updatePlayerInLobby: (player: LobbyPlayer) => void;
  removePlayerFromLobby: (playerId: UUID) => void;
  setLobbyStatus: (status: Lobby['status']) => void;
  setLobbyRules: (rules: Partial<RulesConfig>) => void;

  // Lobby list
  setLobbies: (lobbies: Lobby[]) => void;
  addLobby: (lobby: Lobby) => void;
  removeLobby: (lobbyId: UUID) => void;
  setLoadingLobbies: (loading: boolean) => void;
  loadMockLobbies: () => void;
  joinMockLobby: (lobbyId: UUID, name: string) => void;
  loadMockLobbyById: (lobbyId: UUID) => void;
  setPlayerReady: (playerId: UUID, ready: boolean) => void;

  // Creating
  setCreating: (creating: boolean) => void;
  setCreateError: (error: string | null) => void;
  createMockLobby: (data: { name: string; isPrivate: boolean; maxPlayers: number; rulesConfig?: Partial<RulesConfig> }) => void;

  // Joining
  setJoining: (joining: boolean) => void;
  setJoinError: (error: string | null) => void;

  // Rules config
  setNewLobbyRules: (rules: Partial<RulesConfig>) => void;
  resetNewLobbyRules: () => void;

  // Reset
  reset: () => void;
}

const initialRules = DEFAULT_RULES_CONFIG;

export const useLobbyStore = create<LobbyState>((set) => ({
  // Current lobby
  currentLobby: null,
  isHost: false,
  myPlayerId: null,

  // Lobby list
  lobbies: [],
  isLoadingLobbies: false,

  // Creating/joining
  isCreating: false,
  isJoining: false,
  createError: null,
  joinError: null,

  // Rules config
  newLobbyRules: initialRules,

  // Actions
  setCurrentLobby: (lobby) => set((state) => ({
    currentLobby: lobby,
    isHost: Boolean(lobby && state.myPlayerId && lobby.hostId === state.myPlayerId),
  })),

  setMyPlayerId: (playerId) => set({ myPlayerId: playerId }),

  updateLobby: (lobby) => set((state) => ({
    currentLobby: state.currentLobby?.id === lobby.id ? lobby : state.currentLobby,
    lobbies: state.lobbies.map(l => l.id === lobby.id ? lobby : l),
  })),

  updatePlayerInLobby: (player) => set((state) => {
    if (!state.currentLobby) return state;
    return {
      currentLobby: {
        ...state.currentLobby,
        players: state.currentLobby.players.map(p => p.id === player.id ? player : p),
      },
    };
  }),

  removePlayerFromLobby: (playerId) => set((state) => {
    if (!state.currentLobby) return state;
    return {
      currentLobby: {
        ...state.currentLobby,
        players: state.currentLobby.players.filter(p => p.id !== playerId),
      },
    };
  }),

  setLobbyStatus: (status) => set((state) => ({
    currentLobby: state.currentLobby ? { ...state.currentLobby, status } : null,
  })),

  setLobbyRules: (rules) => set((state) => ({
    currentLobby: state.currentLobby ? { ...state.currentLobby, rulesConfig: { ...state.currentLobby.rulesConfig, ...rules } } : null,
  })),

  // Lobby list
  setLobbies: (lobbies) => set({ lobbies }),
  addLobby: (lobby) => set((state) => ({ lobbies: [lobby, ...state.lobbies] })),
  removeLobby: (lobbyId) => set((state) => ({ lobbies: state.lobbies.filter(l => l.id !== lobbyId) })),
  setLoadingLobbies: (loading) => set({ isLoadingLobbies: loading }),
  loadMockLobbies: () => set({ lobbies: MOCK_LOBBIES, isLoadingLobbies: false }),
  joinMockLobby: (lobbyId: UUID, name: string) => set((state) => {
    const lobby = state.lobbies.find(l => l.id === lobbyId) || getMockLobbyById(lobbyId);
    if (!lobby) return state;
    
    // Create a new player for the current user
    const newPlayer = createMockPlayer(name, lobby);
    
    const updatedLobby = {
      ...lobby,
      players: [...lobby.players, newPlayer],
      updatedAt: Date.now(),
    };
    
    return {
      currentLobby: updatedLobby,
      isHost: false,
      myPlayerId: newPlayer.id,
      lobbies: state.lobbies.map(l => l.id === lobbyId ? updatedLobby : l),
    };
  }),

  loadMockLobbyById: (lobbyId: UUID) => set((state) => {
    const lobby = state.lobbies.find(l => l.id === lobbyId) || getMockLobbyById(lobbyId);
    if (!lobby) return state;
    
    return {
      currentLobby: lobby,
      isHost: false,
      myPlayerId: lobby.players[0]?.id ?? null,
      lobbies: state.lobbies.map(l => l.id === lobbyId ? lobby : l),
    };
  }),

  setPlayerReady: (playerId: UUID, ready: boolean) => set((state) => {
    if (!state.currentLobby) return state;
    return {
      currentLobby: {
        ...state.currentLobby,
        players: state.currentLobby.players.map(p => 
          p.id === playerId ? { ...p, isReady: ready } : p
        ),
      },
    };
  }),

  // Creating
  setCreating: (creating) => set({ isCreating: creating }),
  setCreateError: (error) => set({ createError: error }),

  // Joining
  setJoining: (joining) => set({ isJoining: joining }),
  setJoinError: (error) => set({ joinError: error }),

  // Mock creating
  createMockLobby: (data: { name: string; isPrivate: boolean; maxPlayers: number; rulesConfig?: Partial<RulesConfig> }) => set((state) => {
    const newLobby: Lobby = {
      id: createUUID(),
      code: createLobbyCode(),
      hostId: state.myPlayerId || createUUID(),
      name: data.name,
      isPrivate: data.isPrivate,
      maxPlayers: data.maxPlayers,
      rulesConfig: { ...DEFAULT_RULES_CONFIG, ...data.rulesConfig },
      status: LobbyStatus.WAITING,
      players: [
        {
          id: createUUID(),
          userId: state.myPlayerId || createUUID(),
          name: 'Host',
          color: '#FF0000',
          playerIndex: 0,
          isReady: true,
          isAI: false,
          joinedAt: Date.now(),
        },
      ],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    
    return {
      currentLobby: newLobby,
      isHost: true,
      myPlayerId: newLobby.players[0].id,
      lobbies: [newLobby, ...state.lobbies],
      isCreating: false,
    };
  }),

  // Rules config
  setNewLobbyRules: (rules) => set((state) => ({ newLobbyRules: { ...state.newLobbyRules, ...rules } })),
  resetNewLobbyRules: () => set({ newLobbyRules: initialRules }),

  // Reset
  reset: () => set({
    currentLobby: null,
    isHost: false,
    myPlayerId: null,
    lobbies: [],
    isLoadingLobbies: false,
    isCreating: false,
    isJoining: false,
    createError: null,
    joinError: null,
    newLobbyRules: initialRules,
  }),
}));