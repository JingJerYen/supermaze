import * as THREE from "three";
import { bend } from "./bend.js";
import { underTide } from "./materials.js";

const lambert = (color: number, emissive = 0) => underTide(new THREE.MeshLambertMaterial({ color, emissive }));
const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
};

let shardGeo: THREE.BufferGeometry | null = null;
export const shardGeometry = (): THREE.BufferGeometry => (shardGeo ??= new THREE.OctahedronGeometry(0.16).scale(0.78, 1.35, 0.78));
let shardMat: THREE.Material | null = null;
export const shardMaterial = (): THREE.Material => (shardMat ??= new THREE.MeshLambertMaterial({ color: 0x9ff4ff, emissive: 0x35c9f0, flatShading: true }));

let soft: THREE.CanvasTexture | null = null;
/** A soft round glow. */
export function softDot(): THREE.CanvasTexture {
  if (soft) return soft;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,.9)");
  g.addColorStop(0.35, "rgba(255,255,255,.32)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return (soft = new THREE.CanvasTexture(canvas));
}

const haloMaterials = new Map<string, THREE.PointsMaterial>();
/** Glows round a set of points, in one draw. */
export function halo(at: readonly THREE.Vector3[], color: number, size: number): THREE.Points {
  const key = `${color}:${size}`;
  let mat = haloMaterials.get(key);
  if (!mat) {
    mat = new THREE.PointsMaterial({ map: softDot(), color, size, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 });
    haloMaterials.set(key, mat);
  }
  const points = new THREE.Points(new THREE.BufferGeometry().setFromPoints([...at]), mat);
  points.frustumCulled = false;
  return points;
}

/** A round-headed gold key, a third of a tile wide. */
export function keyModel(): THREE.Object3D {
  const gold = lambert(0xffcf3a, 0x7a4d00);
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.045, 8, 18), gold);
  head.position.y = 0.5;
  head.castShadow = true;
  g.add(head, box(0.07, 0.36, 0.07, gold, 0, 0.2), box(0.14, 0.06, 0.06, gold, 0.08, 0.06), box(0.11, 0.06, 0.06, gold, 0.07, 0.16));
  return g;
}

export interface LampModel {
  root: THREE.Object3D;
  set(lit: boolean, timeSec: number, dt: number): void;
}

/** A tall lantern by the wall: cold until you touch it, then a warm flame that stays. */
export function lampModel(): LampModel {
  const root = new THREE.Group();
  const iron = lambert(0x39404e);
  const gold = lambert(0xd9a441);
  const glass = new THREE.MeshLambertMaterial({ color: 0x9fb4c8, transparent: true, opacity: 0.35 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  const stand = new THREE.Group();
  stand.position.copy(bend(0, 0, 0.24));
  stand.add(box(0.34, 0.1, 0.3, iron, 0, 0.05), box(0.09, 0.82, 0.09, iron, 0, 0.5), box(0.4, 0.07, 0.36, gold, 0, 0.94));
  stand.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.26), glass).translateY(1.17));
  for (const [x, z] of [[-0.16, 0.14], [0.16, 0.14], [-0.16, -0.14], [0.16, -0.14]] as const) stand.add(box(0.04, 0.4, 0.04, gold, x, 1.17, z));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.24, 4).rotateY(Math.PI / 4), gold);
  roof.position.y = 1.49;
  roof.castShadow = true;
  const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.11).scale(0.8, 1.5, 0.8), flameMat);
  flame.position.y = 1.15;
  const glow = halo([new THREE.Vector3(0, 1.17, 0.12)], 0xffa030, 2.6);
  stand.add(roof, flame, glow);
  root.add(stand);
  let grown = 0;
  return {
    root,
    set(lit, timeSec, dt) {
      grown += ((lit ? 1 : 0) - grown) * Math.min(1, dt * 7);
      flame.visible = glow.visible = grown > 0.02;
      flame.scale.setScalar(grown * (1 + Math.sin(timeSec * 13) * 0.08));
      flame.rotation.y = timeSec * 2;
      glass.color.setHex(lit ? 0xffe0a0 : 0x9fb4c8);
    },
  };
}

export interface ChestModel {
  root: THREE.Object3D;
  set(open: boolean, hasKey: boolean, timeSec: number, dt: number): void;
}

/** The rest ring's treasure chest; it hops when you come carrying the key. */
export function chestModel(): ChestModel {
  const wood = lambert(0x8a4b26);
  const dark = lambert(0x5d2f17);
  const gold = lambert(0xf2b93b, 0x3a2400);
  const root = new THREE.Group();
  const chest = new THREE.Group();
  chest.position.copy(bend(0, 0, 0.42));
  const body = new THREE.Group();
  body.add(box(0.82, 0.4, 0.52, wood, 0, 0.2), box(0.86, 0.07, 0.56, gold, 0, 0.4));
  for (const x of [-0.41, 0.41]) body.add(box(0.07, 0.42, 0.57, gold, x, 0.21));
  body.add(box(0.7, 0.03, 0.42, dark, 0, 0.425));
  const lid = new THREE.Group();
  lid.position.set(0, 0.43, -0.26);
  lid.add(box(0.82, 0.14, 0.52, wood, 0, 0.07, 0.26), box(0.74, 0.1, 0.4, wood, 0, 0.18, 0.26));
  for (const x of [-0.41, 0, 0.41]) lid.add(box(0.07, 0.2, 0.57, gold, x, 0.1, 0.26));
  lid.add(box(0.16, 0.18, 0.06, gold, 0, 0.0, 0.55));
  const glow = halo([new THREE.Vector3(0, 0.62, 0)], 0xffdf7a, 2.2);
  chest.add(body, lid, glow);
  root.add(chest);
  let opened = 0;
  return {
    root,
    set(open, hasKey, timeSec, dt) {
      opened += ((open ? 1 : 0) - opened) * Math.min(1, dt * 8);
      lid.rotation.x = -opened * 1.9;
      glow.visible = open || hasKey;
      const hop = !open && hasKey ? Math.max(0, Math.sin(timeSec * 9)) * 0.09 : 0;
      chest.position.y = hop;
      chest.rotation.z = !open && hasKey ? Math.sin(timeSec * 18) * 0.03 : 0;
    },
  };
}
