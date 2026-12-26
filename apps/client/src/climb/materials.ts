import * as THREE from "three";
import { bandedWalls, glowTexture, patternTexture, trueColour, type PatternKind, type Theme } from "../render/themes.js";
import { CLIMB_TUNING } from "@supermaze/sim";
import { CLIMB_LOOK } from "./look.js";

/** The tide's height and colour, shared by every material on the tower: what it nears sinks into it. */
export const tideUniforms = {
  uTide: { value: -100 },
  uTideReach: { value: CLIMB_LOOK.tide.reach },
  uTideColor: { value: new THREE.Color(CLIMB_LOOK.tide.color) },
};

/** Make `m` darken towards the tide's surface. */
export function underTide<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, tideUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vClimbY;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vClimbY = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;
        #else
          vClimbY = (modelMatrix * vec4(transformed, 1.0)).y;
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vClimbY;\nuniform float uTide;\nuniform float uTideReach;\nuniform vec3 uTideColor;")
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        float sunk = 1.0 - smoothstep(0.0, uTideReach, vClimbY - uTide);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uTideColor, sunk * sunk * 0.96);`,
      );
  };
  m.customProgramCacheKey = () => "climb-tide";
  return m;
}

export interface ZoneMaterials {
  /** The tower's own wall: lower and upper tile of a storey (the upper carries a banded theme's edge). */
  core: THREE.Material;
  coreTop: THREE.Material;
  /** What you walk on, in the theme's one or two colours. */
  top: THREE.Material;
  topAlt: THREE.Material;
  /** Blocks across the walkway. */
  wall: THREE.Material;
  wallTop: THREE.Material;
}

const zones = new Map<string, ZoneMaterials>();

/** The theme's surfaces, made once per page. */
export function zoneMaterials(theme: Theme): ZoneMaterials {
  const have = zones.get(theme.id);
  if (have) return have;
  const surface = (color: number, kind: PatternKind, accent: number, tint: number) => {
    const white = trueColour(kind) || (accent !== 0 && kind === "hedge");
    const map = patternTexture(kind, color, accent, white);
    const glow = glowTexture(kind, theme.glow, accent);
    return underTide(
      new THREE.MeshLambertMaterial({
        color: new THREE.Color(white ? 0xffffff : color).multiplyScalar(tint),
        vertexColors: true,
        ...(map ? { map } : {}),
        ...(glow ? { emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: tint } : {}),
      }),
    );
  };
  const banded = bandedWalls(theme.wallPattern);
  const core = CLIMB_LOOK.light.coreShade;
  // Behind green hedges and grass the garden's tower is pale old stone with ivy, or the climber drowns in green.
  const garden = theme.id === "garden";
  const coreColor = garden ? 0xe2cfae : theme.wallSide;
  const corePattern = garden ? "blocks" : theme.wallPattern;
  const made: ZoneMaterials = {
    core: surface(coreColor, corePattern, 0, core),
    coreTop: surface(coreColor, corePattern, garden ? 0x5f9a3e : banded ? theme.wallTop : theme.growth, core),
    top: surface(theme.wallTop, theme.topPattern, 0, 1),
    topAlt: surface(theme.wallTopAlt ?? theme.wallTop, theme.topPattern, 0, 1),
    wall: surface(theme.wallSide, theme.wallPattern, 0, 1.12),
    wallTop: surface(theme.wallSide, theme.wallPattern, banded ? theme.wallTop : theme.growth, 1.12),
  };
  zones.set(theme.id, made);
  return made;
}

/** Vertex-coloured trim and props, and their unlit glowing parts; shared by every zone. */
export const propMaterial = underTide(new THREE.MeshLambertMaterial({ vertexColors: true }));
export const glowMaterial = underTide(new THREE.MeshBasicMaterial({ vertexColors: true }));

export const zoneThemeId = (zone: number): string => CLIMB_TUNING.zones[zone % CLIMB_TUNING.zones.length]!.theme;
