export const WARNING_MARK = {
  sign: '!',
  colour: [190, 88, 0],
  /** More than this are not drawn. The list has them all. */
  most: 200,
  /** From the top of a thing to the mark, in pixels, so that a name has room under it. */
  above: 36,
  width: 2,
  dash: [7, 4],
} as const;
