import { World } from '@unsurf/cs-movement';
import { boxCorners, convexFromPoints } from '../geometry/convex';
import type { Box, Convex } from '../geometry/geometry.types';
import { portalExit, portalZone } from '../room/portal';
import { layOutRoom } from '../room/room-builder';
import { HUB_ID } from '../room/room.config';
import type { RoomDefinition, Spawn, ZoneKind } from '../room/room.types';
import type { BuiltRoom, SandboxMap } from './map.types';

function toConvex(box: Box): Convex {
  return convexFromPoints(boxCorners(box));
}

function fullSpawn({ at, yaw, pitch = 0 }: Spawn): Required<Spawn> {
  return { at, yaw, pitch };
}

/** Builds one room in a world of its own. `hasHub` gives it a way back to the hub. */
export function buildRoom(definition: RoomDefinition, hasHub = false): BuiltRoom {
  const geometry = layOutRoom(definition, hasHub);
  const zonesOf = (kind: ZoneKind): Box[] => geometry.zones.filter((zone) => zone.kind === kind);
  const solids = geometry.solids.map(({ points, ...look }) => ({ ...convexFromPoints(points), ...look }));
  const ladders = geometry.ladders.map(toConvex);
  const water = geometry.water.map(toConvex);
  const world = new World();
  world.solids.push(...solids.map(({ brush }) => brush));
  world.ladders.push(...ladders.map(({ brush }) => brush));
  world.water.push(...water.map(({ brush }) => brush));
  return {
    definition,
    world,
    bounds: definition.bounds,
    spawn: fullSpawn(definition.spawn),
    solids,
    ladders,
    water,
    zones: { start: zonesOf('start'), finish: zonesOf('finish'), reset: zonesOf('reset') },
    stages: geometry.stages.map((stage) => ({ ...stage, spawn: fullSpawn(stage.spawn) })),
    portals: geometry.portals.map((portal) => ({
      ...portal,
      zone: portalZone(portal),
      exit: fullSpawn(portalExit(portal)),
    })),
    labels: geometry.labels,
  };
}

/** Builds rooms, each on its own. Pass what `courseRooms` returns to get a hub where one is needed. */
export function buildMap(definitions: readonly RoomDefinition[]): SandboxMap {
  const ids = new Set<string>();
  for (const { id } of definitions) {
    if (ids.has(id)) throw new Error(`Two maps have the id "${id}". Give one of them another.`);
    ids.add(id);
  }
  return { rooms: definitions.map((definition) => buildRoom(definition, ids.has(HUB_ID))) };
}
