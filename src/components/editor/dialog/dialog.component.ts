import { button, el } from '../../../utils/dom';

export interface Choice<Value> {
  readonly value: Value;
  readonly name: string;
  readonly isMain?: boolean;
}

/** Asks a question over the page. Null when it was closed without an answer. */
export function ask<Value>(parent: HTMLElement, title: string, lines: readonly string[], choices: readonly Choice<Value>[]): Promise<Value | null> {
  return new Promise((settle) => {
    const node = el('dialog', 'ed-dialog');
    let answer: Value | null = null;
    const heading = el('h2', '', title);
    heading.id = 'editor-question';
    node.setAttribute('aria-labelledby', heading.id);
    const buttons = choices.map(({ value, name, isMain = false }) =>
      button(isMain ? 'ed-button ed-play' : 'ed-button', name, () => {
        answer = value;
        node.close();
      }));
    node.append(heading, ...lines.map((line) => el('p', '', line)), el('div', 'ed-actions', ...buttons));
    node.addEventListener('close', () => {
      node.remove();
      settle(answer);
    });
    parent.append(node);
    node.showModal();
  });
}
