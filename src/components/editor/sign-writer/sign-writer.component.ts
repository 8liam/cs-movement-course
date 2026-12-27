import { replaceThing } from '../../../lib/editor/commands';
import type { ThingKey } from '../../../lib/editor/editor.types';
import { firstMessage, writeField } from '../../../lib/editor/fields';
import type { MapEditor } from '../../../lib/editor/map-editor';
import { NEW_TEXT } from '../../../lib/editor/new-items.config';
import { thingsOf } from '../../../lib/editor/things';
import type { Spot } from '../../../lib/editor-view/camera';
import type { MapSign } from '../../../lib/map-file/map-file.types';
import { el } from '../../../utils/dom';
import { SIGN_WRITER_TEXT } from './sign-writer.config';

export interface SignWriterOptions {
  readonly editor: MapEditor;
  /** The element of the picture. */
  readonly picture: HTMLElement;
  /** Where on the picture a sign is, or null when it is out of sight. */
  readonly spotOf: (sign: MapSign) => Spot | null;
  /** The sign at a place on the page. */
  readonly signAt: (clientX: number, clientY: number) => ThingKey | null;
  readonly say: (message: string) => void;
}

/** Writes on a sign right in the picture: on a new one at once, on any other after a double click. */
export class SignWriter {
  readonly root = el('div', 'ed-writer');
  private readonly options: SignWriterOptions;
  private readonly box = el('textarea', 'ed-input');
  private readonly listeners = new AbortController();
  private known: ReadonlySet<string>;
  private writing: ThingKey | null = null;

  constructor(options: SignWriterOptions) {
    this.options = options;
    const { editor, picture, signAt } = options;
    this.known = new Set(editor.map.signs.map(({ id }) => id));
    this.box.setAttribute('aria-label', SIGN_WRITER_TEXT.label);
    this.box.spellcheck = false;
    this.box.addEventListener('blur', () => this.take());
    this.box.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        this.take();
      } else if (event.key === 'Escape') {
        event.stopPropagation();
        this.close();
      }
    });
    this.root.hidden = true;
    this.root.append(this.box, el('p', '', SIGN_WRITER_TEXT.hint));
    const { signal } = this.listeners;
    picture.addEventListener('dblclick', ({ clientX, clientY }) => {
      const key = signAt(clientX, clientY);
      if (key !== null) this.open(key);
    }, { signal });
    // The sign moves away under it.
    picture.addEventListener('wheel', () => this.take(), { signal, passive: true });
  }

  dispose(): void {
    this.listeners.abort();
    this.writing = null;
  }

  /** Looks for a sign that was just made. */
  look(): void {
    const { editor } = this.options;
    if (editor.isDragging) return;
    const { signs } = editor.map;
    const fresh = signs.filter(({ id, text }) => !this.known.has(id) && text === NEW_TEXT);
    this.known = new Set(signs.map(({ id }) => id));
    const [sign] = fresh;
    // The press of the mouse that made it still takes the keyboard away, so it opens with the next picture.
    if (sign !== undefined && fresh.length === 1 && editor.selection.has(sign.id)) requestAnimationFrame(() => this.open(sign.id));
  }

  private open(key: ThingKey): void {
    const { editor, spotOf } = this.options;
    const thing = thingsOf(editor.map).get(key);
    if (thing?.kind !== 'sign' || editor.locked.has(key) || this.listeners.signal.aborted) return;
    const spot = spotOf(thing.item);
    if (spot === null) return;
    editor.select([key]);
    this.writing = key;
    this.root.hidden = false;
    this.root.style.left = `${spot.x}px`;
    this.root.style.top = `${spot.y}px`;
    this.box.value = thing.item.text;
    this.box.focus();
    this.box.select();
  }

  private close(): void {
    this.writing = null;
    this.root.hidden = true;
  }

  private take(): void {
    const { editor, say } = this.options;
    const { writing: key, box: { value } } = this;
    this.close();
    const thing = key === null ? undefined : thingsOf(editor.map).get(key);
    if (key === null || thing?.kind !== 'sign' || value.trim() === '' || value === thing.item.text) return;
    const reading = writeField(thing, 'text', value);
    if (!reading.ok) {
      say(firstMessage(reading.problems));
      return;
    }
    const result = editor.change(SIGN_WRITER_TEXT.step, (map) => ({ map: replaceThing(map, key, reading.value) }));
    if (!result.ok) say(result.message);
  }
}
