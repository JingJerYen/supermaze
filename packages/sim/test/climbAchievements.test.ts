import { describe, expect, it } from "vitest";
import { ACHIEVEMENT_IDS, CLIMB_GOALS, ClimbSim, climbAchievements, type ClimbEvent } from "../src/index.js";

const FRESH = { startZone: 0, continues: 0 };
const zoneOf = (sim: ClimbSim, theme: string) => sim.tuning.zones.findIndex((z) => z.theme === theme);

describe("climb achievements", () => {
  it("zones count when climbed into", () => {
    const sim = new ClimbSim({ seed: 1 });
    sim.state.lit.add("3");
    const into = (theme: string): ClimbEvent => ({ type: "zone", zone: zoneOf(sim, theme) });
    expect(climbAchievements(sim, into("stone"), FRESH)).toEqual(["climbStone"]);
    expect(climbAchievements(sim, into("candy"), FRESH)).toEqual(["climbCandy"]);
    expect(climbAchievements(sim, into("ice"), FRESH)).toEqual([]);
  });

  it("the desert without a lamp, from the ground only", () => {
    const sim = new ClimbSim({ seed: 1 });
    const e: ClimbEvent = { type: "zone", zone: zoneOf(sim, "desert") };
    expect(climbAchievements(sim, e, FRESH)).toEqual(["climbNoLamp"]);
    expect(climbAchievements(sim, e, { startZone: 1, continues: 0 })).toEqual([]);
    sim.state.lit.add("3");
    expect(climbAchievements(sim, e, FRESH)).toEqual([]);
  });

  it("the summit, and in one go only without continuing; never from a later zone", () => {
    const sim = new ClimbSim({ seed: 1 });
    expect(climbAchievements(sim, { type: "summit" }, FRESH)).toEqual(["climbSummit", "climbOneGo"]);
    expect(climbAchievements(sim, { type: "summit" }, { startZone: 0, continues: 1 })).toEqual(["climbSummit"]);
    expect(climbAchievements(sim, { type: "summit" }, { startZone: 2, continues: 0 })).toEqual([]);
  });

  it("shards: a long chain and a full purse", () => {
    const sim = new ClimbSim({ seed: 1 });
    const e: ClimbEvent = { type: "shard", id: "s", x: 0, y: 0, combo: 1 };
    sim.state.combo = CLIMB_GOALS.combo - 1;
    sim.state.shards = CLIMB_GOALS.shards - 1;
    expect(climbAchievements(sim, e, FRESH)).toEqual([]);
    sim.state.combo = CLIMB_GOALS.combo;
    sim.state.shards = CLIMB_GOALS.shards;
    expect(climbAchievements(sim, e, FRESH)).toEqual(["climbCombo", "climbShards"]);
  });

  it("only ids the list knows", () => {
    for (const id of ["climbStone", "climbCandy", "climbSummit", "climbOneGo", "climbNoLamp", "climbCombo", "climbShards"] as const) expect(ACHIEVEMENT_IDS).toContain(id);
  });
});
