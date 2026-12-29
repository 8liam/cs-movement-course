import { World } from '@unsurf/cs-movement';
import { BufferAttribute, BufferGeometry } from 'three';
import type { Face, Point } from '../geometry/geometry.types';
import { average, cross, dot, length, scale, subtract } from '../geometry/vector';
import type { BuiltBooster, BuiltPlatform } from '../room/room.types';
import { toGeometry } from './mesh-data';
import { BOOSTER_LOOK, NO_EDGE } from './render.config';
import { glassData, isOpen, solidData } from './room-mesh';

/** Corners of boosters before they go to the graphics card. */
export interface BoosterData {
  readonly position: readonly number[];
  /** Along the push and across it, in units from the middle of the face. */
  readonly flow: readonly number[];
  /** To each of the four sides of the face. */
  readonly edges: readonly number[];
  /** 1 on a face that the push goes through, 0 on one that it runs along. */
  readonly through: readonly number[];
}

/** A platform where its way begins. Nothing around it counts, because it does not stay there. */
export function platformGeometry(platform: BuiltPlatform): BufferGeometry {
  const world = new World();
  world.solids.push(platform.brush);
  const pieces = { solids: [platform], ladders: [], world };
  const data = platform.surface === 'glass' ? glassData(pieces) : solidData(pieces);
  return toGeometry(data === null ? [] : [data]);
}

/** Which way the arrows on a face run, and the way across. */
function flowOn({ normal }: Face, push: Point): { readonly along: Point; readonly across: Point; readonly isThrough: boolean } {
  const flat = subtract(push, scale(normal, dot(push, normal)));
  const size = length(flat);
  const isThrough = size < BOOSTER_LOOK.leastRun;
  const side: Point = Math.abs(normal[1]) > 0.5 ? [1, 0, 0] : [0, 1, 0];
  const way = isThrough ? subtract(side, scale(normal, dot(side, normal))) : flat;
  const along = scale(way, 1 / length(way));
  return { along, across: cross(normal, along), isThrough };
}

/** The faces of boosters that somebody can see. One that lies on the floor would flicker there. */
export function boosterData(boosters: readonly BuiltBooster[], world: World): BoosterData {
  const [position, flow, edges, through]: [number[], number[], number[], number[]] = [[], [], [], []];
  for (const { faces, push } of boosters) {
    for (const face of faces) {
      if (!isOpen(world, face)) continue;
      const { points, normal } = face;
      const middle = average(points);
      const { along, across, isThrough } = flowOn(face, push);
      const sides = points.map((start, index) => {
        const way = subtract(points[(index + 1) % points.length] ?? start, start);
        return { start, inward: scale(cross(normal, way), 1 / length(way)) };
      });
      const write = (point: Point): void => {
        const off = subtract(point, middle);
        position.push(...point);
        flow.push(dot(off, along), dot(off, across));
        for (let index = 0; index < 4; index++) {
          const side = sides[index];
          edges.push(side === undefined ? NO_EDGE : dot(subtract(point, side.start), side.inward));
        }
        through.push(isThrough ? 1 : 0);
      };
      for (let index = 2; index < points.length; index++) {
        const [a, b, c] = [points[0], points[index - 1], points[index]];
        if (a !== undefined && b !== undefined && c !== undefined) for (const point of [a, b, c]) write(point);
      }
    }
  }
  return { position, flow, edges, through };
}

/** All boosters as one mesh, or null when there is nothing to see. */
export function boosterGeometry(pieces: readonly BoosterData[]): BufferGeometry | null {
  if (pieces.every(({ position }) => position.length === 0)) return null;
  const geometry = new BufferGeometry();
  for (const [name, size] of [['position', 3], ['flow', 2], ['edges', 4], ['through', 1]] as const) {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(pieces.flatMap((piece) => piece[name])), size));
  }
  geometry.computeBoundingSphere();
  return geometry;
}
