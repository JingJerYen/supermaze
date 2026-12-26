import * as THREE from "three";
import { WALL_R } from "./bend.js";
import { CLIMB_LOOK } from "./look.js";
import { tideUniforms } from "./materials.js";

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 3.0) * 0.15; }
`;

const SEA_VERT = /* glsl */ `
  varying vec2 vPos;
  void main() {
    vPos = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const SEA_FRAG = /* glsl */ `
  uniform float time;
  uniform float wallR;
  uniform float radius;
  uniform vec3 deep;
  uniform vec3 glow;
  uniform vec3 foam;
  uniform vec3 horizon;
  varying vec2 vPos;
  ${NOISE}
  void main() {
    float r = length(vPos);
    // Turning slowly round the tower with a fixed twist, so it looks drawn in without ever winding up.
    float a = time * 0.05 + 2.2 / (1.0 + r * 0.09);
    vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * vPos;
    float n = fbm(p * 0.32 + vec2(0.0, time * 0.12));
    float m = fbm(p * 0.85 - vec2(time * 0.2, 0.0) + n);
    float veins = pow(1.0 - abs(m * 2.0 - 1.0), 9.0) * smoothstep(60.0, 8.0, r);
    vec3 c = mix(deep, glow * 0.42, smoothstep(0.42, 0.85, n));
    c += glow * veins * 0.42;
    float edge = 1.0 - smoothstep(0.0, 1.5 + noise(p * 1.7) * 0.8, r - wallR);
    c = mix(c, foam, edge * edge * 0.75);
    c = mix(c, horizon, smoothstep(26.0, radius * 0.6, r));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }
`;
const WISP_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const WISP_FRAG = /* glsl */ `
  uniform float time;
  uniform vec3 deep;
  uniform vec3 glow;
  uniform vec3 foam;
  varying vec2 vUv;
  ${NOISE}
  void main() {
    // Seamless round the ring: sampled on a circle.
    float a = vUv.x * 6.2831853;
    vec2 ring = vec2(cos(a), sin(a)) * 6.0;
    float tongue = 0.18 + 0.82 * pow(fbm(ring + vec2(time * 0.5, -time * 0.35)), 1.5) * 1.5;
    float lick = noise(ring * 3.0 + vec2(0.0, time * 1.4)) * 0.16;
    float top = tongue * 0.8 + lick;
    float v = vUv.y;
    float body = 1.0 - smoothstep(top - 0.22, top, v);
    if (body < 0.01) discard;
    vec3 c = mix(deep, glow, smoothstep(top - 0.42, top, v) * 0.9);
    c = mix(c, foam, smoothstep(top - 0.12, top, v) * 0.6);
    gl_FragColor = vec4(c, body * 0.9);
    #include <colorspace_fragment>
  }
`;

/** The dark tide: a sea to the horizon that rises round the tower, with tongues reaching up its walls. */
export class TideView {
  readonly group = new THREE.Group();
  private readonly uniforms = {
    time: { value: 0 },
    wallR: { value: WALL_R },
    radius: { value: CLIMB_LOOK.tide.radius },
    deep: { value: new THREE.Color(CLIMB_LOOK.tide.color) },
    glow: { value: new THREE.Color(CLIMB_LOOK.tide.glow) },
    foam: { value: new THREE.Color(CLIMB_LOOK.tide.foam) },
    horizon: { value: new THREE.Color(0) },
  };
  private readonly meshes: THREE.Mesh[] = [];

  constructor() {
    const t = CLIMB_LOOK.tide;
    const sea = new THREE.Mesh(
      new THREE.CircleGeometry(t.radius, 72).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({ vertexShader: SEA_VERT, fragmentShader: SEA_FRAG, uniforms: this.uniforms }),
    );
    this.meshes.push(sea);
    // Two shells of tongues: one licking the tower's wall behind the climber, one in front of the walkway.
    for (const [r, h] of [[WALL_R + 0.12, 2.3], [WALL_R + 1.35, 1.5]] as const) {
      const wisps = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, h, 64, 1, true).translate(0, h / 2 - 0.05, 0),
        new THREE.ShaderMaterial({ vertexShader: WISP_VERT, fragmentShader: WISP_FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false }),
      );
      wisps.renderOrder = 4;
      this.meshes.push(wisps);
    }
    for (const m of this.meshes) {
      m.frustumCulled = false;
      this.group.add(m);
    }
  }

  setHorizon(color: number): void {
    this.uniforms.horizon.value.set(color);
  }

  /** The horizon colour while two skies cross. */
  blendHorizon(from: number, to: number, share: number): void {
    this.uniforms.horizon.value.set(from).lerp(new THREE.Color(to), share);
  }

  update(height: number, timeSec: number): void {
    this.uniforms.time.value = timeSec;
    this.group.position.y = height;
    tideUniforms.uTide.value = height;
  }

  dispose(): void {
    for (const m of this.meshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}
