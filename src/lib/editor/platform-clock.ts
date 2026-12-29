import { perEditor } from './per-editor';

/**
 * How long ago the player would have started, for the platforms in the picture. It is at 0 while nobody
 * looks at them move: there they are where they are built.
 */
export class PlatformClock {
  private readonly listeners = new Set<() => void>();
  private now = 0;
  private isGoing = false;

  get seconds(): number {
    return this.now;
  }

  get isPlaying(): boolean {
    return this.isGoing;
  }

  play(): void {
    this.isGoing = true;
    this.tell();
  }

  /** Stands still at this time. */
  stopAt(seconds: number): void {
    this.isGoing = false;
    this.now = Math.max(0, seconds);
    this.tell();
  }

  /** Called for every picture. */
  advance(seconds: number): void {
    if (!this.isGoing || seconds === 0) return;
    this.now += seconds;
    this.tell();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private tell(): void {
    for (const listener of this.listeners) listener();
  }
}

export const platformClock = perEditor(() => new PlatformClock());
