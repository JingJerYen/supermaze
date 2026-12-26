import type * as THREE from "three";
import type { Theme } from "../render/themes.js";
import { Batch, SLAB } from "./bend.js";
import { edgeColors } from "./trim.js";

/** Shapes of the tiles that move, built at column 0 and shared by every copy in a zone. */
const made = new Map<string, THREE.BufferGeometry>();
const once = (key: string, build: (b: Batch) => void): THREE.BufferGeometry => {
  let g = made.get(key);
  if (!g) {
    const b = new Batch();
    build(b);
    g = b.build();
    made.set(key, g);
  }
  return g;
};

/** Five points in the zone's own stuff; scaled flat while they are in. */
export function spikeGeo(theme: Theme): THREE.BufferGeometry {
  const color = { ice: 0xbfeaff, factory: 0xff7a3d, candy: 0xff5f8f }[theme.id] ?? 0xd9dfe8;
  return once(`spike:${theme.id}`, (b) => {
    for (const [u, d, h] of [[0.2, 0.3, 0.5], [0.5, 0.22, 0.6], [0.8, 0.34, 0.5], [0.34, 0.68, 0.62], [0.67, 0.72, 0.56]] as const) b.cone(u, 0, d, 0.12, h, color, 4);
  });
}

/** Loose slabs with dark cracks between them, so you see it will not hold. */
export function crumbleGeo(theme: Theme): THREE.BufferGeometry {
  const { band, lip } = edgeColors(theme);
  return once(`crumble:${theme.id}`, (b) => {
    b.box(0.03, 0.97, -SLAB * 0.8, -0.05, 0.05, 0.95, 0x3a2a20);
    const tiles = [[0.02, 0.44, 0, 0.36], [0.49, 0.98, 0, 0.5], [0.02, 0.3, 0.41, 1], [0.35, 0.66, 0.55, 1.01], [0.71, 0.98, 0.55, 1]] as const;
    tiles.forEach(([u0, u1, d0, d1], i) => {
      b.box(u0, u1, -SLAB * 0.75 - (i % 2) * 0.06, i % 2 ? 0 : 0.02, d0, d1, i % 2 ? theme.wallTop : band);
      if (d1 >= 1) b.box(u0, u1, -0.07, 0.025, d1 - 0.01, d1 + 0.03, lip, { left: false, right: false });
    });
  });
}

/** A springy dome: a jelly in the candy zone, a padded drum elsewhere. */
export function bouncerGeo(theme: Theme): THREE.BufferGeometry {
  const candy = theme.id === "candy";
  const color = candy ? 0xff5fa2 : 0x3fc0ff;
  const light = candy ? 0xffa9cd : 0x9fe4ff;
  return once(`bounce:${theme.id}`, (b) => {
    const rings = [[0.44, 0], [0.42, 0.16], [0.32, 0.3], [0.16, 0.38], [0.0, 0.4]] as const;
    const n = 10;
    for (let r = 0; r + 1 < rings.length; r++) {
      const [ra, ya] = rings[r]!;
      const [rb, yb] = rings[r + 1]!;
      for (let i = 0; i < n; i++) {
        const p = (k: number, rad: number, y: number) => [0.5 + Math.cos((k / n) * Math.PI * 2) * rad, y, 0.52 + Math.sin((k / n) * Math.PI * 2) * rad] as const;
        b.quad([p(i + 1, ra, ya), p(i, ra, ya), p(i, rb, yb), p(i + 1, rb, yb)], (i + r) % 5 === 0 ? light : color);
      }
    }
    b.box(0.02, 0.98, -0.02, 0.05, 0.04, 1.0, candy ? 0xfff4e2 : 0x3a465c);
  });
}
