import { PALETTE_ORDER, PALETTE_SIGNS, PALETTE_ZONES } from '../../../lib/editor/new-items.config';
import type { NewKind } from '../../../lib/editor/new-items.config';
import type { MapFile } from '../../../lib/map-file/map-file.types';
import { button, el } from '../../../utils/dom';
import { DRAG_FROM, KIND_NAMES, KIND_NOTES, PALETTE_TEXT, TOOL_OF } from './palette.config';
import { pictureOf } from './picture';

/** A place on the page. */
export interface PagePlace {
  readonly clientX: number;
  readonly clientY: number;
}

export interface PaletteHandlers {
  /** In front of the camera, or at a place on the page. */
  readonly onAdd: (kind: NewKind, dropped: PagePlace | null) => void;
  /** It is over this place now. Null: it was let go, or somebody changed their mind. */
  readonly onDrag: (kind: NewKind, over: PagePlace | null) => void;
  readonly onNote: (note: string | null) => void;
}

/** Everything that can be put into a map. */
export class Palette {
  readonly root: HTMLElement;
  private readonly handlers: PaletteHandlers;
  private readonly parts = el('div', 'ed-tiles');
  private readonly zones = el('div', 'ed-tiles');
  private mode: MapFile['mode'] | null = null;
  private tool = '';

  constructor(handlers: PaletteHandlers) {
    this.handlers = handlers;
    this.root = el('section', 'ed-panel ed-palette', el('h2', '', PALETTE_TEXT.parts), this.parts, el('h2', '', PALETTE_TEXT.zones), this.zones);
    this.root.setAttribute('aria-label', PALETTE_TEXT.title);
  }

  /** What the mode needs most comes first, at the size that fits it. */
  show(mode: MapFile['mode']): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.parts.replaceChildren(...PALETTE_ORDER[mode].map((kind) => this.tile(kind, mode)));
    this.zones.replaceChildren(...[...PALETTE_ZONES, ...PALETTE_SIGNS].map((kind) => this.tile(kind, mode)));
  }

  /** Marks what is being drawn. Called on every frame. */
  showTool(tool: string): void {
    if (tool === this.tool) return;
    this.tool = tool;
    for (const node of this.zones.querySelectorAll<HTMLElement>('[data-tool]')) node.ariaPressed = String(node.dataset['tool'] === tool);
  }

  private tile(kind: NewKind, mode: MapFile['mode']): HTMLButtonElement {
    const { onAdd, onDrag, onNote } = this.handlers;
    let wasDragged = false;
    const node = button('ed-tile', '', () => {
      // The browser also calls the end of a drag a click when it ends where it began.
      if (!wasDragged) onAdd(kind, null);
      wasDragged = false;
    });
    const tool = TOOL_OF[kind];
    if (tool !== undefined) {
      node.dataset['tool'] = tool;
      node.ariaPressed = String(tool === this.tool);
    }
    node.append(pictureOf(kind, mode), el('span', '', KIND_NAMES[kind]));
    const note = `${KIND_NOTES[kind]} ${TOOL_OF[kind] === undefined ? PALETTE_TEXT.hint : PALETTE_TEXT.toolHint}`;
    for (const event of ['pointerenter', 'focus'] as const) node.addEventListener(event, () => onNote(note));
    for (const event of ['pointerleave', 'blur'] as const) node.addEventListener(event, () => onNote(null));
    node.addEventListener('pointerdown', ({ pointerId, clientX, clientY, button: pressed }) => {
      if (pressed !== 0) return;
      wasDragged = false;
      const end = new AbortController();
      const { signal } = end;
      node.setPointerCapture(pointerId);
      node.addEventListener('pointermove', (event) => {
        if (!wasDragged && Math.hypot(event.clientX - clientX, event.clientY - clientY) < DRAG_FROM) return;
        wasDragged = true;
        node.classList.add('is-dragged');
        onDrag(kind, event);
      }, { signal });
      const finish = (): void => {
        end.abort();
        node.classList.remove('is-dragged');
        onDrag(kind, null);
      };
      window.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || !wasDragged) return;
        // Escape means this drag, and not the selection as well.
        event.preventDefault();
        finish();
      }, { signal, capture: true });
      node.addEventListener('pointerup', (event) => {
        finish();
        if (wasDragged) onAdd(kind, event);
      }, { signal });
      node.addEventListener('pointercancel', finish, { signal });
    });
    return node;
  }
}
