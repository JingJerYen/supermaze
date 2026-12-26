import * as THREE from "three";
import type { ClimbState } from "@supermaze/sim";
import { angleOf, WALL_R } from "./bend.js";
import { wrapDelta } from "./hero.js";
import { CLIMB_LOOK } from "./look.js";

const L = CLIMB_LOOK.camera;

/** The camera: goes round the tower with the climber, a little ahead of them and above. */
export class Eye {
  readonly camera = new THREE.PerspectiveCamera(L.fovDeg, 1, 0.5, 400);
  /** Column and height looked at. */
  x = 0;
  y = 0;
  private lead = 0;
  private view: number = L.viewHeight;
  private intro = 0;
  private shake = 0;
  private started = false;

  /** Begin with the sweep down the tower. */
  sweep(): void {
    this.intro = 1;
  }

  get sweeping(): boolean {
    return this.intro > 0;
  }

  skip(): void {
    this.intro = Math.min(this.intro, 0.12);
  }

  jolt(by: number): void {
    this.shake = Math.max(this.shake, by);
  }

  update(state: ClimbState, x: number, y: number, dt: number): void {
    const p = state.player;
    if (!this.started) {
      this.started = true;
      this.x = x;
      this.y = y;
    }
    const wantLead = p.ladder ? 0 : p.facing * L.lead * Math.min(1, Math.abs(p.vx) / 3);
    this.lead += (wantLead - this.lead) * Math.min(1, dt * L.leadPerSec);
    this.x += wrapDelta(this.x, x + this.lead) * Math.min(1, dt * L.turnPerSec);
    // Settles on the storey; a quick fall is followed at once.
    this.y += (y - this.y) * Math.min(1, dt * (y < this.y - 1 ? L.risePerSec * 2.2 : L.risePerSec));
    const want = state.boons.eagle ? L.eagleViewHeight : L.viewHeight;
    this.view += (want - this.view) * Math.min(1, dt * 1.5);
    this.intro = Math.max(0, this.intro - dt / L.introSec);

    const k = this.intro * this.intro * (3 - 2 * this.intro);
    const a = angleOf(this.x + k * L.introTurn);
    const dist = this.view / 2 / Math.tan(THREE.MathUtils.degToRad(L.fovDeg / 2)) * (1 + k * 0.7);
    const r = WALL_R + 0.5 + dist;
    const up = this.y + 0.5 + k * L.introUp;
    this.shake *= Math.exp(-dt * 9);
    const j = () => (Math.random() - 0.5) * this.shake;
    this.camera.position.set(Math.sin(a) * r + j(), up + L.eyeUp * (this.view / L.viewHeight) + k * 4 + j(), Math.cos(a) * r + j());
    this.camera.lookAt(0, up + L.aimUp - (L.eyeUp - L.aimUp) * ((WALL_R + 0.5) / dist) * (1 - k), 0);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    // On a tall, narrow window keep a good stretch of the ring in view.
    this.camera.fov = aspect < 1.2 ? Math.min(70, (L.fovDeg * 1.2) / aspect) : L.fovDeg;
    this.camera.updateProjectionMatrix();
  }
}
