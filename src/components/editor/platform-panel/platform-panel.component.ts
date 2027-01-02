import { platformClock } from '../../../lib/editor/platform-clock';
import type { PlatformClock } from '../../../lib/editor/platform-clock';
import type { MapEditor } from '../../../lib/editor/map-editor';
import { platformSpeed, platformsIn, roundOf } from '../../../lib/editor/mover-shape';
import type { PlatformPart } from '../../../lib/editor/mover-shape';
import { plain } from '../../../lib/editor-view/numbers';
import { mapTickRate } from '../../../lib/map-file/lay-map';
import type { TickRate } from '../../../lib/room/room.types';
import { LiveText, button, el } from '../../../utils/dom';
import { PLATFORM_TEXT, TIME_STEP } from './platform-panel.config';

/** Shows the platforms in the picture at any time after the spawn. Nothing of it is in the map. */
export class PlatformPanel {
  readonly root: HTMLElement;
  private readonly editor: MapEditor;
  private readonly clock: PlatformClock;
  private readonly facts = el('p', 'ed-note');
  private readonly now = new LiveText('ed-unit');
  private readonly slider = el('input');
  private readonly play: HTMLButtonElement;
  private readonly start: HTMLButtonElement;
  private round = 0;

  constructor(editor: MapEditor, redraw: () => void) {
    this.editor = editor;
    this.clock = platformClock(editor);
    const { clock, slider } = this;
    this.play = button('ed-button', '', () => (clock.isPlaying ? clock.stopAt(clock.seconds) : clock.play()));
    this.start = button('ed-button', PLATFORM_TEXT.start, () => clock.stopAt(0));
    slider.type = 'range';
    slider.min = '0';
    slider.step = String(TIME_STEP);
    slider.addEventListener('input', () => clock.stopAt(Number(slider.value)));
    this.root = el('section', 'ed-panel', el('h2', '', PLATFORM_TEXT.title), this.facts, el('label', 'ed-field', el('span', 'ed-label', PLATFORM_TEXT.time), el('span', 'ed-controls', slider, this.now.node)), el('div', 'ed-actions', this.play, this.start));
    this.root.ariaLabel = PLATFORM_TEXT.title;
    clock.subscribe(() => {
      this.showTime();
      redraw();
    });
  }

  show(): void {
    const { map, selection } = this.editor;
    const all = platformsIn(map.parts);
    const chosen = all.filter(({ id }) => selection.has(id));
    // Without a platform nothing moves, and nobody could stop it.
    if (all.length === 0 && this.clock.seconds > 0) this.clock.stopAt(0);
    this.root.hidden = all.length === 0 || (chosen.length === 0 && this.clock.seconds === 0 && !this.clock.isPlaying);
    const tickRate = mapTickRate(map);
    this.round = Math.max(TIME_STEP, ...(chosen.length > 0 ? chosen : all).map((part) => roundOf(part, tickRate)));
    const [only, another] = chosen;
    this.facts.textContent = only === undefined || another !== undefined ? PLATFORM_TEXT.several : factsOf(only, tickRate);
    this.slider.max = String(this.round);
    this.showTime();
  }

  private showTime(): void {
    const { clock, round, slider } = this;
    // The slider goes to the end of the round as well, where all is as it began.
    const at = clock.isPlaying || clock.seconds > round ? clock.seconds % round : clock.seconds;
    slider.value = String(at);
    this.now.set(PLATFORM_TEXT.now(at.toFixed(1)));
    this.play.textContent = clock.isPlaying ? PLATFORM_TEXT.stop : PLATFORM_TEXT.play;
    this.start.disabled = !clock.isPlaying && clock.seconds === 0;
  }
}

function factsOf(part: PlatformPart, tickRate: TickRate): string {
  return PLATFORM_TEXT.facts(Math.round(platformSpeed(part)), plain(roundOf(part, tickRate)));
}
