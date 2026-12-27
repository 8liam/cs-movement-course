import type { ToThread } from './messages.schema';

export interface ThreadEvents {
  readonly onMessage: (message: unknown) => void;
  readonly onError: (error: Error) => void;
}

/** One thread, of Node or of a browser. */
export interface Thread {
  send(message: ToThread): void;
  /** Ends it at once, in the middle of its work. */
  close(): Promise<void>;
}

export type OpenThread = (events: ThreadEvents) => Thread;
