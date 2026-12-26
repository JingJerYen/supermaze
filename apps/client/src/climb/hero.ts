import * as THREE from "three";
import type { ClimbState } from "@supermaze/sim";
import { characters, type CharacterRig } from "../render/characters.js";
import { angleOf, bend, COLUMNS } from "./bend.js";
import { CLIMB_LOOK } from "./look.js";
import { underTide } from "./materials.js";

type Pose = "idle" | "sprint" | "jump" | "fall" | "walk" | "die";

/** The climber on screen: place, facing, animation and a little squash and stretch. */
export class Hero {
  readonly root = new THREE.Group();
  readonly position = new THREE.Vector3();
  private readonly rig: CharacterRig | null;
  private readonly bubble: THREE.Mesh;
  private pose: Pose | null = null;
  private yaw = 0;
  private depth: number = CLIMB_LOOK.hero.depth;
  private squash = 0;
  private flip = 0;

  constructor(character: string | null) {
    this.rig = characters.createRig("me", CLIMB_LOOK.hero.height, character);
    const body = this.rig?.root ?? new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.4).translate(0, 0.45, 0), new THREE.MeshLambertMaterial({ color: 0xff7a3d }));
    body.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      // Its own copy, darkened by the tide like everything else on the tower.
      mesh.material = underTide((mesh.material as THREE.Material).clone());
    });
    this.root.add(body);
    // The amulet's shimmer.
    this.bubble = new THREE.Mesh(new THREE.IcosahedronGeometry(0.66, 2), new THREE.MeshBasicMaterial({ color: 0x8fdcff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.bubble.position.y = 0.48;
    this.root.add(this.bubble);
  }

  /** Squeeze flat on landing (positive) or stretch on take-off (negative). */
  spring(by: number): void {
    this.squash = by;
  }

  /** A somersault for the jump in mid-air. */
  somersault(): void {
    this.flip = 1;
  }

  private play(pose: Pose, speed: number): void {
    const action = this.rig?.clip(pose);
    if (action && this.pose !== pose) {
      const from = this.pose && this.rig?.clip(this.pose);
      const once = pose === "jump" || pose === "die";
      action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = once;
      action.reset().fadeIn(0.09).play();
      if (from) from.fadeOut(0.09);
      else this.rig?.idle?.stop();
      this.pose = pose;
    }
    if (action) action.timeScale = speed;
  }

  /** `x`, `y` are where to draw it (between two ticks). */
  update(state: ClimbState, x: number, y: number, timeSec: number, dt: number): void {
    const p = state.player;
    const look = CLIMB_LOOK.hero;
    const onLadder = p.ladder !== null;
    this.depth += ((onLadder ? look.ladderDepth : look.depth) - this.depth) * Math.min(1, dt * 14);
    bend(x, y, this.depth, this.position);
    this.root.position.copy(this.position);

    if (state.status === "over") this.play("die", 1);
    else if (onLadder) this.play("walk", Math.abs(p.vy) > 0.1 ? Math.sign(p.vy) * 1.7 : 0);
    else if (!p.grounded) this.play(p.vy > 0.5 ? "jump" : "fall", 1);
    else if (Math.abs(p.vx) > 0.6) this.play("sprint", Math.abs(p.vx) / 4.4);
    else this.play("idle", 1);
    this.rig?.mixer.update(dt);

    // Faces along the ring, turned a little towards the camera; the wall when climbing.
    const turn = onLadder ? Math.PI : p.facing * (Math.abs(p.vx) > 0.6 || !p.grounded ? 1.35 : 0.8);
    this.yaw += wrapAngle(turn - this.yaw) * Math.min(1, dt * look.turnPerSec);
    this.flip = Math.max(0, this.flip - dt * 2.6);
    this.root.rotation.set(0, angleOf(x) + this.yaw, 0);
    if (this.flip > 0) {
      this.root.rotateX((1 - this.flip) * Math.PI * 2);
      // Turns about the middle, not the feet.
      this.root.position.y += (1 - Math.cos(this.flip * Math.PI * 2)) * 0.42;
    }
    this.squash *= Math.exp(-dt * 11);
    this.root.scale.set(1 + this.squash * 0.5, 1 - this.squash, 1 + this.squash * 0.5);
    this.root.visible = p.safeSec <= 0 || state.status !== "running" || Math.floor(timeSec * 16) % 3 !== 0;
    this.bubble.visible = (state.boons.amulet ?? 0) > 0;
    this.bubble.scale.setScalar(1 + Math.sin(timeSec * 3) * 0.04);
  }

  dispose(): void {
    this.rig?.mixer.stopAllAction();
  }
}

export const wrapAngle = (a: number): number => ((((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
/** Shortest way round the ring from `a` to `b`, in columns. */
export const wrapDelta = (a: number, b: number): number => ((((b - a + COLUMNS / 2) % COLUMNS) + COLUMNS) % COLUMNS) - COLUMNS / 2;
