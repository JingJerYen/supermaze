import type { SeededRandom } from "../random/seeded.js";
import type { ClimbTuning, ClimbZoneSpec } from "../tuning/climb.js";
import { placeFeatures } from "./features.js";
import { placePickups } from "./pickups.js";
import { ringDist, stretches, wrapCol, type Stretch } from "./ring.js";
import type { ClimbCell, ClimbRow } from "./types.js";

const plain = (): ClimbCell => ({ floor: "solid", wall: false, ladder: false });

/** The spec of zone `z`: past the last one the zones come round again with their neighbour's hazards added. */
export function zoneSpec(z: number, tuning: ClimbTuning): ClimbZoneSpec {
  const list = tuning.zones;
  const base = list[z % list.length] as ClimbZoneSpec;
  const lap = Math.floor(z / list.length);
  if (lap === 0) return base;
  const other = list[(z + lap) % list.length] as ClimbZoneSpec;
  const features = { ...base.features };
  for (const [k, v] of Object.entries(other.features) as [keyof typeof features, number][]) features[k] = Math.max(features[k] ?? 0, v);
  const hardest = Math.max(...list.map((s) => s.tideSpeed));
  return { ...base, features, walls: Math.max(base.walls, 4), extraLadders: 0.3, tideSpeed: hardest * tuning.tide.lapFactor ** lap };
}

/**
 * One zone of the tower: a rest ring and the maze storeys above it, up to the
 * ladder that leads to the next rest ring.
 *
 * Every stretch of a storey gets exactly one ladder from the storey below, so
 * the way up is a tree: one true route, the rest dead ends. Going up never
 * needs a way back down past a storey you chose rightly. `extraLadders` then
 * adds a few second ways up, and the gaps are ways down.
 *
 * `entry` is the column where the ladder from the zone below comes out.
 */
export function buildZone(rng: SeededRandom, zone: number, entry: number, tuning: ClimbTuning): { rows: ClimbRow[]; exit: number } {
  for (let attempt = 0; ; attempt++) {
    const built = draftZone(rng, zone, entry, tuning);
    if (climbable(built.rows, entry)) return built;
    if (attempt >= 50) throw new Error(`no climbable zone ${zone}`);
  }
}

/** Whether the ladders alone lead from the rest ring to the next one. */
export function climbable(rows: readonly ClimbRow[], entry: number): boolean {
  let at = [entry];
  for (const row of rows) {
    const reached = stretches(row.cells).filter((s) => at.some((c) => s.includes(c)));
    at = reached.flat().filter((c) => (row.cells[c] as ClimbCell).ladder);
  }
  return at.length > 0;
}

function draftZone(rng: SeededRandom, zone: number, entry: number, tuning: ClimbTuning): { rows: ClimbRow[]; exit: number } {
  const { columns, storeysPerZone } = tuning.tower;
  const spec = zoneSpec(zone, tuning);
  const base = zone * storeysPerZone;
  const rows: ClimbRow[] = [];
  for (let i = 0; i < storeysPerZone; i++) {
    const cells = Array.from({ length: columns }, plain);
    rows.push({ index: base + i, zone, rest: i === 0, cells, shards: [], lamp: null, key: null, chest: null, trueLadder: null });
  }
  for (const row of rows.slice(1)) {
    const start = rng.nextInt(0, columns - 1);
    const share = columns / spec.walls;
    for (let k = 0; k < spec.walls; k++) {
      // Spread round the ring, each nudged so the stretches differ in length.
      const c = wrapCol(start + Math.round(k * share) + rng.nextInt(-1, 2), columns);
      (row.cells[c] as ClimbCell).wall = true;
    }
  }

  // Ladders, storey by storey. `arrivals` are the hatches where the ladders from below come out.
  let arrivals = [entry];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] as ClimbRow;
    const above = rows[i + 1];
    const here = stretches(row.cells);
    // Only some stretches go on up; the others are dead ends.
    const live = row.rest ? here : rng.shuffle([...here]).slice(0, Math.max(1, Math.ceil(here.length / 2)));
    const goals = above ? stretches(above.cells) : [Array.from({ length: columns }, (_, c) => c)];
    const taken: number[] = [];
    for (const goal of goals) {
      const c = ladderColumn(rng, row, goal, live, arrivals, taken, columns) ?? ladderColumn(rng, row, goal, here, arrivals, taken, columns);
      if (c === null) continue;
      (row.cells[c] as ClimbCell).ladder = true;
      taken.push(c);
    }
    if (above && rng.next() < spec.extraLadders) {
      const c = ladderColumn(rng, row, rng.pick(goals), here, arrivals, taken, columns);
      if (c !== null) {
        (row.cells[c] as ClimbCell).ladder = true;
        taken.push(c);
      }
    }
    arrivals = taken;
  }

  const last = rows[rows.length - 1] as ClimbRow;
  const exit = last.cells.findIndex((c) => c.ladder);
  markTrueRoute(rows, exit);
  placeFeatures(rng, rows, spec, tuning);
  placePickups(rng, rows, entry, tuning);
  return { rows, exit };
}

/**
 * A column for a ladder from `row` up into `goal`, standing in one of the
 * `from` stretches: well away from where you arrived, so every storey makes
 * you run, and clear of the other ladders and of the walls.
 */
function ladderColumn(
  rng: SeededRandom,
  row: ClimbRow,
  goal: Stretch,
  from: Stretch[],
  arrivals: readonly number[],
  taken: readonly number[],
  columns: number,
): number | null {
  const goalSet = new Set(goal);
  const fits = from.flat().filter((c) => goalSet.has(c) && !(row.cells[c] as ClimbCell).ladder && taken.every((t) => ringDist(t, c, columns) >= 2));
  for (const away of [5, 3, 2, 1]) {
    const far = fits.filter((c) => arrivals.every((a) => ringDist(a, c, columns) >= away));
    if (far.length > 0) return rng.pick(far);
  }
  return null;
}

/** Walk down from the exit: the ladder each storey needs, given that every stretch has one way in. */
function markTrueRoute(rows: ClimbRow[], exit: number): void {
  let at = exit;
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i] as ClimbRow;
    row.trueLadder = at;
    const below = rows[i - 1];
    if (!below) return;
    const mine = stretches(row.cells).find((s) => s.includes(at)) ?? [];
    at = mine.find((c) => (below.cells[c] as ClimbCell).ladder) ?? at;
  }
}
