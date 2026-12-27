import type { MapEditor } from '../../../lib/editor/map-editor';
import type { MapFile } from '../../../lib/map-file/map-file.types';
import { button, el } from '../../../utils/dom';
import { FIRST_STEPS, FIRST_STEPS_END, FIRST_STEPS_KEY, FIRST_STEPS_PARTS, FIRST_STEPS_TEXT } from './first-steps.config';
import type { FirstStep } from './first-steps.config';

/** A browser can forbid to remember anything. Then they come back with the next new map. */
function isOver(): boolean {
  try {
    return localStorage.getItem(FIRST_STEPS_KEY) !== null;
  } catch {
    return false;
  }
}

function remember(): void {
  try {
    localStorage.setItem(FIRST_STEPS_KEY, FIRST_STEPS_TEXT.done);
  } catch {
    // See above.
  }
}

/** What to do with a first map, in a corner of the picture. It goes away when all of it was done once. */
export class FirstSteps {
  readonly root = el('section', 'ed-first-steps');
  private readonly editor: MapEditor;
  private readonly done = new Set<FirstStep>();
  private parts: MapFile['parts'];
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(editor: MapEditor) {
    this.editor = editor;
    this.parts = editor.map.parts;
    this.root.ariaLabel = FIRST_STEPS_TEXT.title;
    this.root.hidden = isOver() || this.parts.length > FIRST_STEPS_PARTS;
    this.draw();
  }

  dispose(): void {
    clearTimeout(this.timer);
  }

  /** The map may have changed. */
  look(): void {
    const { map: { parts }, isDragging } = this.editor;
    if (this.root.hidden || isDragging || parts === this.parts) return;
    const before = new Map(this.parts.map((part) => [part.id, part]));
    this.parts = parts;
    if (parts.some(({ id }) => !before.has(id))) this.finish('place');
    if (parts.some((part) => (before.get(part.id) ?? part) !== part)) this.finish('move');
  }

  onPlay(isPlaying: boolean): void {
    if (isPlaying) this.finish('play');
    else if (this.done.has('play')) this.finish('back');
  }

  private finish(step: FirstStep): void {
    if (this.root.hidden || this.done.has(step)) return;
    this.done.add(step);
    this.draw();
    if (this.done.size < FIRST_STEPS.length) return;
    remember();
    this.timer = setTimeout(() => this.close(), FIRST_STEPS_END);
  }

  private close(): void {
    remember();
    this.root.hidden = true;
  }

  private draw(): void {
    const isAll = this.done.size === FIRST_STEPS.length;
    const next = FIRST_STEPS.find(({ id }) => !this.done.has(id));
    const steps = FIRST_STEPS.map((step) => {
      const node = el('li', this.done.has(step.id) ? 'is-done' : '', step.text);
      if (step === next) node.setAttribute('aria-current', 'step');
      if (this.done.has(step.id)) node.ariaLabel = `${step.text}, ${FIRST_STEPS_TEXT.done}`;
      return node;
    });
    this.root.replaceChildren(
      el('header', '', el('h2', '', FIRST_STEPS_TEXT.title), button('ed-button', isAll ? FIRST_STEPS_TEXT.close : FIRST_STEPS_TEXT.skip, () => this.close())),
      isAll ? el('p', '', FIRST_STEPS_TEXT.end) : el('ol', '', ...steps),
    );
  }
}
