import { button } from '../../utils/dom';
import { ICONS } from './viewer.config';
import type { IconName } from './viewer.config';

const SVG = 'http://www.w3.org/2000/svg';

/** A button with a picture instead of words. The words are there for whoever does not see it. */
export class IconButton {
  readonly root: HTMLButtonElement;
  private readonly path = document.createElementNS(SVG, 'path');

  constructor(className: string, icon: IconName, name: string, onClick: () => void) {
    this.root = button(`viewer-button viewer-icon ${className}`, '', onClick);
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.append(this.path);
    this.root.append(svg);
    this.set(icon, name);
  }

  set(icon: IconName, name: string): void {
    this.path.setAttribute('d', ICONS[icon]);
    this.root.ariaLabel = name;
    this.root.title = name;
  }
}
