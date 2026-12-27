import { LIMITS } from '../map-file/map-file.config';
import { CORNER_STEPS, CORNER_TEXT } from './corner-choice.config';
import type { EditResult } from './editor.types';
import { addCorner, cornerSpot, removeCorners, standingHull, topSide } from './hull-shape';
import type { HullPart } from './hull-shape';
import { without, together } from './key-sets';
import type { MapEditor } from './map-editor';
import { perEditor } from './per-editor';
import { plainReason } from './reason';
import { withThings } from './things';

const NONE: ReadonlySet<number> = new Set();

/** Which corners of the selected free shape are chosen, and what can be done with them. */
export class CornerChoice {
  private readonly editor: MapEditor;
  private readonly listeners = new Set<() => void>();
  /** Corners of another shape than the one that is selected now do not count. */
  private chosen: { readonly id: string; readonly corners: ReadonlySet<number> } = { id: '', corners: NONE };

  constructor(editor: MapEditor) {
    this.editor = editor;
  }

  /** The one free shape that is selected and can be changed, or null. */
  get part(): HullPart | null {
    const { editor } = this;
    const [thing] = editor.movable();
    return editor.selection.size === 1 && thing?.kind === 'part' && thing.item.type === 'hull' ? thing.item : null;
  }

  get corners(): ReadonlySet<number> {
    const { part, chosen } = this;
    if (part === null || part.id !== chosen.id) return NONE;
    // Undo can take away the last ones.
    return [...chosen.corners].every((corner) => corner < part.points.length) ? chosen.corners : NONE;
  }

  /** The one corner that is chosen, or null for none and for several. */
  get only(): number | null {
    const [corner, another] = this.corners;
    return corner === undefined || another !== undefined ? null : corner;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  choose(corners: Iterable<number>): void {
    this.chosen = { id: this.part?.id ?? '', corners: new Set(corners) };
    for (const listener of this.listeners) listener();
  }

  /** Adds those that are not chosen. When all of them are, it takes them out. */
  toggle(corners: ReadonlySet<number>): void {
    const isIn = [...corners].every((corner) => this.corners.has(corner));
    this.choose(isIn ? without(this.corners, corners) : together(this.corners, corners));
  }

  /** Puts a new corner over the chosen ones, or over the top of the shape. It is the chosen one after that. */
  add(): EditResult {
    const { part, editor } = this;
    if (part === null) return { ok: false, message: CORNER_TEXT.noShape };
    if (part.points.length >= LIMITS.corners.max) return { ok: false, message: CORNER_TEXT.most(LIMITS.corners.max) };
    const shape = standingHull(part);
    const spot = cornerSpot(shape, this.corners.size > 0 ? [...this.corners] : topSide(shape), editor.grid);
    const result = this.put(CORNER_STEPS.add, part, addCorner(part, spot));
    if (result.ok) this.choose([part.points.length]);
    return result;
  }

  remove(): EditResult {
    const { part, corners } = this;
    if (part === null) return { ok: false, message: CORNER_TEXT.noShape };
    if (corners.size === 0) return { ok: false, message: CORNER_TEXT.noCorner };
    if (part.points.length - corners.size < LIMITS.corners.min) return { ok: false, message: CORNER_TEXT.least(LIMITS.corners.min) };
    const result = this.put(CORNER_STEPS.remove, part, removeCorners(part, corners));
    if (result.ok) this.choose([]);
    return result;
  }

  private put(label: string, before: HullPart, item: HullPart): EditResult {
    const result = this.editor.change(label, (map) => ({ map: withThings(map, [{ kind: 'part', item }]) }));
    return result.ok ? result : { ok: false, message: plainReason(result.message, before) };
  }
}

/** The one of this editor. The corner tool, its panel and its commands share it. */
export const cornerChoice = perEditor((editor) => new CornerChoice(editor));
