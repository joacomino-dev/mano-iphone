import { useSyncExternalStore } from 'react';

/** What is selected in the Fototeca. It lives outside React and on disk because a person lost a
 * long selection when iOS closed the app (2026-12-23):
 * - every change is saved within a moment, and at once when the app goes to the background;
 * - only the grid listens to it: dragging over hundreds of photos no longer re-renders the
 *   whole app on every movement of the finger;
 * - `open` remembers whether the grid was on screen, to go back to it after a restart. */
const KEY = 'cocowash-grid-selection-v1', SAVE_MS = 400;
/** After this long it is no longer the same task: nothing is brought back. */
export const SELECTION_KEEP_MS = 3 * 86_400_000;
type Saved = { ids: string[]; open: boolean; at: number };
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const disk = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export class GridSelection {
  private ids: ReadonlySet<string> = new Set();
  private open = false;
  /** Nothing is written before something is known here: going to the background while the app
   * starts must not erase what is about to be brought back. */
  private known = false;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private storage: Store | null;
  constructor(storage: Store | null = disk()) { this.storage = storage; }
  get = () => this.ids;
  set = (next: ReadonlySet<string> | ((previous: ReadonlySet<string>) => ReadonlySet<string>)) => {
    const value = typeof next === 'function' ? next(this.ids) : next;
    if (value === this.ids || (!value.size && !this.ids.size)) return;
    this.known = true; this.ids = value; this.listeners.forEach(tell => tell());
    // Emptied (decided or cleared): it must not come back, not even after a crash right now.
    if (value.size) this.later(); else this.save();
  };
  /** The grid came in or went away. */
  shown(open: boolean) { if (this.open !== open) { this.open = open; this.later(); } }
  subscribe = (tell: () => void) => { this.listeners.add(tell); return () => { this.listeners.delete(tell); }; };
  private later() { if (this.timer === undefined) this.timer = setTimeout(() => this.save(), SAVE_MS); }
  save = () => {
    clearTimeout(this.timer); this.timer = undefined;
    if (!this.known) return;
    try {
      if (!this.ids.size) this.storage?.removeItem(KEY);
      else this.storage?.setItem(KEY, JSON.stringify({ ids: [...this.ids], open: this.open, at: Date.now() } satisfies Saved));
    } catch { /* full disk: it stays in memory */ }
  };
  /** The selection left behind by a closed app: only photos that can still be decided. */
  recover(available: (id: string) => boolean, now = Date.now()): { count: number; open: boolean } {
    this.known = true;
    try {
      const saved = JSON.parse(this.storage?.getItem(KEY) ?? 'null') as Partial<Saved> | null;
      if (!saved || !Array.isArray(saved.ids) || !Number.isFinite(saved.at) || now - saved.at! > SELECTION_KEEP_MS) { this.storage?.removeItem(KEY); return { count: 0, open: false }; }
      const ids = new Set(saved.ids.filter(id => typeof id === 'string' && available(id)));
      this.ids = ids; this.listeners.forEach(tell => tell()); this.later();
      return { count: ids.size, open: saved.open === true };
    } catch { return { count: 0, open: false }; }
  }
}
export const gridSelection = new GridSelection();
export const useGridSelection = () => useSyncExternalStore(gridSelection.subscribe, gridSelection.get);
