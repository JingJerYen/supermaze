import { CLIMB_TUNING, type ClimbBoon } from "@supermaze/sim";
import { t, type MessageKey } from "../i18n/index.js";

/** Only emoji old phones already have (nothing newer than Unicode 12). */
export const BOON_ICONS: Record<ClimbBoon, string> = {
  swift: "👟",
  airJump: "⏫",
  amulet: "🧿",
  magnet: "🧲",
  hammer: "🔨",
  lantern: "🏮",
  hourglass: "⏳",
  glow: "🔆",
  feather: "🎈",
  eagle: "🦅",
};

const b = CLIMB_TUNING.boons;
const share = (n: number) => Math.round(n * 100);
const NUMBERS: Partial<Record<ClimbBoon, number>> = {
  swift: share(b.swiftShare),
  lantern: b.lanternHoldSec,
  hourglass: share(b.hourglassShare),
  glow: share(b.glowShare),
};

export const boonName = (boon: ClimbBoon): string => t(`climb.boon.${boon}` as MessageKey);
export const boonText = (boon: ClimbBoon): string => t(`climb.boon.${boon}.text` as MessageKey, { n: NUMBERS[boon] ?? 0 });

/** A zone's name; past the summit the same zones come round again. */
export function zoneName(zone: number): string {
  const n = CLIMB_TUNING.zones.length;
  const name = t(`climb.zone.${zone % n}` as MessageKey);
  return zone < n ? name : t("climb.zone.lap", { name, n: Math.floor(zone / n) + 1 });
}
export const zoneHint = (zone: number): string => t(`climb.hint.${zone % CLIMB_TUNING.zones.length}` as MessageKey);

/** Storeys are counted from 1 on screen: the ground is floor 1. */
export const floorNumber = (row: number): number => row + 1;
