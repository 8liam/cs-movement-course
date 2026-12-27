import type { Command, KeyChord } from '../../../lib/editor-view/tool.types';
import { COMMAND_KEY, KEY_NAMES } from './help.config';

function chordText({ code = '', key, command = false, shift = false }: KeyChord, isMac: boolean): string {
  const name = key ?? KEY_NAMES[code] ?? code.replace(/^(?:Key|Digit)/, '');
  return [command ? (isMac ? COMMAND_KEY.mac : COMMAND_KEY.other) : '', shift ? 'Shift' : '', name.length === 1 ? name.toUpperCase() : name]
    .filter((word) => word !== '')
    .join(' ');
}

/** The keys of a command for people, or null when it has none. */
export function keysText({ keys = [], shownKeys }: Command, isMac: boolean): string | null {
  if (shownKeys !== undefined) return shownKeys;
  return keys.length === 0 ? null : keys.map((chord) => chordText(chord, isMac)).join(' or ');
}
