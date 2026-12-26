import * as THREE from "three";
import type { ClimbRow } from "@supermaze/sim";
import { CLIMB_TUNING } from "@supermaze/sim";
import { Batch } from "./bend.js";
import { underTide } from "./materials.js";

let texture: THREE.CanvasTexture | null = null;

/** Two glowing chevrons a tile, pointing right. */
function chevrons(): THREE.CanvasTexture {
  if (texture) return texture;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#262e3a";
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = "#ffc23d";
  ctx.lineWidth = 7;
  for (const x of [6, 38]) {
    ctx.beginPath();
    ctx.moveTo(x, 10);
    ctx.lineTo(x + 18, 32);
    ctx.lineTo(x, 54);
    ctx.stroke();
  }
  texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

let materials: { right: THREE.MeshLambertMaterial; left: THREE.MeshLambertMaterial } | null = null;
function beltMaterials() {
  if (!materials) {
    const make = (map: THREE.Texture) => underTide(new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 }));
    const left = chevrons().clone();
    left.repeat.x = -1;
    materials = { right: make(chevrons()), left: make(left) };
  }
  return materials;
}

/** The running surface over a storey's belt tiles, one mesh a direction. */
export function addBelts(group: THREE.Group, row: ClimbRow, y: number): void {
  for (const side of ["beltRight", "beltLeft"] as const) {
    const b = new Batch();
    row.cells.forEach((cell, c) => {
      if (cell.floor === side) b.quad([[c, y + 0.01, 0.95], [c + 1, y + 0.01, 0.95], [c + 1, y + 0.01, 0.05], [c, y + 0.01, 0.05]]);
    });
    if (b.empty) continue;
    const m = new THREE.Mesh(b.build(), beltMaterials()[side === "beltRight" ? "right" : "left"]);
    m.receiveShadow = true;
    group.add(m);
  }
}

/** Run the belts at the speed they carry you. */
export function runBelts(timeSec: number): void {
  if (!materials) return;
  const shift = (timeSec * CLIMB_TUNING.hazards.beltSpeed) % 1;
  materials.right.map!.offset.x = -shift;
  materials.left.map!.offset.x = -shift;
}
