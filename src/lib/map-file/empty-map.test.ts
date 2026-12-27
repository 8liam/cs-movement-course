import { vec3 } from '@unsurf/cs-movement';
import { describe, expect, it } from 'vitest';
import { MODES } from '../room/room.config';
import type { Sandbox } from '../sandbox/sandbox';
import { roomSandbox, tickUntil } from '../testing/room-sandbox';
import { describeRoom } from '../testing/room-suite';
import { emptyMap } from './empty-map';
import { roomOf } from './lay-map';
import { readMap } from './read-map';
import { writeMap } from './write-map';
import type { MapFile } from './map-file.types';

const MOST_SECONDS = 15;
const LOOK_AHEAD = 8;

/** Runs ahead and jumps at the edge of whatever is underfoot. */
function hop({ player, room }: Sandbox): void {
  const { origin: { x, y, z }, input, mins, maxs } = player;
  const ahead = room.world.trace(vec3(x, y + 1, z - LOOK_AHEAD), vec3(x, y - 1, z - LOOK_AHEAD), mins, maxs);
  Object.assign(input, { forward: true, jump: player.onGround && ahead.fraction === 1 });
}

/** Enough of a player for each first part. */
const PLAY: Readonly<Record<MapFile['mode'], (sandbox: Sandbox) => void>> = {
  bhop: hop,
  kz: hop,
  // Off the pad onto the face, then into the ramp.
  surf: ({ player: { input, onGround } }) => Object.assign(input, { forward: onGround, left: !onGround }),
};

describe.each(MODES)('a new %s map', (mode) => {
  const map = emptyMap(mode);

  it('has nothing wrong with it', () => {
    expect(readMap(writeMap(map))).toEqual({ ok: true, map, warnings: [] });
  });

  it('can be played to the finish', () => {
    const sandbox = roomSandbox(roomOf('new', map));
    const seconds = tickUntil(sandbox, MOST_SECONDS, () => {
      PLAY[mode](sandbox);
      return sandbox.run.phase === 'finished';
    });
    expect(seconds).not.toBeNull();
  });
});

for (const mode of MODES) describeRoom(roomOf(`new-${mode}`, emptyMap(mode)));
