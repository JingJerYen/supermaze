import * as THREE from "three";
import type { ClimbEvent, ClimbSim } from "@supermaze/sim";
import { characters } from "../render/characters.js";
import { horizonColor } from "../render/backdrop.js";
import { runBelts } from "./belts.js";
import { angleOf, bend, STOREY, WALL_R } from "./bend.js";
import { Eye } from "./eye.js";
import { ClimbFx } from "./fx.js";
import { Hero } from "./hero.js";
import { CLIMB_LOOK } from "./look.js";
import { RowItems } from "./rowItems.js";
import { RowLive, tileCentre } from "./rowLive.js";
import { buildRow } from "./rowMesh.js";
import { Skies } from "./skies.js";
import { TideView } from "./tide.js";

interface Built {
  still: THREE.Group;
  live: RowLive;
  items: RowItems;
}

/** Everything seen of a climb: builds the storeys near the climber and draws the state between two ticks. */
export class ClimbStage {
  readonly scene = new THREE.Scene();
  readonly eye = new Eye();
  readonly fx = new ClimbFx();
  readonly hero: Hero;
  private readonly rows = new Map<number, Built>();
  private readonly skies: Skies;
  private readonly tide = new TideView();
  private readonly hemi = new THREE.HemisphereLight();
  private readonly sun = new THREE.DirectionalLight();
  private readonly lamps = [0, 1].map(() => new THREE.PointLight(CLIMB_LOOK.light.lampColor, 0, CLIMB_LOOK.light.lampReach, 1.6));
  private readonly glow = new THREE.PointLight(CLIMB_LOOK.light.heroColor, CLIMB_LOOK.light.heroIntensity, CLIMB_LOOK.light.heroReach, 1.4);
  private readonly c = new THREE.Color();
  private time = 0;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly sim: ClimbSim,
    private readonly character: string | null,
  ) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.hero = new Hero(character);
    this.skies = new Skies(sim.zone());
    this.tide.setHorizon(horizonColor(this.skies.theme));
    const l = CLIMB_LOOK.light;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(l.shadowMap, l.shadowMap);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -l.shadowRadius;
    cam.right = cam.top = l.shadowRadius;
    cam.near = 2;
    cam.far = 34;
    this.scene.add(this.skies.group, this.tide.group, this.hero.root, this.fx.mesh, this.hemi, this.sun, this.sun.target, this.glow, ...this.lamps);
    this.light();
    this.keepRows();
  }

  /** The zone's own light, crossing over with its sky. */
  private light(): void {
    const { theme, previous, share } = this.skies;
    const mix = (a: number, b: number) => a + (b - a) * share;
    this.hemi.color.set(previous.hemiSky).lerp(this.c.set(theme.hemiSky), share);
    this.hemi.groundColor.set(previous.hemiGround).lerp(this.c.set(theme.hemiGround), share);
    this.hemi.intensity = mix(previous.hemiIntensity, theme.hemiIntensity) * 0.72;
    this.sun.color.set(previous.sunColor).lerp(this.c.set(theme.sunColor), share);
    this.sun.intensity = mix(previous.sunIntensity, theme.sunIntensity) * 1.25;
  }

  private keepRows(): void {
    const here = this.sim.row();
    const lo = Math.max(0, here - CLIMB_LOOK.rowsBelow);
    const hi = here + (this.eye.sweeping ? CLIMB_LOOK.rowsAbove * 2 : CLIMB_LOOK.rowsAbove);
    for (const [i, b] of this.rows) if (i < lo || i > Math.max(hi, here + CLIMB_LOOK.rowsAbove)) this.drop(i, b);
    let budget = this.rows.size === 0 ? 99 : 1;
    for (let i = lo; i <= hi && budget > 0; i++) {
      if (this.rows.has(i)) continue;
      this.build(i);
      budget--;
    }
  }

  private build(i: number): void {
    const row = this.sim.tower.row(i)!;
    const others = characters.available().filter((n) => n !== this.character);
    const host = others.length ? others[(i * 5) % others.length]! : null;
    const b: Built = { still: buildRow(this.sim.tower, row, this.sim.state.broken), live: new RowLive(row, this.sim.tuning), items: new RowItems(row, host) };
    this.scene.add(b.still, b.live.group, b.items.group);
    this.rows.set(i, b);
  }

  private drop(i: number, b: Built): void {
    this.scene.remove(b.still, b.live.group, b.items.group);
    b.still.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    b.items.dispose();
    this.rows.delete(i);
  }

  /** Effects for what just happened; the state itself is read in `draw`. */
  react(e: ClimbEvent): void {
    const p = this.sim.state.player;
    const feet = bend(p.x, p.y, 0.55);
    const { fx, hero, eye } = this;
    const dust = [0xe8dcc6, 0xcbbfa8];
    switch (e.type) {
      case "jump":
        hero.spring(-0.2);
        if (e.air) {
          hero.somersault();
          fx.burst(feet, { color: 0xffffff, count: 10, speed: 2, up: -1, size: 0.07, life: 0.35, gravity: 0 });
        } else fx.burst(feet, { color: dust, count: 5, speed: 1, up: 0.5, life: 0.35 });
        break;
      case "land":
        hero.spring(Math.min(1, e.speed / 14) * CLIMB_LOOK.hero.squash);
        if (e.speed > 5) fx.burst(feet, { color: dust, count: 7, speed: 1.6, up: 0.6, life: 0.4 });
        break;
      case "bounce":
        hero.spring(-0.35);
        this.rows.get(e.row)?.live.bounce(e.col, this.time);
        break;
      case "shard":
        fx.burst(bend(e.x, e.y, 0.55), { color: [0xbff8ff, 0x59dcff, 0xffffff], count: 9, speed: 2.4, size: 0.07, life: 0.5, gravity: 2 });
        break;
      case "lamp":
        fx.burst(tileCentre(e.row, e.col, 1.2, 0.3), { color: [0xffc65a, 0xff8a2a, 0xfff0b0], count: 26, speed: 3, up: 1.4, life: 0.9, gravity: 3 });
        break;
      case "key":
        fx.burst(tileCentre(e.row, e.col, 0.5), { color: [0xffd23f, 0xfff0b0], count: 18, speed: 2.6, up: 1, life: 0.7 });
        break;
      case "chest": {
        const col = this.sim.tower.row(e.row)?.chest ?? 0;
        fx.burst(tileCentre(e.row, col, 0.6), { color: [0xffd23f, 0xff7fb0, 0x7fe9ff, 0xffffff], count: 34, speed: 3.4, up: 2.6, life: 1.1 });
        this.rows.get(e.row)?.items.cheer();
        break;
      }
      case "hit":
        eye.jolt(0.35);
        hero.spring(-0.25);
        fx.burst(feet, { color: [0xff5a4a, 0xffffff], count: 14, speed: 3, up: 1, life: 0.45 });
        break;
      case "crumbled":
        fx.burst(tileCentre(e.row, e.col), { color: [0x9a6d3e, 0x6d4a2a], count: 12, speed: 1.5, size: 0.14, life: 0.7, gravity: 14, spread: 0.8 });
        break;
      case "wallBroken": {
        eye.jolt(0.3);
        const b = this.rows.get(e.row);
        if (b) this.drop(e.row, b);
        this.build(e.row);
        fx.burst(tileCentre(e.row, e.col, 0.9), { color: [this.skies.theme.wallSide, this.skies.theme.wallTop, 0x8a7a66], count: 40, speed: 3.6, size: 0.18, life: 0.8, gravity: 14, spread: 1 });
        break;
      }
      case "zone":
        this.skies.enter(e.zone);
        fx.burst(bend(p.x, p.y + 0.6, 0.9), { color: [0xffd23f, 0xffffff, 0x7fe9ff], count: 30, speed: 3, up: 2.4, life: 1 });
        break;
      case "rescued":
        eye.jolt(0.5);
        fx.burst(feet, { color: [0x8fdcff, 0xffffff], count: 40, speed: 5, up: 2, life: 0.8 });
        break;
      case "swallowed":
        eye.jolt(0.5);
        fx.burst(feet, { color: [0x8a3dff, 0x3a1470, 0xc58bff], count: 46, speed: 4, up: 3, size: 0.14, life: 1, gravity: 8 });
        break;
    }
  }

  /** Draw with the climber at `x`, `y`. */
  draw(x: number, y: number, tide: number, dt: number): void {
    this.time += dt;
    const { state } = this.sim;
    this.keepRows();
    this.eye.update(state, x, y, dt);
    this.hero.update(state, x, y, this.time, dt);
    runBelts(state.tick / this.sim.tuning.tickRate);
    const lit: { at: THREE.Vector3; far: number }[] = [];
    for (const b of this.rows.values()) {
      b.live.update(state, this.time, dt);
      b.items.update(state, this.time, dt);
      const at = b.items.litAt(state);
      if (at) lit.push({ at, far: at.distanceTo(this.hero.position) });
    }
    lit.sort((a, b) => a.far - b.far);
    this.lamps.forEach((lamp, i) => {
      const l = lit[i];
      lamp.intensity = l ? CLIMB_LOOK.light.lampIntensity * (1 + Math.sin(this.time * 11 + i) * 0.05) : 0;
      if (l) lamp.position.copy(l.at);
    });
    if (y - tide < CLIMB_LOOK.tide.alarmBelow * 1.6 && Math.random() < dt * 22) this.fx.embers(x, tide);
    bend(x, y + 1.1, 2.1, this.glow.position);
    this.fx.update(dt);
    this.skies.update(this.eye.y, tide, this.time, dt);
    this.tide.update(tide, this.time);
    this.tide.blendHorizon(horizonColor(this.skies.previous), horizonColor(this.skies.theme), this.skies.share);
    this.light();
    const l = CLIMB_LOOK.light;
    const a = angleOf(this.eye.x) + THREE.MathUtils.degToRad(l.sunTurnDeg);
    const base = angleOf(this.eye.x);
    this.sun.target.position.set(Math.sin(base) * WALL_R, this.eye.y + STOREY * 0.4, Math.cos(base) * WALL_R);
    this.sun.position.copy(this.sun.target.position).add(new THREE.Vector3(Math.sin(a) * l.sunOut, l.sunUp, Math.cos(a) * l.sunOut));
    this.renderer.render(this.scene, this.eye.camera);
  }

  dispose(): void {
    for (const [i, b] of this.rows) this.drop(i, b);
    this.hero.dispose();
    this.skies.dispose();
    this.tide.dispose();
    this.fx.dispose();
    this.sun.dispose();
  }
}
