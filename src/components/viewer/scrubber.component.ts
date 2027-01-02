import { el } from '../../utils/dom';
import { clamp } from '../../utils/clamp';
import { STEP_SECONDS, STEP_SECONDS_LARGE } from '../../lib/viewer/viewer.config';
import { VIEWER_TEXT, placeText } from './viewer.config';

export interface ScrubberHandlers {
  readonly onStart: () => void;
  /** To this tick of the replay. */
  readonly onMove: (tick: number) => void;
  readonly onEnd: () => void;
}

export interface Stretch {
  readonly from: number;
  readonly to: number;
  /** How many there really are in a second. */
  readonly tickRate: number;
  /** Ticks at which a stage began. */
  readonly marks: readonly number[];
}

/** The bar of a run. A finger can land anywhere on it and pull, and it works with the arrow keys as well. */
export class Scrubber {
  readonly root = el('div', 'viewer-bar');
  private readonly track = el('div', 'viewer-bar-track');
  private readonly fill = el('div', 'viewer-bar-fill');
  private readonly thumb = el('div', 'viewer-bar-thumb');
  private readonly handlers: ScrubberHandlers;
  private stretch: Stretch = { from: 0, to: 1, tickRate: 1, marks: [] };
  private tick = 0;
  private finger: number | null = null;

  constructor(handlers: ScrubberHandlers) {
    this.handlers = handlers;
    const { root } = this;
    root.role = 'slider';
    root.tabIndex = 0;
    root.ariaLabel = VIEWER_TEXT.bar;
    root.append(this.track, this.thumb);
    root.addEventListener('pointerdown', (event) => {
      if (this.finger !== null || event.button !== 0) return;
      this.finger = event.pointerId;
      root.setPointerCapture(event.pointerId);
      handlers.onStart();
      this.pull(event);
    });
    root.addEventListener('pointermove', (event) => {
      if (event.pointerId === this.finger) this.pull(event);
    });
    for (const name of ['pointerup', 'pointercancel'] as const) {
      root.addEventListener(name, (event) => {
        if (event.pointerId !== this.finger) return;
        this.finger = null;
        handlers.onEnd();
      });
    }
    root.addEventListener('keydown', (event) => this.onKey(event));
  }

  show(stretch: Stretch): void {
    this.stretch = stretch;
    const marks = stretch.marks.map((tick) => {
      const mark = el('i', 'viewer-bar-mark');
      mark.style.left = `${this.shareOf(tick) * 100}%`;
      return mark;
    });
    this.track.replaceChildren(this.fill, ...marks);
    this.root.ariaValueMin = '0';
    this.root.ariaValueMax = `${stretch.to - stretch.from}`;
    this.tick = -1;
  }

  /** Called every frame. */
  set(tick: number): void {
    if (tick === this.tick) return;
    this.tick = tick;
    const { from, to, tickRate } = this.stretch;
    const share = this.shareOf(tick);
    this.fill.style.transform = `scaleX(${share})`;
    this.thumb.style.left = `${share * 100}%`;
    this.root.ariaValueNow = `${tick - from}`;
    this.root.ariaValueText = placeText(Math.max(0, tick - from) / tickRate, (to - from) / tickRate);
  }

  private shareOf(tick: number): number {
    const { from, to } = this.stretch;
    return clamp((tick - from) / Math.max(1, to - from), 0, 1);
  }

  private pull({ clientX }: PointerEvent): void {
    const { left, width } = this.track.getBoundingClientRect();
    const { from, to } = this.stretch;
    this.handlers.onMove(Math.round(from + clamp((clientX - left) / Math.max(1, width), 0, 1) * (to - from)));
  }

  private onKey(event: KeyboardEvent): void {
    const { from, to, tickRate } = this.stretch;
    const [step, leap] = [STEP_SECONDS * tickRate, STEP_SECONDS_LARGE * tickRate];
    const targets: Readonly<Record<string, number>> = {
      ArrowLeft: this.tick - step,
      ArrowDown: this.tick - step,
      ArrowRight: this.tick + step,
      ArrowUp: this.tick + step,
      PageDown: this.tick - leap,
      PageUp: this.tick + leap,
      Home: from,
      End: to,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    this.handlers.onMove(clamp(target, from, to));
  }
}
