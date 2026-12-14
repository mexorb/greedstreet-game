const AVATAR_STORAGE_KEY = 'greedstreet_avatar';
const AVATAR_VERSION_KEY = 'greedstreet_avatar_version';
const AVATAR_CACHE_STORAGE_KEY = 'greedstreet_avatar_cache_v1';
const AVATAR_CLEARED_STORAGE_KEY = 'greedstreet_avatar_cleared_v1';
const MAX_CACHED_AVATARS = 24;

const memoryAvatarCache = new Map<string, string>();
const memoryClearedVersions = new Map<string, number>();
let cacheHydrated = false;

function ensureCacheHydrated(): void {
  if (cacheHydrated || typeof window === 'undefined') return;
  cacheHydrated = true;
  try {
    const raw = window.localStorage.getItem(AVATAR_CACHE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'string' && v.length > 0) {
            memoryAvatarCache.set(k, v);
          }
        }
      }
    }
    const clearedRaw = window.localStorage.getItem(AVATAR_CLEARED_STORAGE_KEY);
    if (clearedRaw) {
      const parsedCleared = JSON.parse(clearedRaw) as Record<string, number>;
      if (parsedCleared && typeof parsedCleared === 'object') {
        for (const [pid, ver] of Object.entries(parsedCleared)) {
          if (typeof ver === 'number' && Number.isFinite(ver) && ver > 0) {
            memoryClearedVersions.set(pid, ver);
          }
        }
      }
    }
  } catch {
    // ignore corrupt cache
  }
}

function persistAvatarCache(): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(memoryAvatarCache.entries()).slice(-MAX_CACHED_AVATARS);
    const obj: Record<string, string> = {};
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    window.localStorage.setItem(AVATAR_CACHE_STORAGE_KEY, JSON.stringify(obj));

    const clearedObj: Record<string, number> = {};
    for (const [pid, ver] of memoryClearedVersions.entries()) {
      clearedObj[pid] = ver;
    }
    window.localStorage.setItem(AVATAR_CLEARED_STORAGE_KEY, JSON.stringify(clearedObj));
  } catch {
    // ignore quota errors
  }
}

export function getStoredAvatar(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(AVATAR_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getStoredAvatarVersion(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(AVATAR_VERSION_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveStoredAvatar(dataUrl: string | null): number {
  const nextVersion = getStoredAvatarVersion() + 1;
  if (typeof window === 'undefined') return nextVersion;
  try {
    window.localStorage.setItem(AVATAR_VERSION_KEY, String(nextVersion));
    if (dataUrl) {
      window.localStorage.setItem(AVATAR_STORAGE_KEY, dataUrl);
    } else {
      window.localStorage.removeItem(AVATAR_STORAGE_KEY);
    }
  } catch {
    // ignore quota errors
  }
  return nextVersion;
}

export function cachePlayerAvatar(
  playerId: string,
  avatarVersion: number,
  avatarUrl: string | null | undefined
): void {
  ensureCacheHydrated();
  const clearedVer = memoryClearedVersions.get(playerId) ?? 0;
  if (avatarUrl && avatarUrl.trim() && avatarVersion <= clearedVer) {
    // Reject stale or same-version cached restore when cleared at clearedVer
    return;
  }
  // Invalidate any older version entries for this playerId cleanly
  for (const existingKey of Array.from(memoryAvatarCache.keys())) {
    if (existingKey.startsWith(`${playerId}:`) && existingKey !== `${playerId}:${avatarVersion}`) {
      memoryAvatarCache.delete(existingKey);
    }
  }
  const cacheKey = `${playerId}:${avatarVersion}`;
  if (avatarUrl && avatarUrl.trim()) {
    memoryClearedVersions.delete(playerId);
    memoryAvatarCache.set(cacheKey, avatarUrl);
  } else {
    memoryAvatarCache.delete(cacheKey);
    if (avatarVersion > 0 && avatarVersion >= clearedVer) {
      memoryClearedVersions.set(playerId, avatarVersion);
    }
  }
  persistAvatarCache();
}

export function isAvatarClearedAtVersion(playerId: string, avatarVersion?: number): boolean {
  ensureCacheHydrated();
  const clearedVer = memoryClearedVersions.get(playerId) ?? 0;
  return clearedVer > 0 && (avatarVersion === undefined || clearedVer >= avatarVersion);
}

export function getCachedPlayerAvatar(
  playerId: string,
  avatarVersion?: number
): string | undefined {
  ensureCacheHydrated();
  const clearedVer = memoryClearedVersions.get(playerId) ?? 0;
  if (typeof avatarVersion === 'number' && avatarVersion > 0) {
    if (clearedVer >= avatarVersion) return undefined;
    return memoryAvatarCache.get(`${playerId}:${avatarVersion}`);
  }
  if (clearedVer > 0) return undefined;
  for (const [key, value] of memoryAvatarCache.entries()) {
    if (key.startsWith(`${playerId}:`)) {
      return value;
    }
  }
  return undefined;
}

export function stripLargeAvatarsForSync<
  T extends { players: Array<{ id: string; avatarUrl?: string | null; avatarVersion?: number }> }
>(state: T): T {
  let changed = false;
  const players = state.players.map((p) => {
    const ver = p.avatarVersion ?? (p.avatarUrl ? 1 : 0);
    if (p.avatarUrl && p.avatarUrl.startsWith('data:') && p.avatarUrl.length > 256) {
      cachePlayerAvatar(p.id, ver, p.avatarUrl);
      changed = true;
      return {
        ...p,
        avatarVersion: ver,
        avatarUrl: undefined,
      };
    }
    return p;
  });
  return changed ? { ...state, players } : state;
}

export function hydrateAvatarsFromCache<
  T extends {
    players: Array<{
      id: string;
      avatarUrl?: string | null;
      avatarVersion?: number;
      avatarCleared?: boolean;
    }>;
  }
>(
  state: T,
  existingPlayers?: Array<{
    id: string;
    avatarUrl?: string | null;
    avatarVersion?: number;
    avatarCleared?: boolean;
  }>
): T {
  const players = state.players.map((p) => {
    const version = p.avatarVersion ?? 0;
    if (p.avatarCleared) {
      if (version > 0) {
        cachePlayerAvatar(p.id, version, null);
      }
      return { ...p, avatarUrl: null, avatarCleared: true };
    }
    if (p.avatarUrl) {
      if (isAvatarClearedAtVersion(p.id, version)) {
        return { ...p, avatarUrl: null, avatarCleared: true };
      }
      cachePlayerAvatar(p.id, version || 1, p.avatarUrl);
      return { ...p, avatarVersion: version || 1, avatarCleared: false };
    }
    if (version > 0) {
      if (isAvatarClearedAtVersion(p.id, version)) {
        return { ...p, avatarUrl: null, avatarCleared: true };
      }
      const cached = getCachedPlayerAvatar(p.id, version);
      if (cached) {
        return { ...p, avatarUrl: cached, avatarCleared: false };
      }
      const existing = existingPlayers?.find(
        (ep) => ep.id === p.id && !ep.avatarCleared && (ep.avatarVersion ?? 1) === version
      );
      if (existing?.avatarUrl) {
        cachePlayerAvatar(p.id, version, existing.avatarUrl);
        return { ...p, avatarUrl: existing.avatarUrl, avatarCleared: false };
      }
    }
    return p;
  });
  return { ...state, players };
}

export function compressAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 96;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        // Center-crop square
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
