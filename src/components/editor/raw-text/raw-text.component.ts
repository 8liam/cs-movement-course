import { readMap } from '../../../lib/map-file/read-map';
import { button, el } from '../../../utils/dom';
import { RAW_TEXT } from './raw-text.config';

export interface RawTextOptions {
  readonly id: string;
  /** What the file has in it. */
  readonly text: string;
  /** What was typed here before, to go on with, or null. */
  readonly typed: string | null;
  readonly onTyped: () => void;
  /** The text has no errors any more. Gives back why it could not be saved, or null. */
  readonly onFixed: (text: string) => Promise<string | null>;
}

/** The text of a file that is no map, with everything that is wrong with it, to be put right. */
export class RawText {
  readonly root: HTMLElement;
  private readonly area = el('textarea', 'ed-raw');
  private readonly list = el('ul', '');
  private readonly message = el('p', 'ed-problem');
  /** What the file has in it. */
  private saved: string;

  constructor({ id, text, typed, onTyped, onFixed }: RawTextOptions) {
    this.saved = text;
    this.area.id = 'editor-raw';
    this.area.spellcheck = false;
    this.area.value = typed ?? text;
    this.area.addEventListener('input', () => {
      this.check();
      onTyped();
    });
    this.message.role = 'alert';
    const label = el('label', 'ed-label', RAW_TEXT.text);
    label.htmlFor = this.area.id;
    const open = button('ed-button ed-play', RAW_TEXT.open, () => {
      if (!this.check()) {
        this.message.textContent = RAW_TEXT.stillWrong;
        return;
      }
      void onFixed(this.area.value).then((trouble) => {
        this.message.textContent = trouble;
      });
    });
    const side = el('section', '', el('h2', '', RAW_TEXT.problems), this.list, open, this.message);
    this.root = el('main', 'ed-broken', el('header', '', el('h1', '', RAW_TEXT.title(id)), el('p', '', RAW_TEXT.lead)), el('div', '', el('div', 'ed-raw-box', label, this.area), side));
    this.check();
  }

  /** What was typed here and is not in the file, or null. */
  get ownText(): string | null {
    return this.area.value === this.saved ? null : this.area.value;
  }

  /** The file is another one now. What was typed here stays. */
  meet(text: string): void {
    if (text === this.saved) return;
    if (this.area.value === this.saved) {
      this.area.value = text;
      this.message.textContent = RAW_TEXT.outside;
    } else this.message.textContent = RAW_TEXT.bothChanged;
    this.saved = text;
    this.check();
  }

  private check(): boolean {
    const reading = readMap(this.area.value);
    this.message.textContent = '';
    this.list.replaceChildren(...(reading.ok ? [] : reading.problems.map(({ message }) => el('li', '', message))));
    return reading.ok;
  }
}
