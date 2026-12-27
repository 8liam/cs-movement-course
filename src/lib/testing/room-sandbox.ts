import { buildMap } from '../map/map';
import type { RoomDefinition } from '../room/room.types';
import { Sandbox } from '../sandbox/sandbox';
import type { SandboxEvents } from '../sandbox/sandbox.types';
import { TEST_DT } from './testing.config';

/** One room on its own, without a hub. */
export function roomSandbox(definition: RoomDefinition, events: SandboxEvents = {}): Sandbox {
  return new Sandbox(buildMap([definition]), events);
}

/** Ticks until `done` says so. Returns the seconds it took, or null when time ran out. */
export function tickUntil(
  sandbox: Sandbox,
  maxSeconds: number,
  done: (sandbox: Sandbox) => boolean,
  dt = TEST_DT,
): number | null {
  for (let tick = 1; tick * dt <= maxSeconds; tick++) {
    sandbox.tick(dt);
    if (done(sandbox)) return tick * dt;
  }
  return null;
}
