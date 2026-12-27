import type { BuiltRoom } from '../map/map.types';
import { PHYSICS_VERSION } from '../replay/replay.config';
import { RULES_VERSION } from '../sandbox/sandbox.config';

/**
 * Stands in for the `mapHash` of map files, and goes when that is there. SHA-256
 * over what decides a run. Browsers only have it on https and localhost.
 */
export async function roomHash({ definition, spawn, bounds, solids, ladders, water, zones, stages }: BuiltRoom): Promise<string> {
  const { settings, prespeed = null, checkpoints = false, killY, lowest = null, score } = definition;
  const text = JSON.stringify([
    PHYSICS_VERSION,
    RULES_VERSION,
    [settings.airAccelerate, settings.autobhop, settings.bhopSpeedClamp, settings.prestrafe, settings.stamina],
    [prespeed, checkpoints, killY, lowest, score],
    [spawn.at, spawn.yaw, spawn.pitch, bounds.min, bounds.max],
    [solids, ladders, water].map((convexes) => convexes.map(({ brush }) => brush)),
    [zones.start, zones.finish, zones.reset].map((boxes) => boxes.map(({ min, max }) => [min, max])),
    stages.map((stage) => [stage.zone.min, stage.zone.max, stage.spawn, stage.lowest, stage.isWarp ?? false]),
  ]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The hash of every room, by id. Empty where the browser can not make one: then no run is kept. */
export async function roomHashes(rooms: readonly BuiltRoom[]): Promise<ReadonlyMap<string, string>> {
  try {
    return new Map(await Promise.all(rooms.map(async (room) => [room.definition.id, await roomHash(room)] as const)));
  } catch {
    return new Map();
  }
}
