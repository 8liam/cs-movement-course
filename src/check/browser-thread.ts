import { serve } from './threads/serve';

// A thread, not a window.
// oxlint-disable-next-line require-post-message-target-origin
const hear = serve((message) => self.postMessage(message));
self.addEventListener('message', ({ data }) => hear(data));
