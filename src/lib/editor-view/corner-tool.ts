import type { Point } from '../geometry/geometry.types';
import { add, average, dot, subtract } from '../geometry/vector';
import { cornerChoice } from '../editor/corner-choice';
import type { CornerChoice } from '../editor/corner-choice';
import { CORNER_STEPS } from '../editor/corner-choice.config';
import { furthest, slide } from '../editor/exact';
import { mainWay, moveCorners, standingHull } from '../editor/hull-shape';
import type { HullPart, HullSide, StandingHull } from '../editor/hull-shape';
import { pointOn } from '../editor/pick';
import { plainReason } from '../editor/reason';
import { withThings } from '../editor/things';
import { distanceToLine, isInside } from './aim';
import type { Spot } from './camera';
import { CORNER_SIZES, CORNER_TOOL, CORNER_TOOL_TEXT, FREE_CORNER_STEP, MOST_NUMBERS, SIDE_COVER } from './corner-tool.config';
import { gapBetween, spotsOf } from './handle-shapes';
import { movesAround } from './move-handles';
import { alongAxis, onPlane, planeFor } from './moving';
import { movedText, pointText } from './numbers';
import type { Pen } from './pen';
import { closestHandle } from './select-tool';
import type { Dragging, Handle, Pointer, Tool, ToolContext, ToolFactory } from './tool.types';
import { COLOURS, DRAG_START, HANDLE, NOTE_ABOVE } from './view.config';

type WantedBy = (pointer: Pointer) => Point | null;

/** A corner, an edge or a side under the pointer. */
interface Target {
  readonly kind: 'corner' | 'edge' | 'side';
  readonly corners: ReadonlySet<number>;
  /** Where it is held. */
  readonly on: Point;
  readonly name: string;
  /** Only for a side, which goes out and in and nowhere else. */
  readonly way?: Point;
}

const STAY: Point = [0, 0, 0];

function onlyAxis(by: Point): number | null {
  const axes = by.flatMap((value, axis) => (value === 0 ? [] : [axis]));
  return axes.length === 1 ? (axes[0] ?? null) : null;
}

/** Corners of one free shape, one by one: grabbing, choosing, moving and taking them away. */
class CornerTool implements Tool {
  readonly id = CORNER_TOOL;
  readonly name = CORNER_TOOL_TEXT.name;
  private readonly context: ToolContext;
  private readonly choice: CornerChoice;
  private hot: { readonly target: Target; readonly at: Spot } | null = null;
  private hotArrow: Handle | null = null;
  private isPulling = false;

  constructor(context: ToolContext) {
    this.context = context;
    this.choice = cornerChoice(context.editor);
    this.choice.subscribe(context.redraw);
  }

  hint(): string {
    if (this.choice.part === null) return CORNER_TOOL_TEXT.noShape;
    if (this.hotArrow !== null) return this.hotArrow.name;
    return this.choice.corners.size > 0 ? CORNER_TOOL_TEXT.chosen : CORNER_TOOL_TEXT.hint;
  }

  press(pointer: Pointer): Dragging | null {
    const { part, choice } = this;
    if (part === null) {
      this.pickShape(pointer);
      return null;
    }
    const arrow = pointer.isAdding ? null : closestHandle(this.arrows(), pointer);
    this.hotArrow = arrow;
    if (arrow !== null) return this.pull(arrow.grab(pointer));
    const target = this.targetAt(pointer);
    if (target === null) {
      if (!this.pickShape(pointer) && !pointer.isAdding) choice.choose([]);
      return null;
    }
    return this.clickOrDrag(pointer, part, target);
  }

  hover(pointer: Pointer | null): string {
    const { context, part } = this;
    this.hotArrow = pointer === null || part === null ? null : closestHandle(this.arrows(), pointer);
    const target = pointer === null || part === null || this.hotArrow !== null ? null : this.targetAt(pointer);
    this.hot = target === null || pointer === null ? null : { target, at: pointer };
    const other = target === null && this.hotArrow === null && pointer !== null ? this.shapeAt(pointer) : null;
    context.highlight(other);
    if (this.hotArrow !== null) return this.hotArrow.cursor ?? 'move';
    return target !== null ? 'move' : other !== null ? 'pointer' : 'default';
  }

  key({ code }: KeyboardEvent): boolean {
    const { choice, context } = this;
    if (code === 'Escape') {
      if (choice.corners.size > 0) choice.choose([]);
      else context.useTool();
      return true;
    }
    // Without a corner that is chosen these would take away the whole shape, which nobody means here.
    if (choice.part === null || (code !== 'Delete' && code !== 'Backspace')) return false;
    const result = choice.remove();
    if (!result.ok) context.say(result.message);
    return true;
  }

  draw(pen: Pen): void {
    const { part, choice, hot } = this;
    if (part === null) return;
    const { camera } = this.context;
    const shape = standingHull(part);
    const isHot = (corner: number): boolean => !this.isPulling && hot?.target.corners.has(corner) === true;
    for (const side of shape.sides) {
      const spots = this.isSeen(side) ? spotsOf(camera, side.corners.flatMap((corner) => this.cornerOf(shape, corner))) : null;
      if (spots === null) continue;
      if (hot?.target.kind === 'side' && side.corners.every(isHot)) pen.area(spots, COLOURS.shape, SIDE_COVER.hot);
      else if (side.corners.every((corner) => choice.corners.has(corner))) pen.area(spots, COLOURS.shape, SIDE_COVER.chosen);
    }
    pen.lines(shape.edges.flatMap(([from, to]): (readonly [Point, Point])[] => this.pairOf(shape, from, to)), { colour: COLOURS.shape, width: 2 });
    if (hot?.target.kind === 'edge' && !this.isPulling) {
      const [from = 0, to = 0] = hot.target.corners;
      pen.lines(this.pairOf(shape, from, to), { colour: COLOURS.shape, width: 5 });
    }
    const front = this.inFront(shape);
    for (const [corner, at] of shape.corners.entries()) {
      const spot = camera.project(at);
      if (spot === null) continue;
      const isChosen = choice.corners.has(corner);
      pen.dot(spot, front.has(corner) || isChosen ? CORNER_SIZES.dot : CORNER_SIZES.dotBehind, COLOURS.shape, isChosen || isHot(corner));
      if (isChosen && choice.corners.size <= MOST_NUMBERS) pen.letter({ x: spot.x - 14, y: spot.y + 15 }, String(corner + 1), COLOURS.shape);
    }
    for (const arrow of this.arrows()) if (!this.isPulling || arrow.id === this.hotArrow?.id) arrow.draw(pen, arrow.id === this.hotArrow?.id);
    if (hot !== null && !this.isPulling) pen.note({ x: hot.at.x, y: hot.at.y - NOTE_ABOVE }, hot.target.name, COLOURS.ink);
  }

  /** Whoever shows which corners are chosen hears that it goes on, and when it is over. */
  start(): void {
    this.choice.choose(this.choice.corners);
  }

  stop(): void {
    this.hot = null;
    this.hotArrow = null;
    this.choice.choose([]);
    this.context.highlight(null);
  }

  private get part(): HullPart | null {
    return this.choice.part;
  }

  // -- What is where ----------------------------------------------------------

  private cornerOf(shape: StandingHull, corner: number): readonly Point[] {
    const at = shape.corners[corner];
    return at === undefined ? [] : [at];
  }

  private pairOf(shape: StandingHull, from: number, to: number): (readonly [Point, Point])[] {
    const [a, b] = [shape.corners[from], shape.corners[to]];
    return a === undefined || b === undefined ? [] : [[a, b]];
  }

  private isSeen({ normal, middle }: HullSide): boolean {
    const { camera } = this.context;
    return camera.isFlat ? dot(normal, camera.axes().ahead) < 0 : dot(normal, subtract(camera.position, middle)) > 0;
  }

  /** Corners of sides that look at the camera. */
  private inFront(shape: StandingHull): ReadonlySet<number> {
    return new Set(shape.sides.filter((side) => this.isSeen(side)).flatMap(({ corners }) => corners));
  }

  private targetAt(pointer: Spot): Target | null {
    const { part, context: { camera } } = this;
    if (part === null) return null;
    const shape = standingHull(part);
    const front = this.inFront(shape);
    let best: { readonly target: Target; readonly gap: number } | null = null;
    const offer = (target: Target, gap: number, reach: number, isFront: boolean): void => {
      // What is behind the shape can be grabbed as well, but what is in front comes first.
      const score = gap + (isFront ? 0 : reach);
      if (gap <= reach && (best === null || score < best.gap)) best = { target, gap: score };
    };
    for (const [corner, on] of shape.corners.entries()) {
      const spot = camera.project(on);
      if (spot !== null) offer({ kind: 'corner', corners: new Set([corner]), on, name: CORNER_TOOL_TEXT.corner(corner + 1) }, gapBetween(pointer, spot), HANDLE.reach, front.has(corner));
    }
    const found = (): Target | null => best?.target ?? null;
    if (best !== null) return found();
    for (const [from, to] of shape.edges) {
      const ends = this.pairOf(shape, from, to)[0];
      const spots = ends === undefined ? null : spotsOf(camera, ends);
      const [a, b] = spots ?? [];
      if (ends === undefined || a === undefined || b === undefined) continue;
      const target: Target = { kind: 'edge', corners: new Set([from, to]), on: average(ends), name: CORNER_TOOL_TEXT.edge };
      offer(target, distanceToLine(pointer, a, b), CORNER_SIZES.edgeReach, front.has(from) && front.has(to));
    }
    if (best !== null) return found();
    for (const side of shape.sides) {
      if (!this.isSeen(side)) continue;
      const spots = spotsOf(camera, side.corners.flatMap((corner) => this.cornerOf(shape, corner)));
      if (spots !== null && isInside(pointer, spots)) {
        return { kind: 'side', corners: new Set(side.corners), on: side.middle, name: CORNER_TOOL_TEXT.side, way: mainWay(side.normal).way };
      }
    }
    return null;
  }

  /** Another free shape under the pointer. */
  private shapeAt(spot: Spot): string | null {
    const [hit] = this.context.hitsAt(spot).filter(({ thing }) => thing.kind === 'part');
    return hit?.thing.kind === 'part' && hit.thing.item.type === 'hull' && hit.key !== this.part?.id ? hit.key : null;
  }

  private pickShape(spot: Spot): boolean {
    const key = this.shapeAt(spot);
    if (key !== null) this.context.editor.select([key]);
    return key !== null;
  }

  private arrows(): readonly Handle[] {
    const { choice, context, part } = this;
    if (part === null || choice.corners.size === 0) return [];
    const { corners } = standingHull(part);
    const chosen = corners.filter((_, corner) => choice.corners.has(corner));
    const at = average(chosen);
    const spot = context.camera.project(at);
    if (spot === null) return [];
    const centre = { at, spot, half: STAY, units: context.camera.unitsPerPixel(spot.depth) };
    return movesAround(context, centre, (wantedBy) => this.move(part, choice.corners, wantedBy));
  }

  // -- Moving -------------------------------------------------------------------

  private pull(dragging: Dragging): Dragging {
    this.isPulling = true;
    const done = (finish: () => void) => () => {
      this.isPulling = false;
      finish();
    };
    return { ...dragging, end: done(dragging.end), cancel: done(dragging.cancel) };
  }

  private clickOrDrag(start: Pointer, part: HullPart, target: Target): Dragging {
    const { choice, context: { camera } } = this;
    let going: Dragging | null = null;
    const begin = (): Dragging => {
      // What is grabbed goes along with the others only when it is one of them.
      if (![...target.corners].every((corner) => choice.corners.has(corner))) choice.choose(target.corners);
      // A flat view shows no depth, so any place on the line of sight is as good.
      const on = camera.isFlat ? pointOn(start.ray, 0) : target.on;
      const wantedBy = target.way === undefined || camera.isFlat ? onPlane(start, on, planeFor(camera, start.ray.along)) : alongAxis(start, target.on, target.way);
      return this.pull(this.move(part, choice.corners, wantedBy, [...target.corners][0]));
    };
    return {
      move: (pointer) => {
        if (going === null && gapBetween(start, pointer) < DRAG_START) return;
        going ??= begin();
        going.move(pointer);
      },
      end: () => {
        if (going !== null) going.end();
        else if (start.isAdding) choice.toggle(target.corners);
        else choice.choose(target.corners);
      },
      cancel: () => going?.cancel(),
      note: () => going?.note?.() ?? '',
    };
  }

  /** What is put on the grid is the corner `lead`, and the others go along. Those of a turned shape do not lie on it. */
  private move(part: HullPart, corners: ReadonlySet<number>, wantedBy: WantedBy, lead = [...corners][0] ?? 0): Dragging {
    const { editor, gridFor } = this.context;
    const anchor = part.yaw === undefined ? (part.points[lead] ?? STAY) : STAY;
    const drag = editor.startDrag(CORNER_STEPS.move);
    let by = STAY;
    let why: string | null = null;
    const show = (next: Point): boolean => {
      const isStill = next.every((value) => value === 0);
      const isFine = drag.update((map) => (isStill ? map : withThings(map, [{ kind: 'part', item: moveCorners(part, corners, next) }])));
      if (isFine) by = next;
      else why = drag.problem === null ? null : plainReason(drag.problem, part);
      return isFine;
    };
    return {
      move: (pointer) => {
        const wanted = wantedBy(pointer);
        if (wanted === null) return;
        const grid = gridFor(pointer);
        const next: Point = [slide(anchor[0], wanted[0], grid), slide(anchor[1], wanted[1], grid), slide(anchor[2], wanted[2], grid)];
        why = null;
        const axis = onlyAxis(next);
        if (show(next) || axis === null) return;
        // Along one axis it can go up to where it stops being a shape.
        const only = (amount: number): Point => [axis === 0 ? amount : 0, axis === 1 ? amount : 0, axis === 2 ? amount : 0];
        const reason = why;
        show(only(furthest(next[axis] ?? 0, grid ?? FREE_CORNER_STEP, (amount) => show(only(amount)))));
        why = reason;
      },
      end: drag.end,
      cancel: drag.cancel,
      note: () => {
        const at = corners.size === 1 ? standingHull(part).corners[lead] : undefined;
        const place = at === undefined ? '' : `${CORNER_TOOL_TEXT.corner(lead + 1)}: ${pointText(add(at, by))}\n`;
        return `${place}${movedText(by)}${why === null ? '' : `\n${why}`}`;
      },
    };
  }
}

export const cornerTool: ToolFactory = (context) => new CornerTool(context);
