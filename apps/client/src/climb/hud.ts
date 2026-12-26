import type { ClimbBoon, ClimbSim } from "@supermaze/sim";
import { t } from "../i18n/index.js";
import { escapeHtml } from "../ui/sidePanel.js";
import { gaugeCss, TowerGauge } from "./gauge.js";
import { CLIMB_LOOK } from "./look.js";
import { BOON_ICONS, floorNumber, zoneHint, zoneName } from "./words.js";

const CSS = `
.cl{position:fixed;inset:0;z-index:5;pointer-events:none;color:#fff;font-family:system-ui,-apple-system,"Noto Sans TC","PingFang TC",sans-serif;overflow:hidden;
  --pad:max(14px,env(safe-area-inset-left))}
.cl *{box-sizing:border-box}
.cl button,.cl .stick,.cl .dpad,.cl .cl-dialog{pointer-events:auto}
.cl-veil{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at 50% 42%,rgba(60,10,110,0) 42%,rgba(70,14,130,.55) 78%,rgba(20,4,44,.92) 100%)}
.cl-top{position:absolute;top:max(10px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);text-align:center;text-shadow:0 2px 8px rgba(0,0,0,.65)}
.cl-floor{font-size:44px;font-weight:900;line-height:1;letter-spacing:.02em;font-variant-numeric:tabular-nums}
.cl-floor.up{animation:cl-up .35s ease-out}
@keyframes cl-up{0%{transform:scale(1.28);color:#ffd23f}100%{transform:scale(1)}}
.cl-gap{display:inline-block;margin-top:6px;padding:3px 12px;border-radius:12px;background:rgba(20,10,44,.62);font-size:14px;font-weight:600;color:#d9c2ff;font-variant-numeric:tabular-nums}
.cl-gap.safe{background:rgba(22,96,58,.8);color:#c9ffd9}
.cl-gap.near{background:rgba(138,40,255,.9);color:#fff;animation:cl-pulse .5s ease-in-out infinite alternate}
@keyframes cl-pulse{to{transform:scale(1.09)}}
.cl-bag{position:absolute;top:max(12px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right));display:flex;flex-direction:column;align-items:flex-end;gap:8px}
.cl-count{display:flex;align-items:center;gap:10px;font-size:20px;font-weight:800;font-variant-numeric:tabular-nums;background:rgba(9,16,32,.6);border-radius:18px;padding:5px 14px}
.cl-count .k{opacity:.25;filter:grayscale(1)}
.cl-count .k.on{opacity:1;filter:none;animation:cl-pulse .6s ease-in-out infinite alternate}
.cl-boons{display:grid;grid-template-columns:repeat(4,34px);gap:5px;justify-content:end;direction:rtl}
.cl-boons span{position:relative;height:34px;border-radius:10px;background:rgba(9,16,32,.6);display:flex;align-items:center;justify-content:center;font-size:19px;direction:ltr}
.cl-boons i{position:absolute;right:-2px;bottom:-3px;font-style:normal;font-size:11px;font-weight:800;background:#ffd23f;color:#3b1d00;border-radius:7px;padding:0 4px}
.cl-card{position:absolute;left:0;right:0;top:24%;text-align:center;opacity:0;text-shadow:0 3px 14px rgba(0,0,0,.8)}
.cl-card.on{animation:cl-card 3.6s ease-out forwards}
.cl-card b{display:block;font-size:46px;font-weight:900;letter-spacing:.14em}
.cl-card span{display:block;margin-top:6px;font-size:18px;font-weight:600}
@keyframes cl-card{0%{opacity:0;transform:translateY(14px)}10%,78%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-10px)}}
.cl-toasts{position:absolute;left:50%;bottom:20%;transform:translateX(-50%);display:flex;flex-direction:column;gap:6px;align-items:center;max-width:62vw}
.cl-toasts div{background:rgba(9,16,32,.82);border:1px solid rgba(255,210,63,.55);border-radius:14px;padding:7px 16px;font-size:16px;font-weight:600;text-align:center;animation:cl-toast var(--life) ease-out forwards}
@keyframes cl-toast{0%{opacity:0;transform:translateY(8px)}8%,82%{opacity:1;transform:none}100%{opacity:0}}
.cl-help{position:absolute;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translateX(-50%);white-space:pre;font-size:16px;font-weight:600;background:rgba(9,16,32,.7);border-radius:14px;padding:8px 18px;transition:opacity .6s}
.cl .sys{z-index:auto;top:50%}
@media (max-height:520px){
  .cl-floor{font-size:32px}.cl-gap{font-size:12px;margin-top:3px}
  .cl-card b{font-size:32px}.cl-card span{font-size:15px}.cl-card{top:20%}
  .cl-count{font-size:16px;padding:3px 11px}.cl-boons{grid-template-columns:repeat(5,28px)}.cl-boons span{height:28px;font-size:15px}
  .cl-toasts{bottom:8%;max-width:46vw}.cl-toasts div{font-size:13px;padding:5px 12px}
  .cl-help{font-size:13px;max-width:52vw;white-space:normal;text-align:center}
}
${gaugeCss}
`;

/** The climb's HUD: the floor you are on, how near the tide is, and what you carry. Plain HTML over the canvas. */
export class ClimbHud {
  readonly root = document.createElement("div");
  private readonly gauge: TowerGauge;
  private readonly el: Record<"veil" | "floor" | "gap" | "shards" | "key" | "boons" | "card" | "toasts" | "help", HTMLElement>;
  private floorShown = -1;
  private boonsShown = "";
  private alarm = 0;
  /** Standing on a rest ring, which the tide never takes. */
  safe = false;

  constructor(parent: HTMLElement, private readonly sim: ClimbSim, best: number | null) {
    if (!document.getElementById("cl-css")) {
      const style = document.createElement("style");
      style.id = "cl-css";
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    this.root.className = "cl";
    this.root.innerHTML = `
      <div class="cl-veil" data-e="veil"></div>
      <div class="cl-top"><div class="cl-floor" data-e="floor"></div><div class="cl-gap" data-e="gap"></div></div>
      <div class="cl-bag"><div class="cl-count"><span class="k" data-e="key">🔑</span><span data-e="shards"></span></div><div class="cl-boons" data-e="boons"></div></div>
      <div class="cl-card" data-e="card"></div>
      <div class="cl-toasts" data-e="toasts"></div>
      <div class="cl-help" data-e="help" style="opacity:0"></div>`;
    this.el = Object.fromEntries([...this.root.querySelectorAll<HTMLElement>("[data-e]")].map((e) => [e.dataset["e"], e])) as typeof this.el;
    this.gauge = new TowerGauge(this.root, sim, best);
    parent.appendChild(this.root);
  }

  /** The zone's title card. */
  card(zone: number, title = zoneName(zone), sub = zoneHint(zone)): void {
    const c = this.el.card;
    c.innerHTML = `<b>${escapeHtml(title)}</b><span>${escapeHtml(sub)}</span>`;
    c.classList.remove("on");
    void c.offsetWidth;
    c.classList.add("on");
  }

  toast(text: string, sec = 3): void {
    const d = document.createElement("div");
    d.textContent = text;
    d.style.setProperty("--life", `${sec}s`);
    this.el.toasts.appendChild(d);
    while (this.el.toasts.childElementCount > 2) this.el.toasts.firstElementChild?.remove();
    window.setTimeout(() => d.remove(), sec * 1000);
  }

  help(text: string | null): void {
    if (text !== null) this.el.help.textContent = text;
    this.el.help.style.opacity = text === null ? "0" : "1";
  }

  update(y: number, tide: number, dt: number): void {
    const s = this.sim.state;
    const row = this.sim.row();
    if (row !== this.floorShown) {
      this.el.floor.textContent = t("climb.storey", { n: floorNumber(row) });
      this.el.floor.classList.toggle("up", false);
      if (row > this.floorShown && this.floorShown >= 0) {
        void this.el.floor.offsetWidth;
        this.el.floor.classList.add("up");
      }
      this.floorShown = row;
    }
    const gap = Math.max(0, y - tide);
    this.safe = this.sim.tower.row(row)?.rest === true && row > 0;
    const near = !this.safe && gap < CLIMB_LOOK.tide.alarmBelow;
    set(this.el.gap, this.safe ? t("climb.safe") : t("climb.tideGap", { n: Math.ceil(gap) }));
    this.el.gap.classList.toggle("safe", this.safe);
    this.el.gap.classList.toggle("near", near);
    const want = near ? 1 - gap / CLIMB_LOOK.tide.alarmBelow : 0;
    this.alarm += (want - this.alarm) * Math.min(1, dt * 5);
    this.el.veil.style.opacity = this.alarm.toFixed(2);
    set(this.el.shards, `💎 ${s.shards}`);
    this.el.key.classList.toggle("on", s.hasKey);
    const boons = (Object.entries(s.boons) as [ClimbBoon, number][]).filter(([, n]) => n > 0);
    const key = JSON.stringify(boons);
    if (key !== this.boonsShown) {
      this.boonsShown = key;
      this.el.boons.innerHTML = boons.map(([b, n]) => `<span>${BOON_ICONS[b]}${n > 1 ? `<i>${n}</i>` : ""}</span>`).join("");
    }
    this.gauge.update(y, tide);
  }

  dispose(): void {
    this.root.remove();
  }
}

/** Touch the DOM only when the text changed. */
function set(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}
