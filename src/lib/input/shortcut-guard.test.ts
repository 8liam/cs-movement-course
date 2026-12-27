import { describe, expect, it } from 'vitest';
import { GUARDED_KEYS } from './input.config';
import { ShortcutGuard } from './shortcut-guard';
import type { GuardedPage } from './shortcut-guard.types';

interface FakePage extends GuardedPage {
  fullscreen: boolean;
  locked: readonly string[];
}

function fakePage(options: { hasKeyboard?: boolean; refuses?: boolean } = {}): FakePage {
  const page: FakePage = {
    fullscreen: false,
    locked: [],
    keyboard:
      options.hasKeyboard === false
        ? null
        : {
            lock: async (codes) => {
              page.locked = codes;
            },
          },
    isFullscreen: () => page.fullscreen,
    enterFullscreen: async () => {
      if (options.refuses === true) throw new Error('refused');
      page.fullscreen = true;
    },
    leaveFullscreen: async () => {
      page.fullscreen = false;
    },
  };
  return page;
}

describe('ShortcutGuard', () => {
  it('goes fullscreen and takes W, every duck key and Esc', async () => {
    const page = fakePage();
    const guard = new ShortcutGuard(page);
    await guard.take();
    expect(guard.isOn).toBe(true);
    expect(page.locked).toBe(GUARDED_KEYS);
    expect(GUARDED_KEYS).toEqual(
      expect.arrayContaining(['KeyW', 'KeyC', 'ControlLeft', 'MetaLeft', 'Escape']),
    );
  });

  it('leaves fullscreen when told, and comes back on the next play', async () => {
    const page = fakePage();
    const guard = new ShortcutGuard(page);
    await guard.take();
    guard.leave();
    expect(page.fullscreen).toBe(false);
    expect(guard.isOn).toBe(false);
    await guard.take();
    expect(guard.isOn).toBe(true);
  });

  it('is off once the player leaves fullscreen', async () => {
    const page = fakePage();
    const guard = new ShortcutGuard(page);
    await guard.take();
    page.fullscreen = false;
    expect(guard.isOn).toBe(false);
  });

  it('leaves the page alone where the browser keeps its shortcuts', async () => {
    const page = fakePage({ hasKeyboard: false });
    const guard = new ShortcutGuard(page);
    await guard.take();
    expect(page.fullscreen).toBe(false);
    expect(guard.isOn).toBe(false);
  });

  it('plays on without the guard when fullscreen is refused', async () => {
    const guard = new ShortcutGuard(fakePage({ refuses: true }));
    await guard.take();
    expect(guard.isOn).toBe(false);
  });
});
