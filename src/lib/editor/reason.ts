import type { MapPart } from '../map-file/map-file.types';
import { subjectOf } from '../map-file/subject';

/** Why something can not be, for a place where everybody sees which part is meant: without its name in front. */
export function plainReason(message: string, part: MapPart): string {
  const name = `${subjectOf('parts', 0, part)}: `;
  if (!message.startsWith(name)) return message;
  const text = message.slice(name.length);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
