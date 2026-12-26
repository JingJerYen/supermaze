import * as THREE from "three";
import { cellKey, spikePhase, type ClimbRow, type ClimbState, type ClimbTuning } from "@supermaze/sim";
import { themeFor, type Theme } from "../render/themes.js";
import { angleOf, STOREY, WALL_R } from "./bend.js";
import { bouncerGeo, crumbleGeo, spikeGeo } from "./liveGeo.js";
import { propMaterial, zoneThemeId } from "./materials.js";
import { addBelts } from "./belts.js";

/** A mesh built at column 0, turned to its own column. */
export function atColumn<T extends THREE.Object3D>(o: T, col: number, y: number): T {
  o.rotation.y = angleOf(col);
  o.position.y = y;
  return o;
}

interface Tile {
  col: number;
  mesh: THREE.Object3D;
}

/** What moves on one storey: spikes, cracked floor, bouncers and belts. Reads the state, decides nothing. */
export class RowLive {
  readonly group = new THREE.Group();
  private readonly spikes: Tile[] = [];
  private readonly crumbles: Tile[] = [];
  private readonly bouncers: (Tile & { at: number })[] = [];

  constructor(private readonly row: ClimbRow, private readonly tuning: ClimbTuning) {
    const theme: Theme = themeFor(zoneThemeId(row.zone));
    const y = row.index * STOREY;
    const mesh = (geo: THREE.BufferGeometry, col: number) => {
      const m = atColumn(new THREE.Mesh(geo, propMaterial), col, y);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    row.cells.forEach((cell, col) => {
      if (cell.floor === "spike") this.spikes.push({ col, mesh: mesh(spikeGeo(theme), col) });
      if (cell.floor === "crumble") this.crumbles.push({ col, mesh: mesh(crumbleGeo(theme), col) });
      if (cell.floor === "bounce") this.bouncers.push({ col, mesh: mesh(bouncerGeo(theme), col), at: -9 });
    });
    addBelts(this.group, row, y);
  }

  bounce(col: number, timeSec: number): void {
    const b = this.bouncers.find((t) => t.col === col);
    if (b) b.at = timeSec;
  }

  update(state: ClimbState, timeSec: number, dt: number): void {
    const { row, tuning } = this;
    for (const s of this.spikes) {
      const phase = spikePhase(state.tick, row.index, s.col, tuning);
      const want = phase === "out" ? 1 : phase === "warn" ? 0.3 + Math.sin(timeSec * 40) * 0.05 : 0.02;
      s.mesh.scale.y += (want - s.mesh.scale.y) * Math.min(1, dt * (phase === "out" ? 40 : 14));
    }
    for (const c of this.crumbles) {
      const left = state.crumbling.get(cellKey(row.index, c.col));
      const y = row.index * STOREY;
      c.mesh.visible = true;
      c.mesh.scale.setScalar(1);
      if (left === undefined) c.mesh.position.y = y;
      else if (left > 0) c.mesh.position.y = y + Math.sin(timeSec * 70) * 0.03;
      else {
        const back = tuning.hazards.crumbleBackSec + left;
        c.mesh.position.y = y - 12 * left * left;
        if (back < 0.3) {
          // Rises back into place just before it holds again.
          c.mesh.position.y = y - back * 2;
        } else if (left < -0.7) c.mesh.visible = false;
      }
    }
    for (const b of this.bouncers) {
      const t = timeSec - b.at;
      const k = t < 0.7 ? Math.cos(t * 26) * Math.exp(-t * 6) * 0.45 : Math.sin(timeSec * 3 + b.col) * 0.03;
      b.mesh.scale.set(1, 1 + k, 1);
    }
  }
}

/** Middle of column `col`'s walkway on storey `row`, for effects. */
export function tileCentre(row: number, col: number, up = 0, d = 0.5): THREE.Vector3 {
  const a = angleOf(col + 0.5);
  return new THREE.Vector3(Math.sin(a) * (WALL_R + d), row * STOREY + up, Math.cos(a) * (WALL_R + d));
}
