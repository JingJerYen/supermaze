/** The tower climb's records in this browser: the best climb, the highest zone reached, and hints already given. */
const BEST = "supermaze.climbBest";
const ZONE = "supermaze.climbZone";
const HINTS = "supermaze.climbHints";

export interface ClimbBest {
  /** Highest storey stood on (0 is the ground). */
  row: number;
  shards: number;
}

function read<T>(key: string, parse: (raw: string) => T, none: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? none : parse(raw);
  } catch {
    return none;
  }
}
function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
}

export const loadClimbBest = (): ClimbBest | null =>
  read(BEST, (raw) => {
    const v = JSON.parse(raw) as ClimbBest;
    return typeof v?.row === "number" && typeof v.shards === "number" ? v : null;
  }, null);

/** Keep a climb if it beats the best; returns whether it did. */
export function saveClimbBest(climb: ClimbBest): boolean {
  const best = loadClimbBest();
  if (best && (climb.row < best.row || (climb.row === best.row && climb.shards <= best.shards))) return false;
  write(BEST, JSON.stringify(climb));
  return !best || climb.row > best.row;
}

export const loadClimbZone = (): number => read(ZONE, (raw) => Math.max(0, Math.floor(Number(raw)) || 0), 0);
export function noteClimbZone(zone: number): void {
  if (zone > loadClimbZone()) write(ZONE, String(zone));
}

/** True the first time a hint is asked for in this browser. */
export function firstTime(hint: string): boolean {
  const seen = read(HINTS, (raw) => raw.split(","), [] as string[]);
  if (seen.includes(hint)) return false;
  write(HINTS, [...seen, hint].join(","));
  return true;
}
