import { COMMAND_GROUPS } from '../../../lib/editor-view/tool.types';
import type { Command } from '../../../lib/editor-view/tool.types';
import { button, el } from '../../../utils/dom';
import { HELP_TEXT, MOUSE_HELP } from './help.config';
import { keysText } from './key-text';

function section(title: string, rows: readonly (readonly [string, string])[]): HTMLElement {
  return el('section', '', el('h3', '', title), el('dl', '', ...rows.flatMap(([keys, does]) => [el('dt', '', keys), el('dd', '', does)])));
}

/** All keys, made from the commands themselves, so that none is missing. */
export function buildHelp(commands: readonly Command[], isMac: boolean): HTMLDialogElement {
  const node = el('dialog', 'ed-dialog ed-help');
  const title = el('h2', '', HELP_TEXT.title);
  title.id = 'editor-help-title';
  node.setAttribute('aria-labelledby', title.id);
  const groups = COMMAND_GROUPS.map((group) => {
    const rows = commands.flatMap((command): (readonly [string, string])[] => {
      const keys = command.group === group ? keysText(command, isMac) : null;
      return keys === null || keys === '' ? [] : [[keys, command.does]];
    });
    return section(group, rows);
  });
  node.append(el('header', '', title, button('ed-button', HELP_TEXT.close, () => node.close())), el('div', 'ed-columns', section(HELP_TEXT.mouse, MOUSE_HELP), ...groups));
  // A click beside it closes it as well.
  node.addEventListener('click', ({ target }) => {
    if (target === node) node.close();
  });
  return node;
}
