import type { Point } from '../geometry/geometry.types';
import type { MapFile, MapZone } from '../map-file/map-file.types';
import { boundsOfAll } from './bounds';
import { addItems, copyItems, countItems, thingsIn } from './commands';
import type { Items } from './commands';
import { COPY_TEXT, FIRST_COUNT, MOST_COPIES, MOST_GHOSTS } from './copy-plan.config';
import type { Edit, EditResult, Refusal, Thing, ThingKey } from './editor.types';
import { plus, plusPoint } from './exact';
import { moveItem } from './move-thing';
import type { MapEditor } from './map-editor';
import { perEditor } from './per-editor';
import { pivotOf, turnAbout, turnThing } from './turn-thing';

/** A row: how many more, and what the way from one to the next is. */
export interface CopyPlan {
  readonly count: number;
  readonly by: Point;
  /** Degrees to the left that each one is turned more than the one before it. */
  readonly turn: number;
  /** The step turns along with the copies, so that they stand in a circle. */
  readonly isRound: boolean;
}

/** A stage takes the spot along where a fall goes back to. */
function turnZone(item: MapZone, degrees: number, pivot: Point): MapZone {
  const box = turnThing({ kind: 'zone', item }, degrees, pivot);
  if (box.kind !== 'zone' || box.item.type !== 'stage' || item.type !== 'stage') return box.kind === 'zone' ? box.item : item;
  const spot = turnThing({ kind: 'spawn', item: item.spawn, stage: item }, degrees, pivot);
  return spot.kind === 'spawn' ? { ...box.item, spawn: spot.item } : box.item;
}

function turnItems({ parts, zones, signs }: Items, degrees: number, pivot: Point): Items {
  if (degrees === 0) return { parts, zones, signs };
  return {
    parts: parts.map((item) => {
      const turned = turnThing({ kind: 'part', item }, degrees, pivot);
      return turned.kind === 'part' ? turned.item : item;
    }),
    zones: zones.map((item) => turnZone(item, degrees, pivot)),
    signs: signs.map((item) => {
      const turned = turnThing({ kind: 'sign', item }, degrees, pivot);
      return turned.kind === 'sign' ? turned.item : item;
    }),
  };
}

/** All copies of a plan, still with the ids of what they are copies of. Steps are added as they are written, so 0.1 ten times is 1. */
export function copiesOf(items: Items, { count, by, turn, isRound }: CopyPlan): Items {
  const box = boundsOfAll(thingsIn(items));
  const parts: Items['parts'][number][] = [];
  const zones: Items['zones'][number][] = [];
  const signs: Items['signs'][number][] = [];
  if (box === null) return { parts, zones, signs };
  const pivot = pivotOf(box);
  let far: Point = [0, 0, 0];
  let turned = 0;
  for (let index = 0; index < count; index++) {
    far = plusPoint(far, isRound ? turnAbout(by, [0, 0, 0], turned) : by);
    turned = plus(turned, turn);
    const copy = turnItems(items, turned, pivot);
    parts.push(...copy.parts.map((item) => moveItem(item, far)));
    zones.push(...copy.zones.map((item) => moveItem(item, far)));
    signs.push(...copy.signs.map((item) => moveItem(item, far)));
  }
  return { parts, zones, signs };
}

/** What is wrong with a plan, for people, or null. */
export function planProblem({ count, by, turn }: CopyPlan): string | null {
  if (!Number.isInteger(count) || count < 1 || count > MOST_COPIES) return COPY_TEXT.count;
  return by.every((value) => value === 0) && turn === 0 ? COPY_TEXT.spot : null;
}

/** The map with a row of copies. They are what is selected then. */
export function repeatItems(map: MapFile, keys: ReadonlySet<ThingKey>, plan: CopyPlan): Edit | Refusal {
  const items = copyItems(map, keys);
  if (countItems(items) === 0) return { message: COPY_TEXT.nothing };
  const message = planProblem(plan);
  return message === null ? addItems(map, copiesOf(items, plan)) : { message };
}

/** The row somebody is planning now. The panel, the preview and its handle share it. */
export class CopyDesk {
  private readonly editor: MapEditor;
  private readonly listeners = new Set<() => void>();
  private current: CopyPlan | null = null;
  private seen: { readonly map: MapFile; readonly selection: ReadonlySet<ThingKey>; readonly plan: CopyPlan; readonly ghosts: readonly Thing[] } | null = null;

  constructor(editor: MapEditor) {
    this.editor = editor;
  }

  /** Null while nobody plans one. */
  get plan(): CopyPlan | null {
    return this.current;
  }

  /** What is copied, or null when nothing is planned or selected. */
  get items(): Items | null {
    if (this.current === null) return null;
    const items = copyItems(this.editor.map, this.editor.selection);
    return countItems(items) === 0 ? null : items;
  }

  /** The copies as they would be, the first ones of very many. Worked out once, because it is asked for in every frame. */
  get ghosts(): readonly Thing[] {
    const { items, current: plan, editor: { map, selection } } = this;
    if (items === null || plan === null || planProblem(plan) !== null) return [];
    if (this.seen === null || this.seen.map !== map || this.seen.selection !== selection || this.seen.plan !== plan) {
      const count = Math.min(plan.count, Math.ceil(MOST_GHOSTS / countItems(items)));
      this.seen = { map, selection, plan, ghosts: thingsIn(copiesOf(items, { ...plan, count })) };
    }
    return this.seen.ghosts;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Begins with copies right beside each other, along one axis. */
  open(axis: 0 | 1 | 2, way: 1 | -1): EditResult {
    const { editor } = this;
    const items = copyItems(editor.map, editor.selection);
    const box = boundsOfAll(thingsIn(items));
    if (box === null) return { ok: false, message: COPY_TEXT.nothing };
    const far = Math.ceil((box.max[axis] - box.min[axis]) / editor.grid) * editor.grid * way;
    this.set({ count: FIRST_COUNT, by: [axis === 0 ? far : 0, axis === 1 ? far : 0, axis === 2 ? far : 0], turn: 0, isRound: false });
    return { ok: true };
  }

  set(plan: CopyPlan | null): void {
    this.current = plan;
    for (const listener of this.listeners) listener();
  }

  /** Puts the row into the map as one step. */
  apply(): EditResult {
    const { editor, current } = this;
    if (current === null) return { ok: true };
    const { selection } = editor;
    const result = editor.change(COPY_TEXT.step(current.count), (map) => repeatItems(map, selection, current));
    if (result.ok) this.set(null);
    return result;
  }
}

export const copyDesk = perEditor((editor) => new CopyDesk(editor));
