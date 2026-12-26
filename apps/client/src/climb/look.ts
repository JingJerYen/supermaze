/**
 * How the tower climb looks and feels on screen: camera, light, tide. Rules
 * and balance numbers live in the sim's `tuning/climb.ts`, never here.
 */
export const CLIMB_LOOK = {
  camera: {
    fovDeg: 40,
    /** World units of height in view at the climber; a storey is 2.2. The Eagle Eye boon sees more. */
    viewHeight: 8.8,
    eagleViewHeight: 13.5,
    /** The eye sits this far above the climber's middle and looks this far above it. */
    eyeUp: 3.1,
    aimUp: 0.75,
    /** Looks this many columns ahead of a runner. */
    lead: 1.3,
    turnPerSec: 6,
    risePerSec: 5,
    leadPerSec: 1.6,
    /** Opening: starts this far up the tower and round it (columns), and takes this long. */
    introUp: 26,
    introTurn: 14,
    introSec: 2.6,
  },
  light: {
    /** The key light rides with the camera, turned this far to its right, so relief always reads. */
    sunTurnDeg: 42,
    sunUp: 11,
    sunOut: 13,
    shadowMap: 1024,
    shadowRadius: 8.5,
    /** The tower's own wall is drawn darker than what you can stand on. */
    coreShade: 0.6,
    lampColor: 0xffb45a,
    lampIntensity: 8,
    /** A soft light in front of the climber, so they stand out in every zone. */
    heroColor: 0xfff0d8,
    heroIntensity: 5,
    heroReach: 5.5,
    lampReach: 7,
  },
  /** Storeys built around the climber. */
  rowsBelow: 5,
  rowsAbove: 7,
  tide: {
    color: 0x0d0620,
    glow: 0x8a3dff,
    foam: 0xc58bff,
    /** Everything this close above the surface sinks into its colour. */
    reach: 3.4,
    radius: 260,
    /** The screen's edges darken when it is nearer than this below your feet. */
    alarmBelow: 4.5,
  },
  hero: { height: 0.95, depth: 0.52, ladderDepth: 0.72, turnPerSec: 16, squash: 0.28 },
  sky: { fadeSec: 1.8 },
  music: { alarmRate: 1.06 },
} as const;
