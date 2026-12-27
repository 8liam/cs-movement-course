import type { PlayerController } from '@unsurf/cs-movement';
import { HUMAN } from './hand-limits.config';

type Player = Pick<PlayerController, 'input' | 'onGround' | 'onLadder' | 'surfing'>;
type Key = 'left' | 'right';

/** The fingers on the strafe keys, at one moment. */
export interface Fingers {
  readonly held: Key | null;
  /** Seconds that it has been down, or up. */
  readonly since: number;
  /** Strafes since the last touch of something, and the seconds since then. */
  readonly strafes: number;
  readonly inAir: number;
}

export const AT_REST: Fingers = { held: null, since: Infinity, strafes: 0, inAir: 0 };

export const strafesIn = (seconds: number): number => Math.max(HUMAN.strafesPerJump, seconds * HUMAN.strafesPerSecond);

/**
 * Presses the strafe keys that the hand wants, as far as fingers can: a key that
 * is down stays down for a moment, and there are only so many strafes in a flight.
 */
export function press({ input, onGround, onLadder }: Player, fingers: Fingers): Fingers {
  const { held, since, strafes } = fingers;
  const wanted: Key | null = input.left === input.right ? null : input.left ? 'left' : 'right';
  const isFlying = !onGround && !onLadder;
  const isTooSoon = held !== null && since <= HUMAN.press;
  const isTooMuch = wanted !== null && isFlying && strafes + 1 > strafesIn(fingers.inAir);
  const key = wanted !== held && (isTooSoon || isTooMuch) ? held : wanted;
  input.left = key === 'left';
  input.right = key === 'right';
  if (key === held) return fingers;
  return { ...fingers, held: key, since: 0, strafes: strafes + (key !== null && isFlying ? 1 : 0) };
}

/** After the tick that the keys were held for. */
export function rest({ onGround, onLadder, surfing }: Player, fingers: Fingers, dt: number): Fingers {
  const isTouching = onGround || onLadder || surfing;
  return { ...fingers, since: fingers.since + dt, strafes: isTouching ? 0 : fingers.strafes, inAir: isTouching ? 0 : fingers.inAir + dt };
}
