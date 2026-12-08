// Pattern thumbnails 图案缩略图 for the pattern picker: each pattern's 0–1 value drawn as a small grey picture
// (white = where a mask shows B / where a pattern is strong), using the same GLSL as the materials (glsl.ts PATTERN,
// tslTextures.ts). Made on demand, one per tick so the page doesn't freeze, on one small offscreen renderer, and
// cached for the visit. React reads them with usePatternThumbs().
import { useSyncExternalStore } from "react";
import * as THREE from "three";
import { PATTERN } from "../scene/glsl";
import { PATTERN_ID, SURFACE_FIRST } from "../scene/patterns";
import { TSL, TSL_HELPERS, tslFunction, tslUniforms } from "../scene/tslTextures";
import type { PatternType } from "../plant/spec";

const SIZE = 64;
const cache = new Map<string, string>(); // pattern name → PNG data URL
const queue: string[] = [];
const listeners = new Set<() => void>();
let version = 0;
let busy = false;
let gl: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera; mesh: THREE.Mesh } | null = null;

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Fragment shader for one pattern: the same value the Mix mask uses, roughly 4 repeats across the square. */
function fragment(type: string): string {
  const id = PATTERN_ID[type as PatternType];
  if (TSL[type]) {
    // Like mix.ts: L = the part's local position (about −1…1), swizzled .zxy.
    return `${TSL_HELPERS}\n${tslFunction(type, "txThumb")}
uniform float uP[10];
uniform vec3 uC[4];
varying vec2 vUv;
void main() {
  vec3 loc = vec3(vUv * 2.0 - 1.0, 0.0);
  float v = clamp(txThumb(loc.zxy, vec3(0.0), uP, uC, 0.0).a, 0.0, 1.0);
  gl_FragColor = vec4(vec3(v), 1.0);
}`;
  }
  return `${PATTERN}
varying vec2 vUv;
void main() {
  float v = ${id >= SURFACE_FIRST ? `surfPattern(${id}, vUv * 4.0)` : `patternAt(${id}, vec3(vUv * 4.0, 0.37))`};
  gl_FragColor = vec4(vec3(clamp(v, 0.0, 1.0)), 1.0);
}`;
}

function setup() {
  if (gl) return gl;
  const canvas = document.createElement("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true, antialias: false });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const scene = new THREE.Scene();
  scene.add(mesh);
  gl = { renderer, scene, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mesh };
  return gl;
}

function renderOne(type: string): string {
  const g = setup();
  const { P, C } = tslUniforms(TSL[type] ? type : "", undefined, undefined, (h) => {
    const c = new THREE.Color(h);
    return [c.r, c.g, c.b];
  });
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: fragment(type),
    uniforms: { uP: { value: P }, uC: { value: C.map((c) => new THREE.Vector3(...c)) } },
  });
  g.mesh.material = material;
  g.renderer.render(g.scene, g.camera);
  const url = g.renderer.domElement.toDataURL("image/png");
  material.dispose();
  return url;
}

/** Work through the queue one pattern per tick; free the renderer when the queue is empty. */
function pump() {
  if (busy) return;
  busy = true;
  const step = () => {
    const type = queue.shift();
    if (!type) {
      busy = false;
      gl?.renderer.dispose();
      gl?.renderer.forceContextLoss();
      gl = null;
      return;
    }
    if (!cache.has(type)) {
      try {
        cache.set(type, renderOne(type));
      } catch {
        cache.set(type, ""); // couldn't draw it: the tile shows its name only
      }
      version++;
      listeners.forEach((l) => l());
    }
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
}

/** Ask for thumbnails (already-made ones are skipped). The given order is the drawing order. */
export function requestThumbs(types: string[]) {
  for (const t of types) if (!cache.has(t) && !queue.includes(t) && PATTERN_ID[t as PatternType]) queue.push(t);
  if (queue.length) pump();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Re-renders when new thumbnails are ready; returns a lookup (undefined = not made yet, "" = failed). */
export function usePatternThumbs(): (type: string) => string | undefined {
  useSyncExternalStore(subscribe, () => version);
  return (type) => cache.get(type);
}
