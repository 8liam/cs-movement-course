/** The wall across a ramp: how far along it stands, the room its hole leaves around the face, and how far it reaches. */
export const KEYHOLE = {
  at: 0.7,
  /** Over the head of someone who rides the face. */
  spare: 30,
  beside: 60,
  /** Less than a player is wide, or they could fall through behind the ridge. */
  behind: 20,
  under: 40,
  depth: 24,
  reach: { left: 1600, right: 1600, up: 1400, down: 900 },
} as const;
