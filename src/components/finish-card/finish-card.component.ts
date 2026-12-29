import { el } from '../../utils/dom';
import { FINISH_KEYS, FINISH_TEXT, wordsFor } from './finish-card.config';
import type { Finish } from './finish-card.types';

/** Over the game after a best run: how good it was, and the keys that go on from here. Everything in it is only ever text. */
export class FinishCard {
  readonly root = el('section', 'finish');

  constructor() {
    this.root.role = 'status';
    this.root.hidden = true;
  }

  show(finish: Finish | null): void {
    this.root.hidden = finish === null;
    if (finish === null) {
      this.root.replaceChildren();
      return;
    }
    const { word, isRecord, time, lines, send } = wordsFor(finish);
    this.root.replaceChildren(
      el('b', isRecord ? 'finish-word on' : 'finish-word', word),
      el('span', 'finish-time', time),
      ...(lines.length === 0 ? [] : [el('p', 'finish-lines', lines.join(' '))]),
      ...(send === null ? [] : [el('p', 'finish-send', el('kbd', '', FINISH_KEYS.send), send)]),
      el(
        'p',
        'finish-keys',
        el('span', '', el('kbd', '', FINISH_KEYS.again), FINISH_TEXT.again),
        el('span', '', el('kbd', '', FINISH_KEYS.watch), FINISH_TEXT.watch),
      ),
    );
  }
}
