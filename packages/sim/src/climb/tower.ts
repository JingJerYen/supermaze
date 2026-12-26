import { SeededRandom } from "../random/seeded.js";
import type { ClimbTuning } from "../tuning/climb.js";
import { wrapCol } from "./ring.js";
import type { ClimbCell, ClimbRow } from "./types.js";
import { buildZone } from "./zone.js";

/** Where every tower starts: the column the player stands in on the ground. */
export const START_COL = 0;

/** The tower's storeys, built zone by zone from the seed as they are asked for; it has no top. */
export class ClimbTower {
  private readonly rows: ClimbRow[] = [];
  private entry = START_COL;

  constructor(
    private readonly seed: number,
    readonly tuning: ClimbTuning,
  ) {}

  row(index: number): ClimbRow | null {
    if (index < 0) return null;
    while (this.rows.length <= index) {
      const zone = this.rows.length / this.tuning.tower.storeysPerZone;
      const rng = new SeededRandom((this.seed ^ Math.imul(zone + 1, 0x9e3779b1)) >>> 0);
      const built = buildZone(rng, zone, this.entry, this.tuning);
      this.rows.push(...built.rows);
      this.entry = built.exit;
    }
    return this.rows[index] as ClimbRow;
  }

  cell(row: number, col: number): ClimbCell | null {
    return this.row(row)?.cells[wrapCol(col, this.tuning.tower.columns)] ?? null;
  }

  /** Column where the ladder from below comes out on rest ring `zone`. */
  entryOf(zone: number): number {
    if (zone <= 0) return START_COL;
    const last = this.row(zone * this.tuning.tower.storeysPerZone - 1) as ClimbRow;
    return last.trueLadder ?? START_COL;
  }
}
