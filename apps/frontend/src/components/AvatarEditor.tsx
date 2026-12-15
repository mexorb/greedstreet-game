import { useId, useState } from 'react';
import { PlayerAvatar } from '@monopoly/ui-components';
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
      <img
        src={url}
        alt="Avatar preview"
        referrerPolicy="no-referrer"
        className={`h-9 w-9 rounded-full object-cover ${status === 'ready' ? '' : 'absolute opacity-0 pointer-events-none'}`}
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
      {status === 'loading' && <span role="status">Loading preview…</span>}
      {status === 'error' && <span role="alert">Image unavailable or unsupported. Use a direct image link.</span>}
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
    <div className="w-full min-w-0 space-y-1.5 text-xs text-slate-200">
      <label htmlFor={id} className="block font-bold">Avatar image URL</label>
      <input
        id={id}
        type="url"
        value={draft}
        placeholder="https://example.com/avatar.gif"
        aria-invalid={Boolean(draft.trim() && !candidate)}
        maxLength={MAX_AVATAR_URL_LENGTH}
        className="w-full rounded-xl border border-white/25 bg-black/30 px-3 py-1.5 text-white"
        onChange={(event) => {
          const value = event.target.value;
          if (parseAvatarUrl(value) !== candidate) setReadyUrl(null);
          setDraft(value);
          setSaveError(false);
        }}
      />
      <div className="relative flex flex-wrap items-center gap-2">
        {candidate ? (
          <AvatarPreview key={candidate} url={candidate} onReady={(ready) => setReadyUrl(ready ? candidate : null)} />
        ) : (
          <ProfileAvatar url={value} index={0} size={36} />
        )}
        {draft.trim() && !candidate && <span role="alert">Enter a valid HTTPS image URL.</span>}
        <button type="button" disabled={!candidate || readyUrl !== candidate} onClick={() => candidate && commit(candidate)}
          className="rounded-full bg-emerald-400 px-3 py-1 font-bold text-slate-950 disabled:opacity-40">
          Apply Avatar
        </button>
        {draft && <button type="button" onClick={clearDraft} className="rounded-full bg-white/15 px-3 py-1">Cancel</button>}
        {value && (
          <button type="button" onClick={() => commit(null)} className="rounded-full bg-white/15 px-3 py-1">
            Reset to default
          </button>
        )}
      </div>
      {saveError && <p role="alert">Could not save your avatar in this browser.</p>}
    </div>
  );
}
