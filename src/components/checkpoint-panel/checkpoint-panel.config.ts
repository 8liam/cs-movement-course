export const CHECKPOINT_TEXT = {
  checkpoint: { key: '1', does: 'Checkpoint' },
  teleport: { key: '2', does: 'Teleport' },
  restart: { key: 'R', does: 'Restart' },
  needsGround: 'Stand on the ground first',
  needsCheckpoint: 'No checkpoint yet',
  blocked: 'A platform is in the way',
} as const;

/** How long a row stays lit after it was used. */
export const LIT = { frames: [{ opacity: 1 }, { opacity: 0 }], options: { duration: 450, easing: 'ease-out' } };
