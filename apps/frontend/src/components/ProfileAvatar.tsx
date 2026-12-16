import { memo, useState, type ReactNode } from 'react';
import { PlayerAvatar } from '@greedstreet/ui-components';
import { parseAvatarUrl } from '../services/avatar';

type Props = {
  url?: string | null;
  index?: number;
  isAI?: boolean;
  size?: number;
  fallback?: ReactNode;
  lazy?: boolean;
};

function AvatarImage({ url, size, fallback, lazy }: { url: string; size: number; fallback: ReactNode; lazy?: boolean }) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  if (status === 'error') return <>{fallback}</>;

  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      {status !== 'loaded' && fallback}
      <img src={url} alt="" width={size} height={size} loading={lazy ? 'lazy' : 'eager'} decoding="async"
        referrerPolicy="no-referrer" onLoad={() => setStatus('loaded')} onError={() => setStatus('error')}
        className={`absolute inset-0 h-full w-full rounded-full object-cover ${status === 'loaded' ? '' : 'opacity-0'}`}
      />
    </span>
  );
}

export const ProfileAvatar = memo(function ProfileAvatar({
  url, index = 0, isAI, size = 40, fallback = <PlayerAvatar index={index} isAI={isAI} size={size} />, lazy,
}: Props) {
  // Previously saved local raster avatars remain displayable but never travel over MQTT.
  const src = parseAvatarUrl(url) ?? (url && /^data:image\/(?:gif|png|jpe?g|webp);base64,/i.test(url) ? url : null);
  return src ? <AvatarImage key={src} url={src} size={size} lazy={lazy} fallback={fallback} /> : <>{fallback}</>;
});
