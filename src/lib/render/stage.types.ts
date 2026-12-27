import type { IUniform } from 'three';
import type { RoomId } from '../room/room.types';

/** What the camera needs for one frame. The caller keeps one and updates it in place. */
export interface View {
  x: number;
  y: number;
  z: number;
  /** Degrees. Yaw 0 looks along -Z, positive turns left. Positive pitch looks up. */
  yaw: number;
  pitch: number;
  /** Source field of view: horizontal, on a 4:3 picture. */
  fov: number;
  submerged: boolean;
  /** Only this one is drawn. All rooms share the same coordinates. */
  room: RoomId;
}

export type Uniforms = Record<string, IUniform>;

/**
 * now: bakes the shadows of what changed right away. later: keeps the old ones, for a room that is
 * built again many times while something is dragged. Call `bakeShadows` once it rests.
 */
export type ShadowTiming = 'now' | 'later';

/** What the renderer holds on the graphics card. */
export interface StageMemory {
  readonly geometries: number;
  readonly textures: number;
  readonly programs: number;
}
