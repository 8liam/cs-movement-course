import { expect, it } from 'vitest';
import type { Command } from '../../../lib/editor-view/tool.types';
import { helpSections } from './help-sections';
import { HELP_TEXT } from './help.config';
import { keysText } from './key-text';

function command(id: string, more: Partial<Command> = {}): Command {
  return { id, group: 'Map', does: id, keys: [{ code: 'KeyP' }], run: () => undefined, ...more };
}

it('begins with what a newcomer needs, and says it once', () => {
  const [first, ...rest] = helpSections([command('undo'), command('save'), command('play')], false);
  expect(first?.title).toBe(HELP_TEXT.first);
  expect(first?.rows.map(({ does }) => does)).toEqual(expect.arrayContaining(['play', 'undo']));
  expect(rest.flatMap(({ rows }) => rows.map(({ does }) => does))).not.toContain('undo');
  expect(rest.flatMap(({ rows }) => rows.map(({ does }) => does))).toContain('save');
});

it('shows a command that nobody put into a task, and none without a key', () => {
  const sections = helpSections([command('brand-new'), command('silent', { keys: [] }), command('hushed', { shownKeys: '' })], false);
  expect(sections.at(-1)).toEqual({ title: HELP_TEXT.more, rows: [{ keys: [{ caps: ['P'] }], does: 'brand-new' }] });
});

it('writes keys as they stand on the keyboard', () => {
  const redo = command('redo', { keys: [{ key: 'z', command: true, shift: true }, { key: 'y', command: true }] });
  expect(keysText(redo, true)).toBe('Cmd Shift Z or Cmd Y');
  expect(keysText(redo, false)).toBe('Ctrl Shift Z or Ctrl Y');
  expect(keysText(command('later', { shownKeys: '.' }), false)).toBe('.');
  expect(keysText(command('hushed', { shownKeys: '' }), false)).toBeNull();
});
