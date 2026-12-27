import { Worker } from 'node:worker_threads';
import { createChecker } from './check';
import type { Checker } from './check.types';

/** Checks maps in threads of Node. `worker` is for a thread that was built elsewhere. */
export function createNodeChecker(worker = new URL('./check-node.js', import.meta.url)): Checker {
  return createChecker(({ onMessage, onError }) => {
    const thread = new Worker(worker);
    thread.on('message', onMessage);
    thread.on('error', onError);
    return {
      // A thread, not a window.
      // oxlint-disable-next-line require-post-message-target-origin
      send: (message) => thread.postMessage(message),
      close: async () => {
        await thread.terminate();
      },
    };
  });
}
