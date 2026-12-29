import { button, el } from '../../../utils/dom';

export interface Choice<Value> {
  readonly value: Value;
  readonly name: string;
  readonly isMain?: boolean;
  /** Something is gone after it. The keyboard begins on another one. */
  readonly isDanger?: boolean;
}

/** A press beside a dialog closes it, as Esc does. Not one on its edge, or one that began inside. */
export function closeBeside(node: HTMLDialogElement): void {
  node.addEventListener('pointerdown', ({ target, clientX, clientY }) => {
    const { left, right, top, bottom } = node.getBoundingClientRect();
    if (target === node && (clientX < left || clientX > right || clientY < top || clientY > bottom)) node.close();
  });
}

/** Asks a question over the page. Null when it was closed without an answer. */
export function ask<Value>(parent: HTMLElement, title: string, lines: readonly string[], choices: readonly Choice<Value>[]): Promise<Value | null> {
  return new Promise((settle) => {
    const node = el('dialog', 'ed-dialog');
    let answer: Value | null = null;
    const heading = el('h2', '', title);
    heading.id = 'editor-question';
    node.setAttribute('aria-labelledby', heading.id);
    const safe = choices.findIndex(({ isDanger = false }) => !isDanger);
    const buttons = choices.map(({ value, name, isMain = false, isDanger = false }, index) => {
      const made = button(isMain ? 'ed-button ed-play' : isDanger ? 'ed-button ed-danger' : 'ed-button', name, () => {
        answer = value;
        node.close();
      });
      made.autofocus = index === safe;
      return made;
    });
    node.append(heading, ...lines.map((line) => el('p', '', line)), el('div', 'ed-actions ed-foot', ...buttons));
    node.addEventListener('close', () => {
      node.remove();
      settle(answer);
    });
    closeBeside(node);
    parent.append(node);
    node.showModal();
  });
}
