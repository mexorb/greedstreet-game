// Storage Service - IndexedDB wrapper for offline-first support
import { openDB, DBSchema, IDBPDatabase } from 'idb';

interface SavedGamesDB extends DBSchema {
  games: {
    key: string;
    value: {
      id: string;
      gameState: any;
      lastSynced: number;
    };
    indexes: { 'by-last-synced': number };
  };
  lobbies: {
    key: string;
    value: {
      id: string;
      lobby: any;
      lastSynced: number;
    };
  };
  replays: {
    key: string;
    value: {
      id: string;
      replay: any;
      savedAt: number;
    };
  };
  settings: {
    key: string;
    value: {
      key: string;
      value: any;
      updatedAt: number;
    };
  };
  plugins: {
    key: string;
    value: {
      id: string;
      manifest: any;
      code: string;
      installedAt: number;
    };
  };
}

const DB_NAME = 'greedstreet-game';
const DB_VERSION = 1;

let dbConnection: Promise<IDBPDatabase<SavedGamesDB>> | null = null;
let saveGeneration = 0;
let clearingGames: Promise<void> | null = null;

function getDB(): Promise<IDBPDatabase<SavedGamesDB>> {
  if (dbConnection) return dbConnection;

  let blocked = false;
  const connection = new Promise<IDBPDatabase<SavedGamesDB>>((resolve, reject) => {
    const opening = openDB<SavedGamesDB>(DB_NAME, DB_VERSION, {
      blocked() {
        blocked = true;
        reject(new Error('Offline storage is blocked. Close other GREEDSTREET tabs and try again.'));
      },
      blocking(_currentVersion, _blockedVersion, event) {
        (event.target as IDBDatabase).close();
        if (dbConnection === connection) dbConnection = null;
      },
      terminated() {
        if (dbConnection === connection) dbConnection = null;
      },
      upgrade(db) {
        const gameStore = db.createObjectStore('games', { keyPath: 'id' });
        gameStore.createIndex('by-last-synced', 'lastSynced');
        db.createObjectStore('lobbies', { keyPath: 'id' });
        db.createObjectStore('replays', { keyPath: 'id' });
        db.createObjectStore('settings', { keyPath: 'key' });
        db.createObjectStore('plugins', { keyPath: 'id' });
      },
    });
    opening.then((db) => {
      if (blocked) db.close();
      else resolve(db);
    }, reject);
  }).catch((error) => {
    if (dbConnection === connection) dbConnection = null;
    throw error;
  });
  dbConnection = connection;
  return connection;
}

// Games
export async function saveGameOffline(gameId: string, gameState: any): Promise<void> {
  if (clearingGames) return;
  const generation = saveGeneration;
  const db = await getDB();
  if (generation !== saveGeneration) return;
  await db.put('games', {
    id: gameId,
    gameState,
    lastSynced: Date.now(),
  });
}

export function clearSavedGames(): Promise<void> {
  if (clearingGames) return clearingGames;
  saveGeneration++;
  // A store transaction preserves preferences and avoids blocking on open connections.
  clearingGames = getDB().then((db) => db.clear('games')).finally(() => {
    clearingGames = null;
  });
  return clearingGames;
}

export async function getGameOffline(gameId: string): Promise<{ gameState: any } | null> {
  const db = await getDB();
  const record = await db.get('games', gameId);
  return record ? { gameState: record.gameState } : null;
}

export async function getAllGamesOffline(): Promise<Array<{ id: string; gameState: any; lastSynced: number }>> {
  const db = await getDB();
  return db.getAll('games');
}

export async function deleteGameOffline(gameId: string): Promise<void> {
  const db = await getDB();
  await db.delete('games', gameId);
}

// Settings
export async function setSetting(key: string, value: any): Promise<void> {
  const db = await getDB();
  await db.put('settings', { key, value, updatedAt: Date.now() });
}

export async function getSetting(key: string): Promise<any | null> {
  const db = await getDB();
  const record = await db.get('settings', key);
  return record?.value ?? null;
}
