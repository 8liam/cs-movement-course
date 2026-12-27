import type { MapFile } from '../map-file/map-file.types';
import { LIMITS } from '../map-file/map-file.config';

const NUMBERED = /^(.*?)-?(\d+)$/;

function idsOf({ parts, zones, signs }: MapFile): Set<string> {
  return new Set([...parts, ...zones, ...signs].map(({ id }) => id));
}

/** `block-7` and `block` are both of the family `block`. */
export function familyOf(id: string): string {
  const family = NUMBERED.exec(id)?.[1] ?? id;
  return family === '' ? 'part' : family;
}

/** Gives ids that nobody has: the family and the number after the highest one there is. */
export class IdSource {
  private readonly taken: Set<string>;
  private readonly highest = new Map<string, number>();

  constructor(map: MapFile) {
    this.taken = idsOf(map);
    for (const id of this.taken) {
      const count = Number(NUMBERED.exec(id)?.[2] ?? 0);
      const family = familyOf(id);
      if (Number.isSafeInteger(count)) this.highest.set(family, Math.max(this.highest.get(family) ?? 0, count));
    }
  }

  isFree(id: string): boolean {
    return !this.taken.has(id);
  }

  /** `block` gives `block-7` when there is a `block-6`. */
  next(wanted: string): string {
    const family = familyOf(wanted);
    let count = this.highest.get(family) ?? 0;
    let id: string;
    do {
      count++;
      id = `${family.slice(0, LIMITS.id - `${count}`.length - 1)}-${count}`;
    } while (this.taken.has(id));
    this.highest.set(family, count);
    this.taken.add(id);
    return id;
  }

  /** The id itself where it is free, or the next one of its family. */
  keep(id: string): string {
    if (!this.isFree(id)) return this.next(id);
    this.taken.add(id);
    return id;
  }
}
