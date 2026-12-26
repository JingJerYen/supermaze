import type { ClimbTuning } from "../tuning/climb.js";

export type SpikePhase = "in" | "warn" | "out";

/** Where the spikes of a tile are in their cycle; neighbours are out of step. Pure, so the view asks the same question. */
export function spikePhase(tick: number, row: number, col: number, tuning: ClimbTuning): SpikePhase {
  const h = tuning.hazards;
  const offset = ((col * 7 + row * 3) % 5) / 5;
  const t = (tick / tuning.tickRate + offset * h.spikeCycleSec) % h.spikeCycleSec;
  const outAt = h.spikeCycleSec - h.spikeOutSec;
  return t >= outAt ? "out" : t >= outAt - h.spikeWarnSec ? "warn" : "in";
}
