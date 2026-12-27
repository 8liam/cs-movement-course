/** From the feet of a player who stands to the eyes. */
export const EYE_HEIGHT = 64;
/** Goes back to the editor. So does Esc. */
export const PLAY_KEY = 'KeyP';

export const PLAY_TEXT = {
  note: 'P or Esc goes back to the editor. R starts again.',
  click: 'Click to steer with the mouse.',
  noFinish: 'There is no finish zone yet, so every fall goes back to the spawn.',
  stage: (number: number) => `You play from stage ${number}. Falls and R go back to it.`,
  blocked: 'There is no room for a player where the camera is, so this is the spawn.',
} as const;
