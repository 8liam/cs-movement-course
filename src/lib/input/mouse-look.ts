import { MOUSE_SPIKE_COUNTS, MOUSE_SPIKE_RATIO, MOUSE_SPIKE_SLACK } from './input.config';

/** What a mouse turns, in counts. Positive is left and up. */
export interface Turnable {
  turn(yaw: number, pitch: number): void;
}

function isSpike(now: number, before: number): boolean {
  const size = Math.abs(now);
  return size > MOUSE_SPIKE_COUNTS && size > MOUSE_SPIKE_RATIO * Math.abs(before) + MOUSE_SPIKE_SLACK;
}

/** Raw mouse counts to turns of the view, without the first and the bogus ones. */
export class MouseLook {
  private lastX = 0;
  private lastY = 0;
  private skipNext = true;

  /** The first movement after locking the pointer can hold the whole way it travelled before. */
  restart(): void {
    this.skipNext = true;
    this.lastX = 0;
    this.lastY = 0;
  }

  move(view: Turnable, dx: number, dy: number): void {
    const skip = this.skipNext || isSpike(dx, this.lastX) || isSpike(dy, this.lastY);
    this.skipNext = false;
    this.lastX = dx;
    this.lastY = dy;
    if (!skip) view.turn(-dx, -dy);
  }
}
