const AVATAR_STORAGE_KEY = 'greedstreet_avatar';
const AVATAR_VERSION_KEY = 'greedstreet_avatar_version';
const AVATAR_CACHE_STORAGE_KEY = 'greedstreet_avatar_cache_v1';
const MAX_CACHED_AVATARS = 24;

const memoryAvatarCache = new Map<string, string>();
let cacheHydrated = false;

function ensureCacheHydrated(): void {
  if (cacheHydrated || typeof window === 'undefined') return;
  cacheHydrated = true;
  try {
    const raw = window.localStorage.getItem(AVATAR_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v.length > 0) {
          memoryAvatarCache.set(k, v);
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
  avatarUrl: string | undefined
): void {
  ensureCacheHydrated();
  // Invalidate any older version for this playerId when updating or clearing
  for (const existingKey of Array.from(memoryAvatarCache.keys())) {
    if (existingKey.startsWith(`${playerId}:`) && existingKey !== `${playerId}:${avatarVersion}`) {
      memoryAvatarCache.delete(existingKey);
    }
  }
  const cacheKey = `${playerId}:${avatarVersion}`;
  if (avatarUrl && avatarUrl.trim()) {
    memoryAvatarCache.set(cacheKey, avatarUrl);
  } else {
    memoryAvatarCache.delete(cacheKey);
  }
  persistAvatarCache();
}

export function getCachedPlayerAvatar(
  playerId: string,
  avatarVersion?: number
): string | undefined {
  ensureCacheHydrated();
  if (typeof avatarVersion === 'number' && avatarVersion > 0) {
    return memoryAvatarCache.get(`${playerId}:${avatarVersion}`);
  }
  for (const [key, value] of memoryAvatarCache.entries()) {
    if (key.startsWith(`${playerId}:`)) {
      return value;
    }
  }
  return undefined;
}

export function stripLargeAvatarsForSync<
  T extends { players: Array<{ id: string; avatarUrl?: string; avatarVersion?: number }> }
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
  T extends { players: Array<{ id: string; avatarUrl?: string; avatarVersion?: number }> }
>(state: T, existingPlayers?: Array<{ id: string; avatarUrl?: string; avatarVersion?: number }>): T {
  const players = state.players.map((p) => {
    const version = p.avatarVersion ?? 0;
    if (p.avatarUrl) {
      cachePlayerAvatar(p.id, version || 1, p.avatarUrl);
      return { ...p, avatarVersion: version || 1 };
    }
    if (version > 0) {
      const cached = getCachedPlayerAvatar(p.id, version);
      if (cached) {
        return { ...p, avatarUrl: cached };
      }
      const existing = existingPlayers?.find(
        (ep) => ep.id === p.id && (ep.avatarVersion ?? 1) === version
      );
      if (existing?.avatarUrl) {
        cachePlayerAvatar(p.id, version, existing.avatarUrl);
        return { ...p, avatarUrl: existing.avatarUrl };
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
