import type { Asset } from './domain.ts';

/** Keep ID-based lookup APIs, but bind every value to the asset's edit version.
 * Generations reject late batch answers even if a request cannot be cancelled. */
export class IndexState<F> {
  readonly sizes = new Map<string, number>();
  readonly flags = new Map<string, F>();
  /** What is in each one (concepts.ts), and those that could not be looked at: nothing of them on the phone. */
  readonly about = new Map<string, readonly string[]>();
  readonly blind = new Set<string>();
  private versions = new Map<string, string>();
  generation = 0;
  reconcile(assets: Asset[]) {
    const next = new Map(assets.map(a => [a.id, `${a.modified ?? 0}:${a.kind}:${a.width}:${a.height}`]));
    let changed = next.size !== this.versions.size;
    for (const [id, version] of this.versions) if (next.get(id) !== version) {
      this.sizes.delete(id); this.flags.delete(id); this.about.delete(id); this.blind.delete(id); changed = true;
    }
    for (const [id, version] of next) if (this.versions.get(id) !== version) changed = true;
    this.versions = next;
    if (changed) this.generation++;
    return changed;
  }
  accepts(generation: number, id: string) { return generation === this.generation && this.versions.has(id); }
}
