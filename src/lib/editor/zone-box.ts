import type { Box, Point } from '../geometry/geometry.types';
import type { MapFile, MapZone } from '../map-file/map-file.types';
import type { Edit } from './editor.types';
import { plus, snap, tidy } from './exact';
import { IdSource } from './new-id';
import { spawnFor } from './stages';
import { EDGE_PULL, LEAST_SIDE } from './zone-box.config';

type Range = readonly [low: number, high: number];

/** What a hand has drawn. */
export interface Drawing {
  readonly from: Point;
  readonly to: Point;
  /** The size of the grid, or null while nothing snaps. */
  readonly grid: number | null;
  /** The block under it, whose edges pull. */
  readonly on: Box | null;
}

/** One side of what was drawn: on the grid, never empty, and on the edges of the block where it is close to them. */
function rangeOf({ from, to, grid, on }: Drawing, axis: 0 | 2): Range {
  const step = grid ?? LEAST_SIDE;
  const line = (value: number): number => (grid === null ? tidy(value) : snap(value, grid));
  let low = line(Math.min(from[axis], to[axis]));
  let high = line(Math.max(from[axis], to[axis]));
  if (on !== null && grid !== null) {
    const [start, end] = [on.min[axis], on.max[axis]];
    const reach = Math.min(EDGE_PULL.most, Math.max(grid, (end - start) * EDGE_PULL.part));
    if (Math.abs(low - start) <= reach) low = start;
    if (Math.abs(high - end) <= reach) high = end;
  }
  if (high - low >= step) return [low, high];
  // It grows the way the hand went.
  return to[axis] < from[axis] ? [plus(high, -step), high] : [low, plus(low, step)];
}

/** A box over a floor that was drawn from one corner to the other. */
export function boxOverFloor(drawing: Drawing, height: number): Box {
  const [x, z] = [rangeOf(drawing, 0), rangeOf(drawing, 2)];
  const floor = tidy(drawing.from[1]);
  return { min: [x[0], floor, z[0]], max: [x[1], plus(floor, height), z[1]] };
}

/**
 * A box that was drawn standing up, in a view from the front or the side. `across` is the axis that runs over
 * the screen, and along the other one it is as deep as `depth`. Who draws only a line gets the usual height.
 */
export function boxStanding(drawing: Drawing, across: 0 | 2, depth: Range, height: number): Box {
  const { from, to, grid, on } = drawing;
  const side = rangeOf(drawing, across);
  const step = grid ?? LEAST_SIDE;
  const line = (value: number): number => (grid === null ? tidy(value) : snap(value, grid));
  let low = line(Math.min(from[1], to[1]));
  let high = line(Math.max(from[1], to[1]));
  const isLine = high - low < step;
  const top = on?.max[1];
  if (top !== undefined && grid !== null && Math.abs(low - top) <= Math.max(grid, EDGE_PULL.most / 2)) low = top;
  if (isLine || high - low < step) high = plus(low, height);
  const [x, z] = across === 0 ? [side, depth] : [depth, side];
  return { min: [x[0], low, z[0]], max: [x[1], high, z[1]] };
}

/** The map with a new zone at the end. So a stage is the last one, and it gets its spawn. */
export function addZone(map: MapFile, type: MapZone['type'], { min, max }: Box): Edit {
  const ids = new IdSource(map);
  const id = type === 'stage' || type === 'reset' ? ids.next(type) : ids.keep(type);
  const zone: MapZone = type === 'stage' ? { id, type, min, max, spawn: spawnFor(map, { min, max }) } : { id, type, min, max };
  return { map: { ...map, zones: [...map.zones, zone] }, selection: [id] };
}
