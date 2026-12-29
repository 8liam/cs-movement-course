/** Keeps the screen of a phone on while a run plays, where the browser can do that. */
export class ScreenGuard {
  private lock: WakeLockSentinel | null = null;
  private isWanted = false;

  set(isWanted: boolean): void {
    if (isWanted === this.isWanted) return;
    this.isWanted = isWanted;
    if (isWanted) void this.take();
    else this.release();
  }

  private async take(): Promise<void> {
    if (!('wakeLock' in navigator)) return;
    // Refused with a low battery, among others. The run plays anyway.
    const lock = await navigator.wakeLock.request('screen').catch(() => null);
    if (lock === null) return;
    this.release();
    // It may be over by the time the browser agrees.
    if (this.isWanted) this.lock = lock;
    else void lock.release();
  }

  private release(): void {
    void this.lock?.release().catch(() => {});
    this.lock = null;
  }
}
