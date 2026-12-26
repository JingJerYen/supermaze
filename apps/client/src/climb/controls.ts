import type { ClimbInput } from "@supermaze/sim";
import { t } from "../i18n/index.js";
import { DpadInput } from "../input/dpad.js";
import { StickInput } from "../input/stick.js";
import { guardPageGestures } from "../input/touchGuard.js";
import { loadControls } from "../settings.js";

const CSS = `
.cl-jump{position:absolute;right:max(20px,env(safe-area-inset-right));bottom:max(20px,env(safe-area-inset-bottom));width:min(124px,31vh);height:min(124px,31vh);border-radius:50%;
  border:4px solid rgba(255,255,255,.85);background:radial-gradient(circle at 38% 30%,#ffe27a,#f5a623 70%);color:#4a2400;font-size:min(30px,8vh);font-weight:900;opacity:.92;touch-action:none;
  box-shadow:0 4px 0 #a86508,0 6px 18px rgba(0,0,0,.4);user-select:none;-webkit-user-select:none;padding:0;font-family:inherit}
.cl-jump.on{transform:translateY(4px);box-shadow:0 0 0 #a86508;filter:brightness(1.1)}
@media (hover:hover) and (pointer:fine){.cl .stick,.cl .dpad,.cl-jump{display:none}}
`;
const JUMP = ["Space", "KeyZ", "KeyK", "KeyJ"];

/** Whether this device is played by touch: decides which controls hint is shown. */
export const touchFirst = (): boolean => !window.matchMedia("(hover:hover) and (pointer:fine)").matches;

/**
 * The climb's intent from keyboard and touch. Jumping is its own thumb: the
 * button, or a touch anywhere on the right half of the picture.
 */
export class ClimbControls {
  private readonly down = new Set<string>();
  private readonly pad: StickInput | DpadInput;
  private readonly button: HTMLButtonElement;
  private readonly jumpers = new Set<number>();
  private pressed = false;
  private used = false;
  private readonly off: (() => void)[] = [guardPageGestures()];

  constructor(root: HTMLElement, field: HTMLElement) {
    if (!document.getElementById("cl-controls-css")) {
      const style = document.createElement("style");
      style.id = "cl-controls-css";
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    this.pad = loadControls() === "dpad" ? new DpadInput(root) : new StickInput(root, true);
    this.button = document.createElement("button");
    this.button.className = "cl-jump";
    this.button.dataset["nosound"] = "";
    this.button.textContent = t("climb.jump");
    root.appendChild(this.button);

    const on = <K extends keyof WindowEventMap>(type: K, f: (e: WindowEventMap[K]) => void) => {
      window.addEventListener(type, f);
      this.off.push(() => window.removeEventListener(type, f));
    };
    on("keydown", (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
      if (JUMP.includes(e.code) && !e.repeat) this.pressed = true;
      this.down.add(e.code);
      this.used = true;
    });
    on("keyup", (e) => this.down.delete(e.code));
    on("blur", () => this.clear());
    const press = (e: PointerEvent) => {
      e.preventDefault();
      this.jumpers.add(e.pointerId);
      this.pressed = this.used = true;
      this.button.classList.add("on");
    };
    const lift = (e: PointerEvent) => {
      this.jumpers.delete(e.pointerId);
      if (this.jumpers.size === 0) this.button.classList.remove("on");
    };
    this.button.addEventListener("pointerdown", press);
    const onField = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || e.clientX < window.innerWidth / 2) return;
      press(e);
    };
    field.addEventListener("pointerdown", onField);
    this.off.push(() => field.removeEventListener("pointerdown", onField));
    on("pointerup", lift);
    on("pointercancel", lift);
  }

  /** Anything pressed since last asked: skips the opening sweep. */
  touched(): boolean {
    const was = this.used || this.pad.active;
    this.used = false;
    return was;
  }

  /** Called once a tick. */
  read(): ClimbInput {
    const has = (...codes: string[]) => codes.some((c) => this.down.has(c));
    const pad = this.pad.read();
    const clamp = (n: number) => Math.max(-1, Math.min(1, n));
    const jump = this.pressed;
    this.pressed = false;
    return {
      moveX: clamp((has("KeyD", "ArrowRight") ? 1 : 0) - (has("KeyA", "ArrowLeft") ? 1 : 0) + pad.moveX),
      moveY: clamp((has("KeyW", "ArrowUp") ? 1 : 0) - (has("KeyS", "ArrowDown") ? 1 : 0) - pad.moveY),
      jump,
      jumpHeld: has(...JUMP) || this.jumpers.size > 0,
    };
  }

  /** Forget what is held, so nothing carries over a pause. */
  clear(): void {
    this.down.clear();
    this.jumpers.clear();
    this.pressed = this.used = false;
    this.button.classList.remove("on");
  }

  dispose(): void {
    for (const f of this.off) f();
    this.pad.dispose();
    this.button.remove();
  }
}
