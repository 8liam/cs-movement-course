/** How far off the feet may be from where a surface says they should be, in units, to count as on it. Feet that fall `under` a floor missed it.
 * A player who touches down looks at a spot this far `ahead`, after this many seconds. */
export const ON = { floor: 20, ladder: 80, water: 80, slope: 64, beside: 18, under: 8, ahead: 100, settles: 0.3 } as const;
