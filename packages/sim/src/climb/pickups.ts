import type { SeededRandom } from "../random/seeded.js";
import type { ClimbTuning } from "../tuning/climb.js";
import type { ClimbCell, ClimbRow } from "./types.js";
import { ringDist, stretches, wrapCol } from "./ring.js";

/** Height of a shard over the floor, and of the ones hung over a hole or a spike tile. */
const LOW = 0.55;
const HIGH = 1.25;

/**
 * What there is to collect in a zone. Lamps stand on the way that surely leads
 * up, so a lamp tells you that you are right. The key and most of the light
 * shards lie in dead ends: a detour costs time, and the shards pay it back by
 * pushing the tide down.
 */
export function placePickups(rng: SeededRandom, rows: ClimbRow[], entry: number, tuning: ClimbTuning): void {
  const n = tuning.tower.columns;
  const rest = rows[0] as ClimbRow;
  const maze = rows.slice(1);
  const used = new Set<string>();
  const id = (row: ClimbRow, c: number) => `${row.index}:${c}`;
  const clear = (row: ClimbRow, c: number) => {
    const k = row.cells[c] as ClimbCell;
    const below = rows[row.index - rest.index - 1];
    return !k.wall && !k.ladder && k.floor === "solid" && !below?.cells[c]?.ladder && !used.has(id(row, c));
  };

  // The chest stands a few steps from where you come out, on the side away from the way on.
  const away = [4, -4, 5, -5, 3, -3].map((d) => wrapCol(entry + d, n)).filter((c) => clear(rest, c));
  rest.chest = away[0] ?? wrapCol(entry + 6, n);
  used.add(id(rest, rest.chest));

  // Lamps on the true route, spread over the zone's storeys.
  const lamps = tuning.pickups.lampsPerZone;
  const lampSpots = (row: ClimbRow) =>
    (stretches(row.cells).find((s) => row.trueLadder !== null && s.includes(row.trueLadder)) ?? []).filter((c) => row.lamp === null && clear(row, c));
  for (let k = 0; k < lamps; k++) {
    const want = ((k + 0.5) / lamps) * maze.length - 0.5;
    // The storey meant for it, or the nearest one with room.
    const row = [...maze].sort((a, b) => Math.abs(maze.indexOf(a) - want) - Math.abs(maze.indexOf(b) - want)).find((r) => lampSpots(r).length > 0);
    if (!row) break;
    row.lamp = rng.pick(lampSpots(row));
    used.add(id(row, row.lamp));
  }

  const dead: { row: ClimbRow; cols: number[] }[] = [];
  const open: { row: ClimbRow; cols: number[] }[] = [];
  for (const row of maze) for (const s of stretches(row.cells)) (s.some((c) => (row.cells[c] as ClimbCell).ladder) ? open : dead).push({ row, cols: s });

  // The key: in a dead end of the zone's lower two thirds, as far from its ladder as it goes.
  const inReach = (e: { row: ClimbRow }) => e.row.index - rest.index >= 2 && e.row.index - rest.index <= Math.ceil(maze.length * 0.7);
  const homes = [dead.filter(inReach), open.filter(inReach), dead, open].find((l) => l.some((e) => e.cols.some((c) => clear(e.row, c)))) ?? [];
  const home = rng.pick(homes.filter((e) => e.cols.some((c) => clear(e.row, c))));
  const under = rows[home.row.index - rest.index - 1] as ClimbRow;
  const hatch = home.cols.find((c) => under.cells[c]?.ladder) ?? (home.cols[0] as number);
  const farthest = home.cols.filter((c) => clear(home.row, c)).sort((a, b) => ringDist(b, hatch, n) - ringDist(a, hatch, n))[0] as number;
  home.row.key = farthest;
  used.add(id(home.row, farthest));

  // Shards: dead ends first, then the rest; in rows, and hung over every hole you have to jump.
  let left = tuning.pickups.shardsPerZone;
  const put = (row: ClimbRow, c: number, h: number) => {
    if (left <= 0 || used.has(id(row, c))) return;
    used.add(id(row, c));
    row.shards.push({ id: id(row, c), x: c + 0.5, h });
    left--;
  };
  for (const e of [...rng.shuffle(dead), ...rng.shuffle(open)]) {
    const len = Math.min(e.cols.length, dead.includes(e) ? 5 : 3);
    const from = rng.nextInt(0, e.cols.length - len);
    for (const c of e.cols.slice(from, from + len)) {
      const k = e.row.cells[c] as ClimbCell;
      if (k.floor === "gap" || k.floor === "spike") put(e.row, c, HIGH);
      else if (clear(e.row, c)) put(e.row, c, LOW);
    }
  }
}
