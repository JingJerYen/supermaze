import type { ClimbTuning } from "../tuning/climb.js";
import { wrapCol } from "./ring.js";
import { cellKey, type ClimbPlayer, type ClimbState } from "./state.js";
import type { ClimbTower } from "./tower.js";
import type { ClimbEvent, ClimbInput } from "./types.js";

const EPS = 1e-6;

/**
 * How the climber moves: running, jumping, ladders, walls, floors and hatches
 * on the unrolled ring. It changes `state.player` in place and reports what
 * happened; hazards, pickups and the tide are ClimbSim's.
 */
export class ClimbBody {
  private readonly dt: number;
  private readonly S: number;

  constructor(
    private readonly tower: ClimbTower,
    private readonly state: ClimbState,
    private readonly tuning: ClimbTuning,
  ) {
    this.dt = 1 / tuning.tickRate;
    this.S = tuning.tower.storeyHeight;
  }

  /** The storey the feet are in, or stand on. */
  row(p: ClimbPlayer = this.state.player): number {
    return Math.floor((p.y + 0.01) / this.S);
  }

  col(p: ClimbPlayer = this.state.player): number {
    return wrapCol(Math.floor(p.x), this.tuning.tower.columns);
  }

  isWall(row: number, col: number): boolean {
    const c = wrapCol(col, this.tuning.tower.columns);
    return !!this.tower.cell(row, c)?.wall && !this.state.broken.has(cellKey(row, c));
  }

  /** Whether column `col` of storey `row` has a floor to stand on right now. */
  hasFloor(row: number, col: number): boolean {
    const c = wrapCol(col, this.tuning.tower.columns);
    const cell = this.tower.cell(row, c);
    if (!cell || cell.floor === "gap") return false;
    const left = cell.floor === "crumble" ? this.state.crumbling.get(cellKey(row, c)) : undefined;
    return left === undefined || left > 0;
  }

  step(input: ClimbInput, events: ClimbEvent[]): void {
    const p = this.state.player;
    const t = this.tuning.player;
    p.stunSec = Math.max(0, p.stunSec - this.dt);
    p.safeSec = Math.max(0, p.safeSec - this.dt);
    p.ladderWait = Math.max(0, p.ladderWait - this.dt);
    p.coyote = p.grounded ? t.coyoteSec : Math.max(0, p.coyote - this.dt);
    const stunned = p.stunSec > 0;
    const moveX = stunned ? 0 : Math.sign(input.moveX);
    const moveY = stunned ? 0 : Math.sign(input.moveY);
    p.buffer = input.jump && !stunned ? t.jumpBufferSec : Math.max(0, p.buffer - this.dt);
    if (moveX !== 0) p.facing = moveX as -1 | 1;

    if (p.ladder) {
      this.climb(p.ladder, moveX, moveY, events);
      return;
    }
    if (!p.thrown && moveY !== 0 && p.ladderWait <= 0 && this.catchLadder(moveY, events)) return;
    this.jump(events);
    this.run(moveX);
    this.fall(input.jumpHeld && !stunned, events);
  }

  private climb(l: { row: number; col: number }, moveX: number, moveY: number, events: ClimbEvent[]): void {
    const p = this.state.player;
    const t = this.tuning.player;
    const foot = l.row * this.S;
    const top = foot + this.S;
    if (p.buffer > 0) {
      p.ladder = null;
      p.buffer = 0;
      p.ladderWait = t.ladderWaitSec;
      p.vy = t.jumpSpeed * 0.75;
      p.vx = moveX * t.runSpeed;
      events.push({ type: "jump", air: false });
      return;
    }
    p.vx = 0;
    p.vy = 0;
    p.x += (l.col + 0.5 - p.x) * Math.min(1, 16 * this.dt);
    p.y += moveY * t.climbSpeed * this.dt;
    const land = (y: number) => {
      p.y = y;
      p.ladder = null;
      p.grounded = true;
    };
    if (p.y >= top - EPS) {
      land(top);
      if (moveY > 0 && this.tower.cell(l.row + 1, l.col)?.ladder) this.onto(l.row + 1, l.col);
    } else if (p.y <= foot && moveY < 0) land(foot);
    else if (moveX !== 0 && moveY === 0) {
      // Sideways off the ladder: up onto the floor when nearly there, else let go.
      if (top - p.y < 0.5) land(top);
      else {
        p.ladder = null;
        p.vx = moveX * t.runSpeed;
      }
    }
  }

  private onto(row: number, col: number): void {
    const p = this.state.player;
    p.ladder = { row, col };
    p.grounded = false;
    p.vx = 0;
    p.vy = 0;
  }

  private catchLadder(moveY: number, events: ClimbEvent[]): boolean {
    const p = this.state.player;
    const row = this.row();
    const col = this.col();
    if (Math.abs(p.x - Math.floor(p.x) - 0.5) > this.tuning.player.ladderReach) return false;
    // Down only from the hatch at its top.
    const at = moveY > 0 ? row : p.grounded ? row - 1 : -1;
    if (at < 0 || !this.tower.cell(at, col)?.ladder) return false;
    this.onto(at, col);
    p.x = col + (p.x - Math.floor(p.x));
    if (moveY < 0) p.y -= 0.02;
    events.push({ type: "ladder" });
    return true;
  }

  private jump(events: ClimbEvent[]): void {
    const p = this.state.player;
    const t = this.tuning.player;
    if (p.buffer <= 0) return;
    if (p.grounded || p.coyote > 0) {
      p.vy = t.jumpSpeed;
      events.push({ type: "jump", air: false });
    } else if (p.airJumps > 0 && !p.thrown) {
      p.airJumps--;
      p.vy = t.airJumpSpeed;
      events.push({ type: "jump", air: true });
    } else return;
    p.buffer = 0;
    p.coyote = 0;
    p.grounded = false;
  }

  private run(moveX: number): void {
    const p = this.state.player;
    const t = this.tuning.player;
    const floor = p.grounded ? this.tower.cell(this.row(), this.col())?.floor : undefined;
    if (p.thrown) {
      // Straight up through the hatch, whatever the stick says.
      p.vx = 0;
      const mid = p.thrown.col + 0.5;
      const n = this.tuning.tower.columns;
      const off = ((mid - p.x + n * 1.5) % n) - n / 2;
      this.shift(off * Math.min(1, 18 * this.dt), 0);
      return;
    }
    const speed = t.runSpeed * (1 + this.tuning.boons.swiftShare * (this.state.boons.swift ?? 0));
    const accel = p.stunSec > 0 ? 8 : !p.grounded ? t.airAccel : floor === "ice" ? t.iceAccel : t.groundAccel;
    const want = moveX * speed;
    const change = accel * this.dt;
    p.vx += Math.max(-change, Math.min(change, want - p.vx));
    const belt = floor === "beltLeft" ? -1 : floor === "beltRight" ? 1 : 0;
    this.shift((p.vx + belt * this.tuning.hazards.beltSpeed) * this.dt, moveX);
  }

  /** Move sideways, stopping at walls and at the sides of a floor slab while passing through a hole in it. */
  private shift(dx: number, moveX: number): void {
    const p = this.state.player;
    const t = this.tuning.player;
    const n = this.tuning.tower.columns;
    p.x += dx;
    const dir = Math.sign(dx) || moveX;
    let pushing = false;
    if (dir !== 0) {
      const edge = p.x + dir * t.halfWidth;
      const col = Math.floor(edge);
      const feet = this.row();
      const head = Math.floor((p.y + t.height - 0.02) / this.S);
      const slabRow = Math.ceil((p.y + 0.001) / this.S);
      const inSlab = p.y < slabRow * this.S - t.stepUp && p.y + t.height > slabRow * this.S - this.tuning.tower.slab;
      if (this.isWall(feet, col) || this.isWall(head, col) || (inSlab && this.hasFloor(slabRow, col))) {
        p.x = dir > 0 ? col - t.halfWidth - EPS : col + 1 + t.halfWidth + EPS;
        p.vx = 0;
        pushing = moveX === dir && p.grounded && this.isWall(feet, col);
      }
    }
    p.pushSec = pushing ? p.pushSec + this.dt : 0;
    p.x = ((p.x % n) + n) % n;
  }

  private supported(row: number, x: number): boolean {
    const f = this.tuning.player.footHalf;
    return this.hasFloor(row, Math.floor(x - f)) || this.hasFloor(row, Math.floor(x + f));
  }

  private fall(held: boolean, events: ClimbEvent[]): void {
    const p = this.state.player;
    const t = this.tuning.player;
    if (p.grounded) {
      if (this.supported(this.row(), p.x)) {
        p.vy = 0;
        return;
      }
      p.grounded = false;
    }
    p.vy = Math.max(-t.maxFall, p.vy - t.gravity * this.dt);
    if (held && this.state.boons.feather && p.vy < -this.tuning.boons.featherFall) p.vy = -this.tuning.boons.featherFall;
    const before = p.y;
    let y = before + p.vy * this.dt;

    if (p.vy > 0) {
      const row = this.row();
      const ceiling = (row + 1) * this.S - this.tuning.tower.slab;
      if (y + t.height > ceiling && before + t.height <= ceiling + 0.05) {
        const col = Math.floor(p.x);
        if (this.hasFloor(row + 1, col)) {
          y = ceiling - t.height;
          p.vy = 0;
          p.thrown = null;
        } else {
          // Up through a hole: ease in between its sides.
          p.x = Math.min(col + 1 - t.halfWidth, Math.max(col + t.halfWidth, p.x));
        }
      }
      if (p.thrown && y >= (p.thrown.row + 1) * this.S + 0.05) p.thrown = null;
      p.y = y;
      return;
    }

    p.thrown = null;
    // The floor passed on the way down, or one a foot is only just below.
    for (const row of [Math.floor((before + EPS) / this.S), Math.ceil(before / this.S)]) {
      const level = row * this.S;
      const crossed = before >= level - EPS && y <= level;
      const justUnder = before < level && level - before <= t.stepUp;
      if ((crossed || justUnder) && this.supported(row, p.x)) {
        events.push({ type: "land", speed: -p.vy });
        p.y = level;
        p.vy = 0;
        p.grounded = true;
        p.airJumps = this.state.boons.airJump ? 1 : 0;
        return;
      }
    }
    p.y = y;
  }
}
