import type { Theme } from "../render/themes.js";
import { SLAB, type Batch } from "./bend.js";

type Rnd = () => number;

/** The band along a walkway's front edge: light on top so the edge you jump from is easy to see. */
export function edgeColors(theme: Theme): { band: number; lip: number } {
  switch (theme.id) {
    case "garden": return { band: 0x7a5c3a, lip: 0xb8e07a };
    case "desert": return { band: 0xb98546, lip: 0xffe6b0 };
    case "candy": return { band: 0x7a4326, lip: 0xffd3e4 };
    case "ice": return { band: 0x4f8fc0, lip: 0xffffff };
    case "factory": return { band: 0x2c3850, lip: 0x7fe9ff };
    default: return { band: 0x4c5768, lip: 0xdfe8f5 };
  }
}

/**
 * What hangs from the front edge of column `u`'s walkway: leaves and flowers,
 * stone brackets, pennants, icing, icicles or pipes. `y` is the floor's height.
 */
export function hangTrim(theme: Theme, prop: Batch, glow: Batch, u: number, y: number, rnd: Rnd): void {
  const under = y - SLAB;
  switch (theme.id) {
    case "garden": {
      const greens = [0x3f7f2c, 0x54993a, 0x6cb348];
      for (let i = 0; i < 4; i++) {
        const x = u + 0.1 + i * 0.25 + rnd() * 0.1;
        prop.cone(x, y - 0.06 - rnd() * 0.08, 0.98 + rnd() * 0.06, 0.13 + rnd() * 0.05, -(0.28 + rnd() * 0.5), greens[Math.floor(rnd() * 3)]!, 4);
      }
      if (rnd() < 0.3) {
        const x = u + 0.2 + rnd() * 0.6;
        const c = [0xff7fb0, 0xffe27a, 0xffffff][Math.floor(rnd() * 3)]!;
        prop.box(x - 0.06, x + 0.06, y - 0.2, y - 0.08, 1.02, 1.12, c);
      }
      break;
    }
    case "desert": {
      const cloth = [0xc8452e, 0x2fa8a0, 0xe0a63a][Math.floor(u) % 3]!;
      if (Math.floor(u) % 4 !== 3) prop.tri([[u + 0.08, under + 0.05, 1.02], [u + 0.5, under - 0.55, 1.02], [u + 0.92, under + 0.05, 1.02]], cloth);
      prop.box(u + 0.4, u + 0.6, y - 0.18, y - 0.04, 1.0, 1.04, 0xf2c14e);
      break;
    }
    case "candy": {
      const icing = Math.floor(u / 3) % 2 ? 0xfff4e2 : 0xff8fb8;
      for (let i = 0; i < 3; i++) {
        const w = 0.26 + rnd() * 0.08;
        const x = u + i / 3 + 0.02;
        const l = 0.1 + rnd() * 0.32;
        prop.box(x, x + w, y - l, y + 0.015, 0.98, 1.07, icing);
        prop.cone(x + w / 2, y - l, 1.02, w / 2, -0.1, icing, 6);
      }
      break;
    }
    case "ice":
      for (let i = 0; i < 4; i++) prop.cone(u + 0.12 + i * 0.25 + rnd() * 0.08, under + 0.04, 0.9 + rnd() * 0.08, 0.05 + rnd() * 0.045, -(0.2 + rnd() * 0.6), i % 2 ? 0xd8f2ff : 0x9fdcff, 4);
      break;
    case "factory":
      glow.box(u, u + 1, y - 0.14, y - 0.09, 1.0, 1.025, 0x4fd8ff, { left: false, right: false });
      prop.box(u, u + 1, under - 0.16, under - 0.04, 0.55, 0.67, 0x7d8a9e, { left: false, right: false });
      if (Math.floor(u) % 4 === 0) prop.box(u + 0.4, u + 0.6, under - 0.2, under, 0.5, 0.72, 0xf0a431);
      break;
    default:
      if (Math.floor(u) % 2 === 0) {
        prop.box(u + 0.32, u + 0.68, under - 0.22, under, 0, 0.8, 0x59657a);
        prop.box(u + 0.36, u + 0.64, under - 0.4, under - 0.22, 0, 0.45, 0x4d586b);
      }
      if (rnd() < 0.35) prop.cone(u + rnd(), y - 0.04, 1.0, 0.14, -(0.25 + rnd() * 0.4), 0x5f9a3e, 4);
  }
}

/** A lit window in the tower's wall, in the theme's own shape and light. */
export function windowTrim(theme: Theme, prop: Batch, glow: Batch, u: number, y: number): void {
  const c = u + 0.5;
  const frame = { garden: 0x8c7050, desert: 0xd9b26c, candy: 0xffe9f2, ice: 0xe9f6ff, factory: 0x93a0b4, stone: 0x79859a }[theme.id] ?? 0x79859a;
  const light = { garden: 0xffe08a, desert: 0xffb648, candy: 0xfff0b0, ice: 0xa8efff, factory: 0x62e4ff, stone: 0xffb347 }[theme.id] ?? 0xffb347;
  prop.box(c - 0.36, c + 0.36, y + 0.62, y + 0.72, 0, 0.14, frame);
  prop.box(c - 0.33, c - 0.23, y + 0.72, y + 1.35, 0, 0.09, frame);
  prop.box(c + 0.23, c + 0.33, y + 0.72, y + 1.35, 0, 0.09, frame);
  if (theme.id === "factory" || theme.id === "candy") prop.box(c - 0.33, c + 0.33, y + 1.35, y + 1.45, 0, 0.09, frame);
  else {
    // A pointed arch over the pane.
    prop.quad([[c - 0.33, y + 1.35, 0.09], [c - 0.2, y + 1.35, 0.09], [c, y + 1.58, 0.09], [c, y + 1.72, 0.09]], frame);
    prop.quad([[c + 0.2, y + 1.35, 0.09], [c + 0.33, y + 1.35, 0.09], [c, y + 1.72, 0.09], [c, y + 1.58, 0.09]], frame);
    glow.tri([[c - 0.23, y + 1.35, 0.03], [c + 0.23, y + 1.35, 0.03], [c, y + 1.62, 0.03]], light);
  }
  glow.box(c - 0.23, c + 0.23, y + 0.72, y + 1.35, 0, 0.03, light, { left: false, right: false, bottom: false, top: false });
  prop.box(c - 0.025, c + 0.025, y + 0.72, y + 1.5, 0.03, 0.06, frame);
  prop.box(c - 0.23, c + 0.23, y + 1.02, y + 1.07, 0.03, 0.06, frame);
}
