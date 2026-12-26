import { SeededRandom } from "../random/seeded.js";
import { CLIMB_TUNING, type ClimbTuning } from "../tuning/climb.js";
import { ClimbBody } from "./body.js";
import { ringDist } from "./ring.js";
import { spikePhase } from "./spikes.js";
import { cellKey, type ClimbPlayer, type ClimbState } from "./state.js";
import { ClimbTower } from "./tower.js";
import { CLIMB_BOONS, STACKING_BOONS, type ClimbBoon, type ClimbEvent, type ClimbInput } from "./types.js";
import { zoneSpec } from "./zone.js";

export interface ClimbOptions {
  seed: number;
  tuning?: ClimbTuning;
  /** Zone to start on (its rest ring); the zones skipped each give a random boon. */
  startZone?: number;
  /** Begin with a pick of boons, as from a chest (full version). */
  startOffer?: boolean;
}

/**
 * The tower climb (CLAUDE.md section 4.1): run, jump and climb through a maze
 * wrapped round the tower while the dark tide rises. Same seed and same inputs
 * give the same climb. `step` advances one tick and returns what happened.
 */
export class ClimbSim {
  readonly tuning: ClimbTuning;
  readonly tower: ClimbTower;
  readonly state: ClimbState;
  private readonly body: ClimbBody;
  private readonly rng: SeededRandom;
  private readonly S: number;

  constructor(options: ClimbOptions) {
    this.tuning = options.tuning ?? CLIMB_TUNING;
    this.S = this.tuning.tower.storeyHeight;
    this.tower = new ClimbTower(options.seed >>> 0, this.tuning);
    this.rng = new SeededRandom((options.seed ^ 0x2f6e2b1) >>> 0);
    const zone = Math.max(0, Math.floor(options.startZone ?? 0));
    const row = zone * this.tuning.tower.storeysPerZone;
    const col = this.tower.entryOf(zone);
    this.state = {
      tick: 0,
      status: "running",
      player: this.standing(row, col),
      tide: row * this.S - this.tuning.tide.startBelow,
      tideHold: this.tuning.tide.graceSec,
      best: row,
      shards: 0,
      combo: 0,
      comboSec: 0,
      hasKey: false,
      boons: {},
      offers: [],
      taken: new Set(),
      lit: new Set(),
      opened: new Set(),
      broken: new Set(),
      crumbling: new Map(),
      checkpoint: { row, col },
      summit: zone >= this.tuning.zones.length,
    };
    this.body = new ClimbBody(this.tower, this.state, this.tuning);
    // Skipped chests: one random boon each, and the chest you start beside counts as opened.
    for (let z = 1; z <= zone; z++) {
      this.state.opened.add(z * this.tuning.tower.storeysPerZone);
      this.take(this.draw(1)[0] as ClimbBoon, []);
    }
    if (options.startOffer) this.offer();
  }

  private standing(row: number, col: number): ClimbPlayer {
    return {
      x: col + 0.5,
      y: row * this.S,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: true,
      ladder: null,
      thrown: null,
      stunSec: 0,
      safeSec: 0,
      coyote: 0,
      buffer: 0,
      airJumps: this.state?.boons.airJump ? 1 : 0,
      ladderWait: 0,
      pushSec: 0,
    };
  }

  /** Storey the player is in. */
  row(): number {
    return this.body.row();
  }

  col(): number {
    return this.body.col();
  }

  zone(row = this.row()): number {
    return Math.max(0, Math.floor(row / this.tuning.tower.storeysPerZone));
  }

  /** The summit's storey: the rest ring above the last zone. */
  summitRow(): number {
    return this.tuning.zones.length * this.tuning.tower.storeysPerZone;
  }

  step(input: ClimbInput): ClimbEvent[] {
    const s = this.state;
    if (s.status !== "running") return [];
    const events: ClimbEvent[] = [];
    s.tick++;
    this.body.step(input, events);
    this.floors(events);
    this.hammer(events);
    this.pickUp(events);
    this.arrive(events);
    this.raiseTide(events);
    return events;
  }

  /** The tile underfoot: bouncers throw, spikes sting, cracked floor gives way. */
  private floors(events: ClimbEvent[]): void {
    const s = this.state;
    const p = s.player;
    const h = this.tuning.hazards;
    const dt = 1 / this.tuning.tickRate;
    if (p.grounded) {
      const row = this.row();
      const col = this.col();
      const floor = this.tower.cell(row, col)?.floor;
      if (floor === "bounce") {
        p.grounded = false;
        p.coyote = 0;
        p.vy = h.bounceSpeed;
        p.thrown = { row, col };
        p.airJumps = s.boons.airJump ? 1 : 0;
        events.push({ type: "bounce", row, col });
      } else if (floor === "spike" && p.safeSec <= 0 && spikePhase(s.tick, row, col, this.tuning) === "out") {
        p.grounded = false;
        p.coyote = 0;
        p.vx = -p.facing * h.knockback;
        p.vy = h.knockUp;
        p.stunSec = h.stunSec;
        p.safeSec = h.safeSec;
        events.push({ type: "hit" });
      } else if (floor === "crumble" && !s.crumbling.has(cellKey(row, col))) {
        s.crumbling.set(cellKey(row, col), h.crumbleSec);
        events.push({ type: "crack", row, col });
      }
    }
    for (const [key, left] of s.crumbling) {
      const next = left - dt;
      if (left > 0 && next <= 0) {
        const [row, col] = key.split(":").map(Number) as [number, number];
        events.push({ type: "crumbled", row, col });
      }
      if (next <= -h.crumbleBackSec) s.crumbling.delete(key);
      else s.crumbling.set(key, next);
    }
  }

  private hammer(events: ClimbEvent[]): void {
    const p = this.state.player;
    if (!this.state.boons.hammer || p.pushSec < this.tuning.boons.hammerSec) return;
    const row = this.row();
    const col = (Math.floor(p.x + p.facing * 0.7) + this.tuning.tower.columns) % this.tuning.tower.columns;
    if (!this.body.isWall(row, col)) return;
    this.state.broken.add(cellKey(row, col));
    p.pushSec = 0;
    events.push({ type: "wallBroken", row, col });
  }

  private pickUp(events: ClimbEvent[]): void {
    const s = this.state;
    const p = s.player;
    const n = this.tuning.tower.columns;
    const reach = s.boons.magnet ? this.tuning.boons.magnetReach : this.tuning.pickups.reach;
    s.comboSec = Math.max(0, s.comboSec - 1 / this.tuning.tickRate);
    if (s.comboSec === 0) s.combo = 0;
    const here = this.row();
    for (let r = here - 1; r <= here + 1; r++) {
      for (const shard of this.tower.row(r)?.shards ?? []) {
        if (s.taken.has(shard.id)) continue;
        const y = r * this.S + shard.h;
        // Through a floor only the magnet's own storey counts, so dead ends keep their worth.
        if (Math.hypot(ringDist(shard.x, p.x, n), y - (p.y + this.tuning.player.height / 2)) > reach) continue;
        if (r !== here && Math.abs(y - (p.y + this.tuning.player.height / 2)) > this.tuning.pickups.reach) continue;
        s.taken.add(shard.id);
        s.shards++;
        s.combo++;
        s.comboSec = this.tuning.pickups.comboSec;
        this.pushTide(this.tuning.tide.shardPush * (1 + this.tuning.boons.glowShare * (s.boons.glow ?? 0)));
        events.push({ type: "shard", id: shard.id, x: shard.x, y, combo: s.combo });
      }
    }
    const row = this.tower.row(here);
    if (!row || p.y - here * this.S > 1.3) return;
    const at = (col: number | null) => col !== null && ringDist(col + 0.5, p.x, n) < 0.7;
    if (at(row.lamp) && !s.lit.has(cellKey(here, row.lamp as number))) {
      const col = row.lamp as number;
      s.lit.add(cellKey(here, col));
      s.checkpoint = { row: here, col };
      this.pushTide(this.tuning.tide.lampPush);
      s.tideHold = Math.max(s.tideHold, this.tuning.tide.lampHoldSec + this.tuning.boons.lanternHoldSec * (s.boons.lantern ?? 0));
      events.push({ type: "lamp", row: here, col });
    }
    if (at(row.key) && !s.taken.has(`key${here}`)) {
      s.taken.add(`key${here}`);
      s.hasKey = true;
      events.push({ type: "key", row: here, col: row.key as number });
    }
    if (at(row.chest) && here > 0 && p.grounded && !s.opened.has(here)) {
      s.opened.add(here);
      events.push({ type: "chest", row: here, hadKey: s.hasKey });
      if (s.hasKey) {
        s.hasKey = false;
        this.offer();
      } else this.take(this.draw(1)[0] as ClimbBoon, events);
    }
  }

  /** `count` different boons that would still do something. */
  private draw(count: number): ClimbBoon[] {
    const open = CLIMB_BOONS.filter((b) => STACKING_BOONS.has(b) || !this.state.boons[b]);
    return this.rng.shuffle([...open]).slice(0, count);
  }

  private offer(): void {
    this.state.offers = this.draw(this.tuning.boons.offers);
    this.state.status = "choosing";
  }

  /** Take one of the chest's offers; the climb goes on. */
  choose(index: number): ClimbEvent[] {
    const s = this.state;
    const boon = s.offers[index];
    if (s.status !== "choosing" || !boon) return [];
    const events: ClimbEvent[] = [];
    s.offers = [];
    s.status = "running";
    this.take(boon, events);
    return events;
  }

  private take(boon: ClimbBoon, events: ClimbEvent[]): void {
    this.state.boons[boon] = (this.state.boons[boon] ?? 0) + 1;
    if (boon === "airJump") this.state.player.airJumps = 1;
    events.push({ type: "boon", boon });
  }

  /** New storeys, zones and the summit. */
  private arrive(events: ClimbEvent[]): void {
    const s = this.state;
    if (!s.player.grounded) return;
    const row = this.row();
    if (row <= s.best) return;
    s.best = row;
    events.push({ type: "storey", row });
    if (!this.tower.row(row)?.rest) return;
    s.checkpoint = { row, col: this.col() };
    events.push({ type: "zone", zone: this.zone(row) });
    if (!s.summit && row >= this.summitRow()) {
      s.summit = true;
      events.push({ type: "summit" });
    }
  }

  private pushTide(by: number): void {
    const s = this.state;
    const floor = s.player.y - this.tuning.tide.maxLag;
    if (s.tide > floor) s.tide = Math.max(floor, s.tide - by);
  }

  /** How fast the tide would rise here, before holds and hurrying. */
  tideSpeed(): number {
    return zoneSpec(this.zone(), this.tuning).tideSpeed * (1 - this.tuning.boons.hourglassShare) ** (this.state.boons.hourglass ?? 0);
  }

  private raiseTide(events: ClimbEvent[]): void {
    const s = this.state;
    const p = s.player;
    const t = this.tuning.tide;
    const dt = 1 / this.tuning.tickRate;
    const behind = p.y - s.tide > t.maxLag;
    if (s.tideHold > 0 && !behind) s.tideHold = Math.max(0, s.tideHold - dt);
    else {
      let next = s.tide + this.tideSpeed() * (behind ? t.hurryFactor : 1) * dt;
      // A rest ring is safe for as long as you stay on it.
      const row = this.row();
      if (this.tower.row(row)?.rest) next = Math.min(next, Math.max(s.tide, row * this.S - t.restBelow));
      s.tide = next;
    }
    if (p.y + this.tuning.player.height * 0.4 >= s.tide) return;
    if (s.boons.amulet) {
      s.boons.amulet--;
      s.tide = p.y - this.tuning.boons.amuletPush;
      s.tideHold = this.tuning.tide.lampHoldSec;
      p.ladder = null;
      p.grounded = false;
      p.vy = this.tuning.player.jumpSpeed;
      p.safeSec = this.tuning.hazards.safeSec;
      events.push({ type: "rescued" });
      return;
    }
    s.status = "over";
    events.push({ type: "swallowed" });
  }

  /** Carry on after being swallowed: back at the last lamp or rest ring, with the tide pushed down. */
  revive(): void {
    const s = this.state;
    if (s.status !== "over") return;
    const { row, col } = s.checkpoint;
    s.player = this.standing(row, col);
    s.player.safeSec = this.tuning.hazards.safeSec;
    s.crumbling.clear();
    s.combo = 0;
    s.tide = row * this.S - this.tuning.run.reviveBelow;
    s.tideHold = this.tuning.run.reviveHoldSec;
    s.status = "running";
  }
}
