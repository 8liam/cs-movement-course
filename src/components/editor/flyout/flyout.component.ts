import { button, el } from '../../../utils/dom';

export interface FlyoutOptions {
  readonly name: string;
  /** Stays open while someone works in the picture. */
  readonly stays?: boolean;
  readonly onOpen?: () => void;
}

/** A button with a box under it that can be opened and closed. It never blocks the page. */
export class Flyout {
  readonly root: HTMLElement;
  readonly button: HTMLButtonElement;
  readonly box = el('div', 'ed-flyout-box');
  private readonly onOpen: (() => void) | undefined;
  private readonly listeners = new AbortController();

  constructor({ name, stays = false, onOpen }: FlyoutOptions) {
    this.onOpen = onOpen;
    this.button = button('ed-button', name, () => {
      // Safari does not give the keyboard to a button that is clicked, and Escape would go past it.
      this.button.focus();
      this.show(!this.isOpen);
    });
    this.button.ariaExpanded = 'false';
    this.box.hidden = true;
    this.box.role = 'group';
    this.box.ariaLabel = name;
    this.root = el('div', 'ed-flyout', this.button, this.box);
    this.root.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || this.box.hidden) return;
      event.stopPropagation();
      this.show(false);
      this.button.focus();
    });
    if (stays) this.box.classList.add('ed-stays');
    window.addEventListener('pointerdown', ({ target }) => {
      if (!(target instanceof Element) || this.root.contains(target)) return;
      // Two of them would lie on top of each other.
      if (!stays || target.closest('.ed-flyout') !== null) this.show(false);
    }, { capture: true, signal: this.listeners.signal });
  }

  get isOpen(): boolean {
    // It can also be a word, for boxes that a search on the page opens.
    return this.box.hidden === false;
  }

  show(isOpen: boolean): void {
    if (isOpen === this.isOpen) return;
    this.box.hidden = !isOpen;
    this.button.ariaExpanded = String(isOpen);
    if (isOpen) this.onOpen?.();
  }

  dispose(): void {
    this.listeners.abort();
  }
}
