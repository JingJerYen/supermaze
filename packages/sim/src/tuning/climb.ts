/**
 * Balance numbers of the tower climb (CLAUDE.md section 4.1): the maze that
 * wraps around the outside of the tower. All of them are playtest values.
 * Lengths are in tiles (one column of the ring is one tile), heights in the
 * same unit, times in seconds.
 */
export type ClimbFeature = "gap" | "spike" | "crumble" | "bounce" | "ice" | "belt";

export interface ClimbZoneSpec {
  /** Visual theme id, also the music track (`game-<theme>`). */
  theme: string;
  /** Walls per ring: how many separate stretches a storey is cut into. More means more dead ends. */
  walls: number;
  /** Share of storeys that get a second way up besides the one true ladder. */
  extraLadders: number;
  /** How many of each hazard a storey gets on average. */
  features: Partial<Record<ClimbFeature, number>>;
  /** How fast the dark tide rises here. */
  tideSpeed: number;
}

export interface ClimbTuning {
  /** Simulation steps per second. A platformer needs finer steps than the grid race. */
  tickRate: number;
  tower: {
    /** Columns around the tower. */
    columns: number;
    /** Height of a storey, floor to floor, and thickness of the floor slab. */
    storeyHeight: number;
    slab: number;
    /** Storeys in a zone: one rest ring, then the maze. */
    storeysPerZone: number;
  };
  player: {
    height: number;
    /** Half the width used against walls, and half the width of the feet on a floor. */
    halfWidth: number;
    footHalf: number;
    runSpeed: number;
    groundAccel: number;
    airAccel: number;
    iceAccel: number;
    gravity: number;
    jumpSpeed: number;
    /** The second jump in the air (a boon); enough to come up through a hole. */
    airJumpSpeed: number;
    maxFall: number;
    climbSpeed: number;
    /** How far from a ladder's middle you still catch it. */
    ladderReach: number;
    /** After jumping off a ladder you cannot catch one again for this long. */
    ladderWaitSec: number;
    /** Grace after running off an edge, and how early a jump may be pressed before landing. */
    coyoteSec: number;
    jumpBufferSec: number;
    /** A foot this far below a ledge still steps onto it. Small enough that running into a hole drops you. */
    stepUp: number;
  };
  hazards: {
    /** Spikes: length of a full cycle, how long they are out, and the warning before. */
    spikeCycleSec: number;
    spikeOutSec: number;
    spikeWarnSec: number;
    stunSec: number;
    /** After a hit nothing hurts you for this long. */
    safeSec: number;
    knockback: number;
    knockUp: number;
    crumbleSec: number;
    crumbleBackSec: number;
    bounceSpeed: number;
    beltSpeed: number;
  };
  tide: {
    /** Where it starts below your feet, and how long it waits at the start. */
    startBelow: number;
    graceSec: number;
    /** It is never further below you than this; past it, it hurries by this factor. */
    maxLag: number;
    hurryFactor: number;
    /** Every light shard pushes it down by this much, every lamp by that much and holds it for a while. */
    shardPush: number;
    lampPush: number;
    lampHoldSec: number;
    /** On a rest ring it stops this far below the ring. */
    restBelow: number;
    /** Each lap of the zones past the summit makes it this much faster. */
    lapFactor: number;
  };
  pickups: {
    shardsPerZone: number;
    lampsPerZone: number;
    reach: number;
    /** Shards picked up within this long of each other count as one combo. */
    comboSec: number;
  };
  boons: {
    offers: number;
    swiftShare: number;
    magnetReach: number;
    lanternHoldSec: number;
    hourglassShare: number;
    glowShare: number;
    featherFall: number;
    hammerSec: number;
    amuletPush: number;
  };
  run: {
    /** Continues a run, for the free game. */
    maxContinues: number;
    /** After a continue the tide waits this far below you, for this long. */
    reviveBelow: number;
    reviveHoldSec: number;
  };
  zones: ClimbZoneSpec[];
}

export const CLIMB_TUNING: ClimbTuning = {
  tickRate: 60,
  tower: { columns: 32, storeyHeight: 2.2, slab: 0.25, storeysPerZone: 8 },
  player: {
    height: 0.9,
    halfWidth: 0.26,
    footHalf: 0.16,
    runSpeed: 5.4,
    groundAccel: 48,
    airAccel: 30,
    iceAccel: 7,
    gravity: 27,
    jumpSpeed: 7.4,
    airJumpSpeed: 8.6,
    maxFall: 14,
    climbSpeed: 4.6,
    ladderReach: 0.42,
    ladderWaitSec: 0.3,
    coyoteSec: 0.1,
    jumpBufferSec: 0.13,
    stepUp: 0.12,
  },
  hazards: {
    spikeCycleSec: 2.6,
    spikeOutSec: 1.0,
    spikeWarnSec: 0.45,
    stunSec: 0.4,
    safeSec: 1.4,
    knockback: 5,
    knockUp: 4.5,
    crumbleSec: 0.55,
    crumbleBackSec: 4,
    bounceSpeed: 12.4,
    beltSpeed: 2.6,
  },
  tide: {
    startBelow: 5,
    graceSec: 6,
    maxLag: 11,
    hurryFactor: 3,
    shardPush: 0.22,
    lampPush: 1.6,
    lampHoldSec: 4,
    restBelow: 1.6,
    lapFactor: 1.35,
  },
  pickups: { shardsPerZone: 26, lampsPerZone: 2, reach: 0.62, comboSec: 1.6 },
  boons: {
    offers: 3,
    swiftShare: 0.12,
    magnetReach: 2.6,
    lanternHoldSec: 4,
    hourglassShare: 0.15,
    glowShare: 0.6,
    featherFall: 2.4,
    hammerSec: 0.45,
    amuletPush: 7,
  },
  run: { maxContinues: 2, reviveBelow: 7, reviveHoldSec: 4 },
  // Bottom to top, each zone brings one new thing: from the garden to space.
  zones: [
    { theme: "garden", walls: 2, extraLadders: 0.7, features: { gap: 1 }, tideSpeed: 0.2 },
    { theme: "stone", walls: 3, extraLadders: 0.5, features: { gap: 1, spike: 1.6 }, tideSpeed: 0.24 },
    { theme: "desert", walls: 3, extraLadders: 0.4, features: { gap: 1, crumble: 2 }, tideSpeed: 0.28 },
    { theme: "candy", walls: 3, extraLadders: 0.4, features: { gap: 1.4, bounce: 1 }, tideSpeed: 0.32 },
    { theme: "ice", walls: 4, extraLadders: 0.4, features: { gap: 1.6, ice: 3, spike: 0.6 }, tideSpeed: 0.35 },
    { theme: "factory", walls: 4, extraLadders: 0.35, features: { gap: 1, belt: 2, spike: 1.6, crumble: 0.6 }, tideSpeed: 0.38 },
  ],
};
