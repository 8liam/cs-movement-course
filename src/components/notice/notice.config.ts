export const NOTICES = {
  touch: {
    title: 'Playing needs a keyboard and mouse',
    text: 'Strafe jumping takes WASD and a mouse. Open this page on a computer to play.',
  },
  webgl: {
    title: 'Playing needs WebGL 2',
    text: 'This browser cannot draw the rooms. Turn on hardware acceleration or try another browser.',
  },
} as const;

export type NoticeKind = keyof typeof NOTICES;
