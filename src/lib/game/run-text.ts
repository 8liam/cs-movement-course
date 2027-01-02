import { count, score } from '../../utils/format';
import type { MovementSettings, RoomDefinition } from '../room/room.types';
import type { ScoreEvent } from '../sandbox/sandbox.types';

/** The movement settings in the corner of the screen. */
export function describeMovement(movement: MovementSettings): string {
  return [
    ...(movement.game === 'css' ? ['player of CS:S'] : []),
    `air accelerate ${movement.airAccelerate}`,
    `auto bhop ${movement.autobhop ? 'on' : 'off'}`,
    `takeoff clamp ${movement.bhopSpeedClamp ? '286' : movement.prestrafe === 'kzt' ? '380' : movement.prestrafe === 'skz' ? 'as SimpleKZ' : 'off'}`,
    `prestrafe ${movement.prestrafe}`,
    `stamina ${movement.stamina ? 'on' : 'off'}`,
  ].join('\n');
}

/** What is said at the finish, in parts. */
export function describeScore({ value, teleports, falls }: ScoreEvent, { score: kind, checkpoints }: Pick<RoomDefinition, 'score' | 'checkpoints'>): string[] {
  const parts = [score(value, kind)];
  if (falls > 0) parts.push(count(falls, 'FALL'));
  if (teleports > 0) parts.push(count(teleports, 'TELEPORT'));
  else if (checkpoints === true) parts.push('PRO RUN');
  return parts;
}
