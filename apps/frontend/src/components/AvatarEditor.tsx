import { useId, useRef, useState } from 'react';
import { PlayerAvatar } from '@greedstreet/ui-components';
import { MAX_AVATAR_URL_LENGTH, parseAvatarUrl, parseLocalAvatar, saveStoredAvatar } from '../services/avatar';
import { ProfileAvatar } from './ProfileAvatar';

async function compressLocalImageFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image'));
      el.src = objectUrl;
    });
    const maxDim = 128;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, width, height);
    for (const mime of ['image/webp', 'image/jpeg', 'image/png'] as const) {
      for (const quality of [0.85, 0.7, 0.55]) {
        const dataUrl = canvas.toDataURL(mime, quality);
        if (parseLocalAvatar(dataUrl)) return dataUrl;
      }
    }
    throw new Error('Image too large');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

type Props = {
  value?: string | null;
  onChange: (url: string | null, version: number) => void;
};

function AvatarPreview({ url, onReady }: { url: string; onReady: (ready: boolean) => void }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [useNoReferrer, setUseNoReferrer] = useState(true);

  function finish(ok: boolean) {
    setStatus(ok ? 'ready' : 'error');
    onReady(ok);
  }

  return (
    <>
      {status !== 'ready' && <PlayerAvatar index={0} size={36} />}
      {status !== 'error' && <img
        key={useNoReferrer ? 'no-ref' : 'default-ref'}
        src={url}
        alt="Avatar preview"
        referrerPolicy={useNoReferrer ? 'no-referrer' : undefined}
        className={`h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/25 ${status === 'ready' ? '' : 'absolute opacity-0 pointer-events-none'}`}
        onError={() => {
          // Some mobile GIF CDNs block no-referrer; retry once with default referrer before failing.
          if (useNoReferrer) {
            setUseNoReferrer(false);
            return;
          }
          finish(false);
        }}
        onLoad={async ({ currentTarget: image }) => {
          if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth > 4096 || image.naturalHeight > 4096) {
            finish(false);
            return;
          }
          try {
            // Some browsers reject decode() on animated GIFs even when they render fine.
            if (typeof image.decode === 'function') await image.decode();
          } catch {
            // Fall through and trust onLoad + naturalWidth/naturalHeight.
          }
          if (image.isConnected) finish(true);
        }}
      />}
      {status === 'loading' && <span role="status" className="text-[11px] text-slate-300">Loading preview…</span>}
      {status === 'error' && <span role="alert" className="text-[11px] text-rose-300">Use a supported image/GIF link (direct file URL, not a webpage).</span>}
    </>
  );
}

export function AvatarEditor({ value, onChange }: Props) {
  const id = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState('');
  const [readyUrl, setReadyUrl] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const candidate = parseAvatarUrl(draft);

  function clearDraft() {
    setDraft('');
    setReadyUrl(null);
    setSaveError(false);
  }

  function commit(url: string | null) {
    let version: number;
    try {
      version = saveStoredAvatar(url);
    } catch {
      setSaveError(true);
      return;
    }
    onChange(url, version);
    clearDraft();
  }

  return (
    <div className="w-full min-w-0 space-y-2 text-xs text-slate-200">
      <div className="relative flex flex-wrap items-center gap-2">
        {candidate ? (
          <AvatarPreview key={candidate} url={candidate} onReady={(ready) => setReadyUrl(ready ? candidate : null)} />
        ) : (
          <ProfileAvatar url={value} index={0} size={36} />
        )}
        <label htmlFor={id} className="sr-only">Avatar image URL</label>
        <input
          id={id}
          type="text"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={draft}
          placeholder="Paste image or GIF link (with or without https://)…"
          aria-invalid={Boolean(draft.trim() && !candidate)}
          maxLength={MAX_AVATAR_URL_LENGTH}
          className="min-w-[140px] flex-1 rounded-full border border-white/25 bg-black/30 px-3 py-1.5 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
          onChange={(event) => {
            const nextVal = event.target.value;
            if (parseAvatarUrl(nextVal) !== candidate) setReadyUrl(null);
            setDraft(nextVal);
            setSaveError(false);
          }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 text-[11px]">
          {draft.trim() && !candidate && (
            <span role="alert" className="text-rose-300">Enter a valid HTTPS image URL.</span>
          )}
          {uploadError && <span role="alert" className="text-rose-300">{uploadError}</span>}
          {saveError && <span role="alert" className="text-rose-300">Could not save your avatar in this browser.</span>}
          {!(draft.trim() && !candidate) && !saveError && !uploadError && (
            <span className="text-slate-400">
              Upload a photo or paste an HTTPS GIF/image URL.
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            aria-label="Upload profile image"
            className="hidden"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              setUploadError(null);
              try {
                const compressed = await compressLocalImageFile(file);
                commit(compressed);
              } catch {
                setUploadError('Could not load image. Try a PNG, JPG, or WebP file.');
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-full bg-sky-400/20 hover:bg-sky-400/35 border border-sky-300/50 px-3 py-1 text-[11px] font-bold text-sky-200 transition-colors"
          >
            Upload Photo
          </button>
          <button
            type="button"
            disabled={!candidate || readyUrl !== candidate}
            onClick={() => candidate && commit(candidate)}
            className="rounded-full bg-emerald-400 px-3 py-1 text-[11px] font-bold text-slate-950 transition-opacity disabled:opacity-40"
          >
            Apply Avatar
          </button>
          {draft && (
            <button
              type="button"
              onClick={clearDraft}
              className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/25"
            >
              Cancel
            </button>
          )}
          {value && (
            <button
              type="button"
              onClick={() => commit(null)}
              className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/25"
            >
              Reset to default
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
