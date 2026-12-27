import { boxCorners } from '../geometry/convex';
import type { Box, Point } from '../geometry/geometry.types';
import { laidPart, signCorners, thingBounds } from '../editor/bounds';
import type { Thing } from '../editor/editor.types';
import type { MapPart } from '../map-file/map-file.types';

export type Segment = readonly [Point, Point];

const KNOWN = new WeakMap<MapPart, readonly Segment[]>();
/** An edge between two pieces of one part has more faces than this, and is not an edge of the part. */
const MOST_FACES = 2;
/** Of the parts of a unit that corners are compared in. */
const SAME = 64;

function nameOf([x, y, z]: Point): string {
  return `${Math.round(x * SAME)} ${Math.round(y * SAME)} ${Math.round(z * SAME)}`;
}

function* pairs(points: readonly Point[]): Generator<Segment> {
  for (const [index, from] of points.entries()) yield [from, points[(index + 1) % points.length] ?? from];
}

/** The edges of a part that can be seen, without those between the pieces a bend or stairs are made of. */
function partEdges(part: MapPart): readonly Segment[] {
  const known = KNOWN.get(part);
  if (known !== undefined) return known;
  const edges = new Map<string, { readonly segment: Segment; faces: number }>();
  const { laid: { solids, ladders, water } } = laidPart(part);
  for (const { faces } of [...solids, ...ladders, ...water]) {
    for (const { points } of faces) {
      for (const segment of pairs(points)) {
        const [a, b] = [nameOf(segment[0]), nameOf(segment[1])];
        const name = a < b ? `${a} ${b}` : `${b} ${a}`;
        const edge = edges.get(name);
        if (edge === undefined) edges.set(name, { segment, faces: 1 });
        else edge.faces++;
      }
    }
  }
  const segments = [...edges.values()].filter(({ faces }) => faces <= MOST_FACES).map(({ segment }) => segment);
  KNOWN.set(part, segments);
  return segments;
}

export function boxEdges(box: Box): readonly Segment[] {
  const corners = boxCorners(box);
  const edges: Segment[] = [];
  for (const [index, from] of corners.entries()) {
    for (const to of corners.slice(index + 1)) {
      if (from.filter((value, axis) => value !== to[axis]).length === 1) edges.push([from, to]);
    }
  }
  return edges;
}

/** The lines around something. */
export function outlineOf(thing: Thing): readonly Segment[] {
  if (thing.kind === 'part') return partEdges(thing.item);
  if (thing.kind === 'sign') return [...pairs(signCorners(thing.item))];
  return boxEdges(thingBounds(thing));
}
