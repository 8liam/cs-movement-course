import type { Box, Point } from '../geometry/geometry.types';
import type { MapZone } from '../map-file/map-file.types';
import type { Edit } from '../editor/editor.types';
import { ZONE_FIT, ZONE_SIZE } from '../editor/new-items.config';
import { addZone, boxOverFloor, boxStanding } from '../editor/zone-box';
import { ZONE_HEIGHTS } from '../editor/zone-box.config';
import { meetPlane } from './aim';
import { floorCorners, floorSpot, standingSpot } from './draw-spot';
import type { DrawSpot } from './draw-spot';
import { DRAWN_COVER, DRAW_REACH, DRAW_TEXT, USUALLY_ONE, ZONE_TOOL_TEXT } from './draw-tools.config';
import { gapBetween, spotsOf } from './handle-shapes';
import { sizeText } from './numbers';
import { boxEdges } from './outline';
import type { Pen } from './pen';
import type { Dragging, Pointer, Tool, ToolContext, ToolFactory } from './tool.types';
import { COLOURS, DRAG_START, STEP_NAMES, ZONE_NAMES, ZONE_TOOL } from './view.config';

type ZoneType = MapZone['type'];

/** Draws the box of one kind of zone: a drag over the floor, or a click for a usual one. */
class ZoneTool implements Tool {
  readonly id: string;
  readonly name: string;
  readonly isInBar = false;
  readonly needsZones = true;
  private readonly type: ZoneType;
  private readonly context: ToolContext;
  /** What a click would make now, or what is being drawn. */
  private shown: Box | null = null;

  constructor(context: ToolContext, type: ZoneType) {
    this.context = context;
    this.type = type;
    this.id = ZONE_TOOL + type;
    this.name = ZONE_NAMES[type];
  }

  hint(): string {
    return `${ZONE_TOOL_TEXT[this.type]} ${this.isUpright ? `${DRAW_TEXT.standing} ` : ''}${DRAW_TEXT.again}`;
  }

  hover(pointer: Pointer | null): string {
    this.shown = pointer === null ? null : this.usual(pointer, this.spotAt(pointer));
    return 'crosshair';
  }

  press(start: Pointer): Dragging | null {
    const { context } = this;
    const spot = this.spotAt(start);
    if (spot === null) return null;
    let last = start;
    let isDrawing = false;
    this.shown = this.usual(start, spot);
    // Only a picture while the hand moves. The map changes once, when it lets go.
    return {
      move: (pointer) => {
        last = pointer;
        if (!isDrawing && gapBetween(start, pointer) < DRAG_START) return;
        isDrawing = true;
        this.shown = this.drawn(spot, pointer) ?? this.shown;
        context.redraw();
      },
      end: () => {
        const { shown } = this;
        this.shown = null;
        if (shown !== null) this.finish(shown, last.isAdding);
      },
      cancel: () => {
        this.shown = null;
        context.redraw();
      },
      note: () => (this.shown === null ? '' : sizeText(this.shown)),
    };
  }

  key({ code }: KeyboardEvent): boolean {
    if (code !== 'Escape') return false;
    this.context.useTool();
    return true;
  }

  draw(pen: Pen): void {
    if (this.shown === null) return;
    const colour = COLOURS.zones[this.type];
    const floor = spotsOf(this.context.camera, floorCorners(this.shown));
    if (floor !== null) pen.area(floor, colour, DRAWN_COVER);
    pen.lines(boxEdges(this.shown), { colour, width: 2 });
  }

  stop(): void {
    this.shown = null;
  }

  private get isUpright(): boolean {
    const { mode } = this.context.camera;
    return mode === 'front' || mode === 'side';
  }

  private spotAt(pointer: Pointer): DrawSpot | null {
    if (this.isUpright) return standingSpot(this.context, pointer);
    // A reset over nothing catches who falls, so it lies under the course and not between the feet.
    return floorSpot(this.context, pointer, this.type === 'reset' ? ZONE_HEIGHTS.reset : null);
  }

  /** What a click makes: over a whole block, or as large as zones usually are. */
  private usual(pointer: Pointer, spot: DrawSpot | null): Box | null {
    if (spot === null) return null;
    const height = ZONE_HEIGHTS[this.type];
    const { near } = spot;
    const isWhole = (axis: 0 | 2): boolean => near !== null && near.max[axis] - near.min[axis] >= ZONE_FIT.least && near.max[axis] - near.min[axis] <= ZONE_FIT.most;
    if (near !== null && (spot.isOnTop || this.isUpright) && isWhole(0) && isWhole(2)) {
      return boxOverFloor({ from: [near.min[0], near.max[1], near.min[2]], to: [near.max[0], near.max[1], near.max[2]], grid: null, on: null }, height);
    }
    const [x, y, z] = spot.at;
    const half = ZONE_SIZE[0] / 2;
    return boxOverFloor({ from: [x - half, y, z - half], to: [x + half, y, z + half], grid: this.context.gridFor(pointer), on: null }, height);
  }

  private drawn({ at, near, isOnTop }: DrawSpot, pointer: Pointer): Box | null {
    const { context: { camera, gridFor }, isUpright } = this;
    const height = ZONE_HEIGHTS[this.type];
    const grid = gridFor(pointer);
    if (isUpright) {
      const [across, along] = camera.mode === 'front' ? ([0, 2] as const) : ([2, 0] as const);
      const depth = near === null ? ([at[along] - ZONE_SIZE[2] / 2, at[along] + ZONE_SIZE[2] / 2] as const) : ([near.min[along], near.max[along]] as const);
      return boxStanding({ from: at, to: pointer.ray.from, grid, on: near }, across, depth, height);
    }
    const to = this.onGround(pointer, at);
    return to === null ? null : boxOverFloor({ from: at, to, grid, on: isOnTop ? near : null }, height);
  }

  /** Null over the horizon and behind the camera. */
  private onGround({ ray }: Pointer, on: Point): Point | null {
    const to = meetPlane(ray, on, [0, 1, 0]);
    if (to === null || this.context.camera.isFlat) return to;
    const isAhead = (on[1] - ray.from[1]) * ray.along[1] > 0;
    return isAhead && Math.hypot(to[0] - on[0], to[2] - on[2]) <= DRAW_REACH ? to : null;
  }

  private finish(box: Box, isGoingOn: boolean): void {
    const { context, type } = this;
    const { editor } = context;
    const result = editor.change(STEP_NAMES.add(ZONE_NAMES[type].toLowerCase()), (map): Edit => addZone(map, type, box));
    if (!result.ok) {
      context.say(result.message);
      return;
    }
    const count = editor.map.zones.filter((zone) => zone.type === type).length;
    context.say(USUALLY_ONE.includes(type) && count > 1 ? DRAW_TEXT.several(count, type) : DRAW_TEXT.height);
    if (!isGoingOn) context.useTool();
  }
}

function zoneTool(type: ZoneType): ToolFactory {
  return (context) => new ZoneTool(context, type);
}

/** One for each kind of zone. Their ids are `zone-start` and so on. */
export const zoneTools: readonly ToolFactory[] = (['start', 'stage', 'finish', 'reset'] as const).map(zoneTool);
