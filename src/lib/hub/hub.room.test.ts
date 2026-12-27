import { describe, expect, it } from 'vitest';
import type { RoomDefinition } from '../room/room.types';
import { TICK_RATES } from '../storage/storage.config';
import { HOP_ROOM, PLAIN_ROOM, SURF_ROOM } from '../testing/fixtures';
import { roomSandbox } from '../testing/room-sandbox';
import { describeRoom } from '../testing/room-suite';
import { HUB_BOXES, HUB_BOX_SIZE } from './hub.config';
import { hubOf } from './hub.room';

const HUB_ROOM = hubOf([PLAIN_ROOM, SURF_ROOM, HOP_ROOM]);
/** Enough on one wall to make the hall grow. */
const CROWD = Array.from({ length: 9 }, (_, index): RoomDefinition => ({ ...SURF_ROOM, id: `surf-${index}` }));

describeRoom(HUB_ROOM);
describeRoom(hubOf([...CROWD, PLAIN_ROOM]));

type Move = 'walk' | 'jump' | 'duck jump';

/** Runs at a box from the front and reports whether the player ends up on it. */
function getsOnto(index: number, height: number, move: Move, tickRate: number): boolean {
  const sandbox = roomSandbox(HUB_ROOM);
  const { player } = sandbox;
  const { input } = player;
  for (const spot of [player.origin, player.currPos]) spot.x = (index - 1) * HUB_BOX_SIZE;
  input.forward = true;
  for (let tick = 0; tick < 3 * tickRate; tick++) {
    const near = player.origin.z < HUB_BOX_SIZE / 2 + 110;
    input.jump = near && move !== 'walk' && player.onGround;
    input.duck = move === 'duck jump' && !player.onGround && player.velocity.y < 100;
    sandbox.tick(1 / tickRate);
    // The ground counts as reached from up to 2 units above it.
    if (player.onGround && Math.abs(player.origin.y - height) <= 2) return true;
  }
  return false;
}

describe('hub', () => {
  it('keeps the order of the list, one wall for each mode', () => {
    const [last, ...others] = CROWD;
    if (last === undefined) throw new Error('No rooms.');
    const { room } = roomSandbox(hubOf([HOP_ROOM, ...others, last]));
    expect(room.portals.map(({ to }) => to)).toEqual([HOP_ROOM, ...others, last].map(({ id }) => id));
    const signs = room.labels.map(({ text }) => text);
    expect(signs).toEqual(expect.arrayContaining(['KZ', 'SURF']));
    expect(signs).not.toContain('BHOP');
  });

  it.each(TICK_RATES)('has boxes that take exactly the move on their sign at %i ticks', (rate) => {
    const [step, jump, duckJump] = HUB_BOXES;
    expect(getsOnto(0, step.height, 'walk', rate)).toBe(true);
    expect(getsOnto(1, jump.height, 'walk', rate)).toBe(false);
    expect(getsOnto(1, jump.height, 'jump', rate)).toBe(true);
    expect(getsOnto(2, duckJump.height, 'jump', rate)).toBe(false);
    expect(getsOnto(2, duckJump.height, 'duck jump', rate)).toBe(true);
  });
});
