import { seconds } from '../../utils/format';

/** Milliseconds the end of a run stays on the screen before the editor comes back. */
export const WATCH_REST = 2500;

export const WATCH_TEXT = {
  bot: (time: number) => [
    `WATCHING THE BOT  ${seconds(time)} s`,
    'This is the bot and no person. It takes the easiest way it finds, which may be a skip you did not mean.',
  ],
  player: (time: number) => [`WATCHING A PLAYER  ${seconds(time)} s`, 'Somebody finished this map here.'],
  keys: 'P or Esc goes back to the editor. R starts again.',
} as const;
