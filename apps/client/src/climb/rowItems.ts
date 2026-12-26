import * as THREE from "three";
import { cellKey, type ClimbRow, type ClimbState } from "@supermaze/sim";
import { characters, type CharacterRig } from "../render/characters.js";
import { createBeam } from "../render/itemModels.js";
import { bend, STOREY } from "./bend.js";
import { chestModel, keyModel, lampModel, shardGeometry, shardMaterial, halo, type ChestModel, type LampModel } from "./itemArt.js";
import { atColumn } from "./rowLive.js";

const GONE = new THREE.Matrix4().makeScale(0, 0, 0);

/** What lies on one storey for the taking: shards, lamp, key and chest, and who waits on a rest ring. */
export class RowItems {
  readonly group = new THREE.Group();
  private readonly shards: THREE.InstancedMesh | null = null;
  private readonly glows: THREE.Points | null = null;
  private readonly shardPos: THREE.Vector3[] = [];
  private readonly lamp: LampModel | null = null;
  private readonly key: THREE.Object3D | null = null;
  private readonly chest: ChestModel | null = null;
  private readonly host: CharacterRig | null = null;
  private takenSeen = -1;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly one = new THREE.Vector3(1, 1, 1);

  constructor(private readonly row: ClimbRow, hostCharacter: string | null) {
    const y = row.index * STOREY;
    if (row.shards.length) {
      this.shardPos = row.shards.map((s) => bend(s.x, y + s.h, 0.55));
      this.shards = new THREE.InstancedMesh(shardGeometry(), shardMaterial(), row.shards.length);
      this.shards.frustumCulled = false;
      this.glows = halo(this.shardPos, 0x8ff2ff, 0.95);
      this.group.add(this.shards, this.glows);
    }
    if (row.lamp !== null) {
      this.lamp = lampModel();
      this.group.add(atColumn(this.lamp.root, row.lamp + 0.5, y));
    }
    if (row.key !== null) {
      this.key = new THREE.Group();
      const inner = new THREE.Group();
      inner.position.copy(bend(0, 0, 0.55));
      inner.add(keyModel(), createBeam(0xffd23f, 1.75, 0.4, 0.2));
      this.key.add(inner);
      this.group.add(atColumn(this.key, row.key + 0.5, y));
    }
    if (row.chest !== null && row.index > 0) {
      this.chest = chestModel();
      this.group.add(atColumn(this.chest.root, row.chest + 0.5, y));
      this.host = hostCharacter ? characters.createRig(`host${row.index}`, 0.95, hostCharacter) : null;
      if (this.host) {
        const holder = new THREE.Group();
        this.host.root.position.copy(bend(0, 0, 0.38));
        this.host.root.rotation.y = 0.35;
        holder.add(this.host.root);
        this.group.add(atColumn(holder, row.chest - 0.75, y));
        this.host.root.traverse((o) => (o.castShadow = true));
      }
    }
  }

  /** The host cheers when the climber opens the chest. */
  cheer(): void {
    const yes = this.host?.clip("emote-yes");
    if (!yes) return;
    this.host?.idle?.fadeOut(0.2);
    yes.reset().fadeIn(0.2).play();
  }

  /** Where the lit lamp's light should come from, or null. */
  litAt(state: ClimbState): THREE.Vector3 | null {
    if (this.row.lamp === null || !state.lit.has(cellKey(this.row.index, this.row.lamp))) return null;
    return bend(this.row.lamp + 0.5, this.row.index * STOREY + 1.25, 0.9);
  }

  update(state: ClimbState, timeSec: number, dt: number): void {
    if (this.shards) {
      this.row.shards.forEach((s, i) => {
        if (state.taken.has(s.id)) this.m.copy(GONE);
        else {
          const p = this.shardPos[i]!;
          this.q.setFromEuler(this.e.set(0.25, timeSec * 2.2 + i, 0));
          this.m.compose(p.clone().setY(p.y + Math.sin(timeSec * 2.6 + i * 1.3) * 0.05), this.q, this.one);
        }
        this.shards!.setMatrixAt(i, this.m);
      });
      this.shards.instanceMatrix.needsUpdate = true;
      if (state.taken.size !== this.takenSeen) {
        this.takenSeen = state.taken.size;
        const pos = this.glows!.geometry.attributes["position"] as THREE.BufferAttribute;
        this.row.shards.forEach((s, i) => state.taken.has(s.id) && pos.setY(i, -9999));
        pos.needsUpdate = true;
      }
    }
    this.lamp?.set(this.row.lamp !== null && state.lit.has(cellKey(this.row.index, this.row.lamp)), timeSec, dt);
    if (this.key) {
      this.key.visible = !state.taken.has(`key${this.row.index}`);
      const model = this.key.children[0]!.children[0]!;
      model.rotation.y = timeSec * 1.8;
      model.position.y = 0.32 + Math.sin(timeSec * 3) * 0.06;
    }
    this.chest?.set(state.opened.has(this.row.index), state.hasKey, timeSec, dt);
    this.host?.mixer.update(dt);
  }

  dispose(): void {
    this.shards?.dispose();
    this.glows?.geometry.dispose();
    this.host?.mixer.stopAllAction();
  }
}
