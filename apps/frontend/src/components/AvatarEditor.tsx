import { useId, useState } from 'react';
import { PlayerAvatar } from '@greedstreet/ui-components';
import { MAX_AVATAR_URL_LENGTH, parseAvatarUrl, saveStoredAvatar } from '../services/avatar';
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
      {status !== 'error' && <img
        src={url}
        alt="Avatar preview"
        referrerPolicy="no-referrer"
        className={`h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/25 ${status === 'ready' ? '' : 'absolute opacity-0 pointer-events-none'}`}
        onError={() => finish(false)}
        onLoad={async ({ currentTarget: image }) => {
          if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth > 2048 || image.naturalHeight > 2048) {
            finish(false);
            return;
          }
          try {
            if (typeof image.decode === 'function') await image.decode();
            if (image.isConnected) finish(true);
          } catch {
            if (image.isConnected) finish(false);
          }
        }}
      />}
      {status === 'loading' && <span role="status" className="text-[11px] text-slate-300">Loading preview…</span>}
      {status === 'error' && <span role="alert" className="text-[11px] text-rose-300">Use a supported image no larger than 2048 × 2048.</span>}
    </>
  );
}

export function AvatarEditor({ value, onChange }: Props) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const [readyUrl, setReadyUrl] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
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
          type="url"
          value={draft}
          placeholder="Paste HTTPS image or GIF URL…"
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
          {saveError && <span role="alert" className="text-rose-300">Could not save your avatar in this browser.</span>}
          {!(draft.trim() && !candidate) && !saveError && (
            <span className="text-slate-400">
              HTTPS images and GIFs sync in multiplayer.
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
