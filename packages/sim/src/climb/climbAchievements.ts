import type { AchievementId } from "../achievements.js";
import type { ClimbSim } from "./climbSim.js";
import type { ClimbEvent } from "./types.js";

/** The bars to clear; the achievements page quotes them. */
export const CLIMB_GOALS = {
  /** climbCombo: shards in one unbroken chain. */
  combo: 6,
  /** climbShards: shards in one climb. */
  shards: 100,
} as const;

/** How the climb was begun and carried on, which the sim does not know. */
export interface ClimbRunInfo {
  startZone: number;
  continues: number;
}

/** The tower climb's achievements (CLAUDE.md section 4.3) that `e` completes. Pure; the caller keeps which are new. */
export function climbAchievements(sim: ClimbSim, e: ClimbEvent, run: ClimbRunInfo): AchievementId[] {
  const s = sim.state;
  const out: AchievementId[] = [];
  const zones = sim.tuning.zones;
  // Zones count when climbed into, not when started on.
  const reached = (theme: string) => e.type === "zone" && e.zone === zones.findIndex((z) => z.theme === theme);
  if (reached("stone")) out.push("climbStone");
  if (reached("candy")) out.push("climbCandy");
  if (reached("desert") && run.startZone === 0 && s.lit.size === 0) out.push("climbNoLamp");
  if (e.type === "summit" && run.startZone === 0) {
    out.push("climbSummit");
    if (run.continues === 0) out.push("climbOneGo");
  }
  if (e.type === "shard" && s.combo >= CLIMB_GOALS.combo) out.push("climbCombo");
  if (e.type === "shard" && s.shards >= CLIMB_GOALS.shards) out.push("climbShards");
  return out;
}
