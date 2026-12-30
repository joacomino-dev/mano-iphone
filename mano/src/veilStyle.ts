/** «pixels», «band» or «emoji:😎», any emoji there is («emoji:*», another one in each photo). Always the face
 * and nothing else (FaceVeil.swift). */
export type Veil = string;
export type VeilLook = 'emoji' | 'pixels' | 'band';
export const VEIL_EMOJIS = ['😎', '🥸', '🐸', '🐵', '🦊', '🐼', '🐷', '🐙', '🌻', '🎃', '👽', '🤖'];
export const ANY_EMOJI = '*';
export function readVeil(veil: Veil): { look: VeilLook; emoji: string } {
  return veil.startsWith('emoji:') ? { look: 'emoji', emoji: veil.slice(6) } : { look: veil as VeilLook, emoji: '' };
}
export const writeVeil = (look: VeilLook, emoji = VEIL_EMOJIS[0]): Veil => look === 'emoji' ? `emoji:${emoji}` : look;
/** The first emoji of what was typed, whole: a flag, a family or a tone of skin are several characters inside. */
export function firstEmoji(text: string) {
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text))
    if (/\p{Emoji_Presentation}|\p{Emoji}(?:\p{Emoji_Modifier}|\uFE0F|\u20E3)/u.test(segment)) return segment;
}
const MINE = 'coco-veil-emojis', KEEP = 6;
/** Those that were looked for, the last one first: they come before the suggested ones. */
export const myEmojis = (): string[] => { try { const list = JSON.parse(localStorage.getItem(MINE) ?? '[]'); return Array.isArray(list) ? list.filter(one => typeof one === 'string' && firstEmoji(one) === one).slice(0, KEEP) : []; } catch { return []; } };
export const keepEmoji = (emoji: string) => { if (VEIL_EMOJIS.includes(emoji)) return; try { localStorage.setItem(MINE, JSON.stringify([emoji, ...myEmojis().filter(one => one !== emoji)].slice(0, KEEP))); } catch { /* it is still chosen */ } };
