import * as THREE from "three";
import { bend } from "./bend.js";

const MAX = 220;
interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  size: number;
  life: number;
  max: number;
  gravity: number;
  spin: number;
}
export interface Burst {
  color: number | readonly number[];
  count: number;
  speed: number;
  up?: number;
  size?: number;
  life?: number;
  gravity?: number;
  /** Keep to the walkway's direction and up, as dust does. */
  spread?: number;
}

/** Small tumbling cubes for dust, sparkles, rubble and splashes; all of them one draw. */
export class ClimbFx {
  readonly mesh: THREE.InstancedMesh;
  private readonly bits: Bit[] = [];
  private next = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();

  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), MAX);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < MAX; i++) {
      this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0, life: 0, max: 1, gravity: 0, spin: 0 });
      this.mesh.setColorAt(i, this.c.set(0xffffff));
    }
  }

  burst(at: THREE.Vector3, b: Burst): void {
    const colors = typeof b.color === "number" ? [b.color] : b.color;
    for (let i = 0; i < b.count; i++) {
      const bit = this.bits[this.next]!;
      const spread = b.spread ?? 0.15;
      bit.p.set(at.x + (Math.random() - 0.5) * spread, at.y + (Math.random() - 0.5) * spread, at.z + (Math.random() - 0.5) * spread);
      bit.v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(b.speed * (0.4 + Math.random() * 0.6));
      bit.v.y += b.up ?? 0;
      bit.size = (b.size ?? 0.09) * (0.6 + Math.random() * 0.8);
      bit.life = bit.max = (b.life ?? 0.55) * (0.7 + Math.random() * 0.6);
      bit.gravity = b.gravity ?? 6;
      bit.spin = Math.random() * 6;
      this.mesh.setColorAt(this.next, this.c.set(colors[i % colors.length]!));
      this.next = (this.next + 1) % MAX;
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  /** Bubbles of dark rising off the tide near the climber. */
  embers(x: number, y: number): void {
    this.burst(bend(x + (Math.random() - 0.5) * 9, y + 0.1, 0.4 + Math.random() * 0.9), { color: [0x8a3dff, 0xc58bff, 0x3a1470], count: 1, speed: 0.3, up: 1.5 + Math.random(), size: 0.08, life: 1.2, gravity: -0.4 });
  }

  update(dt: number): void {
    this.bits.forEach((b, i) => {
      b.life = Math.max(0, b.life - dt);
      b.v.y -= b.gravity * dt;
      b.p.addScaledVector(b.v, dt);
      const k = b.life / b.max;
      this.q.setFromEuler(this.e.set(b.spin + b.life * 7, b.life * 9, 0));
      this.mesh.setMatrixAt(i, this.m.compose(b.p, this.q, this.s.setScalar(b.size * Math.min(1, k * 1.8))));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
