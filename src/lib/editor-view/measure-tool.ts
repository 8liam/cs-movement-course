import type { Point } from '../geometry/geometry.types';
import { length, subtract } from '../geometry/vector';
import type { Spot } from './camera';
import { between, gapBetween } from './handle-shapes';
import { MEASURE_SIZES, MEASURE_TEXT, MEASURE_TOOL } from './measure-tool.config';
import { movedText, plain } from './numbers';
import type { Pen } from './pen';
import { snapPoint } from './snap-point';
import type { SnapPoint } from './snap-point';
import type { Dragging, Pointer, Tool, ToolContext, ToolFactory } from './tool.types';
import { COLOURS, DRAG_START, NOTE_ABOVE } from './view.config';

/** How far it is from one point to another: level, upright, and straight. */
export interface Measure {
  readonly across: number;
  readonly up: number;
  readonly total: number;
}

export function measure(from: Point, to: Point): Measure {
  const [x, y, z] = subtract(to, from);
  return { across: length([x, 0, z]), up: y, total: length([x, y, z]) };
}

/** Says how far it is. Whether somebody can jump that far is another question, and none that a ruler answers. */
class MeasureTool implements Tool {
  readonly id = MEASURE_TOOL;
  readonly name = MEASURE_TEXT.name;
  private readonly context: ToolContext;
  private from: SnapPoint | null = null;
  private to: SnapPoint | null = null;
  /** Both points are set, and the pointer changes nothing. */
  private isDone = false;
  private under: { readonly point: SnapPoint; readonly spot: Spot } | null = null;

  constructor(context: ToolContext) {
    this.context = context;
  }

  hint(): string {
    if (this.from === null) return MEASURE_TEXT.first;
    if (!this.isDone) return MEASURE_TEXT.second;
    return this.to === null ? MEASURE_TEXT.again : `${movedText(subtract(this.to.at, this.from.at))}. ${MEASURE_TEXT.again}`;
  }

  press(pointer: Pointer): Dragging {
    const isSecond = this.from !== null && !this.isDone;
    if (!isSecond) {
      this.clear();
      this.from = snapPoint(this.context, pointer, null);
    }
    this.follow(pointer);
    let last = pointer;
    return {
      move: (next) => {
        last = next;
        this.follow(next);
      },
      end: () => {
        // A click sets one point, and a drag sets both.
        if ((isSecond || gapBetween(pointer, last) >= DRAG_START) && this.to !== null) this.isDone = true;
      },
      cancel: () => this.clear(),
    };
  }

  hover(pointer: Pointer | null): string {
    if (pointer === null) this.under = null;
    else this.follow(pointer);
    return 'crosshair';
  }

  key({ code }: KeyboardEvent): boolean {
    if (code !== 'Escape') return false;
    if (this.from === null) this.context.useTool();
    else this.clear();
    return true;
  }

  draw(pen: Pen): void {
    const { from, to, under } = this;
    if (under !== null) this.mark(pen, under.point);
    if (from !== null) this.dot(pen, from.at);
    if (from !== null && to !== null) this.line(pen, from.at, to.at);
    if (under !== null && under.point.on !== 'surface' && (from === null || this.isDone)) {
      pen.note({ x: under.spot.x, y: under.spot.y - NOTE_ABOVE }, MEASURE_TEXT[under.point.on], COLOURS.ink);
    }
  }

  stop(): void {
    this.clear();
    this.under = null;
  }

  private clear(): void {
    this.from = null;
    this.to = null;
    this.isDone = false;
  }

  private follow(pointer: Pointer): void {
    const isMeasuring = this.from !== null && !this.isDone;
    const point = snapPoint(this.context, pointer, isMeasuring ? (this.from?.at ?? null) : null);
    this.under = point === null ? null : { point, spot: pointer };
    if (isMeasuring) this.to = point;
  }

  private dot(pen: Pen, at: Point): void {
    const spot = pen.camera.project(at);
    if (spot !== null) pen.dot(spot, MEASURE_SIZES.dot, COLOURS.shape, true);
  }

  /** A square around what it snaps to. */
  private mark(pen: Pen, { at, on }: SnapPoint): void {
    const spot = pen.camera.project(at);
    if (spot === null) return;
    if (on === 'surface') {
      pen.dot(spot, MEASURE_SIZES.dot - 1, COLOURS.shape, false);
      return;
    }
    const { ring } = MEASURE_SIZES;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x = 0, y = 0]) => ({ x: spot.x + x * ring, y: spot.y + y * ring }));
    pen.path(corners, { colour: COLOURS.paper, width: 5 }, true);
    pen.path(corners, { colour: COLOURS.shape, width: 2.5 }, true);
  }

  private line(pen: Pen, from: Point, to: Point): void {
    const { across, up, total } = measure(from, to);
    const corner: Point = [to[0], from[1], to[2]];
    const isStraight = across === 0 || up === 0;
    if (!isStraight) {
      pen.lines([[from, corner], [corner, to]], { colour: COLOURS.paper, width: 4, cover: 0.8 });
      pen.lines([[from, corner], [corner, to]], { colour: COLOURS.shape, width: 1.5, dash: [6, 4] });
    }
    pen.line(from, to, { colour: COLOURS.paper, width: 6, cover: 0.85 });
    pen.line(from, to, { colour: COLOURS.shape, width: 3 });
    this.dot(pen, to);
    const spot = pen.camera.project(between(from, to, 0.5));
    if (spot === null) return;
    const text = [MEASURE_TEXT.across(plain(across)), up < 0 ? MEASURE_TEXT.down(plain(-up)) : MEASURE_TEXT.up(plain(up)), MEASURE_TEXT.total(plain(total))].join('   ');
    pen.note({ x: spot.x, y: spot.y - NOTE_ABOVE }, text, COLOURS.shape);
  }
}

export const measureTool: ToolFactory = (context) => new MeasureTool(context);
