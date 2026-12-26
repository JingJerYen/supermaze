import * as THREE from "three";
import { CLIMB_TUNING } from "@supermaze/sim";

/**
 * The tower is drawn from flat, unrolled coordinates: `u` runs round the ring
 * in columns, `y` is height, `d` is how far out from the tower's wall. One
 * column is exactly one unit wide where the climber walks (d = 0.5).
 */
export const COLUMNS = CLIMB_TUNING.tower.columns;
export const STOREY = CLIMB_TUNING.tower.storeyHeight;
export const SLAB = CLIMB_TUNING.tower.slab;
/** Radius of the tower's wall. */
export const WALL_R = COLUMNS / (2 * Math.PI) - 0.5;

export const angleOf = (u: number): number => (u / COLUMNS) * Math.PI * 2;

export function bend(u: number, y: number, d: number, out = new THREE.Vector3()): THREE.Vector3 {
  const a = angleOf(u);
  return out.set(Math.sin(a) * (WALL_R + d), y, Math.cos(a) * (WALL_R + d));
}

export type P3 = readonly [u: number, y: number, d: number];
type Faces = { front?: boolean; top?: boolean; bottom?: boolean; left?: boolean; right?: boolean };
const UV: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [1, 1], [0, 1]];

/** Collects flat-shaded faces in unrolled coordinates and bends them onto the tower. */
export class Batch {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly c = new THREE.Color();
  private readonly v = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private readonly e1 = new THREE.Vector3();
  private readonly e2 = new THREE.Vector3();

  get empty(): boolean {
    return this.pos.length === 0;
  }

  /** Corners counter-clockwise seen from outside; `shade` darkens them one by one. */
  quad(p: readonly [P3, P3, P3, P3], color = 0xffffff, shade: readonly [number, number, number, number] = [1, 1, 1, 1]): this {
    for (let i = 0; i < 4; i++) bend(p[i]![0], p[i]![1], p[i]![2], this.v[i]);
    this.normal();
    this.c.set(color);
    for (const i of [0, 1, 2, 0, 2, 3]) this.push(i, shade[i]!, UV[i]!);
    return this;
  }

  tri(p: readonly [P3, P3, P3], color = 0xffffff): this {
    for (let i = 0; i < 3; i++) bend(p[i]![0], p[i]![1], p[i]![2], this.v[i]);
    this.v[3]!.copy(this.v[2]!);
    this.normal();
    this.c.set(color);
    for (const i of [0, 1, 2]) this.push(i, 1, UV[i]!);
    return this;
  }

  box(u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, color = 0xffffff, faces: Faces = {}): this {
    const on = (k: keyof Faces) => faces[k] !== false;
    if (on("front")) this.quad([[u0, y0, d1], [u1, y0, d1], [u1, y1, d1], [u0, y1, d1]], color);
    if (on("top")) this.quad([[u0, y1, d1], [u1, y1, d1], [u1, y1, d0], [u0, y1, d0]], color);
    if (on("bottom")) this.quad([[u0, y0, d0], [u1, y0, d0], [u1, y0, d1], [u0, y0, d1]], color);
    if (on("right")) this.quad([[u1, y0, d1], [u1, y0, d0], [u1, y1, d0], [u1, y1, d1]], color);
    if (on("left")) this.quad([[u0, y0, d0], [u0, y0, d1], [u0, y1, d1], [u0, y1, d0]], color);
    return this;
  }

  /** A pointed cone from a ring at height `y` to a tip `h` above it (below when negative). */
  cone(u: number, y: number, d: number, r: number, h: number, color: number, sides = 5): this {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const b = ((i + 1) / sides) * Math.PI * 2;
      const p: P3 = [u + Math.cos(a) * r, y, d + Math.sin(a) * r];
      const q: P3 = [u + Math.cos(b) * r, y, d + Math.sin(b) * r];
      const tip: P3 = [u, y + h, d];
      this.tri(h > 0 ? [q, p, tip] : [p, q, tip], color);
    }
    return this;
  }

  private normal(): void {
    const [a, b, , d] = this.v as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
    this.e1.subVectors(b, a);
    this.e2.subVectors(d, a);
    this.e1.cross(this.e2).normalize();
  }

  private push(i: number, shade: number, uv: readonly [number, number]): void {
    const v = this.v[i]!;
    this.pos.push(v.x, v.y, v.z);
    this.nor.push(this.e1.x, this.e1.y, this.e1.z);
    this.uv.push(uv[0], uv[1]);
    this.col.push(this.c.r * shade, this.c.g * shade, this.c.b * shade);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}
