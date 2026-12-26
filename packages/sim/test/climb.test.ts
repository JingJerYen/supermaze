import { describe, expect, it } from "vitest";
import {
  CLIMB_NO_INPUT,
  CLIMB_TUNING,
  ClimbBot,
  ClimbSim,
  ClimbTower,
  climbable,
  spikePhase,
  stretches,
  type ClimbCell,
  type ClimbEvent,
  type ClimbInput,
  type ClimbTuning,
} from "../src/index.js";

const T = CLIMB_TUNING;
const S = T.tower.storeyHeight;
const PER = T.tower.storeysPerZone;
const input = (over: Partial<ClimbInput>): ClimbInput => ({ ...CLIMB_NO_INPUT, ...over });
const noTide: ClimbTuning = { ...T, tide: { ...T.tide, graceSec: 1e9, maxLag: 1e9 } };

/** A sim whose ground and first storeys are plain floor, to try one thing at a time. */
function bare(edit: (cell: (row: number, col: number) => ClimbCell) => void = () => {}, tuning = noTide): ClimbSim {
  const sim = new ClimbSim({ seed: 1, tuning });
  for (let r = 0; r < 4; r++) {
    const row = sim.tower.row(r)!;
    row.cells = row.cells.map(() => ({ floor: "solid", wall: false, ladder: false }));
    Object.assign(row, { shards: [], lamp: null, key: null, chest: null });
  }
  edit((r, c) => sim.tower.cell(r, c)!);
  return sim;
}
function run(sim: ClimbSim, ticks: number, i: Partial<ClimbInput>): ClimbEvent[] {
  const out: ClimbEvent[] = [];
  for (let k = 0; k < ticks; k++) out.push(...sim.step(input({ ...i, jump: !!i.jump && k === 0 })));
  return out;
}
const has = (events: ClimbEvent[], type: ClimbEvent["type"]) => events.some((e) => e.type === type);

describe("climb tower", () => {
  it("is the same tower for the same seed and another for another", () => {
    const dump = (seed: number) => JSON.stringify(Array.from({ length: 40 }, (_, r) => new ClimbTower(seed, T).row(r)));
    expect(dump(7)).toBe(dump(7));
    expect(dump(7)).not.toBe(dump(8));
  });

  it("has a way up by ladders alone, dead ends, and everything to collect, in every zone", () => {
    let deadEnds = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const tower = new ClimbTower(seed, T);
      for (let z = 0; z < 9; z++) {
        const rows = Array.from({ length: PER }, (_, i) => tower.row(z * PER + i)!);
        expect(climbable(rows, tower.entryOf(z)), `seed ${seed} zone ${z}`).toBe(true);
        expect(rows.filter((r) => r.key !== null)).toHaveLength(1);
        expect(rows.filter((r) => r.lamp !== null).length).toBe(T.pickups.lampsPerZone);
        expect(rows.flatMap((r) => r.shards).length).toBeGreaterThan(12);
        for (const r of rows.slice(1)) deadEnds += stretches(r.cells).filter((s) => !s.some((c) => r.cells[c]!.ladder)).length;
      }
    }
    expect(deadEnds / (60 * 9)).toBeGreaterThan(3);
  });

  it("keeps hazards off ladders, and never puts a hole over a wall", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const tower = new ClimbTower(seed, T);
      for (let r = 1; r < 9 * PER; r++) {
        tower.row(r)!.cells.forEach((cell, c) => {
          if (cell.floor === "solid") return;
          expect(cell.wall || cell.ladder || tower.cell(r - 1, c)!.ladder, `seed ${seed} ${r}:${c} ${cell.floor}`).toBe(false);
          if (cell.floor === "gap") expect(tower.cell(r - 1, c)!.wall).toBe(false);
        });
      }
    }
  });
});

describe("climber", () => {
  it("runs round the ring and comes back to where it started", () => {
    const sim = bare();
    const x = sim.state.player.x;
    const ticks = Math.round((T.tower.columns / T.player.runSpeed) * T.tickRate);
    run(sim, ticks + 7, { moveX: 1 });
    expect(Math.abs(sim.state.player.x - x)).toBeLessThan(0.6);
  });

  it("stops at a wall, and the hammer breaks it", () => {
    const wall = (c: (r: number, k: number) => ClimbCell) => void (c(0, 3).wall = true);
    const plain = bare(wall);
    run(plain, 200, { moveX: 1 });
    expect(plain.state.player.x).toBeCloseTo(3 - T.player.halfWidth, 3);
    const armed = bare(wall);
    armed.state.boons.hammer = 1;
    expect(has(run(armed, 200, { moveX: 1 }), "wallBroken")).toBe(true);
    expect(armed.state.player.x).toBeGreaterThan(4);
  });

  it("climbs a ladder to the storey above and back down", () => {
    const sim = bare((c) => void (c(0, 0).ladder = true));
    run(sim, 60, { moveY: 1 });
    expect(sim.state.player).toMatchObject({ grounded: true, ladder: null });
    expect(sim.state.player.y).toBeCloseTo(S);
    run(sim, 60, { moveY: -1 });
    expect(sim.state.player.y).toBeCloseTo(0);
  });

  it("bumps its head on a floor", () => {
    const sim = bare();
    run(sim, 1, { jump: true });
    let top = 0;
    for (let k = 0; k < 60; k++) {
      sim.step(input({ jumpHeld: true }));
      top = Math.max(top, sim.state.player.y);
    }
    expect(top + T.player.height).toBeLessThanOrEqual(S - T.tower.slab + 1e-6);
    expect(sim.state.player.grounded).toBe(true);
  });

  it("falls through a hole when running into it, and clears it with a jump", () => {
    const hole = (c: (r: number, k: number) => ClimbCell) => {
      c(1, 4).floor = "gap";
    };
    const put = (sim: ClimbSim) => Object.assign(sim.state.player, { y: S, x: 1.5 });
    const walker = bare(hole);
    put(walker);
    run(walker, 90, { moveX: 1 });
    expect(walker.state.player.y).toBe(0);
    const jumper = bare(hole);
    put(jumper);
    while (jumper.state.player.x < 3.6) run(jumper, 1, { moveX: 1 });
    run(jumper, 50, { moveX: 1, jump: true });
    expect(jumper.state.player.y).toBeCloseTo(S);
    expect(jumper.state.player.x).toBeGreaterThan(5);
  });

  it("is thrown up through the hatch by a bouncer and can land beside it", () => {
    const sim = bare((c) => {
      c(0, 2).floor = "bounce";
      c(1, 2).floor = "gap";
    });
    const events = run(sim, 110, { moveX: 1 });
    expect(has(events, "bounce")).toBe(true);
    expect(sim.state.best).toBe(1);
  });

  it("is knocked back by spikes that are out", () => {
    const sim = bare((c) => void (c(0, 2).floor = "spike"));
    let hit = false;
    for (let k = 0; k < 400 && !hit; k++) {
      const wait = sim.state.player.x > 1.5 && spikePhase(sim.state.tick + 8, 0, 2, T) !== "out";
      hit = has(sim.step(input({ moveX: wait ? 0 : 1 })), "hit");
    }
    expect(hit).toBe(true);
    expect(sim.state.player.stunSec).toBeGreaterThan(0);
  });

  it("drops through cracked floor that has been stood on, and the floor comes back", () => {
    const sim = bare((c) => void (c(1, 3).floor = "crumble"));
    Object.assign(sim.state.player, { y: S, x: 3.5 });
    const events = run(sim, 60, {});
    expect(has(events, "crack") && has(events, "crumbled")).toBe(true);
    expect(sim.state.player.y).toBe(0);
    run(sim, (T.hazards.crumbleBackSec + 1) * T.tickRate, {});
    expect(sim.state.crumbling.size).toBe(0);
  });

  it("jumps a second time in the air only with the boon", () => {
    const sim = bare();
    run(sim, 10, { jump: true });
    expect(has(run(sim, 1, { jump: true }), "jump")).toBe(false);
    run(sim, 60, {});
    sim.state.boons.airJump = 1;
    run(sim, 60, { jump: true });
    run(sim, 10, { jump: true });
    expect(run(sim, 1, { jump: true })).toContainEqual({ type: "jump", air: true });
  });
});

describe("tide, lamps and chests", () => {
  it("rises, stops below a rest ring, and swallows a climber who lingers above it", () => {
    const sim = bare(() => {}, T);
    run(sim, 120 * T.tickRate, {});
    expect(sim.state.status).toBe("running");
    expect(sim.state.tide).toBeCloseTo(-T.tide.restBelow);
    Object.assign(sim.state.player, { y: S });
    const events = run(sim, 60 * T.tickRate, {});
    expect(has(events, "swallowed")).toBe(true);
    sim.revive();
    expect(sim.state.status).toBe("running");
    expect(sim.state.player.y - sim.state.tide).toBeCloseTo(T.run.reviveBelow);
  });

  it("is pushed down by shards and held by a lamp, which is also where you carry on", () => {
    const sim = bare(() => {}, { ...T, tide: { ...T.tide, graceSec: 0 } });
    const row = sim.tower.row(1)!;
    row.shards = [{ id: "s", x: 2.5, h: 0.5 }];
    row.lamp = 5;
    Object.assign(sim.state.player, { y: S });
    sim.state.tide = -2;
    const events = run(sim, 80, { moveX: 1 });
    expect(has(events, "shard") && has(events, "lamp")).toBe(true);
    expect(sim.state.tide).toBeLessThan(-2 - T.tide.shardPush);
    expect(sim.state.tideHold).toBeGreaterThan(0);
    expect(sim.state.checkpoint).toEqual({ row: 1, col: 5 });
  });

  it("the amulet saves you from the tide once", () => {
    const sim = bare(() => {}, T);
    sim.state.boons.amulet = 1;
    Object.assign(sim.state.player, { y: S });
    sim.state.tide = S + 1;
    expect(has(sim.step(CLIMB_NO_INPUT), "rescued")).toBe(true);
    expect(sim.state.boons.amulet).toBe(0);
    sim.state.tide = sim.state.player.y + 1;
    expect(has(sim.step(CLIMB_NO_INPUT), "swallowed")).toBe(true);
  });

  it("a chest offers three boons for the key, and a random one without it", () => {
    for (const hasKey of [true, false]) {
      const sim = bare();
      sim.tower.row(1)!.chest = 1;
      sim.state.hasKey = hasKey;
      Object.assign(sim.state.player, { y: S });
      run(sim, 30, { moveX: 1 });
      if (hasKey) {
        expect(sim.state.status).toBe("choosing");
        expect(new Set(sim.state.offers).size).toBe(3);
        expect(has(sim.choose(1), "boon")).toBe(true);
      }
      expect(sim.state.status).toBe("running");
      expect(Object.values(sim.state.boons)).toEqual([1]);
    }
  });

  it("starting on a later zone gives a boon for each zone skipped", () => {
    const sim = new ClimbSim({ seed: 3, startZone: 3 });
    expect(sim.row()).toBe(3 * PER);
    expect(Object.values(sim.state.boons).reduce((a, b) => a + b, 0)).toBe(3);
  });
});

describe("the whole climb", () => {
  /** The bot's climb: seconds to each zone, and how it ended. */
  function climb(seed: number, zones: number, tuning: ClimbTuning) {
    const sim = new ClimbSim({ seed, tuning });
    const bot = new ClimbBot(sim);
    const at: number[] = [];
    for (let k = 0; k < 60 * 60 * 8 && at.length < zones; k++) {
      if (sim.state.status === "choosing") sim.choose(0);
      for (const e of sim.step(bot.read())) if (e.type === "zone") at.push(sim.state.tick / tuning.tickRate);
      if (sim.state.status === "over") break;
    }
    return { at, sim };
  }

  it("can be climbed to the summit and beyond with the real controls, on many towers", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { at, sim } = climb(seed, 8, noTide);
      expect(at, `seed ${seed} stuck on storey ${sim.state.best}`).toHaveLength(8);
      expect(sim.state.summit).toBe(true);
    }
  });

  it("replays the same from the same seed and inputs", () => {
    const end = () => {
      const { sim } = climb(11, 3, T);
      return JSON.stringify({ ...sim.state, taken: [...sim.state.taken], lit: [...sim.state.lit] });
    };
    expect(end()).toBe(end());
  });
});
