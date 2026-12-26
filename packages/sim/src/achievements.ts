import type { SimEvent } from "./events.js";
import type { SimulationState } from "./simulation.js";
import type { Tuning } from "./tuning/index.js";
import type { PlayerId } from "./types.js";

/**
 * Achievements (CLAUDE.md section 4.3): badges for things done in the tower climb
 * (judged in `climb/climbAchievements.ts`) and in the classic tower run (judged here).
 * Collection only; they change nothing in play. The ids are stable (a store's
 * achievement list may map onto them later) and the order here is the order
 * on the achievements page.
 */
export const ACHIEVEMENT_IDS = [
  "climbStone",
  "climbCandy",
  "climbSummit",
  "climbOneGo",
  "climbNoLamp",
  "climbCombo",
  "climbShards",
  "firstClimb",
  "champion",
  "speedClimb",
  "lastSecond",
  "darkClimb",
  "fullBag",
  "perfectRound",
  "lightsMaster",
  "teleport",
  "breaker",
  "halfway",
  "summit",
  "flawless",
] as const;
export type AchievementId = (typeof ACHIEVEMENT_IDS)[number];

/** The bars to clear; pages quote them in the descriptions. */
export const ACHIEVEMENT_GOALS = {
  /** perfectRound: final score of a floor, at least. */
  perfectScore: 170,
  /** speedClimb: seconds from "go" to climbing, at most. */
  speedClimbSec: 60,
  /** lastSecond: seconds left on the clock when climbing, at most. */
  lastSecondSec: 10,
  /** halfway: floor passed, at least. */
  halfwayFloor: 10,
} as const;

/** What one round has seen so far, for the achievements that need more than a single moment. */
export interface RoundTracker {
  earned: Set<AchievementId>;
  /** Switches flipped by the player. */
  switches: number;
}

export function newRoundTracker(): RoundTracker {
  return { earned: new Set(), switches: 0 };
}

/**
 * Feed one tick (the states either side of it and its events) for player `me`.
 * Returns the achievements earned on this tick, each at most once a round.
 */
export function trackRound(
  tr: RoundTracker,
  prev: SimulationState,
  next: SimulationState,
  events: readonly SimEvent[],
  me: PlayerId,
  tuning: Tuning,
): AchievementId[] {
  const found: AchievementId[] = [];
  const sec = (s: number) => s * tuning.tickRate;
  for (const e of events) {
    switch (e.type) {
      case "towerClimbed":
        if (e.playerId !== me) break;
        found.push("firstClimb");
        if (e.arrival === 0) found.push("champion");
        if (e.tick - next.freezeUntilTick <= sec(ACHIEVEMENT_GOALS.speedClimbSec)) found.push("speedClimb");
        if (next.endsAtTick - e.tick <= sec(ACHIEVEMENT_GOALS.lastSecondSec)) found.push("lastSecond");
        if (!next.lightsOn) found.push("darkClimb");
        if ((prev.players[me]?.items.length ?? 0) >= tuning.inventory.capacity) found.push("fullBag");
        break;
      case "lightsToggled":
        if (e.playerId === me && ++tr.switches >= Object.keys(next.switches).length) found.push("lightsMaster");
        break;
      case "teleported":
        if (e.playerId === me) found.push("teleport");
        break;
      case "placeableDestroyed":
        if (e.playerId === me && prev.placeables[e.placeableId]?.permanent) found.push("breaker");
        break;
    }
  }
  if (prev.status === "running" && next.status === "finished") {
    if ((next.result?.finalScores[me] ?? 0) >= ACHIEVEMENT_GOALS.perfectScore) found.push("perfectRound");
  }
  const fresh = [...new Set(found)].filter((id) => !tr.earned.has(id));
  for (const id of fresh) tr.earned.add(id);
  return fresh;
}
