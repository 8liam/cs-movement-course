import type { Box, Point } from '../geometry/geometry.types';
import { turnerOf } from '../geometry/turn';
import { add } from '../geometry/vector';
import { boundsOfAll, middleOf, thingBounds } from '../editor/bounds';
import type { Axis, Thing } from '../editor/editor.types';
import { isCovered } from '../editor/pick';
import { keyOf, thingsOf } from '../editor/things';
import type { MapFile } from '../map-file/map-file.types';
import type { FlatMode, Spot } from './camera';
import { fallHeight } from './markers';
import { outlineOf } from './outline';
import type { Segment } from './outline';
import type { Pen } from './pen';
import type { Layer } from './tool.types';
import { BELONG_DASH, COLOURS, GRID_LINES, LOOK_ARROW, MOST_NAMES, OUTLINE } from './view.config';

/** The axes that run to the right and up in each flat view. */
const FLAT_AXES = { top: [0, 2], front: [0, 1], side: [2, 1] } as const satisfies Record<FlatMode, readonly [Axis, Axis]>;

function at(axis: Axis, value: number, on: Point): Point {
  return [axis === 0 ? value : on[0], axis === 1 ? value : on[1], axis === 2 ? value : on[2]];
}

/** The lines of the grid, in the views without perspective. Where they would be too close, only some are drawn. */
export const gridLayer: Layer = {
  id: 'grid',
  draw: (pen, { editor, camera }) => {
    if (camera.mode === 'free') return;
    const { width, height } = camera.size;
    let step = editor.grid;
    while (step / camera.unitsPerPixel(0) < GRID_LINES.least) step *= 2;
    const [corner, opposite] = [camera.rayAt({ x: 0, y: 0 }).from, camera.rayAt({ x: width, y: height }).from];
    const lines = { weak: new Array<Segment>(), strong: new Array<Segment>(), middle: new Array<Segment>() };
    for (const [index, axis] of FLAT_AXES[camera.mode].entries()) {
      const across = FLAT_AXES[camera.mode][1 - index] ?? 0;
      const [low, high] = [Math.min(corner[axis], opposite[axis]), Math.max(corner[axis], opposite[axis])];
      for (let count = Math.ceil(low / step); count * step <= high; count++) {
        const kind = count === 0 ? 'middle' : count % GRID_LINES.strongEvery === 0 ? 'strong' : 'weak';
        const from = at(axis, count * step, corner);
        lines[kind].push([from, at(across, opposite[across], from)]);
      }
    }
    for (const kind of ['weak', 'strong', 'middle'] as const) pen.lines(lines[kind], { colour: COLOURS.ink, width: 1, cover: GRID_LINES[kind] });
  },
};

/** The way a player looks who starts there. */
function lookArrow(pen: Pen, thing: Extract<Thing, { readonly kind: 'spawn' }>): void {
  const { at: feet, yaw } = thing.item;
  const { length, head, height } = LOOK_ARROW;
  const turn = turnerOf(yaw);
  const point = (aside: number, ahead: number): Point => add(add(feet, [0, height, 0]), turn([aside, 0, -ahead]));
  const tip = point(0, length);
  const colour = thing.stage === undefined ? COLOURS.spawn : COLOURS.zones.stage;
  pen.lines([[point(0, 0), tip], [tip, point(head / 2, length - head)], [tip, point(-head / 2, length - head)]], { colour, width: 2.5 });
}

/** From a stage that is selected to the place where its falls go. */
function belongLine(pen: Pen, feet: Point, zone: Box): void {
  pen.line(middleOf(zone), add(feet, [0, LOOK_ARROW.height, 0]), { colour: COLOURS.zones.stage, width: 1.5, dash: BELONG_DASH });
}

export const spawnLayer: Layer = {
  id: 'spawns',
  draw: (pen, { editor: { map, hidden, selection }, camera }) => {
    let left = MOST_NAMES;
    for (const [key, thing] of thingsOf(map)) {
      if (thing.kind !== 'spawn' || hidden.has(key)) continue;
      const { stage, item } = thing;
      const isSelected = selection.has(key) || (stage !== undefined && selection.has(stage.id));
      if (stage !== undefined && isSelected) belongLine(pen, item.at, stage);
      const spot = camera.project(item.at);
      if (!isSelected && (spot === null || !isOnCanvas(spot, camera.size) || left-- <= 0)) continue;
      const middle = add(item.at, [0, LOOK_ARROW.height, 0]);
      // As with names: a wall in front of it hides it.
      if (!isSelected && !camera.isFlat && isCovered(map, camera.position, middle, (other) => hidden.has(other))) continue;
      lookArrow(pen, thing);
    }
  },
};

export const selectionLayer: Layer = {
  id: 'selection',
  draw: (pen, { editor }) => {
    const things = editor.selected();
    const stroke = { colour: COLOURS.selected, width: OUTLINE.selected };
    const isLocked = (thing: Thing): boolean => editor.locked.has(keyOf(thing));
    pen.lines(things.filter((thing) => !isLocked(thing)).flatMap(outlineOf), stroke);
    pen.lines(things.filter(isLocked).flatMap(outlineOf), { ...stroke, cover: OUTLINE.locked });
  },
};

/** Over the middle of a thing. */
export function nameSpot(thing: Thing): Point {
  const { min, max } = thingBounds(thing);
  return [(min[0] + max[0]) / 2, max[1], (min[2] + max[2]) / 2];
}

/** Where the name of the fall height stands: in the middle of the map. */
export function fallSpot(map: MapFile): Point {
  const box = boundsOfAll(thingsOf(map).values());
  const [x, , z] = box === null ? map.spawn.at : middleOf(box);
  return [x, fallHeight(map), z];
}

export function isOnCanvas({ x, y }: Spot, { width, height }: { readonly width: number; readonly height: number }): boolean {
  return x > 0 && y > 0 && x < width && y < height;
}

export const BASE_LAYERS: readonly Layer[] = [gridLayer, spawnLayer, selectionLayer];
