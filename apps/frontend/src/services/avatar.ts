export const MAX_AVATAR_URL_LENGTH = 2048;
const MAX_LOCAL_AVATAR_LENGTH = 64 * 1024;

export function parseAvatarUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > MAX_AVATAR_URL_LENGTH) return null;
  // Strip mobile clipboard zero-width characters & trim whitespace
  let trimmed = value.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!trimmed || /[\s\\]/.test(trimmed)) return null;
  if (Array.from(trimmed).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return null;
  // Keep explicit http:// rejected for mixed-content safety; auto-prefix bare mobile links (e.g. media.giphy.com/...) with https://
  if (/^http:\/\//i.test(trimmed)) return null;
  if (!/^https:\/\//i.test(trimmed)) {
    if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+\/\S+$/i.test(trimmed)) {
      trimmed = `https://${trimmed}`;
    } else {
      return null;
    }
  }
  try {
    const url = new URL(trimmed);
    if (url.username || url.password || url.protocol !== 'https:' || url.href.length > MAX_AVATAR_URL_LENGTH) return null;
    // Rewrite Giphy share/page links (copied from mobile apps) directly to their GIF CDN URL
    if (/^(?:www\.)?giphy\.com$/i.test(url.hostname)) {
      const match = url.pathname.match(/\/(?:gifs|embed|media)\/(?:[^/]+-)?([a-zA-Z0-9]+)\/?$/);
      if (match?.[1]) {
        return `https://media.giphy.com/media/${match[1]}/giphy.gif`;
      }
    }
    return url.href;
  } catch {
    return null;
  }
}

export function parseLocalAvatar(value: unknown): string | null {
  return typeof value === 'string' && value.length <= MAX_LOCAL_AVATAR_LENGTH &&
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : null;
}

const AVATAR_STORAGE_KEY = 'greedstreet_avatar';
const AVATAR_VERSION_KEY = 'greedstreet_avatar_version';
const LEGACY_AVATAR_CACHE_KEY = 'greedstreet_avatar_cache_v1';
const AVATAR_CLEARED_STORAGE_KEY = 'greedstreet_avatar_cleared_v1';
const MAX_CACHED_AVATARS = 24;

const memoryAvatarCache = new Map<string, string>();
const memoryClearedVersions = new Map<string, number>();
let cacheHydrated = false;

function ensureCacheHydrated(): void {
  if (cacheHydrated || typeof window === 'undefined') return;
  cacheHydrated = true;
  try {
    const raw = window.localStorage.getItem(LEGACY_AVATAR_CACHE_KEY);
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

function persistAvatarClearVersions(): void {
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
  persistAvatarClearVersions();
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
