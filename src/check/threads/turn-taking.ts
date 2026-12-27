/** Milliseconds that a thread works before it looks for messages. */
const WORK_TIME = 50;

/** Seconds since some moment of `performance.now()`. */
export const secondsSince = (begun: number): number => (performance.now() - begun) / 1000;

/** Work that takes long and can be stopped in between. */
export class TurnTaking {
  private readonly isStopped: () => boolean;
  private readonly until: number;
  private last = performance.now();

  constructor(seconds: number, isStopped: () => boolean) {
    this.until = this.last + seconds * 1000;
    this.isStopped = isStopped;
  }

  /** Lets messages in now and then. False when it is time to stop. */
  async goesOn(): Promise<boolean> {
    const now = performance.now();
    if (now - this.last >= WORK_TIME) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      this.last = performance.now();
    }
    return now < this.until && !this.isStopped();
  }
}
