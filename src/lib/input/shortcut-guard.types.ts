/** The part of the Keyboard API used here. TypeScript does not ship it: only Chromium browsers have it. */
export interface KeyboardLock {
  lock(codes: readonly string[]): Promise<void>;
}

/** What the guard needs from the page. */
export interface GuardedPage {
  /** null where the browser cannot hand over its shortcuts. */
  readonly keyboard: KeyboardLock | null;
  isFullscreen(): boolean;
  enterFullscreen(): Promise<void>;
  leaveFullscreen(): Promise<void>;
}
