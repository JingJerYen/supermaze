import type { SimulationState } from "@supermaze/sim";
import { t } from "../i18n/index.js";
import { ITEM_LABEL, SKILL_INFO } from "./labels.js";

/**
 * Short centre-screen notices derived by diffing consecutive states, since the
 * client receives state, not events. Kept to what a player needs to react to.
 */
export interface Toast {
  text: string;
  /** Shown larger and longer: somebody reached the tower top, a team finished. */
  big?: boolean;
}

export function diffToasts(prev: SimulationState | null, next: SimulationState, meId: string | null): Toast[] {
  return diffToastTexts(prev, next, meId).map((x) => (typeof x === "string" ? { text: x } : x));
}

function diffToastTexts(prev: SimulationState | null, next: SimulationState, meId: string | null): (string | Toast)[] {
  if (!prev) return [];
  const out: (string | Toast)[] = [];
  const name = (id: string) => next.players[id]?.name ?? id.slice(0, 6);

  // No arrival rank: players took it for the final placing, which goes by score.
  for (let i = prev.towerArrivals.length; i < next.towerArrivals.length; i++) {
    const id = next.towerArrivals[i] as string;
    out.push({ text: id === meId ? t("hud.toast.youClimbed") : t("hud.toast.climbed", { name: name(id) }), big: true });
  }
  for (const p of Object.values(next.players)) {
    const before = prev.players[p.id];
    if (!before || before.keyId !== null || p.keyId === null) continue;
    out.push(p.id === meId ? t("hud.toast.youGotKey") : t("hud.toast.gotKey", { name: name(p.id) }));
  }
  if (prev.lightsOn !== next.lightsOn) out.push(t(next.lightsOn ? "hud.toast.lightsOn" : "hud.toast.lightsOff"));
  if (meId) {
    const a = prev.players[meId];
    const b = next.players[meId];
    if (a && b) {
      if (b.items.length > a.items.length) out.push(t("hud.toast.gotItem", { item: ITEM_LABEL[b.items[b.items.length - 1] ?? ""] ?? t("hud.item.generic") }));
      if (b.frozenUntilTick > a.frozenUntilTick && b.frozenBy === "trap") out.push(t("hud.toast.trapped"));
      for (const used of [a.skill && !b.skill ? a.skill : null, a.skill2 && !b.skill2 ? a.skill2 : null]) {
        if (used) out.push({ text: t("hud.skill.used", { icon: SKILL_INFO[used]?.icon ?? "", label: SKILL_INFO[used]?.label ?? t("hud.skill.generic") }), big: true });
      }
      if (a.shielded && !b.shielded) out.push({ text: t("hud.toast.amuletTrap"), big: true });
      if (a.teleportImmunity === null && b.teleportImmunity !== null) out.push(t("hud.toast.teleported"));
    }
  }
  if (prev.winnerTeamId === null && next.winnerTeamId !== null && next.status === "running") out.push({ text: t("hud.toast.teamFinished"), big: true });
  return out;
}
