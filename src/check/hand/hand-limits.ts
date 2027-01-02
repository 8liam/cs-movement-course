import type { BuiltRoom } from '../../lib/map/map.types';
import { KEY_BITS } from '../../lib/replay/replay.config';
import { ReplayPlayer } from '../../lib/replay/replay-player';
import type { Replay } from '../../lib/replay/replay.types';
import { strafesIn } from './fingers';
import { HUMAN } from './hand-limits.config';
import { perSecond } from '../../lib/room/tick-rate';

/** How a run looks from outside. */
export interface HandReport {
  /** Shortest press of a strafe key, in seconds. Infinity when none was let go of. */
  readonly shortestPress: number;
  /** Fastest turn to a side, and up or down, in degrees per second. */
  readonly fastestTurn: number;
  readonly fastestTilt: number;
  /** Most strafes in one flight, as part of what a hand gets done in that time. */
  readonly busiest: number;
  /** Ticks with both strafe keys down. */
  readonly bothKeys: number;
  readonly isHuman: boolean;
}

/** Plays a run and measures the hand that made it. Nothing of the search is asked: only the keys and turns count. */
export function handOf(room: BuiltRoom, replay: Replay): HandReport {
  const { keys, yaw, pitch, header: { unit } } = replay;
  const tickRate = perSecond(replay.header.tickRate);
  const run = new ReplayPlayer(room, replay);
  const { sandbox: { player } } = run;
  const dt = 1 / tickRate;
  let [shortestPress, fastestTurn, fastestTilt, busiest, bothKeys] = [Infinity, 0, 0, 0, 0];
  let [held, since, strafes, inAir] = [0, 0, 0, 0];
  const touch = (): void => {
    busiest = Math.max(busiest, strafes / strafesIn(inAir));
    [strafes, inAir] = [0, 0];
  };
  while (!run.isOver) {
    const strafe = (keys[run.ticks] ?? 0) & (KEY_BITS.left | KEY_BITS.right);
    fastestTurn = Math.max(fastestTurn, Math.abs(yaw[run.ticks] ?? 0) * unit * tickRate);
    fastestTilt = Math.max(fastestTilt, Math.abs(pitch[run.ticks] ?? 0) * unit * tickRate);
    if (strafe === (KEY_BITS.left | KEY_BITS.right)) bothKeys++;
    if (strafe !== held) {
      if (held !== 0) shortestPress = Math.min(shortestPress, since);
      if (strafe !== 0 && !player.onGround && !player.onLadder) strafes++;
      [held, since] = [strafe, 0];
    }
    run.step();
    since += dt;
    inAir += dt;
    if (player.onGround || player.surfing || player.onLadder) touch();
  }
  // A run may end in the air.
  touch();
  const isHuman = bothKeys === 0 && shortestPress > HUMAN.press && Math.max(fastestTurn, fastestTilt) < HUMAN.flick && busiest <= 1;
  return { shortestPress, fastestTurn, fastestTilt, busiest, bothKeys, isHuman };
}
