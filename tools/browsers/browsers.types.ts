/** Runs in a page or in Node. What it returns has to be the same everywhere. */
export type Check = () => string | Promise<string>;
/** By the name that is shown for each. */
export type Checks = Readonly<Record<string, Check>>;

export type Outcome =
  | { readonly where: string; readonly ran: true; readonly answers: ReadonlyMap<string, string> }
  | { readonly where: string; readonly ran: false; readonly reason: string };
