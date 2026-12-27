import { layRamp } from '../../../src/index';
import type { Ledge } from '../../../src/lib/room/ledge';
import { DEPTH, FINISH, HOPS, LAST_GAP, POOL, RAMP, START, TOWER } from './sample.config';

function layHops(): { ledges: readonly Ledge[]; end: number } {
  let end: number = -START.length;
  const ledges = HOPS.gaps.map((gap, index): Ledge => {
    const near = end - gap;
    const middle = index % 2 === 0 ? -HOPS.sway : HOPS.sway;
    end = near - HOPS.length;
    return {
      x: [middle - HOPS.width / 2, middle + HOPS.width / 2],
      z: [end, near],
      top: 0,
      bottom: -DEPTH,
      surface: 'block',
    };
  });
  return { ledges, end };
}

const hops = layHops();
export const HOP_LEDGES = hops.ledges;

/** Where each part begins and ends along the hall, near to far. */
const deckNear = hops.end - LAST_GAP;
const poolNear = deckNear - POOL.near;
const towerNear = poolNear - POOL.length;
const towerFar = towerNear - TOWER.length;

export const Z = { deckNear, poolNear, towerNear, towerFar } as const;

/** The ground in front of the pool. */
export const DECK: Ledge = {
  x: [-POOL.halfWidth, POOL.halfWidth],
  z: [poolNear, deckNear],
  top: 0,
  bottom: POOL.floor,
  surface: 'floor',
};

export const { ramp: SURF_RAMP, end: RAMP_END } = layRamp(
  { at: [RAMP.aside, TOWER.top + RAMP.up, towerFar - RAMP.gap], yaw: 0 },
  RAMP.shape,
);

export const FINISH_PAD: Ledge = {
  x: [-FINISH.halfWidth, FINISH.halfWidth],
  z: [RAMP_END.at[2] - FINISH.gap - FINISH.length, RAMP_END.at[2] - FINISH.gap],
  top: FINISH.top,
  bottom: FINISH.top - DEPTH,
  surface: 'goal',
};
