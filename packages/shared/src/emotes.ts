export type EmoteAnimStyle = 'bounce' | 'wobble' | 'shake' | 'float';
export type EmoteLiveVariant = 'laugh' | 'cry' | 'party' | 'rage' | 'cool';

export interface EmoteOption {
  emoji: string;
  label: string;
  anim: EmoteAnimStyle;
}

export const HUMAN_EMOTES: readonly EmoteOption[] = [
  { emoji: '😂', label: 'Haha', anim: 'bounce' },
  { emoji: '🤣', label: 'LMAO', anim: 'wobble' },
  { emoji: '💀', label: 'Rip!', anim: 'shake' },
  { emoji: '🤦', label: 'Oof', anim: 'wobble' },
  { emoji: '😭', label: 'Broke', anim: 'shake' },
  { emoji: '😎', label: 'Cool', anim: 'float' },
  { emoji: '😡', label: 'Mad', anim: 'shake' },
  { emoji: '🤔', label: 'Hmm', anim: 'wobble' },
  { emoji: '👀', label: 'Watch', anim: 'float' },
  { emoji: '🔥', label: 'Fire', anim: 'bounce' },
  { emoji: '👏', label: 'GG', anim: 'bounce' },
  { emoji: '🥳', label: 'Party', anim: 'bounce' },
  { emoji: '💸', label: 'Pay Up', anim: 'float' },
  { emoji: '🤑', label: 'Rich', anim: 'bounce' },
  { emoji: '🤝', label: 'Deal?', anim: 'wobble' },
  { emoji: '🫠', label: 'Melt', anim: 'float' },
  { emoji: '😱', label: 'Shock', anim: 'shake' },
  { emoji: '😏', label: 'Smug', anim: 'wobble' },
  { emoji: '😅', label: 'Whew', anim: 'float' },
  { emoji: '🙅', label: 'Nope', anim: 'shake' },
] as const;

const EMOTE_ANIM_MAP: Record<string, EmoteAnimStyle> = {
  ...Object.fromEntries(HUMAN_EMOTES.map((e) => [e.emoji, e.anim])),
  '😨': 'shake',
  '😈': 'wobble',
  '👑': 'bounce',
  '🙄': 'wobble',
};

export function getEmoteAnimationClass(emoji: string): string {
  const anim = EMOTE_ANIM_MAP[emoji] ?? 'bounce';
  return `gs-emote-${anim}`;
}

const EMOTE_LIVE_VARIANT_MAP: Record<string, EmoteLiveVariant> = {
  '😂': 'laugh',
  '🤣': 'laugh',
  '😅': 'laugh',
  '😭': 'cry',
  '🫠': 'cry',
  '🥳': 'party',
  '🔥': 'party',
  '👏': 'party',
  '🤑': 'party',
  '💸': 'party',
  '👑': 'party',
  '😡': 'rage',
  '💀': 'rage',
  '😱': 'rage',
  '🙅': 'rage',
  '😨': 'rage',
};

export function getEmoteLiveVariant(emoji: string): EmoteLiveVariant {
  return EMOTE_LIVE_VARIANT_MAP[emoji] ?? 'cool';
}
