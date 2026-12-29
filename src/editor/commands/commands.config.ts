/** What undo calls a step. */
export const STEPS = {
  add: (name: string) => `Add ${name}`,
  duplicate: 'Duplicate',
  delete: 'Delete',
  cut: 'Cut',
  paste: 'Paste',
  nudge: 'Nudge',
  turn: 'Turn',
  mirror: 'Mirror',
  order: 'Change the order',
  chain: 'Next ramp',
  freeShape: 'Change to a free shape',
} as const;

export const COMMAND_TEXT = {
  nothing: 'Select something first.',
  spawnStays: 'Every map needs its spawn, and every stage its own, so they stay.',
  spawnNoCopy: 'There is one spawn in a map. It can not be copied.',
  chainNeedsRamp: 'Select one ramp first. The next one begins where it ends.',
  noBlock: 'Select a block or a wedge first.',
  noPlatform: 'There is no platform in this map yet.',
  noStage: 'Select a stage or its spawn first.',
  copied: (count: number) => (count === 1 ? 'Copied.' : `Copied ${count} things.`),
} as const;
