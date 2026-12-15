export const MAX_AVATAR_URL_LENGTH = 2048;
const MAX_LOCAL_AVATAR_LENGTH = 64 * 1024;
const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024;

export function parseAvatarUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > MAX_AVATAR_URL_LENGTH) return null;
  const trimmed = value.trim();
  if (!/^https:\/\//i.test(trimmed) || /[\s\\]/.test(trimmed)) return null;
  if (Array.from(trimmed).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return null;
  try {
    const url = new URL(trimmed);
    if (url.username || url.password || url.protocol !== 'https:' || url.href.length > MAX_AVATAR_URL_LENGTH) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function parseLocalAvatar(value: unknown): string | null {
  return typeof value === 'string' && value.length <= MAX_LOCAL_AVATAR_LENGTH &&
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : null;
}

export async function prepareLocalAvatar(file: File): Promise<string> {
  if (!file.size || file.size > MAX_AVATAR_FILE_BYTES) {
    throw new Error('Choose an image no larger than 5 MB.');
  }
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const startsWith = (...signature: number[]) => signature.every((byte, i) => bytes[i] === byte);
  const mime = startsWith(137, 80, 78, 71, 13, 10, 26, 10) ? 'image/png'
    : startsWith(255, 216, 255) ? 'image/jpeg'
      : startsWith(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8)) === 'WEBP' ? 'image/webp'
        : null;
  if (!mime) throw new Error('Choose a PNG, JPEG, or WebP image.');

  const image = await createImageBitmap(file.slice(0, file.size, mime)).catch(() => {
    throw new Error('This image could not be opened.');
  });
  try {
    const side = Math.min(image.width, image.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(96, side);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable in this browser.');
    ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2,
      side, side, 0, 0, canvas.width, canvas.height);
    const avatar = parseLocalAvatar(canvas.toDataURL('image/png'));
    if (!avatar) throw new Error('This image could not be saved as an avatar.');
    return avatar;
  } finally {
    image.close();
  }
}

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

export function saveStoredAvatar(url: string | null): number {
  const validUrl = parseAvatarUrl(url) ?? parseLocalAvatar(url);
  if (url !== null && !validUrl) throw new Error('Invalid avatar image.');
  const nextVersion = getStoredAvatarVersion() + 1;
  if (typeof window === 'undefined') return nextVersion;
  window.localStorage.setItem(AVATAR_VERSION_KEY, String(nextVersion));
  if (validUrl) window.localStorage.setItem(AVATAR_STORAGE_KEY, validUrl);
  else window.localStorage.removeItem(AVATAR_STORAGE_KEY);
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
    if (memoryAvatarCache.size > MAX_CACHED_AVATARS) {
      const oldest = memoryAvatarCache.keys().next().value;
      if (oldest) memoryAvatarCache.delete(oldest);
    }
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

export function stripLocalAvatarsForSync<
  T extends { players: Array<{ id: string; avatarUrl?: string | null; avatarVersion?: number }> }
>(state: T): T {
  let changed = false;
  const players = state.players.map((p) => {
    if (p.avatarUrl != null && !parseAvatarUrl(p.avatarUrl)) {
      if (p.avatarUrl.startsWith('data:image/')) cachePlayerAvatar(p.id, p.avatarVersion ?? 1, p.avatarUrl);
      changed = true;
      return { ...p, avatarUrl: undefined };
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
    const existing = existingPlayers?.find((ep) => ep.id === p.id);
    if (existing && (existing.avatarVersion ?? 0) > version) {
      return { ...p, avatarUrl: existing.avatarUrl, avatarVersion: existing.avatarVersion, avatarCleared: existing.avatarCleared };
    }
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
      if (existing?.avatarUrl && !existing.avatarCleared && (existing.avatarVersion ?? 1) === version) {
        cachePlayerAvatar(p.id, version, existing.avatarUrl);
        return { ...p, avatarUrl: existing.avatarUrl, avatarCleared: false };
      }
    }
    return p;
  });
  return { ...state, players };
}
