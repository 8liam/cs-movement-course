import { MAX_FRAME_TIME } from '@unsurf/cs-movement';

/** Turns uneven frames into even physics ticks. */
export class FixedLoop {
  private leftover = 0;

  /**
   * Runs as many ticks as fit in the frame and returns how far the picture is
   * between the last two, 0 to 1. Long frames are cut, so a hitch slows the
   * game down instead of making it catch up.
   */
  advance(frameSeconds: number, tickRate: number, tick: (dt: number) => void): number {
    const dt = 1 / tickRate;
    this.leftover += Math.min(Math.max(frameSeconds, 0), MAX_FRAME_TIME);
    while (this.leftover >= dt) {
      this.leftover -= dt;
      tick(dt);
    }
    return this.leftover / dt;
  }

  reset(): void {
    this.leftover = 0;
  }
}
