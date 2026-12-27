import { GUARDED_KEYS } from './input.config';
import type { GuardedPage, KeyboardLock } from './shortcut-guard.types';

function hasKeyboardLock(value: unknown): value is KeyboardLock {
  return typeof value === 'object' && value !== null && 'lock' in value;
}

export function browserPage(): GuardedPage {
  const keyboard: unknown = 'keyboard' in navigator ? navigator.keyboard : null;
  return {
    keyboard: hasKeyboardLock(keyboard) ? keyboard : null,
    isFullscreen: () => document.fullscreenElement !== null,
    enterFullscreen: () => document.documentElement.requestFullscreen({ navigationUI: 'hide' }),
    leaveFullscreen: () => document.exitFullscreen(),
  };
}

/**
 * Keeps Ctrl+W and Cmd+W from closing the tab, so that Ctrl and Cmd can duck.
 * A browser only hands its shortcuts to a page that is in fullscreen, and takes
 * them back when it leaves. Where it never does, the page stays as it is.
 *
 * The keys stay with the page while the menu is open. Handing them back during
 * a press of Esc makes the browser act on that same press and leave fullscreen.
 */
export class ShortcutGuard {
  private readonly page: GuardedPage;
  private isLocked = false;

  constructor(page: GuardedPage) {
    this.page = page;
  }

  get isSupported(): boolean {
    return this.page.keyboard !== null;
  }

  get isOn(): boolean {
    return this.isLocked && this.page.isFullscreen();
  }

  /** Call it from a click or a key press, or the browser refuses. */
  async take(): Promise<void> {
    const { keyboard } = this.page;
    if (keyboard === null || this.isOn) return;
    try {
      if (!this.page.isFullscreen()) await this.page.enterFullscreen();
      await keyboard.lock(GUARDED_KEYS);
      this.isLocked = true;
    } catch {
      // Refused, in a frame for example. The page still asks before it closes.
    }
  }

  leave(): void {
    if (this.isOn) void this.page.leaveFullscreen();
  }
}
