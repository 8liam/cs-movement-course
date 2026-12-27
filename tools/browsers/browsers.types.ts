import type { BROWSERS } from './browsers.config.ts';

export type BrowserName = (typeof BROWSERS)[number];

/** Runs in a page or in Node. What it returns has to be the same everywhere. */
export type Check = () => string | Promise<string>;
/** By the name that is shown for each. */
export type Checks = Readonly<Record<string, Check>>;

export interface Answers {
  readonly where: string;
  readonly ran: true;
  readonly answers: ReadonlyMap<string, string>;
}

export type Outcome =
  | Answers
  | { readonly where: string; readonly ran: false; readonly reason: string };
