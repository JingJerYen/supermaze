import * as THREE from "three";
import type { ClimbRow, ClimbTower } from "@supermaze/sim";
import { seeded } from "../render/canvasDraw.js";
import { themeFor, type Theme } from "../render/themes.js";
import { Batch, COLUMNS, SLAB, STOREY } from "./bend.js";
import { glowMaterial, propMaterial, zoneMaterials, zoneThemeId } from "./materials.js";
import { edgeColors, hangTrim, windowTrim } from "./trim.js";

/**
 * One storey's still parts: the tower's wall behind it, the walkway, the
 * blocks across it, its ladders and its trim. Everything of one material is
 * one mesh, so a storey is at most eight draws. What moves or changes
 * (cracked floor, spikes, bouncers, belts, pickups) is drawn elsewhere.
 */
export function buildRow(tower: ClimbTower, row: ClimbRow, broken: ReadonlySet<string>): THREE.Group {
  const theme = themeFor(zoneThemeId(row.zone));
  const mats = zoneMaterials(theme);
  const b = { core: new Batch(), coreTop: new Batch(), top: new Batch(), topAlt: new Batch(), wall: new Batch(), wallTop: new Batch(), prop: new Batch(), glow: new Batch() };
  const y = row.index * STOREY;
  const rnd = seeded(row.index * 131 + 17);
  const half = STOREY / 2;
  const ceiling = y + STOREY - SLAB;
  const { band, lip } = edgeColors(theme);
  const isWall = (c: number) => row.cells[(c + COLUMNS) % COLUMNS]!.wall && !broken.has(`${row.index}:${(c + COLUMNS) % COLUMNS}`);

  for (let c = 0; c < COLUMNS; c++) {
    const cell = row.cells[c]!;
    const hatch = row.index > 0 && tower.cell(row.index - 1, c)!.ladder;

    // The tower's wall, in shade under the walkway above.
    b.core.quad([[c, y, 0], [c + 1, y, 0], [c + 1, y + half, 0], [c, y + half, 0]], 0xffffff, [0.62, 0.62, 1, 1]);
    b.coreTop.quad([[c, y + half, 0], [c + 1, y + half, 0], [c + 1, y + STOREY, 0], [c, y + STOREY, 0]], 0xffffff, [1, 1, 0.38, 0.38]);

    if (cell.floor !== "gap" && cell.floor !== "crumble") floorTile(theme, b, c, y, cell.floor, hatch, band, lip);
    if (cell.floor !== "gap" && row.index > 0) hangTrim(theme, b.prop, b.glow, c, y, rnd);

    if (isWall(c)) {
      const faces = { left: !isWall(c - 1), right: !isWall(c + 1), top: false, bottom: false };
      const mid = (y + ceiling) / 2;
      b.wall.box(c, c + 1, y, mid, 0, 0.94, 0xffffff, faces);
      b.wallTop.box(c, c + 1, mid, ceiling, 0, 0.94, 0xffffff, faces);
      b.prop.box(c - 0.03, c + 1.03, y, y + 0.09, 0, 0.99, band);
      b.prop.box(c - 0.03, c + 1.03, ceiling - 0.1, ceiling, 0, 0.99, lip);
    } else if (cell.ladder) ladder(theme, b.prop, c, y);
    else if ((row.rest ? c % 4 === 2 : rnd() < 0.13) && c !== row.lamp && c !== row.chest && c !== row.key) windowTrim(theme, b.prop, b.glow, c, y);
  }
  if (row.rest) railing(b.prop, b.glow, y, band, lip, theme.torchFlame);
  if (row.index === 0) plinth(b.prop, band, lip);

  const group = new THREE.Group();
  const add = (batch: Batch, material: THREE.Material, shadow: boolean) => {
    if (batch.empty) return;
    const m = new THREE.Mesh(batch.build(), material);
    m.castShadow = shadow;
    m.receiveShadow = true;
    group.add(m);
  };
  add(b.core, mats.core, false);
  add(b.coreTop, mats.coreTop, false);
  add(b.top, mats.top, true);
  add(b.topAlt, mats.topAlt, true);
  add(b.wall, mats.wall, true);
  add(b.wallTop, mats.wallTop, true);
  add(b.prop, propMaterial, true);
  add(b.glow, glowMaterial, false);
  return group;
}

type Batches = { top: Batch; topAlt: Batch; prop: Batch; glow: Batch };

/** One column of walkway: the slab with its bright lip, or what lies on it instead. */
function floorTile(theme: Theme, b: Batches, c: number, y: number, floor: string, hatch: boolean, band: number, lip: number): void {
  const top = theme.wallTopAlt !== undefined && Math.floor(c / 3) % 2 === 1 ? b.topAlt : b.top;
  const inner = hatch ? 0.42 : 1;
  if (floor === "ice") {
    // A sheet of clear ice over the slab.
    b.prop.box(c, c + 1, y - SLAB, y - 0.05, 0, 1, 0x5b8fc4, { top: false });
    b.glow.quad([[c, y + 0.005, 1], [c + 1, y + 0.005, 1], [c + 1, y + 0.005, 0], [c, y + 0.005, 0]], 0x8fe0ff, [1, 1, 0.45, 0.45]);
    b.glow.box(c, c + 1, y - 0.07, y + 0.005, 0.99, 1.02, 0xe8fbff, { left: false, right: false });
    return;
  }
  if (floor === "beltLeft" || floor === "beltRight") {
    b.prop.box(c, c + 1, y - SLAB, y, 0, 1, 0x20262f);
    b.prop.box(c, c + 1, y - SLAB - 0.03, y + 0.04, 0.96, 1.04, 0xf0a431);
    return;
  }
  top.quad([[c, y, inner], [c + 1, y, inner], [c + 1, y, 0], [c, y, 0]]);
  b.prop.box(c, c + 1, y - SLAB, y, 0, inner, band, { top: false });
  if (hatch) {
    // Open towards the front with a few planks across, so it reads as a way through.
    const wood = theme.structure.plank;
    for (const d of [0.52, 0.72, 0.9]) b.prop.box(c, c + 1, y - 0.07, y, d, d + 0.09, wood);
    b.prop.box(c - 0.04, c + 0.05, y - 0.14, y + 0.03, 0.42, 1.03, theme.structure.rail);
    b.prop.box(c + 0.95, c + 1.04, y - 0.14, y + 0.03, 0.42, 1.03, theme.structure.rail);
    return;
  }
  if (floor === "spike") {
    // Dark holes the spikes come out of.
    b.prop.box(c + 0.08, c + 0.92, y, y + 0.012, 0.12, 0.92, 0x2a2130);
    b.prop.box(c, c + 1, y - 0.09, y + 0.015, 0.99, 1.035, 0xff5a4a, { left: false, right: false });
    return;
  }
  b.prop.box(c, c + 1, y - 0.07, y + 0.012, 0.985, 1.03, lip, { left: false, right: false });
}

function ladder(theme: Theme, prop: Batch, c: number, y: number): void {
  const s = theme.structure;
  const top = y + STOREY + 0.42;
  for (const u of [c + 0.16, c + 0.76]) prop.box(u, u + 0.08, y, top, 0.46, 0.55, s.rail);
  for (let k = 0; k < 8; k++) prop.box(c + 0.2, c + 0.8, y + 0.18 + k * 0.29, y + 0.25 + k * 0.29, 0.47, 0.54, k % 2 ? s.plank : s.plankAlt);
}

/** A rest ring wears a balustrade and small lights, so it reads as somewhere safe. */
function railing(prop: Batch, glow: Batch, y: number, band: number, lip: number, light: number): void {
  for (let c = 0; c < COLUMNS; c += 2) {
    prop.box(c - 0.08, c + 0.08, y - SLAB, y + 0.34, 0.94, 1.1, band);
    prop.box(c - 0.11, c + 0.11, y + 0.34, y + 0.4, 0.91, 1.13, lip);
    if (c % 4 === 0) glow.cone(c, y + 0.4, 1.02, 0.08, 0.2, light, 5);
  }
  for (let c = 0; c < COLUMNS; c++) prop.box(c, c + 1, y - SLAB - 0.12, y - SLAB, 0, 1.06, lip, { left: false, right: false });
}

/** Steps round the foot of the tower. */
function plinth(prop: Batch, band: number, lip: number): void {
  for (let c = 0; c < COLUMNS; c++) {
    prop.box(c, c + 1, -0.5, -0.02, 1, 1.5, band, { left: false, right: false });
    prop.box(c, c + 1, -0.5, -0.2, 1.5, 2.1, lip, { left: false, right: false });
  }
}
