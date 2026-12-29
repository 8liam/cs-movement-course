import type { Command } from '../../../lib/editor-view/tool.types';
import { button, el } from '../../../utils/dom';
import { closeBeside } from '../dialog/dialog.component';
import { helpSections } from './help-sections';
import { HELP_TEXT } from './help.config';
import type { HelpKeys, HelpRow, HelpSection } from './help.types';

function keyCaps(keys: readonly HelpKeys[]): HTMLElement {
  return el('dt', '', ...keys.flatMap(({ caps, text }, index) => [
    ...(index > 0 ? [el('span', 'ed-or', HELP_TEXT.or)] : []),
    ...caps.map((cap) => el('kbd', 'ed-key', cap)),
    ...(text === undefined ? [] : [el('span', '', text)]),
  ]));
}

function section(className: string, { title, rows }: HelpSection): HTMLElement {
  return el('section', className, el('h3', '', title), el('dl', '', ...rows.map(({ keys, does }: HelpRow) => el('div', '', keyCaps(keys), el('dd', '', does)))));
}

/** All keys, and what the mouse does. */
export function buildHelp(commands: readonly Command[], isMac: boolean): HTMLDialogElement {
  const node = el('dialog', 'ed-dialog ed-help');
  const title = el('h2', '', HELP_TEXT.title);
  title.id = 'editor-help-title';
  node.setAttribute('aria-labelledby', title.id);
  const [first, ...tasks] = helpSections(commands, isMac);
  node.append(
    title,
    ...(first === undefined ? [] : [section('ed-help-first', first)]),
    el('div', 'ed-columns', ...tasks.map((task) => section('', task))),
    el('div', 'ed-actions ed-foot', button('ed-button', HELP_TEXT.close, () => node.close())),
  );
  closeBeside(node);
  return node;
}
