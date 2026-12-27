import type { MapFile } from '../map-file/map-file.types';
import { findProblem, trustMap } from './check';
import { DEFAULT_GRID, GRID_SIZES, HISTORY_LIMIT } from './editor.config';
import type { Edit, EditResult, EditorChange, Refusal, Thing, ThingKey } from './editor.types';
import { together, without } from './key-sets';
import { pickThings, thingsOf } from './things';

/** One state of a map, and what led to it. */
interface Step {
  readonly map: MapFile;
  readonly selection: ReadonlySet<ThingKey>;
  /** What was done to get here, in words for a button. */
  readonly label: string;
}

export interface ChangeOptions {
  /** For a key that is held: goes into the last step when that one has the same label. */
  readonly joinsLast?: boolean;
}

/** A change that goes on while a hand moves. Undo takes back all of it at once. */
export interface Drag {
  /**
   * Shows the map as it would be now, made out of the map from before the drag. False when that is no map
   * that can be saved: then the last one that was stays.
   */
  readonly update: (edit: (start: MapFile) => MapFile) => boolean;
  /** Why the last `update` was no map that can be saved, for people. Null when it was one. */
  readonly problem: string | null;
  /** The map from before the drag. */
  readonly start: MapFile;
  readonly end: () => void;
  readonly cancel: () => void;
}

const NOTHING: ReadonlySet<ThingKey> = new Set();

function sameKeys(a: ReadonlySet<ThingKey>, b: ReadonlySet<ThingKey>): boolean {
  return a.size === b.size && [...a].every((key) => b.has(key));
}

/**
 * The map that is being edited, without a screen. Every change goes through `change` or a drag, so
 * everything can be undone, and there is never a map in here that could not be saved.
 */
export class MapEditor {
  private readonly past: Step[] = [];
  private future: Step[] = [];
  private now: Step;
  private dragStart: Step | null = null;
  private hiddenKeys: ReadonlySet<ThingKey> = NOTHING;
  private lockedKeys: ReadonlySet<ThingKey> = NOTHING;
  private gridIndex = GRID_SIZES.indexOf(DEFAULT_GRID);
  private readonly listeners = new Set<(change: EditorChange) => void>();

  constructor(map: MapFile) {
    trustMap(map);
    this.now = { map, selection: NOTHING, label: '' };
  }

  get map(): MapFile {
    return this.now.map;
  }

  get selection(): ReadonlySet<ThingKey> {
    return this.now.selection;
  }

  get hidden(): ReadonlySet<ThingKey> {
    return this.hiddenKeys;
  }

  get locked(): ReadonlySet<ThingKey> {
    return this.lockedKeys;
  }

  get grid(): number {
    return GRID_SIZES[this.gridIndex] ?? DEFAULT_GRID;
  }

  get isDragging(): boolean {
    return this.dragStart !== null;
  }

  /** What undo would take back, in words. Null when there is nothing. */
  get undoLabel(): string | null {
    return this.past.length === 0 ? null : this.now.label;
  }

  get redoLabel(): string | null {
    return this.future.at(-1)?.label ?? null;
  }

  subscribe(listener: (change: EditorChange) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** What is selected, in the order of the map. */
  selected(): Thing[] {
    return pickThings(this.map, this.selection);
  }

  /** The same without what is locked. */
  movable(): Thing[] {
    return pickThings(this.map, this.unlocked());
  }

  unlocked(): Set<ThingKey> {
    return without(this.selection, this.lockedKeys);
  }

  // -- Changes --------------------------------------------------------------

  /** Changes the map as one step. When the outcome is no map that can be saved, nothing happens and it says why. */
  change(label: string, edit: (map: MapFile) => Edit | Refusal, { joinsLast = false }: ChangeOptions = {}): EditResult {
    this.endDrag();
    const outcome = edit(this.map);
    if ('message' in outcome) return { ok: false, message: outcome.message };
    const { map, selection = this.selection } = outcome;
    const message = map === this.map ? null : findProblem(this.map, map);
    if (message !== null) return { ok: false, message };
    const step: Step = { map, selection: this.existing(map, selection), label };
    if (map === this.map) {
      this.select(step.selection);
      return { ok: true };
    }
    const joins = joinsLast && this.past.length > 0 && this.now.label === label;
    this.advance(step, joins ? null : this.now);
    return { ok: true };
  }

  startDrag(label: string): Drag {
    this.endDrag();
    const start = this.now;
    this.dragStart = start;
    const isOn = (): boolean => this.dragStart === start;
    let problem: string | null = null;
    return {
      start: start.map,
      get problem() {
        return problem;
      },
      update: (edit) => {
        if (!isOn()) return false;
        const map = edit(start.map);
        problem = map === start.map ? null : findProblem(start.map, map);
        if (problem !== null) return false;
        const before = this.now;
        this.now = { ...start, map, label };
        this.tell({ map: before.map !== map, selection: false, setting: false });
        return true;
      },
      end: () => {
        if (isOn()) this.endDrag();
      },
      cancel: () => {
        if (!isOn()) return;
        this.dragStart = null;
        const changed = this.now.map !== start.map;
        this.now = start;
        this.tell({ map: changed, selection: false, setting: false });
      },
    };
  }

  undo(): void {
    this.endDrag();
    const step = this.past.pop();
    if (step === undefined) return;
    this.future.push(this.now);
    this.go(step);
  }

  redo(): void {
    this.endDrag();
    const step = this.future.pop();
    if (step === undefined) return;
    this.past.push(this.now);
    this.go(step);
  }

  // -- Selection ------------------------------------------------------------

  select(keys: Iterable<ThingKey>): void {
    const selection = this.existing(this.map, keys);
    if (sameKeys(selection, this.selection)) return;
    this.now = { ...this.now, selection };
    this.tell({ map: false, selection: true, setting: false });
  }

  /** Adds what is not selected, and takes out what is. */
  toggle(keys: Iterable<ThingKey>): void {
    const wanted = new Set(keys);
    this.select(together(without(this.selection, wanted), without(wanted, this.selection)));
  }

  selectAll(): void {
    this.select([...thingsOf(this.map).keys()].filter((key) => !this.hiddenKeys.has(key) && !this.lockedKeys.has(key)));
  }

  // -- Settings of the editor, not of the map ------------------------------

  /** Hidden things are not drawn and can not be clicked. They are still in the map and in the game. */
  hide(keys: Iterable<ThingKey>, isHidden: boolean): void {
    const wanted = new Set(keys);
    this.hiddenKeys = isHidden ? together(this.hiddenKeys, wanted) : without(this.hiddenKeys, wanted);
    if (isHidden) this.now = { ...this.now, selection: without(this.selection, wanted) };
    this.tell({ map: false, selection: isHidden, setting: true });
  }

  /** Locked things can not be clicked, moved or deleted. */
  lock(keys: Iterable<ThingKey>, isLocked: boolean): void {
    const wanted = new Set(keys);
    this.lockedKeys = isLocked ? together(this.lockedKeys, wanted) : without(this.lockedKeys, wanted);
    this.tell({ map: false, selection: false, setting: true });
  }

  /** Steps through the sizes of the grid. */
  stepGrid(by: number): void {
    const next = Math.max(0, Math.min(GRID_SIZES.length - 1, this.gridIndex + by));
    if (next === this.gridIndex) return;
    this.gridIndex = next;
    this.tell({ map: false, selection: false, setting: true });
  }

  setGrid(size: number): void {
    const index = GRID_SIZES.findIndex((entry) => entry === size);
    if (index >= 0) this.stepGrid(index - this.gridIndex);
  }

  // -- Inside ---------------------------------------------------------------

  private endDrag(): void {
    const start = this.dragStart;
    if (start === null) return;
    this.dragStart = null;
    if (this.now.map === start.map) this.now = start;
    else this.advance(this.now, start);
    // The picture has put things off until now.
    this.tell({ map: true, selection: false, setting: false });
  }

  private advance(step: Step, before: Step | null): void {
    const { selection } = this;
    if (before !== null) this.past.push(before);
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = [];
    this.now = step;
    this.tell({ map: true, selection: !sameKeys(selection, step.selection), setting: false });
  }

  private go(step: Step): void {
    this.now = step;
    this.tell({ map: true, selection: true, setting: false });
  }

  private existing(map: MapFile, keys: Iterable<ThingKey>): ReadonlySet<ThingKey> {
    const things = thingsOf(map);
    return new Set([...keys].filter((key) => things.has(key)));
  }

  private tell(change: EditorChange): void {
    for (const listener of this.listeners) listener(change);
  }
}
