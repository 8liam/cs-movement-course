import { parentPort } from 'node:worker_threads';
import { serve } from './threads/serve';

// A thread, not a window.
// oxlint-disable-next-line require-post-message-target-origin
const hear = serve((message) => parentPort?.postMessage(message));
parentPort?.on('message', hear);
