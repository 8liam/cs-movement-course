import type { ProMove } from '../hand/pro-bot.types';
import type { Spot } from '../hand/steering';
import type { Nudge } from '../search/simulator';
import { ERRORS, PACE, SHORTEST_SWEEP } from './errors.config';
import type { Random } from './random';

/** The same move the way a person gets it this time: a little early or late, and a little off. `size` is how large the errors are, 1 for normal ones. */
export function slip(move: ProMove, random: Random, size: number): ProMove {
  const late = (): number => random.normal(ERRORS.timing * size);
  const aside = (): number => random.normal(ERRORS.aim * size);
  const beside = (): number => random.normal(ERRORS.line * size);
  if (move.kind === 'climb') {
    return {
      ...move,
      yaw: move.yaw + aside(),
      pitch: move.pitch + aside(),
      ...(move.jumpAt === undefined ? {} : { jumpAt: move.jumpAt + late() * PACE.climb }),
    };
  }
  if (move.kind === 'slide') {
    return {
      ...move,
      line: move.line.map(({ at, width }) => ({ at, width: width + beside() })),
      ...(move.leave === undefined ? {} : { leave: Math.min(1, move.leave + late()) }),
    };
  }
  if (move.kind === 'swim') {
    return {
      ...move,
      through: move.through.map(([x, y, z]) => [x + beside(), y + beside(), z + beside()]),
      turnSeconds: Math.max(SHORTEST_SWEEP, move.turnSeconds + late()),
    };
  }
  if (move.kind === 'wait') return { ...move, seconds: Math.max(0, move.seconds + late()) };
  const { runTo, lean, prestrafe, tuck, reach, strafes, land } = move;
  return {
    ...move,
    ...(runTo === undefined ? {} : { runTo: slipSpot(runTo, land, late() * PACE.run, beside()) }),
    ...(lean === undefined ? {} : { lean: { ...lean, angle: lean.angle + aside() } }),
    ...(prestrafe === undefined
      ? {}
      : {
          prestrafe: {
            ...prestrafe,
            from: prestrafe.from + aside(),
            to: prestrafe.to + aside(),
            wait: Math.max(0.01, prestrafe.wait + late()),
            seconds: Math.max(SHORTEST_SWEEP, prestrafe.seconds + late()),
          },
        }),
    ...(tuck === undefined ? {} : { tuck: Math.max(0, tuck + late()) }),
    ...(reach === undefined ? {} : { reach: Math.max(0, reach + late()) }),
    strafes: strafes.map(({ seconds, past }) => ({
      seconds: Math.max(SHORTEST_SWEEP, seconds + late()),
      past: past + aside(),
    })),
  };
}

/** A takeoff that comes too soon or too late, and a little beside the line. */
function slipSpot(
  [x, z]: Spot,
  [toX, toZ]: Spot,
  late: number,
  aside: number,
): Spot {
  const length = Math.max(1, Math.hypot(toX - x, toZ - z));
  const [alongX, alongZ] = [(toX - x) / length, (toZ - z) / length];
  return [x + alongX * late - alongZ * aside, z + alongZ * late + alongX * aside];
}

/** Standing a little off, and a little faster or slower. */
export function slipState(random: Random, size: number): Nudge {
  return {
    x: random.normal(ERRORS.place * size),
    z: random.normal(ERRORS.place * size),
    speed: 1 + random.normal(ERRORS.speed * size),
  };
}
