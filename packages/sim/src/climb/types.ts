import type { ClimbFeature } from "../tuning/climb.js";

/** What you stand on in one column of a storey. `gap` is a hole you fall through. */
export type ClimbFloor = "solid" | "gap" | "spike" | "crumble" | "bounce" | "ice" | "beltLeft" | "beltRight";

export interface ClimbCell {
  floor: ClimbFloor;
  /** A block fills this column from floor to ceiling. */
  wall: boolean;
  /** A ladder leads from this floor through a hatch to the storey above. */
  ladder: boolean;
}

export interface ClimbShard {
  id: string;
  /** Position on the unrolled ring, and height above the storey's floor. */
  x: number;
  h: number;
}

/** One storey: a ring of columns. Row 0 is the ground; every zone opens with a rest ring. */
export interface ClimbRow {
  index: number;
  zone: number;
  rest: boolean;
  cells: ClimbCell[];
  shards: ClimbShard[];
  /** Columns holding the storey's lamp, key and chest, or null. */
  lamp: number | null;
  key: number | null;
  chest: number | null;
  /** The columns between ladders on the way that surely leads up (the lamps stand on it). */
  trueLadder: number | null;
}

export type ClimbBoon = "swift" | "airJump" | "amulet" | "magnet" | "hammer" | "lantern" | "hourglass" | "glow" | "feather" | "eagle";

export const CLIMB_BOONS: readonly ClimbBoon[] = ["swift", "airJump", "amulet", "magnet", "hammer", "lantern", "hourglass", "glow", "feather", "eagle"];

/** Boons that do more each time they are taken; the others are offered once. */
export const STACKING_BOONS: ReadonlySet<ClimbBoon> = new Set(["swift", "amulet", "lantern", "hourglass", "glow"]);

export interface ClimbInput {
  /** -1, 0 or 1. */
  moveX: number;
  /** 1 is up. */
  moveY: number;
  /** Pressed this step. */
  jump: boolean;
  /** Held down. */
  jumpHeld: boolean;
}

export const CLIMB_NO_INPUT: ClimbInput = { moveX: 0, moveY: 0, jump: false, jumpHeld: false };

export type ClimbEvent =
  | { type: "jump"; air: boolean }
  | { type: "land"; speed: number }
  | { type: "bounce"; row: number; col: number }
  | { type: "ladder" }
  | { type: "shard"; id: string; x: number; y: number; combo: number }
  | { type: "lamp"; row: number; col: number }
  | { type: "key"; row: number; col: number }
  | { type: "chest"; row: number; hadKey: boolean }
  | { type: "boon"; boon: ClimbBoon }
  | { type: "hit" }
  | { type: "crack"; row: number; col: number }
  | { type: "crumbled"; row: number; col: number }
  | { type: "wallBroken"; row: number; col: number }
  | { type: "storey"; row: number }
  | { type: "zone"; zone: number }
  | { type: "summit" }
  | { type: "rescued" }
  | { type: "swallowed" };

export type { ClimbFeature };
