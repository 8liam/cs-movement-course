import { SAY_MS } from '../../../lib/editor-view/view.config';
import { el } from '../../../utils/dom';

/** One message over the picture, for a few seconds. */
export class Toast {
  readonly root = el('p', 'ed-toast');
  private timer = 0;

  constructor() {
    this.root.role = 'status';
  }

  say(message: string): void {
    this.root.textContent = message;
    this.root.classList.add('on');
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.root.classList.remove('on'), SAY_MS);
  }
}
