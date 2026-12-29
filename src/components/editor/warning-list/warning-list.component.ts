import type { ThingKey } from '../../../lib/editor/editor.types';
import type { MapEditor } from '../../../lib/editor/map-editor';
import { warningsFor } from '../../../lib/editor/map-warnings';
import type { MapWarning } from '../../../lib/editor/map-warnings';
import { nameOf, thingsOf } from '../../../lib/editor/things';
import { button, el } from '../../../utils/dom';
import { Flyout } from '../flyout/flyout.component';
import { MOST_WARNINGS, WARNING_LIST_TEXT } from './warning-list.config';

export interface WarningListHandlers {
  readonly onLook: (key: ThingKey) => void;
  /** The person wants to draw the zone that is missing. */
  readonly onDraw: (zone: 'start' | 'finish') => void;
  /** There is another list, so the marks in the picture are old. */
  readonly onFound: () => void;
}

/** How many things are worth a look, and what they are. */
export class WarningList {
  readonly root: HTMLElement;
  private readonly editor: MapEditor;
  private readonly handlers: WarningListHandlers;
  private readonly flyout = new Flyout({ name: WARNING_LIST_TEXT.none, stays: true });
  private readonly stop: () => void;

  constructor(editor: MapEditor, handlers: WarningListHandlers) {
    this.editor = editor;
    this.handlers = handlers;
    this.flyout.box.ariaLabel = WARNING_LIST_TEXT.label;
    this.root = this.flyout.root;
    this.stop = warningsFor(editor).subscribe(() => {
      this.show();
      handlers.onFound();
    });
    this.show();
  }

  /** With the keyboard in it. */
  open(): void {
    this.flyout.show(true);
    (this.flyout.box.querySelector('button') ?? this.flyout.button).focus();
  }

  dispose(): void {
    this.stop();
    this.flyout.dispose();
  }

  private show(): void {
    const { list } = warningsFor(this.editor);
    const { button: opener, box } = this.flyout;
    opener.textContent = list.length === 0 ? WARNING_LIST_TEXT.none : WARNING_LIST_TEXT.some(list.length);
    opener.classList.toggle('ed-warned', list.length > 0);
    if (list.length === 0) {
      box.replaceChildren(el('p', 'ed-empty', WARNING_LIST_TEXT.empty));
      return;
    }
    const more = list.length > MOST_WARNINGS ? [el('p', 'ed-empty', WARNING_LIST_TEXT.more(list.length - MOST_WARNINGS))] : [];
    box.replaceChildren(el('p', 'ed-note', WARNING_LIST_TEXT.note), el('ul', 'ed-warnings', ...list.slice(0, MOST_WARNINGS).map((warning) => el('li', '', this.row(warning)))), ...more);
  }

  private row({ key, text, missing }: MapWarning): HTMLElement {
    if (missing !== null) return el('div', 'ed-warning', el('b', '', WARNING_LIST_TEXT.map), el('span', '', text), button('ed-button', WARNING_LIST_TEXT.draw[missing], () => this.handlers.onDraw(missing)));
    const thing = key === null ? undefined : thingsOf(this.editor.map).get(key);
    if (key === null || thing === undefined) return el('div', 'ed-warning', el('b', '', WARNING_LIST_TEXT.map), el('span', '', text));
    const node = button('ed-warning', '', () => this.handlers.onLook(key));
    node.append(el('b', '', nameOf(thing)), el('span', '', text));
    return node;
  }
}
