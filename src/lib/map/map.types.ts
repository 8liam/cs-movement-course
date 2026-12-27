import type { World } from '@unsurf/cs-movement';
import type { Box, Convex } from '../geometry/geometry.types';
import type { Portal, RoomDefinition, RoomGeometry, Ruling, Spawn, Stage, Surface, ZoneKind } from '../room/room.types';

export interface BuiltSolid extends Convex {
  readonly ruling?: Ruling;
  readonly surface: Surface;
}

export interface BuiltStage extends Stage {
  readonly spawn: Required<Spawn>;
}

export interface BuiltPortal extends Portal {
  /** Where a player touches it. */
  readonly zone: Box;
  readonly exit: Required<Spawn>;
}

/** A room ready to be played and drawn: its physics world, and the same solids for the renderer. */
export interface BuiltRoom extends Pick<RoomGeometry, 'labels'> {
  readonly definition: RoomDefinition;
  /** Holds this room and nothing else, so that a run in it never depends on other rooms. */
  readonly world: World;
  readonly bounds: Box;
  readonly spawn: Required<Spawn>;
  readonly solids: readonly BuiltSolid[];
  readonly ladders: readonly Convex[];
  readonly water: readonly Convex[];
  readonly zones: Readonly<Record<ZoneKind, readonly Box[]>>;
  readonly stages: readonly BuiltStage[];
  readonly portals: readonly BuiltPortal[];
}

/** Every room of a course. A player starts in the first one. */
export interface SandboxMap {
  readonly rooms: readonly BuiltRoom[];
}
