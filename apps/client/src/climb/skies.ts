import * as THREE from "three";
import { createGround, createSky, horizonColor, type Sky } from "../render/backdrop.js";
import { themeFor, type Theme } from "../render/themes.js";
import { CLIMB_LOOK } from "./look.js";
import { zoneThemeId } from "./materials.js";

const CLOUDS = 26;
const SPAN = 34;

/** The landscape round the tower: one zone's sky fades into the next, clouds drift past, and the garden lies at its foot. */
export class Skies {
  readonly group = new THREE.Group();
  theme: Theme;
  /** Share of the way from the last zone's look to this one's. */
  share = 1;
  previous: Theme;
  private sky: Sky;
  private fading: Sky | null = null;
  private readonly ground: ReturnType<typeof createGround>;
  private readonly clouds: THREE.InstancedMesh;
  private readonly cloudMat: THREE.MeshLambertMaterial;
  private readonly puffs: { a: number; r: number; y: number; s: number; v: number }[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly tint = new THREE.Color();

  constructor(zone: number) {
    this.theme = this.previous = themeFor(zoneThemeId(zone));
    this.sky = createSky(this.theme);
    this.ground = createGround(themeFor(zoneThemeId(0)), 0, 0, 26);
    this.ground.position.y = -0.5;
    this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: 0xffffff, transparent: true, opacity: 0.85 });
    this.clouds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), this.cloudMat, CLOUDS * 3);
    this.clouds.frustumCulled = false;
    for (let i = 0; i < CLOUDS; i++) {
      const far = Math.random();
      this.puffs.push({ a: Math.random() * Math.PI * 2, r: 24 + far * 40, y: Math.random() * SPAN, s: 1 + far * 2.2, v: 0.004 + Math.random() * 0.01 });
    }
    this.group.add(this.sky.mesh, this.ground, this.clouds);
  }

  enter(zone: number): void {
    const theme = themeFor(zoneThemeId(zone));
    if (theme === this.theme) return;
    this.settle();
    this.previous = this.theme;
    this.theme = theme;
    this.share = 0;
    this.fading = createSky(theme, true);
    this.fading.mesh.renderOrder = -9;
    this.fading.mesh.material.uniforms["opacity"]!.value = 0;
    this.group.add(this.fading.mesh);
  }

  /** The new sky is fully in: it becomes the sky. */
  private settle(): void {
    this.share = 1;
    if (!this.fading) return;
    this.group.remove(this.sky.mesh);
    this.sky.dispose();
    this.sky = this.fading;
    this.sky.mesh.renderOrder = -10;
    this.sky.mesh.material.transparent = false;
    this.sky.mesh.material.needsUpdate = true;
    this.fading = null;
  }

  update(eyeY: number, tide: number, timeSec: number, dt: number): void {
    if (this.fading) {
      this.share = Math.min(1, this.share + dt / CLIMB_LOOK.sky.fadeSec);
      this.fading.mesh.material.uniforms["opacity"]!.value = this.share;
      if (this.share >= 1) this.settle();
    }
    this.ground.visible = tide < 0.4;
    const base = eyeY - SPAN / 2;
    this.cloudMat.color.set(horizonColor(this.previous)).lerp(this.tint.set(horizonColor(this.theme)), this.share).lerp(this.tint.set(0xffffff), 0.5);
    // Mostly their own light, so their undersides never go grey.
    this.cloudMat.emissive.copy(this.cloudMat.color).multiplyScalar(0.62);
    this.cloudMat.color.multiplyScalar(0.4);
    this.puffs.forEach((p, i) => {
      const a = p.a + timeSec * p.v;
      // The same clouds come round again above as they drop out below.
      const y = base + ((((p.y - base) % SPAN) + SPAN) % SPAN);
      const shown = y > 3 && y > tide + 3 ? p.s : 0;
      for (let k = 0; k < 3; k++) {
        const s = shown * (k === 0 ? 1 : 0.62);
        const side = k === 0 ? 0 : k === 1 ? 1.1 : -1.05;
        this.m.makeScale(s * 1.7, s * 0.62, s);
        this.m.setPosition(Math.sin(a) * p.r + Math.cos(a) * side * p.s, y - (k ? p.s * 0.15 : 0), Math.cos(a) * p.r - Math.sin(a) * side * p.s);
        this.clouds.setMatrixAt(i * 3 + k, this.m);
      }
    });
    this.clouds.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.sky.dispose();
    this.fading?.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.clouds.geometry.dispose();
    this.clouds.dispose();
    this.cloudMat.dispose();
  }
}
