import { Group, Mesh } from 'three';
import type { BufferGeometry, WebGLRenderer } from 'three';
import type { Box } from '../geometry/geometry.types';
import { shiftAt } from '../movers/platform-way';
import type { BuiltPlatform } from '../room/room.types';
import { boosterGeometry, platformGeometry } from './mover-mesh';
import type { BoosterData } from './mover-mesh';
import { DRAW_ORDER, MOVER_SHADOW } from './render.config';
import type { RoomLook } from './room-look';
import { SunCaster } from './sun-shadow';

/** Everywhere the platforms get to, and a little more: what is outside of it has no shadow of theirs. */
function reachOf(platforms: readonly BuiltPlatform[]): Box {
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]] satisfies [number[], number[]];
  for (const { brush: { min, max }, travel } of platforms) {
    for (const [axis, [from, to]] of [[min.x, max.x], [min.y, max.y], [min.z, max.z]].entries()) {
      const way = travel[axis] ?? 0;
      low[axis] = Math.min(low[axis] ?? 0, (from ?? 0) + Math.min(0, way) - MOVER_SHADOW.room);
      high[axis] = Math.max(high[axis] ?? 0, (to ?? 0) + Math.max(0, way) + MOVER_SHADOW.room);
    }
  }
  return { min: [low[0] ?? 0, low[1] ?? 0, low[2] ?? 0], max: [high[0] ?? 0, high[1] ?? 0, high[2] ?? 0] };
}

/** The platforms and boosters of a room. The platforms have shadows of their own, which are drawn again as they go. */
export class MoverView {
  readonly group = new Group();
  private readonly renderer: WebGLRenderer;
  private readonly look: RoomLook;
  private readonly meshes = new Map<BuiltPlatform, Mesh>();
  private boosters: Mesh | null = null;
  private caster: SunCaster | null = null;
  private isShadowOld = false;
  /** When the platforms were put where they are. */
  private placed = { ticks: NaN, tickRate: NaN };

  constructor(renderer: WebGLRenderer, look: RoomLook) {
    this.renderer = renderer;
    this.look = look;
  }

  /** Shows these and no others. A platform that is the same object as before keeps its mesh. */
  set(platforms: readonly BuiltPlatform[], boosters: readonly BoosterData[]): void {
    if (this.meshes.size === 0 && platforms.length === 0 && this.boosters === null && boosters.length === 0) return;
    const wanted = new Set(platforms);
    for (const [platform, mesh] of this.meshes) {
      if (wanted.has(platform)) continue;
      this.drop(mesh);
      this.meshes.delete(platform);
    }
    for (const platform of wanted) {
      if (this.meshes.has(platform)) continue;
      const isGlass = platform.surface === 'glass';
      this.meshes.set(platform, this.add(platformGeometry(platform), isGlass ? 'movingGlass' : 'moving', isGlass ? DRAW_ORDER.glass : DRAW_ORDER.solid));
    }
    if (this.boosters !== null) this.drop(this.boosters);
    const geometry = boosterGeometry(boosters);
    this.boosters = geometry === null ? null : this.add(geometry, 'booster', DRAW_ORDER.gate);
    this.placed = { ticks: NaN, tickRate: NaN };
    this.isShadowOld = true;
  }

  /** Fits the shadows to the platforms as they are. While something is dragged that waits, and they stand still. */
  bakeShadow(): void {
    if (!this.isShadowOld) return;
    this.isShadowOld = false;
    this.caster?.dispose();
    const solid = [...this.meshes.keys()].filter(({ surface }) => surface !== 'glass');
    this.caster = solid.length === 0 ? null : new SunCaster(reachOf(solid), solid.map((platform) => this.meshes.get(platform)?.geometry).filter((geometry) => geometry !== undefined), MOVER_SHADOW.most);
    this.look.setMovingShadow(this.caster?.shadow ?? null);
    this.placed = { ticks: NaN, tickRate: NaN };
  }

  /** The graphics card forgot the shadows. */
  bakeAgain(): void {
    this.isShadowOld = true;
    this.bakeShadow();
  }

  /** Puts every platform where it is so many ticks after the spawn, also between two of them. Call it before the picture. */
  place(ticks: number, tickRate: number): void {
    if (this.meshes.size === 0 || (ticks === this.placed.ticks && tickRate === this.placed.tickRate)) return;
    this.placed = { ticks, tickRate };
    let index = 0;
    for (const [platform, mesh] of this.meshes) {
      const [x, y, z] = shiftAt(platform, ticks, tickRate);
      mesh.position.set(x, y, z);
      mesh.updateMatrixWorld();
      if (platform.surface !== 'glass') this.caster?.move(index++, x, y, z);
    }
    // Until they are baked again, the shadows are those of platforms that are gone.
    if (!this.isShadowOld) this.caster?.bake(this.renderer);
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) this.drop(mesh);
    this.meshes.clear();
    if (this.boosters !== null) this.drop(this.boosters);
    this.boosters = null;
    this.caster?.dispose();
    this.caster = null;
    this.group.removeFromParent();
  }

  private add(geometry: BufferGeometry, material: 'moving' | 'movingGlass' | 'booster', order: number): Mesh {
    const mesh = new Mesh(geometry, this.look[material]);
    mesh.renderOrder = order;
    this.group.add(mesh);
    return mesh;
  }

  private drop(mesh: Mesh): void {
    mesh.removeFromParent();
    mesh.geometry.dispose();
  }
}
