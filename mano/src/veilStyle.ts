/** «heart», «pixels», «band» or «emoji:😎» («emoji:*», another one in each photo), and « head» to cover the
 * hair too (FaceVeil.swift). */
export type Veil = string;
export type VeilLook = 'heart' | 'emoji' | 'pixels' | 'band';
export const VEIL_EMOJIS = ['😎', '🥸', '🐸', '🐵', '🦊', '🐼', '🐷', '🐙', '🌻', '🎃', '👽', '🤖'];
export const ANY_EMOJI = '*';
export function readVeil(veil: Veil): { look: VeilLook; emoji: string; head: boolean } {
  const [name, head] = veil.split(' '), emoji = name.startsWith('emoji:') ? name.slice(6) : '';
  return { look: emoji ? 'emoji' : name as VeilLook, emoji, head: head === 'head' };
}
/** A band only covers the eyes: there is no whole head to it. */
export const writeVeil = ({ look, emoji, head }: { look: VeilLook; emoji: string; head: boolean }): Veil => `${look === 'emoji' ? `emoji:${emoji || VEIL_EMOJIS[0]}` : look}${head && look !== 'band' ? ' head' : ''}`;
