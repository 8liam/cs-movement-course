/** Creates an element with a class and children. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== '') node.className = className;
  node.append(...children);
  return node;
}

export function button(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const node = el('button', className, text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/** Puts new children into a list and leaves the focus on the button that stands where the one was that had it. */
export function redraw(root: HTMLElement, children: readonly (Node | string)[]): void {
  const buttons = (): HTMLElement[] => [...root.querySelectorAll<HTMLElement>('button, a')];
  const at = buttons().findIndex((node) => node === document.activeElement);
  root.replaceChildren(...children);
  if (at >= 0) buttons()[at]?.focus({ preventScroll: true });
}

/** Text that is written every frame but touches the page only when it changes. */
export class LiveText {
  readonly node: HTMLElement;
  private shown = '';

  constructor(className: string) {
    this.node = el('span', className);
  }

  set(text: string): void {
    if (text === this.shown) return;
    this.shown = text;
    this.node.textContent = text;
  }
}

/** An element with one class that is switched every frame but changes rarely. */
export class LiveFlag {
  readonly node: HTMLElement;
  private readonly className: string;
  private isOn = false;

  constructor(node: HTMLElement, className: string) {
    this.node = node;
    this.className = className;
  }

  set(isOn: boolean): void {
    if (isOn === this.isOn) return;
    this.isOn = isOn;
    this.node.classList.toggle(this.className, isOn);
  }
}
