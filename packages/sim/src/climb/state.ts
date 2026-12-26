import type { ClimbBoon } from "./types.js";

export interface ClimbPlayer {
  /** Position of the feet: `x` runs round the ring (0 to columns), `y` is the height. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  grounded: boolean;
  /** On the ladder of this storey and column. */
  ladder: { row: number; col: number } | null;
  /** Thrown up by a bouncer in this column; held to its middle until clear of the hatch. */
  thrown: { row: number; col: number } | null;
  stunSec: number;
  safeSec: number;
  coyote: number;
  buffer: number;
  airJumps: number;
  /** Seconds until a ladder can be caught again. */
  ladderWait: number;
  /** Seconds spent pushing against a wall (the hammer needs a moment). */
  pushSec: number;
}

/** Everything about a climb that changes as it goes. */
export interface ClimbState {
  tick: number;
  status: "running" | "choosing" | "over";
  player: ClimbPlayer;
  /** Height of the dark tide's surface, and seconds left of a hold. */
  tide: number;
  tideHold: number;
  /** Highest storey stood on; the run's result. */
  best: number;
  shards: number;
  combo: number;
  comboSec: number;
  hasKey: boolean;
  /** Boons taken, with how many times. */
  boons: Partial<Record<ClimbBoon, number>>;
  /** What the open chest offers while `status` is "choosing". */
  offers: ClimbBoon[];
  /** Taken shards, lit lamps, opened chests and broken walls, by "row:col". */
  taken: Set<string>;
  lit: Set<string>;
  opened: Set<number>;
  broken: Set<string>;
  /** Crumbling floors by "row:col": seconds until they fall, then (negative) until they are back. */
  crumbling: Map<string, number>;
  /** Where a continue puts you: the last rest ring or lit lamp. */
  checkpoint: { row: number; col: number };
  summit: boolean;
}

export const cellKey = (row: number, col: number): string => `${row}:${col}`;
