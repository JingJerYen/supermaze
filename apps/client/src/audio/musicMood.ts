import { CLIENT_TUNING } from "../tuning.js";

/**
 * How fast the match music plays: a little faster in a round's last seconds
 * and normal before the round starts and once it is over.
 */
export function musicRate(m: { status: string; remainingSec: number; freezeSec: number }): number {
  const a = CLIENT_TUNING.audio;
  if (m.status !== "running" || m.freezeSec > 0) return 1;
  return m.remainingSec > 0 && m.remainingSec <= a.musicHurrySec ? a.musicHurryRate : 1;
}
