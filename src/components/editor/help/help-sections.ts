import type { Command } from '../../../lib/editor-view/tool.types';
import { FIRST_HELP, HELP_TASKS, HELP_TEXT } from './help.config';
import type { HelpRow, HelpSection } from './help.types';
import { keysOf } from './key-text';

/** What is in the help, made from the commands themselves, so that none is missing. What a newcomer needs comes first. */
export function helpSections(commands: readonly Command[], isMac: boolean): readonly HelpSection[] {
  const left = new Map(commands.map((command): [string, HelpRow] => [command.id, { keys: keysOf(command, isMac), does: command.does }]).filter(([, { keys }]) => keys.length > 0));
  const rowsOf = (rows: readonly (HelpRow | string)[]): readonly HelpRow[] => rows.flatMap((row) => {
    if (typeof row !== 'string') return [row];
    const found = left.get(row);
    left.delete(row);
    return found === undefined ? [] : [found];
  });
  const sections = [{ title: HELP_TEXT.first, rows: FIRST_HELP }, ...HELP_TASKS].map(({ title, rows }) => ({ title, rows: rowsOf(rows) }));
  return left.size === 0 ? sections : [...sections, { title: HELP_TEXT.more, rows: [...left.values()] }];
}
