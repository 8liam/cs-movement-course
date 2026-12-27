/** What a button in the panel does. `at` is a place in the list of places where the bot got stuck. */
export type CheckAction =
  | { readonly kind: 'search' | 'measure' | 'stop' | 'play' | 'watch-player' | 'watch-bot' }
  | { readonly kind: 'look'; readonly at: number };

export interface CheckButton {
  readonly action: CheckAction;
  readonly name: string;
  readonly isMain?: boolean;
}

/** One stage in the list of how hard they are. */
export interface HardnessLine {
  readonly stage: string;
  readonly label: string;
  readonly measured: string;
}

/** A few lines that belong together, with what can be done about them. */
export interface CheckBlock {
  readonly title: string | null;
  readonly lines: readonly string[];
  readonly stages: readonly HardnessLine[];
  readonly buttons: readonly CheckButton[];
}

/** done: somebody or something finished it. open: nobody has yet. quiet: nothing to say about that. */
export type CheckTone = 'done' | 'open' | 'quiet';

/** Everything the panel says, in words. */
export interface CheckCard {
  /** Beside the question in the bar at the top. */
  readonly short: string;
  readonly tone: CheckTone;
  readonly problem: string | null;
  readonly blocks: readonly CheckBlock[];
  /** What a check does right now. It changes often. Null when none goes on. */
  readonly progress: string | null;
}
