import type { ProMove } from '../hand/pro-bot.types';
import type { Spot } from '../hand/steering';

/** Decimals. */
const UNITS = 2;
const SECONDS = 4;

const units = (value: number): number => Number(value.toFixed(UNITS));
const seconds = (value: number): number => Number(value.toFixed(SECONDS));
const spot = ([x, z]: Spot): Spot => [units(x), units(z)];

/** A move with numbers that are short to send to another thread. The search plays it like this too. */
export function tidy(move: ProMove): ProMove {
  switch (move.kind) {
    case 'climb':
      return {
        ...move,
        yaw: units(move.yaw),
        pitch: units(move.pitch),
        turnSeconds: seconds(move.turnSeconds),
        ...(move.jumpAt === undefined ? {} : { jumpAt: units(move.jumpAt) }),
      };
    case 'slide':
      return {
        ...move,
        line: move.line.map(({ at, width }) => ({ at: seconds(at), width: units(width) })),
        ...(move.leave === undefined ? {} : { leave: seconds(move.leave) }),
      };
    case 'swim':
      return {
        ...move,
        through: move.through.map(([x, y, z]) => [units(x), units(y), units(z)]),
        turnSeconds: seconds(move.turnSeconds),
      };
    case 'flight': {
      const { runTo, lean, prestrafe, land, strafes, steer, tuck, reach, pitch } = move;
      return {
        ...move,
        ...(runTo === undefined ? {} : { runTo: spot(runTo) }),
        ...(lean === undefined ? {} : { lean: { ...lean, angle: units(lean.angle) } }),
        ...(prestrafe === undefined
          ? {}
          : {
              prestrafe: {
                side: prestrafe.side,
                from: units(prestrafe.from),
                to: units(prestrafe.to),
                wait: seconds(prestrafe.wait),
                seconds: seconds(prestrafe.seconds),
              },
            }),
        land: spot(land),
        strafes: strafes.map((strafe) => ({ seconds: seconds(strafe.seconds), past: units(strafe.past) })),
        ...(steer === undefined ? {} : { steer: units(steer) }),
        ...(tuck === undefined ? {} : { tuck: seconds(tuck) }),
        ...(reach === undefined ? {} : { reach: seconds(reach) }),
        ...(pitch === undefined ? {} : { pitch: units(pitch) }),
      };
    }
    case 'wait':
      return { ...move, seconds: seconds(move.seconds) };
  }
  return move satisfies never;
}
