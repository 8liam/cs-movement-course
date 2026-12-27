import { boxCorners } from '../geometry/convex';
import { thingBounds } from '../editor/bounds';
import type { ThingKey } from '../editor/editor.types';
import { together } from '../editor/key-sets';
import type { Hit } from '../editor/pick';
import { pointOn } from '../editor/pick';
import { thingsOf } from '../editor/things';
import type { Spot } from './camera';
import { gapBetween } from './handle-shapes';
import { onPlane, planeFor, startMove } from './moving';
import type { Pen } from './pen';
import type { Dragging, Handle, Pointer, Tool, ToolContext, ToolFactory } from './tool.types';
import { COLOURS, DRAG_START, HANDLE, NOTE_ABOVE, SAME_SPOT, SELECT_TOOL, TOOL_TEXT } from './view.config';

function isZone({ thing }: Hit): boolean {
  return thing.kind === 'zone';
}

/** What a click means first: what is solid, then the zones around it. A name that was clicked beats both. */
function clickOrder(hits: readonly Hit[], named: ThingKey | null): ThingKey[] {
  const order = [...hits.filter((hit) => !isZone(hit)), ...hits.filter(isZone)].map(({ key }) => key);
  return named === null ? order : [named, ...order.filter((key) => key !== named)];
}

/** The one that is grabbed at a spot. */
export function closestHandle(handles: readonly Handle[], spot: Spot): Handle | null {
  let best: Handle | null = null;
  for (const handle of handles) {
    if (handle.distance(spot) <= HANDLE.reach && (best === null || handle.rank > best.rank)) best = handle;
  }
  return best;
}

/** Clicks select, a drag over nothing selects what is inside, and what is selected can be pulled. */
class SelectTool implements Tool {
  readonly id = SELECT_TOOL;
  readonly name = TOOL_TEXT.select;
  private readonly context: ToolContext;
  private readonly handles: () => readonly Handle[];
  private hot: Handle | null = null;
  private box: { readonly from: Spot; to: Spot } | null = null;
  private lastClick: { readonly spot: Spot; readonly key: ThingKey } | null = null;
  private isPulling = false;
  private pointer: Spot | null = null;

  constructor(context: ToolContext, handles: () => readonly Handle[]) {
    this.context = context;
    this.handles = handles;
  }

  hint(): string {
    if (this.box !== null) return TOOL_TEXT.boxHint;
    if (this.hot !== null) return this.hot.name;
    return this.context.editor.selection.size === 0 ? TOOL_TEXT.selectHint : TOOL_TEXT.selectedHint;
  }

  press(pointer: Pointer): Dragging {
    const handle = pointer.isAdding ? null : closestHandle(this.handles(), pointer);
    this.hot = handle;
    if (handle !== null) return this.pullOrClick(handle, pointer);
    return this.clickOrDrag(pointer);
  }

  hover(pointer: Pointer | null): string {
    const { context } = this;
    this.pointer = pointer;
    this.hot = pointer === null ? null : closestHandle(this.handles(), pointer);
    if (pointer === null || this.hot !== null) {
      context.highlight(null);
      return this.hot?.cursor ?? 'default';
    }
    const [key = null] = clickOrder(context.hitsAt(pointer), context.nameAt(pointer));
    context.highlight(key);
    return key !== null && context.editor.unlocked().has(key) ? 'move' : 'default';
  }

  key({ code }: KeyboardEvent): boolean {
    const { editor } = this.context;
    if (code !== 'Escape' || editor.selection.size === 0) return false;
    editor.select([]);
    return true;
  }

  draw(pen: Pen): void {
    const { hot } = this;
    for (const handle of this.handles().toSorted((a, b) => a.rank - b.rank)) {
      // While one is pulled, the others are only in the way.
      if (!this.isPulling || handle.id === hot?.id) handle.draw(pen, handle.id === hot?.id);
    }
    if (hot?.label !== undefined && this.pointer !== null && !this.isPulling) {
      pen.note({ x: this.pointer.x, y: this.pointer.y - NOTE_ABOVE }, hot.label, COLOURS.ink);
    }
    if (this.box === null) return;
    const { from, to } = this.box;
    const corners = [from, { x: to.x, y: from.y }, to, { x: from.x, y: to.y }];
    pen.area(corners, COLOURS.selected, 0.1);
    pen.path(corners, { colour: COLOURS.selected, width: 1 }, true);
  }

  stop(): void {
    this.hot = null;
    this.context.highlight(null);
  }

  private pull(dragging: Dragging): Dragging {
    this.isPulling = true;
    this.context.highlight(null);
    const done = (finish: () => void) => () => {
      this.isPulling = false;
      finish();
    };
    return { ...dragging, end: done(dragging.end), cancel: done(dragging.cancel) };
  }

  /** A handle that is not pulled lets the click through to something that is not selected yet, or nobody could select what is behind it. */
  private pullOrClick(handle: Handle, start: Pointer): Dragging {
    const pulling = this.pull(handle.grab(start));
    let isPulled = false;
    return {
      ...pulling,
      move: (pointer) => {
        isPulled ||= gapBetween(start, pointer) >= DRAG_START;
        if (isPulled) pulling.move(pointer);
      },
      end: () => {
        if (isPulled) {
          pulling.end();
          return;
        }
        pulling.cancel();
        const [key] = clickOrder(this.context.hitsAt(start), this.context.nameAt(start));
        if (key !== undefined && !this.context.editor.selection.has(key)) this.click(start);
      },
    };
  }

  /** Nobody knows yet which of the two it will be. */
  private clickOrDrag(start: Pointer): Dragging {
    let going: Dragging | null = null;
    return {
      move: (pointer) => {
        if (going === null && gapBetween(start, pointer) < DRAG_START) return;
        going ??= this.dragFrom(start);
        going.move(pointer);
      },
      end: () => {
        if (going === null) this.click(start);
        else going.end();
      },
      cancel: () => going?.cancel(),
      note: () => going?.note?.() ?? '',
    };
  }

  private dragFrom(start: Pointer): Dragging {
    const { context } = this;
    const { editor, camera } = context;
    const movable = editor.unlocked();
    const grabbed = start.isAdding ? undefined : context.hitsAt(start).find(({ key }) => movable.has(key));
    if (grabbed === undefined) return this.boxFrom(start);
    // A flat view shows no depth, and what was hit is counted from far outside of the map there.
    const on = camera.isFlat ? start.ray.from : pointOn(start.ray, grabbed.distance);
    return this.pull(startMove(context, onPlane(start, on, planeFor(camera, start.ray.along)), grabbed.key));
  }

  private boxFrom(start: Pointer): Dragging {
    const { context } = this;
    const { editor } = context;
    this.box = { from: start, to: start };
    context.highlight(null);
    const close = (): void => {
      this.box = null;
      context.redraw();
    };
    return {
      move: ({ x, y }) => {
        this.box = { from: start, to: { x, y } };
        context.redraw();
      },
      end: () => {
        const inside = this.box === null ? [] : this.inside(this.box.from, this.box.to);
        editor.select(start.isAdding ? together(editor.selection, new Set(inside)) : inside);
        close();
      },
      cancel: close,
    };
  }

  /** What is wholly inside a box on the screen. */
  private inside(a: Spot, b: Spot): ThingKey[] {
    const { editor: { map, hidden, locked }, camera } = this.context;
    const [left, right] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
    const [top, bottom] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    return [...thingsOf(map)].flatMap(([key, thing]) => {
      if (hidden.has(key) || locked.has(key)) return [];
      const isInside = boxCorners(thingBounds(thing)).every((corner) => {
        const spot = camera.project(corner);
        return spot !== null && spot.x >= left && spot.x <= right && spot.y >= top && spot.y <= bottom;
      });
      return isInside ? [key] : [];
    });
  }

  private click(spot: Pointer): void {
    const { context, lastClick } = this;
    const { editor } = context;
    const order = clickOrder(context.hitsAt(spot), context.nameAt(spot));
    const [first] = order;
    if (first === undefined) {
      this.lastClick = null;
      if (!spot.isAdding) editor.select([]);
      return;
    }
    if (spot.isAdding) {
      editor.toggle([first]);
      return;
    }
    // Again in the same place: the next one behind it.
    const isAgain = lastClick !== null && gapBetween(lastClick.spot, spot) <= SAME_SPOT && editor.selection.size === 1 && editor.selection.has(lastClick.key);
    const key = isAgain ? (order[(order.indexOf(lastClick.key) + 1) % order.length] ?? first) : first;
    this.lastClick = { spot, key };
    editor.select([key]);
  }
}

export const selectTool: ToolFactory = (context, handles) => new SelectTool(context, handles);
