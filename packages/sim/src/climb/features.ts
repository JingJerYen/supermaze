import type { SeededRandom } from "../random/seeded.js";
import type { ClimbTuning, ClimbZoneSpec } from "../tuning/climb.js";
import type { ClimbCell, ClimbFloor, ClimbRow } from "./types.js";

/**
 * Hazards of a zone's maze storeys. Each is laid on plain floor with room on
 * both sides, never at a ladder's foot or hatch, so none of them can close the
 * way up: a jump clears every gap and every spike tile.
 */
export function placeFeatures(rng: SeededRandom, rows: ClimbRow[], spec: ClimbZoneSpec, tuning: ClimbTuning): void {
  const n = tuning.tower.columns;
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i] as ClimbRow;
    const below = rows[i - 1] as ClimbRow;
    const cell = (r: ClimbRow, c: number) => r.cells[((c % n) + n) % n] as ClimbCell;
    /** Plain floor with no ladder at its foot or coming up through it. */
    const plain = (c: number) => {
      const k = cell(row, c);
      return !k.wall && !k.ladder && k.floor === "solid" && !cell(below, c).ladder;
    };
    const many = (mean: number) => Math.floor(mean) + (rng.next() < mean % 1 ? 1 : 0);
    const order = rng.shuffle(Array.from({ length: n }, (_, c) => c));
    /** Lay `len` columns of `kind` where `ok` holds for each and one plain column is left at either end. */
    const lay = (kind: ClimbFloor, len: number, ok: (c: number) => boolean = () => true): boolean => {
      for (const c of order) {
        let fits = plain(c - 1) && plain(c + len);
        for (let k = 0; fits && k < len; k++) fits = plain(c + k) && ok(c + k);
        if (!fits) continue;
        for (let k = 0; k < len; k++) cell(row, c + k).floor = kind;
        return true;
      }
      return false;
    };
    /** Something to land on under a hole: no wall and no hole there. */
    const landing = (c: number) => !cell(below, c).wall && cell(below, c).floor !== "gap" && cell(below, c).floor !== "spike";
    const f = spec.features;

    // A bouncer sits under a hole in the floor it throws you up to: a second way up.
    for (let k = many(i > 1 ? (f.bounce ?? 0) : 0); k > 0; k--) {
      const c = order.find((o) => {
        const under = cell(below, o);
        const free = !under.wall && !under.ladder && under.floor === "solid" && !(rows[i - 2] as ClimbRow | undefined)?.cells[o]?.ladder;
        return free && plain(o) && plain(o - 1) && plain(o + 1);
      });
      if (c === undefined) break;
      cell(row, c).floor = "gap";
      cell(below, c).floor = "bounce";
    }
    for (let k = many(f.gap ?? 0); k > 0; k--) lay("gap", 1, landing);
    for (let k = many(f.spike ?? 0); k > 0; k--) lay("spike", 1);
    for (let k = many(f.crumble ?? 0); k > 0; k--) lay("crumble", rng.nextInt(2, 3), landing);
    for (let k = many(f.belt ?? 0); k > 0; k--) lay(rng.next() < 0.5 ? "beltLeft" : "beltRight", rng.nextInt(3, 5));
    for (let k = many(f.ice ?? 0); k > 0; k--) lay("ice", rng.nextInt(3, 6));
  }
}
