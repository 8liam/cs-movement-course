import { createChecker } from './check';
import type { Checker } from './check.types';
import { CHECK_TEXT } from './check.config';

/** Checks maps in module workers of the browser. */
export function createBrowserChecker(): Checker {
  return createChecker(({ onMessage, onError }) => {
    const thread = new Worker(new URL('./browser-worker.ts', import.meta.url), { type: 'module' });
    thread.addEventListener('message', ({ data }) => onMessage(data));
    thread.addEventListener('error', ({ message }) => onError(new Error(CHECK_TEXT.broken(message))));
    return {
      // A thread, not a window.
      // oxlint-disable-next-line require-post-message-target-origin
      send: (message) => thread.postMessage(message),
      close: async () => thread.terminate(),
    };
  });
}
