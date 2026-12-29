import { CONTENTS_SOLID, CONTENTS_WATER, STANDABLE_NORMAL, vec3 } from '@unsurf/cs-movement';
import type { World } from '@unsurf/cs-movement';
import { BufferAttribute, BufferGeometry } from 'three';
import type { Face, Point } from '../geometry/geometry.types';
import { add, average, cross, dot, length, scale, subtract } from '../geometry/vector';
import type { BuiltRoom } from '../map/map.types';
import type { Ruling, Surface } from '../room/room.types';
import { toGeometry } from './mesh-data';
import type { MeshData } from './mesh-data';
import {
  EDGE_PROBES,
  EDGE_PROBE_DEPTH,
  EDGE_PROBE_OFFSET,
  FACE_KIND,
  INNER_EDGE_LINE,
  NO_EDGE,
  SMOOTH_EDGE_DEGREES,
} from './render.config';

/** How one side of a face looks: how strong its line is, and how much shade its corner holds. */
interface EdgeLook {
  readonly line: number;
  readonly corner: number;
}

interface FaceEdge extends EdgeLook {
  readonly start: Point;
  readonly inward: Point;
}

interface FaceStyle {
  readonly kind: number;
  readonly ruling?: Ruling | undefined;
}

type Quad = readonly [number, number, number, number];

const EDGE_SLOTS = [0, 1, 2, 3] as const;
const SMOOTH_COSINE = Math.cos((SMOOTH_EDGE_DEGREES * Math.PI) / 180);
const BYTE = 255;

export function faceKind(surface: Surface | 'ladder', normal: Point): number {
  if (surface !== 'ladder' && surface !== 'glass' && normal[1] > 0.01 && normal[1] < STANDABLE_NORMAL) {
    return FACE_KIND.surf;
  }
  return FACE_KIND[surface];
}

/** Can someone see this side of water, or of a booster? Not where a wall or water lies against all of it. */
export function isOpen(world: World, { normal, points }: Face): boolean {
  const middle = average(points);
  return points.some((corner) =>
    EDGE_PROBES.some((part) => {
      const on = add(middle, scale(subtract(corner, middle), part));
      const past = world.pointContents(vec3(...add(on, scale(normal, EDGE_PROBE_OFFSET))));
      return (past & (CONTENTS_SOLID | CONTENTS_WATER)) === 0;
    }),
  );
}

/** The faces of the water in a room that something other than a wall is in front of. */
export function buildWaterGeometry({ water, world }: Pick<BuiltRoom, 'water' | 'world'>): BufferGeometry {
  const positions: number[] = [];
  for (const { faces } of water) {
    for (const face of faces) {
      if (!isOpen(world, face)) continue;
      const [a, b, c, d] = face.points;
      if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
      positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  return geometry;
}

function isSolid(world: World, point: Point): boolean {
  return world.pointContents(vec3(...point)) === CONTENTS_SOLID;
}

/**
 * Looks just past an edge. Something standing there makes a shaded corner. The
 * same surface carrying on makes a seam, which stays invisible.
 */
function lookPastEdge(world: World, face: Face, start: Point, end: Point, inward: Point): EdgeLook {
  let corner = 0;
  let seam = 0;
  for (const t of EDGE_PROBES) {
    const on = add(start, scale(subtract(end, start), t));
    const past = add(on, scale(inward, -EDGE_PROBE_OFFSET));
    if (isSolid(world, add(past, scale(face.normal, EDGE_PROBE_OFFSET)))) corner++;
    else if (isSolid(world, add(past, scale(face.normal, -EDGE_PROBE_DEPTH)))) seam++;
  }
  const isSeam = seam > 0 && seam + corner === EDGE_PROBES.length;
  corner /= EDGE_PROBES.length;
  // A seam may run a little way into a neighbour. It is still a seam.
  if (isSeam) return { line: 0, corner: corner > 0.5 ? corner : 0 };
  return { line: corner > 0.5 ? INNER_EDGE_LINE : 1, corner };
}

function meetsSmoothly(face: Face, siblings: readonly Face[], start: Point, end: Point): boolean {
  const middle = average([start, end]);
  return siblings.some((other) => {
    if (other === face || dot(other.normal, face.normal) < SMOOTH_COSINE) return false;
    const [on] = other.points;
    return on !== undefined && Math.abs(dot(subtract(middle, on), other.normal)) < 0.01;
  });
}

function faceEdges(world: World, face: Face, siblings: readonly Face[]): FaceEdge[] {
  return face.points.map((start, i) => {
    const end = face.points[(i + 1) % face.points.length] ?? start;
    const along = subtract(end, start);
    const inward = scale(cross(face.normal, along), 1 / length(along));
    const look = meetsSmoothly(face, siblings, start, end)
      ? { line: 0, corner: 0 }
      : lookPastEdge(world, face, start, end, inward);
    return { start, inward, ...look };
  });
}

/** The way a face runs: along its longest edge. */
function longestEdge(points: readonly Point[]): Point {
  let longest: Point = [1, 0, 0];
  let reach = 0;
  for (const [i, start] of points.entries()) {
    const along = subtract(points[(i + 1) % points.length] ?? start, start);
    const size = length(along);
    if (size <= reach) continue;
    reach = size;
    longest = scale(along, 1 / size);
  }
  return longest;
}

/** Where a point is between the lines on a surf face: down the slope, and along it. */
function ruleAt(point: Point, { normal, points }: Face, ruling: Ruling | undefined): readonly [number, number] {
  if (ruling === undefined) {
    const run = longestEdge(points);
    return [dot(point, cross(normal, run)), dot(point, run)];
  }
  const ridge = subtract(ruling.to, ruling.from);
  const run = scale(ridge, 1 / length(ridge));
  const offset = subtract(point, ruling.from);
  return [dot(offset, cross(normal, run)), ruling.laid + dot(offset, run)];
}

/** Collects vertices. Each one carries its distance to up to four edges, which the shader draws. */
class MeshWriter {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly edges: number[] = [];
  private readonly lines: number[] = [];
  private readonly corners: number[] = [];
  private readonly kinds: number[] = [];
  private readonly rulings: number[] = [];
  private readonly indices: number[] = [];

  /** A convex polygon with at most four edges worth drawing. */
  polygon(
    points: readonly Point[],
    face: Face,
    edges: readonly FaceEdge[],
    { kind, ruling }: FaceStyle,
  ): void {
    const first = this.kinds.length;
    const slot = (pick: (edge: FaceEdge) => number, empty: number): Quad => {
      const at = (index: (typeof EDGE_SLOTS)[number]): number => {
        const edge = edges[index];
        return edge === undefined ? empty : pick(edge);
      };
      return [at(0), at(1), at(2), at(3)];
    };
    const lines = slot((edge) => Math.round(edge.line * BYTE), 0);
    const corners = slot((edge) => Math.round(edge.corner * BYTE), 0);
    for (const point of points) {
      this.positions.push(...point);
      this.normals.push(...face.normal);
      this.edges.push(...slot((edge) => dot(subtract(point, edge.start), edge.inward), NO_EDGE));
      this.lines.push(...lines);
      this.corners.push(...corners);
      this.kinds.push(kind);
      this.rulings.push(...ruleAt(point, face, ruling));
    }
    for (let i = 2; i < points.length; i++) this.indices.push(first, first + i - 1, first + i);
  }

  get isEmpty(): boolean {
    return this.kinds.length === 0;
  }

  data(): MeshData {
    return {
      position: this.positions,
      normal: this.normals,
      edges: this.edges,
      lines: this.lines,
      corners: this.corners,
      kind: this.kinds,
      ruling: this.rulings,
      index: this.indices,
    };
  }
}

function writeFace(writer: MeshWriter, face: Face, edges: readonly FaceEdge[], style: FaceStyle): void {
  if (edges.length <= EDGE_SLOTS.length) {
    writer.polygon(face.points, face, edges, style);
    return;
  }
  // Too many edges for one polygon: a slice per edge, all meeting in the middle.
  const middle = average(face.points);
  for (const [i, edge] of edges.entries()) {
    const end = face.points[(i + 1) % face.points.length];
    if (end !== undefined) writer.polygon([middle, edge.start, end], face, [edge], style);
  }
}

/** Solids, or the panes among them, in a world that may hold more. */
type Pieces = Pick<BuiltRoom, 'solids' | 'ladders' | 'world'>;

/** The panes, or null when there are none. */
export function glassData({ solids, world }: Pieces): MeshData | null {
  const writer = new MeshWriter();
  for (const { faces, surface } of solids) {
    if (surface !== 'glass') continue;
    for (const face of faces) writeFace(writer, face, faceEdges(world, face, faces), { kind: FACE_KIND.glass });
  }
  return writer.isEmpty ? null : writer.data();
}

/** All other solids and the ladders, or null when there are none. */
export function solidData({ solids, ladders, world }: Pieces): MeshData | null {
  const writer = new MeshWriter();
  for (const { faces, surface, ruling } of solids) {
    if (surface === 'glass') continue;
    for (const face of faces) {
      writeFace(writer, face, faceEdges(world, face, faces), { kind: faceKind(surface, face.normal), ruling });
    }
  }
  for (const { faces } of ladders) {
    for (const face of faces) {
      writeFace(writer, face, faceEdges(world, face, faces), { kind: FACE_KIND.ladder });
    }
  }
  return writer.isEmpty ? null : writer.data();
}

/** The panes of a room, or null when it has none. They are drawn after everything they let through. */
export function buildGlassGeometry(room: BuiltRoom): BufferGeometry | null {
  const data = glassData(room);
  return data === null ? null : toGeometry([data]);
}

/** All other solids and the ladders of a room as one mesh. The same faces the physics brushes were made from. */
export function buildRoomGeometry(room: BuiltRoom): BufferGeometry {
  const data = solidData(room);
  return toGeometry(data === null ? [] : [data]);
}
