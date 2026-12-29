import { SHOWN_STRAFES } from '../../lib/trainer/strafe-trainer.config';
import { shareOf } from '../../lib/trainer/strafe-trainer';
import type { Strafe } from '../../lib/trainer/strafe-trainer.types';
import { BARS } from './trainer-panel.config';

/** A bar for each strafe, with its key under it. As high as its share of the speed that it could have gained. */
export class StrafeBars {
  readonly node: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D | null;
  private due = 0;
  /** What is on the screen, to draw nothing twice. */
  private drawn = '';

  constructor() {
    this.node = document.createElement('canvas');
    this.node.className = 'trainer-bars';
    const ratio = Math.min(devicePixelRatio, 2);
    this.node.width = BARS.width * ratio;
    this.node.height = BARS.height * ratio;
    this.context = this.node.getContext('2d');
    this.context?.scale(ratio, ratio);
  }

  update(strafes: readonly Strafe[], frameSeconds: number): void {
    this.due += frameSeconds;
    if (this.due < BARS.interval) return;
    this.due %= BARS.interval;
    const last = strafes.at(-1);
    const now = last === undefined ? '' : `${strafes.length} ${last.ticks}`;
    if (now === this.drawn) return;
    this.drawn = now;
    this.draw(strafes.slice(-SHOWN_STRAFES));
  }

  private draw(strafes: readonly Strafe[]): void {
    const { context } = this;
    if (context === null) return;
    const { width, height, gap, letters } = BARS;
    context.clearRect(0, 0, width, height);
    const wide = Math.min(BARS.widest, (width + gap) / Math.max(1, strafes.length) - gap);
    const high = height - letters;
    context.font = BARS.font;
    context.textAlign = 'center';
    for (const [index, strafe] of strafes.entries()) {
      const x = index * (wide + gap);
      const share = shareOf(strafe);
      const filled = Math.max(BARS.least, share * high);
      context.fillStyle = BARS.empty;
      context.fillRect(x, 0, wide, high);
      context.fillStyle = share < BARS.weakUnder ? BARS.weak : BARS.good;
      context.fillRect(x, high - filled, wide, filled);
      context.fillStyle = BARS.ink;
      context.fillText(BARS.names[strafe.side], x + wide / 2, height - 2);
    }
  }
}
