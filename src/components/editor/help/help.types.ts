/** Keys that are pressed together, and what the mouse does with them. */
export interface HelpKeys {
  readonly caps: readonly string[];
  readonly text?: string;
}

export interface HelpRow {
  /** One of them is enough. */
  readonly keys: readonly HelpKeys[];
  readonly does: string;
}

export interface HelpSection {
  readonly title: string;
  readonly rows: readonly HelpRow[];
}
