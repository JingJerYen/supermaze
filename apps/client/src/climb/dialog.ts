import type { ClimbBoon } from "@supermaze/sim";
import { escapeHtml } from "../ui/sidePanel.js";
import { BOON_ICONS, boonName, boonText } from "./words.js";

const CSS = `
.cl-dialog{position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(10px,2.6vh,22px);padding:16px max(16px,env(safe-area-inset-left));background:rgba(8,6,24,.66);animation:cl-in .25s ease-out;overflow:auto}
@keyframes cl-in{from{opacity:0}}
.cl-dialog h2{margin:0;font-size:clamp(20px,4.6vh,32px);font-weight:900;letter-spacing:.06em;text-align:center;text-shadow:0 2px 10px rgba(0,0,0,.7)}
.cl-cards{display:flex;gap:clamp(8px,1.6vw,18px);justify-content:center}
.cl-cards button{width:min(220px,27vw);min-height:min(250px,50vh);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:14px 12px;border-radius:20px;color:#fff;cursor:pointer;font-family:inherit;
  border:3px solid #ffd23f;background:linear-gradient(180deg,#2a3f78,#141d40);box-shadow:0 8px 26px rgba(0,0,0,.5),inset 0 0 30px rgba(255,210,63,.14);transition:transform .12s}
.cl-cards button:hover,.cl-cards button:focus-visible{transform:translateY(-6px);filter:brightness(1.12);outline:none}
.cl-cards .i{font-size:clamp(38px,11vh,66px);line-height:1}
.cl-cards b{font-size:clamp(16px,3.4vh,22px);font-weight:900;color:#ffe08a}
.cl-cards small{font-size:clamp(12px,2.5vh,15px);line-height:1.45;color:#dce6ff}
.cl-end{width:min(460px,92vw);display:flex;flex-direction:column;align-items:center;gap:clamp(5px,1.5vh,12px);background:linear-gradient(180deg,rgba(38,22,84,.96),rgba(14,10,38,.97));border:3px solid #8a5cf0;border-radius:22px;padding:clamp(14px,3.4vh,28px) 24px;text-align:center}
.cl-end h2{color:#d6b8ff}
.cl-end.win h2{color:#ffd23f}
.cl-end .big{font-size:clamp(32px,8.6vh,58px);font-weight:900;line-height:1.05}
.cl-end .sub{font-size:clamp(14px,2.8vh,18px);color:#dcd4f6}
.cl-end .rec{font-size:clamp(15px,3.2vh,20px);font-weight:900;color:#ffd23f}
.cl-row{display:flex;gap:10px;width:100%;margin-top:6px;flex-wrap:wrap}
.cl-row button{flex:1 1 40%;min-height:46px;border-radius:12px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.1);color:#fff;font-size:16px;font-weight:700;cursor:pointer;font-family:inherit;padding:6px 10px}
.cl-row button.primary{flex-basis:100%;background:#ffd23f;border-color:#ffd23f;color:#412402;font-size:18px;min-height:52px}
.cl-zones{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;width:100%}
.cl-zones button{min-height:58px;border-radius:12px;border:2px solid rgba(255,255,255,.25);background:rgba(90,120,220,.35);color:#fff;font-size:15px;font-weight:800;cursor:pointer;font-family:inherit;line-height:1.35}
.cl-zones small{display:block;font-weight:600;color:#cfd9f5;font-size:12px}
`;

export interface DialogButton {
  label: string;
  primary?: boolean;
  /** The Android back button presses this one. */
  back?: boolean;
  run(): void;
}

/** The climb's panels over a paused picture: picking a power, the end of a climb, and where to start. One at a time. */
export class ClimbDialog {
  private el: HTMLElement | null = null;
  private onKey: ((e: KeyboardEvent) => void) | null = null;

  constructor(private readonly root: HTMLElement) {
    if (document.getElementById("cl-dialog-css")) return;
    const style = document.createElement("style");
    style.id = "cl-dialog-css";
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  get open(): boolean {
    return this.el !== null;
  }

  private show(html: string): HTMLElement {
    this.close();
    const el = document.createElement("div");
    el.className = "cl-dialog";
    el.innerHTML = html;
    this.root.appendChild(el);
    this.el = el;
    return el;
  }

  private keys(f: (e: KeyboardEvent) => void): void {
    this.onKey = f;
    window.addEventListener("keydown", f);
  }

  /** Three cards; keys 1 to 3 pick one too. */
  pick(title: string, offers: readonly ClimbBoon[], choose: (index: number) => void): void {
    const el = this.show(
      `<h2>${escapeHtml(title)}</h2><div class="cl-cards">${offers
        .map((b) => `<button><span class="i">${BOON_ICONS[b]}</span><b>${escapeHtml(boonName(b))}</b><small>${escapeHtml(boonText(b))}</small></button>`)
        .join("")}</div>`,
    );
    const done = (i: number) => {
      if (i < 0 || i >= offers.length) return;
      this.close();
      choose(i);
    };
    // A thumb still on the jump button must not pick a card the moment it appears.
    const since = performance.now();
    el.querySelectorAll("button").forEach((b, i) => b.addEventListener("click", () => performance.now() - since > 300 && done(i)));
    this.keys((e) => done(["Digit1", "Digit2", "Digit3"].indexOf(e.code)));
  }

  end(view: { title: string; big: string; lines: string[]; record?: string | undefined; win?: boolean }, buttons: readonly DialogButton[]): void {
    const el = this.show(
      `<div class="cl-end ${view.win ? "win" : ""}"><h2>${escapeHtml(view.title)}</h2><div class="big">${escapeHtml(view.big)}</div>${
        view.record ? `<div class="rec">${escapeHtml(view.record)}</div>` : ""
      }${view.lines.map((l) => `<div class="sub">${escapeHtml(l)}</div>`).join("")}<div class="cl-row">${buttonsHtml(buttons)}</div></div>`,
    );
    this.wire(el, buttons);
  }

  zones(title: string, note: string, zones: readonly { name: string; sub: string; run(): void }[], home: DialogButton): void {
    const el = this.show(
      `<div class="cl-end"><h2>${escapeHtml(title)}</h2><div class="cl-zones">${zones.map((z) => `<button data-z>${escapeHtml(z.name)}<small>${escapeHtml(z.sub)}</small></button>`).join("")}</div>
      <div class="sub" style="font-size:13px">${escapeHtml(note)}</div><div class="cl-row">${buttonsHtml([home])}</div></div>`,
    );
    el.querySelectorAll("[data-z]").forEach((b, i) =>
      b.addEventListener("click", () => {
        this.close();
        zones[i]!.run();
      }),
    );
    this.wire(el, [home]);
  }

  private wire(el: HTMLElement, buttons: readonly DialogButton[]): void {
    el.querySelectorAll("[data-b]").forEach((b, i) =>
      b.addEventListener("click", () => {
        this.close();
        buttons[i]!.run();
      }),
    );
    const primary = buttons.find((b) => b.primary);
    if (!primary) return;
    this.keys((e) => {
      if (e.code !== "Enter" && e.code !== "NumpadEnter") return;
      e.preventDefault();
      this.close();
      primary.run();
    });
  }

  close(): void {
    this.el?.remove();
    this.el = null;
    if (this.onKey) window.removeEventListener("keydown", this.onKey);
    this.onKey = null;
  }
}

const buttonsHtml = (buttons: readonly DialogButton[]) =>
  buttons.map((b) => `<button data-b class="${b.primary ? "primary" : ""}" ${b.back ? "data-back" : ""}>${escapeHtml(b.label)}</button>`).join("");
