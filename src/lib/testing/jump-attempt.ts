import { HULL_HALF_WIDTH } from '@unsurf/cs-movement';
import { HALF_TURN } from '../geometry/geometry.config';
import type { Ledge } from '../room/ledge';
import type { RoomDefinition } from '../room/room.types';
import type { Sandbox } from '../sandbox/sandbox';
import { roomSandbox, tickUntil } from './room-sandbox';
import { ATTEMPT_SECONDS, LANDED_WITHIN, LATE_TUCK } from './testing.config';

export type Spot = readonly [x: number, z: number];

export interface JumpAttempt {
  readonly from: Spot;
  readonly height: number;
  readonly target: Ledge;
  readonly aim: Spot;
  /** early: right after takeoff, to get higher. late: just before landing, to get further. */
  readonly duck: 'never' | 'early' | 'late';
  /** How far the feet are from `aim` when they leave the ground. All are tried. */
  readonly takeoffs: readonly number[];
}

/** Yaw that looks from one spot to another, in degrees. */
function yawTo([x, z]: Spot, [toX, toZ]: Spot): number {
  return (Math.atan2(x - toX, z - toZ) * HALF_TURN) / Math.PI;
}

function isOn({ player: { onGround, origin } }: Sandbox, { x, z, top }: Ledge): boolean {
  return (
    onGround &&
    Math.abs(origin.y - top) < LANDED_WITHIN &&
    origin.x > x[0] - HULL_HALF_WIDTH &&
    origin.x < x[1] + HULL_HALF_WIDTH &&
    origin.z > z[0] - HULL_HALF_WIDTH &&
    origin.z < z[1] + HULL_HALF_WIDTH
  );
}

function lands(definition: RoomDefinition, attempt: JumpAttempt, takeoff: number, rate: number): boolean {
  const { from, height, target, aim, duck } = attempt;
  const dt = 1 / rate;
  const sandbox = roomSandbox({ ...definition, spawn: { at: [from[0], height, from[1]], yaw: yawTo(from, aim) } });
  let airTime = 0;
  let hasJumped = false;
  const steer = (): void => {
    const { player } = sandbox;
    const { origin, input, onGround } = player;
    if (hasJumped && !onGround) airTime += dt;
    player.yaw = yawTo([origin.x, origin.z], aim);
    input.forward = true;
    input.jump = !hasJumped && onGround && Math.hypot(origin.x - aim[0], origin.z - aim[1]) < takeoff;
    hasJumped ||= input.jump;
    input.duck = airTime > 0 && !onGround && (duck === 'early' || (duck === 'late' && airTime > LATE_TUCK));
  };
  steer();
  const landed = (): boolean => {
    if (hasJumped && isOn(sandbox, target)) return true;
    steer();
    return false;
  };
  return tickUntil(sandbox, ATTEMPT_SECONDS, landed, dt) !== null;
}

/** Runs straight at a spot, jumps once, and says whether any takeoff ends up standing on the target. */
export function canLand(definition: RoomDefinition, attempt: JumpAttempt, rate: number): boolean {
  return attempt.takeoffs.some((takeoff) => lands(definition, attempt, takeoff, rate));
}
