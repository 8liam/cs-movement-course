import { clamp } from '../../utils/clamp';
import type { Lean, LinePoint, Prestrafe, Strafe } from '../hand/pro-bot.types';
import { LEAN_ANGLE, PRESTRAFE, SLOPE_LINE, SPIN, STRAFES } from './propose.config';
import type { Random } from './random';

/** Left and right in turn. */
export function proposeStrafes(seconds: number, bend: number, random: Random): Strafe[] {
  const { each, most, shortest, even, uneven, reach } = STRAFES;
  const { spread, bend: bends } = random.chance(even.chance) ? even : uneven;
  const count = random.whole(2, clamp(Math.floor(seconds / each), 2, most));
  const parts = Array.from({ length: count }, () => random.between(1 - spread, 1 + spread));
  const sum = parts.reduce((total, part) => total + part, 0);
  const curve = random.normal(bend * bends);
  const far = random.between(...reach);
  const first = random.sign();
  return parts.map((part, index) => {
    const side = index % 2 === 0 ? first : -first;
    const along = curve * (1 - (2 * (index + 0.5)) / count);
    return {
      seconds: Math.max(shortest, (seconds * part) / sum),
      past: side * far * random.between(1 - spread, 1 + spread) + along,
    };
  });
}

/** One long turn to one side, for a flight that ends behind where it began. Air strafes bend a slow flight that far. */
export function proposeSpin(seconds: number, random: Random): Strafe[] {
  const count = random.whole(...SPIN.strafes);
  const side = random.sign();
  const turn = random.between(...SPIN.turn);
  const end = random.between(...SPIN.end);
  return Array.from({ length: count }, (_, index) => ({
    seconds: Math.max(STRAFES.shortest, (seconds / count) * random.between(...SPIN.uneven)),
    past: side * (end - turn * (1 - (index + 1) / count)),
  }));
}

export function proposeLean(random: Random): Lean {
  return { side: random.side(), angle: random.between(...LEAN_ANGLE) };
}

/** A line along a slope with a few bends in it. */
export function proposeLine(narrow: number, wide: number, random: Random): LinePoint[] {
  const { points, aside } = SLOPE_LINE;
  const count = random.whole(...points);
  return Array.from({ length: count }, (_, index) => ({
    at: clamp((index + random.between(-aside, aside)) / (count - 1), 0, 1),
    width: random.between(narrow, wide),
  }));
}

/** A KZTimer prestrafe, which SimpleKZ takes as well, up to the takeoff. */
export function proposePrestrafe(random: Random): Prestrafe {
  const side = random.side();
  const way = side === 'left' ? 1 : -1;
  const to = random.between(...PRESTRAFE.to);
  return {
    side,
    from: way * (to - random.between(...PRESTRAFE.turn)),
    to: way * to,
    wait: random.between(...PRESTRAFE.wait),
    seconds: random.between(...PRESTRAFE.seconds),
  };
}
