import type { ClimbCell } from "./types.js";

/** Column `c` wrapped onto the ring. */
export function wrapCol(c: number, columns: number): number {
  return ((c % columns) + columns) % columns;
}

/** Shortest way round between two columns. */
export function ringDist(a: number, b: number, columns: number): number {
  const d = Math.abs(wrapCol(a, columns) - wrapCol(b, columns));
  return Math.min(d, columns - d);
}

/** A stretch of a storey between two walls, as its columns from left to right. */
export type Stretch = number[];

/** The storey's stretches: the ring cut at its walls. */
export function stretches(cells: readonly ClimbCell[]): Stretch[] {
  const n = cells.length;
  const first = cells.findIndex((c) => c.wall);
  if (first < 0) return [cells.map((_, i) => i)];
  const out: Stretch[] = [];
  let run: Stretch = [];
  for (let i = 1; i <= n; i++) {
    const c = (first + i) % n;
    if ((cells[c] as ClimbCell).wall) {
      if (run.length > 0) out.push(run);
      run = [];
    } else run.push(c);
  }
  return out;
}
