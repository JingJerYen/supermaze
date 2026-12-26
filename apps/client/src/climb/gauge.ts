import type { ClimbSim } from "@supermaze/sim";
import { themeFor } from "../render/themes.js";
import { zoneThemeId } from "./materials.js";

export const gaugeCss = `
.cl-gauge{position:absolute;left:var(--pad);top:max(14px,env(safe-area-inset-top));width:16px;height:min(46vh,340px);border-radius:9px;border:2px solid rgba(255,255,255,.75);background:#0a1226;box-shadow:0 2px 10px rgba(0,0,0,.45)}
.cl-gauge .z{position:absolute;left:0;right:0;opacity:.92}
.cl-gauge .z:first-child{border-radius:0 0 6px 6px}.cl-gauge .z.top{border-radius:6px 6px 0 0}
.cl-gauge .tide{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(#b06bff,#3a0d78 14px,#1a0638);border-radius:0 0 6px 6px}
.cl-gauge .you,.cl-gauge .best{position:absolute;left:50%;transform:translate(-50%,50%)}
.cl-gauge .you{width:22px;height:22px;border-radius:50%;background:#ffd23f;border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.6)}
.cl-gauge .best{left:22px;transform:translateY(50%);font-size:16px;line-height:1;filter:drop-shadow(0 1px 2px rgba(0,0,0,.7))}
`;

/** The whole tower at a glance: its zones in their colours, the tide, you, and your best. Past the summit it shows the lap you are on. */
export class TowerGauge {
  private readonly tide: HTMLElement;
  private readonly you: HTMLElement;
  private readonly best: HTMLElement;
  private readonly rows: number;

  constructor(parent: HTMLElement, private readonly sim: ClimbSim, private readonly bestRow: number | null) {
    this.rows = sim.summitRow();
    const n = sim.tuning.zones.length;
    const zones = Array.from({ length: n }, (_, z) => {
      const theme = themeFor(zoneThemeId(z));
      const color = theme.id === "garden" ? 0x5fa845 : theme.id === "candy" ? 0xff8fb8 : theme.id === "factory" ? 0x2f6ea8 : theme.id === "stone" ? 0x7d889a : theme.wallTop;
      return `<div class="z ${z === n - 1 ? "top" : ""}" style="bottom:${(z / n) * 100}%;height:${100 / n}%;background:#${color.toString(16).padStart(6, "0")}"></div>`;
    }).join("");
    const el = document.createElement("div");
    el.className = "cl-gauge";
    el.innerHTML = `${zones}<div class="tide"></div><div class="best">🚩</div><div class="you"></div>`;
    parent.appendChild(el);
    this.tide = el.querySelector(".tide")!;
    this.best = el.querySelector(".best")!;
    this.you = el.querySelector(".you")!;
  }

  update(y: number, tide: number): void {
    const S = this.sim.tuning.tower.storeyHeight;
    const lap = Math.floor(this.sim.row() / this.rows) * this.rows;
    const at = (height: number) => `${Math.min(100, Math.max(0, ((height / S - lap) / this.rows) * 100)).toFixed(1)}%`;
    this.you.style.bottom = at(y);
    this.tide.style.height = at(tide);
    const b = this.bestRow;
    this.best.style.display = b !== null && b >= lap && b <= lap + this.rows ? "" : "none";
    if (b !== null) this.best.style.bottom = at(b * S);
  }
}
