import { useState } from 'preact/hooks';
import { PupFace } from './PupFace.tsx';

/** Pup's live picture from Home Assistant (the same one the dashboards show); the drawn face is the fallback. */
export function PupAvatar({ avatar, size, sleepy = false }: { avatar?: string | null; size: number; sleepy?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!avatar || failed === avatar) return <PupFace size={size} sleepy={sleepy} />;
  return <img class="pup-avatar" src={`/api/pup/avatar?v=${encodeURIComponent(avatar)}`} alt="Pup" width={size} height={size} style={{ '--s': `${size}px` }} onError={() => setFailed(avatar)} />;
}
