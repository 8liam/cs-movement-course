import type { Command, KeyChord } from '../../../lib/editor-view/tool.types';
import { COMMAND_KEY, KEY_NAMES, NO_KEYS, SHOWN_KEYS_BREAK } from './help.config';
import type { HelpKeys } from './help.types';

function capsOf({ code = '', key, command = false, shift = false }: KeyChord, isMac: boolean): readonly string[] {
  const name = key ?? KEY_NAMES[code] ?? code.replace(/^(?:Key|Digit)/, '');
  return [command ? (isMac ? COMMAND_KEY.mac : COMMAND_KEY.other) : '', shift ? 'Shift' : '', name.length === 1 ? name.toUpperCase() : name].filter((word) => word !== '');
}

/** The keys of a command, each as it is written on a keyboard. None for one that is not shown. */
export function keysOf({ keys = [], shownKeys }: Command, isMac: boolean): readonly HelpKeys[] {
  if (shownKeys === '') return NO_KEYS;
  if (shownKeys !== undefined) return [{ caps: shownKeys.split(SHOWN_KEYS_BREAK) }];
  return keys.map((chord) => ({ caps: capsOf(chord, isMac) }));
}

/** The keys of a command for people, or null when it has none. */
export function keysText(command: Command, isMac: boolean): string | null {
  const keys = keysOf(command, isMac);
  return keys.length === 0 ? null : keys.map(({ caps }) => caps.join(' ')).join(' or ');
}
