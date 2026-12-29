import { World } from '@unsurf/cs-movement';
import { Group, Mesh } from 'three';
import type { BufferGeometry, ShaderMaterial, Texture, WebGLRenderer } from 'three';
import type { Box } from '../geometry/geometry.types';
import type { Label, LaidParts } from '../room/room.types';
import { buildLabels } from './label-atlas';
import { CHUNK_PARTS, NEIGHBOUR_REACH } from './live-room.config';
import { boosterData } from './mover-mesh';
import type { BoosterData } from './mover-mesh';
import { MoverView } from './mover-view';
import { toGeometry } from './mesh-data';
import type { MeshData } from './mesh-data';
import { DRAW_ORDER, NO_MIST } from './render.config';
import { RoomLook } from './room-look';
import { buildWaterGeometry, glassData, solidData } from './room-mesh';
import type { ShadowTiming, Uniforms } from './stage.types';
import { bakeSunShadow } from './sun-shadow';
import type { SunShadow } from './sun-shadow';

/** One part of a map, laid out on its own. The same object as before says that nothing in it changed. */
export interface LivePart {
  readonly id: string;
  readonly laid: LaidParts;
  readonly bounds: Box;
}

interface Chunk {
  readonly cells: Set<Cell>;
  meshes: Mesh<BufferGeometry, ShaderMaterial>[];
}

interface Cell {
  part: LivePart;
  readonly chunk: Chunk;
  solid: MeshData | null;
  glass: MeshData | null;
  /** The water of a part has a mesh of its own. */
  water: BufferGeometry | null;
  boosters: BoosterData | null;
}

/** Asked for every pair of parts, so it makes nothing. */
function areNear({ min: a, max: b }: Box, { min: c, max: d }: Box): boolean {
  const reach = NEIGHBOUR_REACH;
  return (
    a[0] - reach <= d[0] && c[0] - reach <= b[0] &&
    a[1] - reach <= d[1] && c[1] - reach <= b[1] &&
    a[2] - reach <= d[2] && c[2] - reach <= b[2]
  );
}

/**
 * A map while it is being edited. Looks the same as a room that is built as a whole, but only builds the
 * parts again that changed, and those that touch them. There is no mist in it: it would hide the depths
 * of the map from whoever builds there.
 */
export class LiveRoom {
  readonly group = new Group();
  private readonly renderer: WebGLRenderer;
  private readonly look: RoomLook;
  private readonly movers: MoverView;
  private readonly cells = new Map<string, Cell>();
  private readonly chunks = new Set<Chunk>();
  private labels: readonly Label[] = [];
  private labelMeshes: Mesh[] = [];
  private pages: Texture[] = [];
  private shadow: SunShadow | null = null;
  private isShadowOld = false;

  constructor(renderer: WebGLRenderer, shared: Uniforms) {
    this.renderer = renderer;
    this.look = new RoomLook(shared);
    this.look.setMist(NO_MIST);
    this.movers = new MoverView(renderer, this.look);
    this.group.add(this.movers.group);
  }

  /** Shows these parts and no others. `later` leaves the shadows for `bakeShadow`, for each step of a drag. */
  setParts(parts: readonly LivePart[], shadows: ShadowTiming): void {
    /** Where something came, went or changed. */
    const touched: Box[] = [];
    const wanted = new Set(parts.map(({ id }) => id));
    const dirty = new Set<Chunk>();
    const stale = new Set<Cell>();
    for (const [id, cell] of this.cells) {
      if (wanted.has(id)) continue;
      touched.push(cell.part.bounds);
      this.cells.delete(id);
      cell.water?.dispose();
      cell.chunk.cells.delete(cell);
      dirty.add(cell.chunk);
    }
    for (const part of parts) {
      const known = this.cells.get(part.id);
      if (known?.part.laid === part.laid) continue;
      touched.push(part.bounds);
      if (known !== undefined) touched.push(known.part.bounds);
      const cell = known ?? this.newCell(part);
      cell.part = part;
      stale.add(cell);
    }
    if (touched.length === 0) return;
    for (const cell of this.cells.values()) if (touched.some((box) => areNear(box, cell.part.bounds))) stale.add(cell);
    for (const cell of stale) {
      this.draw(cell);
      dirty.add(cell.chunk);
    }
    for (const chunk of dirty) this.join(chunk);
    const cells = [...this.cells.values()];
    this.movers.set(cells.flatMap(({ part }) => part.laid.platforms), cells.flatMap(({ boosters }) => boosters ?? []));
    this.isShadowOld = true;
    if (shadows === 'now') this.bakeShadow();
  }

  setLabels(labels: readonly Label[]): void {
    if (labels === this.labels) return;
    const built = buildLabels(labels);
    this.clearLabels();
    this.labels = labels;
    for (const { geometry, texture } of built) {
      this.pages.push(texture);
      const mesh = new Mesh(geometry, this.look.label);
      mesh.renderOrder = DRAW_ORDER.label;
      mesh.onBeforeRender = () => this.look.useLabels(texture);
      this.labelMeshes.push(mesh);
      this.group.add(mesh);
    }
  }

  /** The graphics card forgot the shadows. */
  bakeAgain(): void {
    this.isShadowOld = true;
    this.bakeShadow();
    this.movers.bakeAgain();
  }

  /** Call it before the picture, with the ticks since the start. */
  placeMovers(ticks: number, tickRate: number): void {
    this.movers.place(ticks, tickRate);
  }

  /** Does nothing when no part changed since the last time. */
  bakeShadow(): void {
    if (!this.isShadowOld) return;
    this.isShadowOld = false;
    this.movers.bakeShadow();
    const solids = [...this.chunks].flatMap(({ meshes }) => meshes.filter(({ material }) => material === this.look.solid));
    const bounds = [...this.cells.values()].map(({ part }) => part.bounds);
    const [first] = bounds;
    this.shadow?.dispose();
    this.shadow = null;
    if (first === undefined) return;
    const axes = [0, 1, 2] as const;
    const reach = (pick: (...values: number[]) => number, side: 'min' | 'max', edge: number): [number, number, number] => {
      const [x, y, z] = axes.map((axis) => bounds.reduce((most, box) => pick(most, box[side][axis]), first[side][axis]) + edge);
      return [x ?? 0, y ?? 0, z ?? 0];
    };
    const box: Box = { min: reach(Math.min, 'min', -NEIGHBOUR_REACH), max: reach(Math.max, 'max', NEIGHBOUR_REACH) };
    this.shadow = bakeSunShadow(this.renderer, solids.map(({ geometry }) => geometry), box);
    this.look.setShadow(this.shadow);
  }

  dispose(): void {
    this.clearLabels();
    for (const chunk of this.chunks) this.empty(chunk);
    for (const { water } of this.cells.values()) water?.dispose();
    this.chunks.clear();
    this.cells.clear();
    this.movers.dispose();
    this.shadow?.dispose();
    this.look.dispose();
    this.group.removeFromParent();
  }

  private newCell(part: LivePart): Cell {
    let chunk = [...this.chunks].find(({ cells }) => cells.size < CHUNK_PARTS);
    if (chunk === undefined) {
      chunk = { cells: new Set(), meshes: [] };
      this.chunks.add(chunk);
    }
    const cell: Cell = { part, chunk, solid: null, glass: null, water: null, boosters: null };
    chunk.cells.add(cell);
    this.cells.set(part.id, cell);
    return cell;
  }

  /** Builds one part, in a world of only what is around it. More of it would change nothing. */
  private draw(cell: Cell): void {
    const { laid, bounds } = cell.part;
    const world = new World();
    for (const { part } of this.cells.values()) {
      if (!areNear(part.bounds, bounds)) continue;
      for (const { brush } of part.laid.solids) world.solids.push(brush);
      for (const { brush } of part.laid.ladders) world.ladders.push(brush);
      for (const { brush } of part.laid.water) world.water.push(brush);
    }
    cell.solid = solidData({ ...laid, world });
    cell.glass = glassData({ ...laid, world });
    cell.boosters = laid.boosters.length === 0 ? null : boosterData(laid.boosters, world);
    cell.water?.dispose();
    cell.water = laid.water.length === 0 ? null : buildWaterGeometry({ ...laid, world });
  }

  private join(chunk: Chunk): void {
    this.empty(chunk);
    const cells = [...chunk.cells];
    if (cells.length === 0) {
      this.chunks.delete(chunk);
      return;
    }
    const add = (geometry: BufferGeometry, material: ShaderMaterial, order: number): void => {
      const mesh = new Mesh(geometry, material);
      mesh.renderOrder = order;
      chunk.meshes.push(mesh);
      this.group.add(mesh);
    };
    const { look } = this;
    const solids = cells.flatMap(({ solid }) => solid ?? []);
    const panes = cells.flatMap(({ glass }) => glass ?? []);
    if (solids.length > 0) add(toGeometry(solids), look.solid, DRAW_ORDER.solid);
    if (panes.length > 0) add(toGeometry(panes), look.glass, DRAW_ORDER.glass);
    for (const { water } of cells) if (water !== null) add(water, look.water, DRAW_ORDER.water);
  }

  /** The water belongs to its part and stays. */
  private empty(chunk: Chunk): void {
    for (const mesh of chunk.meshes) {
      mesh.removeFromParent();
      if (mesh.material !== this.look.water) mesh.geometry.dispose();
    }
    chunk.meshes = [];
  }

  private clearLabels(): void {
    for (const mesh of this.labelMeshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    for (const page of this.pages) page.dispose();
    this.labelMeshes = [];
    this.pages = [];
    this.look.useLabels(null);
  }
}
