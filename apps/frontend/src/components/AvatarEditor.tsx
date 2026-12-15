import { useId, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { PlayerAvatar } from '@monopoly/ui-components';
import { MAX_AVATAR_URL_LENGTH, parseAvatarUrl, prepareLocalAvatar, saveStoredAvatar } from '../services/avatar';
import { ProfileAvatar } from './ProfileAvatar';

type Props = {
  value?: string | null;
  onChange: (url: string | null, version: number) => void;
};

function AvatarPreview({ url, onReady }: { url: string; onReady: (ready: boolean) => void }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  function finish(ok: boolean) {
    setStatus(ok ? 'ready' : 'error');
    onReady(ok);
  }

  return (
    <>
      {status !== 'ready' && <PlayerAvatar index={0} size={36} />}
      <img
        src={url}
        alt="Avatar preview"
        referrerPolicy="no-referrer"
        className={`h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/25 ${status === 'ready' ? '' : 'absolute opacity-0 pointer-events-none'}`}
        onError={() => finish(false)}
        onLoad={async ({ currentTarget: image }) => {
          try {
            if (typeof image.decode === 'function') await image.decode();
            if (image.isConnected) finish(image.naturalWidth > 0);
          } catch {
            if (image.isConnected) finish(false);
          }
        }}
      />
      {status === 'loading' && <span role="status" className="text-[11px] text-slate-300">Loading preview…</span>}
      {status === 'error' && <span role="alert" className="text-[11px] text-rose-300">Image unavailable or unsupported. Try a different image.</span>}
    </>
  );
}

export function AvatarEditor({ value, onChange }: Props) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const [readyUrl, setReadyUrl] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [localDraft, setLocalDraft] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const selection = useRef(0);
  const candidate = localDraft ?? parseAvatarUrl(draft);

  function clearDraft() {
    selection.current++;
    setDraft('');
    setLocalDraft(null);
    setFileError(null);
    setPreparing(false);
    setReadyUrl(null);
    setSaveError(false);
  }

  async function selectFile(file: File) {
    clearDraft();
    const currentSelection = selection.current;
    setPreparing(true);
    try {
      const avatar = await prepareLocalAvatar(file);
      if (currentSelection === selection.current) setLocalDraft(avatar);
    } catch (error) {
      if (currentSelection === selection.current) {
        setFileError(error instanceof Error ? error.message : 'Could not open this image.');
      }
    } finally {
      if (currentSelection === selection.current) setPreparing(false);
    }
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
          type="url"
          value={draft}
          placeholder="Paste HTTPS image or GIF URL…"
          aria-invalid={Boolean(draft.trim() && !candidate)}
          maxLength={MAX_AVATAR_URL_LENGTH}
          className="min-w-[140px] flex-1 rounded-full border border-white/25 bg-black/30 px-3 py-1.5 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
          onChange={(event) => {
            const nextVal = event.target.value;
            if (parseAvatarUrl(nextVal) !== candidate || localDraft || preparing || fileError) clearDraft();
            setDraft(nextVal);
            setSaveError(false);
          }}
        />
        <label
          htmlFor={`${id}-file`}
          title="Upload PNG, JPEG, or WebP (up to 5 MB). Saved locally in this browser."
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/20 focus-within:ring-2 focus-within:ring-emerald-400"
        >
          <Upload className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          <span>Device Photo</span>
          <input
            id={`${id}-file`}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="Choose a profile image from this device"
            aria-describedby={`${id}-file-help`}
            className="sr-only"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void selectFile(file);
            }}
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 text-[11px]">
          {preparing && <span role="status" className="text-amber-200">Preparing image…</span>}
          {fileError && <span role="alert" className="text-rose-300">{fileError}</span>}
          {!fileError && draft.trim() && !candidate && (
            <span role="alert" className="text-rose-300">Enter a valid HTTPS image URL.</span>
          )}
          {saveError && <span role="alert" className="text-rose-300">Could not save your avatar in this browser.</span>}
          {!preparing && !fileError && !(draft.trim() && !candidate) && !saveError && (
            <span id={`${id}-file-help`} className="text-slate-400">
              Device photo stays local (PNG/JPG/WebP ≤5 MB) · HTTPS URLs sync in multiplayer.
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!candidate || readyUrl !== candidate}
            onClick={() => candidate && commit(candidate)}
            className="rounded-full bg-emerald-400 px-3 py-1 text-[11px] font-bold text-slate-950 transition-opacity disabled:opacity-40"
          >
            Apply Avatar
          </button>
          {(draft || localDraft || preparing) && (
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
