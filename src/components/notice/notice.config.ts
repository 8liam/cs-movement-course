export const NOTICES = {
  webgl: {
    title: 'This needs WebGL 2',
    text: 'This browser cannot draw the rooms. Turn on hardware acceleration or try another browser.',
  },
} as const;

export type NoticeKind = keyof typeof NOTICES;
