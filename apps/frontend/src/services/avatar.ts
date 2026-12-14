import { MAX_AVATAR_DATA_CHARS } from './roomProtocol';

export const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_AVATAR_DIMENSION_PX = 2048;

export type AvatarImageKind = 'gif' | 'png' | 'jpeg' | 'webp';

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

export function detectAvatarMagicBytes(bytes: Uint8Array): AvatarImageKind | null {
  if (bytes.length >= 6) {
    const header = String.fromCharCode(
      bytes[0],
      bytes[1],
      bytes[2],
      bytes[3],
      bytes[4],
      bytes[5]
    );
    if (header === 'GIF87a' || header === 'GIF89a') {
      return 'gif';
    }
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file bytes.'));
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.readAsArrayBuffer(blob);
  });
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const res = String(reader.result ?? '');
      if (!res || res.startsWith('blob:')) {
        reject(new Error('Unsupported image data format.'));
        return;
      }
      resolve(res);
    };
    reader.readAsDataURL(file);
  });
}

function loadImageDimensions(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Invalid or corrupt image file.'));
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h || w > MAX_AVATAR_DIMENSION_PX || h > MAX_AVATAR_DIMENSION_PX) {
        reject(
          new Error(`Image dimensions must be between 1x1 and ${MAX_AVATAR_DIMENSION_PX}x${MAX_AVATAR_DIMENSION_PX}px.`)
        );
        return;
      }
      resolve(img);
    };
    img.src = dataUrl;
  });
}

/**
 * Validates file type via MIME/extension + magic bytes, preserves animated GIFs
 * without canvas flattening, downscales static images cleanly, and enforces P2P size limits.
 */
export async function compressAvatarFile(file: File): Promise<string> {
  if (!file || file.size <= 0) {
    throw new Error('Selected file is empty.');
  }
  if (file.size > MAX_AVATAR_FILE_BYTES) {
    throw new Error('Image exceeds 5 MB maximum upload size.');
  }

  const headSlice = file.slice(0, 16);
  const headBytes = new Uint8Array(await readBlobAsArrayBuffer(headSlice));
  const detectedKind = detectAvatarMagicBytes(headBytes);
  if (!detectedKind) {
    throw new Error('Unsupported or corrupt image file. Use GIF, PNG, JPG, or WebP.');
  }

  const mime = (file.type || '').toLowerCase();
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const allowedExts = new Set(['gif', 'png', 'jpg', 'jpeg', 'webp']);
  if (ext && !allowedExts.has(ext) && !mime.startsWith('image/')) {
    throw new Error('Unsupported file extension.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);

  // Validate image decodes cleanly in browser environments
  const img = await loadImageDimensions(rawDataUrl);

  // CRITICAL: Preserve animated GIF frames directly without canvas flattening!
  if (detectedKind === 'gif') {
    const normalizedGifUrl = rawDataUrl.startsWith('data:image/gif')
      ? rawDataUrl
      : rawDataUrl.replace(/^data:[^;]+;/, 'data:image/gif;');
    if (normalizedGifUrl.length > MAX_AVATAR_DATA_CHARS) {
      throw new Error(
        'Animated GIF is too large for multiplayer sync (~500 KB max). Please choose a smaller GIF.'
      );
    }
    return normalizedGifUrl;
  }

  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas unavailable');
  }
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const minSide = Math.min(srcW, srcH);
  const sx = (srcW - minSide) / 2;
  const sy = (srcH - minSide) / 2;
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
  const encoded = canvas.toDataURL('image/jpeg', 0.8);
  if (encoded.length > MAX_AVATAR_DATA_CHARS) {
    throw new Error('Compressed image exceeds sync limit.');
  }
  return encoded;
}
