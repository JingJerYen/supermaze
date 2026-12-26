import type { ClimbSim } from "./climbSim.js";
import { CLIMB_NO_INPUT, type ClimbInput } from "./types.js";

/**
 * Climbs by the shortest way of ladders to the next rest ring, jumping holes
 * and spikes. It proves in tests that every zone can be climbed with the real
 * controls, measures how long that takes, and plays the demo behind `?climb&bot`.
 */
export class ClimbBot {
  /** Steps to the goal by "row * columns + col", for the goal ring worked out last. */
  private dist = new Map<number, number>();
  private goal = -1;

  constructor(private readonly sim: ClimbSim) {}

  read(): ClimbInput {
    const { state, tuning, tower } = this.sim;
    if (state.status !== "running") return CLIMB_NO_INPUT;
    const p = state.player;
    const n = tuning.tower.columns;
    const S = tuning.tower.storeyHeight;
    const row = this.sim.row();
    const col = this.sim.col();
    const per = tuning.tower.storeysPerZone;
    const goal = (Math.floor(row / per) + 1) * per;
    if (goal !== this.goal) this.plan(goal);
    const d = (r: number, c: number) => this.dist.get(r * n + ((c % n) + n) % n) ?? Number.POSITIVE_INFINITY;
    const input: ClimbInput = { moveX: 0, moveY: 0, jump: false, jumpHeld: true };

    if (p.ladder) {
      input.moveY = d(p.ladder.row + 1, p.ladder.col) < d(p.ladder.row, p.ladder.col) ? 1 : -1;
      return input;
    }
    const cell = tower.cell(row, col);
    const here = d(row, col);
    const mid = Math.floor(p.x) + 0.5;
    const vertical = cell?.ladder && d(row + 1, col) < here ? 1 : tower.cell(row - 1, col)?.ladder && d(row - 1, col) < here ? -1 : 0;
    if (vertical !== 0 && p.grounded) {
      if (Math.abs(p.x - mid) < tuning.player.ladderReach * 0.8) input.moveY = vertical;
      else input.moveX = Math.sign(mid - p.x);
      return input;
    }
    const dir = d(row, col + 1) < d(row, col - 1) ? 1 : -1;
    input.moveX = dir;
    const risky = (c: number) => {
      const floor = tower.cell(row, c)?.floor;
      return floor === "gap" || floor === "spike" || floor === "bounce" || state.crumbling.has(`${row}:${((c % n) + n) % n}`);
    };
    if (p.grounded) {
      const toEdge = dir > 0 ? Math.floor(p.x) + 1 - p.x : p.x - Math.floor(p.x);
      if (risky(col + dir) && toEdge < 0.4 && p.y >= row * S - 0.01) input.jump = true;
    } else if (!risky(col) && risky(col + dir)) {
      // Over good floor with the next hole right behind it: brake and land here.
      input.moveX = p.vx * dir > 1 ? -dir : 0;
    }
    return input;
  }

  private plan(goal: number): void {
    const { tower, tuning } = this.sim;
    const n = tuning.tower.columns;
    this.goal = goal;
    this.dist = new Map();
    const queue: [number, number][] = [];
    const visit = (r: number, c: number, d: number) => {
      const col = ((c % n) + n) % n;
      if (r < 0 || r > goal || this.dist.has(r * n + col) || tower.cell(r, col)?.wall) return;
      this.dist.set(r * n + col, d);
      queue.push([r, col]);
    };
    visit(goal, tower.entryOf(goal / tuning.tower.storeysPerZone), 0);
    for (let i = 0; i < queue.length; i++) {
      const [r, c] = queue[i] as [number, number];
      const next = (this.dist.get(r * n + c) as number) + 1;
      visit(r, c + 1, next);
      visit(r, c - 1, next);
      if (tower.cell(r - 1, c)?.ladder) visit(r - 1, c, next);
      if (tower.cell(r, c)?.ladder) visit(r + 1, c, next);
    }
  }
}
