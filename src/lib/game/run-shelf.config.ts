/** pro: a run without a teleport, and every run in a map without checkpoints. tp: a run with teleports. */
export const RUN_KINDS = ['pro', 'tp'] as const;
export type RunKind = (typeof RUN_KINDS)[number];
