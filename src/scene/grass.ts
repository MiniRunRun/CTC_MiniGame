// Grass 草 (realistic materials, on the procedural soil of ground.ts). Method from GrassSystemThreeJS (MIT,
// achrefelouafi, src/grass.js): ONE instanced draw call; every blade is a flat strip that the vertex shader bends
// into a circular arc (exact normals), turns to its own heading and pushes with the wind, all on the GPU.
// Changes for this game:
//   - tufts, not an even carpet: blades are scattered around clump centers, with bare soil between patches and a
//     cleared ring around the stem (r < ~0.25 m), so the flower stands on its own planted mound
//   - the base height is read from groundHeight() in JS per blade (no height field in the shader)
//   - the wind is the plant's wind (spec.plantAnimation): the same gust wave (anGust in animation.ts) runs over
//     the grass and the stem, so they move together
//   - blades get darker toward the base (self-shadowing in the tuft), some are dry / yellowed, they glow when
//     the sun is behind them, and their normals lean up so a tuft shades as one soft mass instead of glittering
import * as THREE from "three";
import { groundHeight } from "./ground";
import { patchShader } from "./shaderPatch";

/** JS hash noise for placement (same family as ground.ts). */
function h2(x: number, y: number): number {
  let h = Math.imul(x | 0, 1597334677) + Math.imul(y | 0, 3812015801);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967295;
}
function vnoise(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = h2(ix, iy), b = h2(ix + 1, iy), c = h2(ix, iy + 1), d = h2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export interface GrassField {
  mesh: THREE.Mesh;
  uniforms: ReturnType<typeof grassUniforms>;
  /** 0 – 1: how many of the generated blades are drawn. */
  setDensity(d: number): void;
  dispose(): void;
}

/** Seeded random (mulberry32) so the field is the same on every load. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEGMENTS = 5;

/** Wind (set every frame from the plant's wind) and look (from spec.scene.grassLook / world). */
function grassUniforms() {
  return {
    uWdAmt: { value: 0.3 },
    uWdDir: { value: new THREE.Vector3(1, 0, 0) },
    uWdTime: { value: 0 },
    uGsH: { value: 1 }, // height ×
    uGsW: { value: 1 }, // width ×
    uGsCurl: { value: 1 }, // curl ×
    uGsTip: { value: 0 }, // 0 pointed → 1 round
    uGsBase: { value: new THREE.Color("#2c3f1c") },
    uGsTipC: { value: new THREE.Color("#658e34") },
    uGsDry: { value: 0.12 },
    uGsRough: { value: 0.63 },
    uGsGlow: { value: 0.9 },
    uGsWhite: { value: 0 }, // white world: plain white blades
  };
}

/**
 * Builds the grass field out to `radius` (m). Blades are generated in random order, so drawing only the first
 * `density · max` of them thins the whole field evenly.
 */
export function makeGrass(radius: number, max = 90000): GrassField {
  // Blade strip: x ∈ [−0.5, 0.5], y ∈ [0, 1]; the shader shapes it.
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= SEGMENTS; j++) {
    const t = j / SEGMENTS;
    pos.push(-0.5, t, 0, 0.5, t, 0);
    if (j < SEGMENTS) {
      const a = j * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(pos.length).fill(0), 3));
  geo.setIndex(idx);

  // Per blade: base (x, y, z), yaw, height, width, curl, look (x = color scatter, y = dry, z = phase).
  const base = new Float32Array(max * 3);
  const shape = new Float32Array(max * 4);
  const look = new Float32Array(max * 3);
  const rand = rng(7);
  let n = 0;
  let guard = 0;
  while (n < max && guard++ < max * 40) {
    // Clump center: area-uniform in the disc, but kept only where the patch noise says grass grows.
    const r = Math.sqrt(0.04 + rand() * (radius * radius - 0.04));
    const a = rand() * Math.PI * 2;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const patch = vnoise(cx * 1.6 + 40, cz * 1.6 + 9) * 0.65 + vnoise(cx * 4.1 + 3, cz * 4.1 + 71) * 0.35;
    const clear = THREE.MathUtils.smoothstep(r, 0.22, 0.45); // the planted mound stays bare
    const grow = THREE.MathUtils.smoothstep(patch, 0.38, 0.6) * clear;
    if (rand() > grow) continue;
    // A tuft: 10–31 blades fanning out from near one point, taller in the middle.
    const blades = 10 + Math.floor(rand() * 22);
    const spread = 0.015 + rand() * 0.035;
    const tall = (0.07 + rand() * 0.13) * (0.75 + 0.5 * grow) * (1 + Math.min(r, 3) * 0.06);
    const dryTuft = rand(); // dry when above 1 − Dry (shader), so the Dry slider picks a share of tufts
    for (let k = 0; k < blades && n < max; k++) {
      const ra = Math.sqrt(rand()) * spread, aa = rand() * Math.PI * 2;
      const x = cx + Math.cos(aa) * ra, z = cz + Math.sin(aa) * ra;
      if (Math.hypot(x, z) > radius) continue;
      base[n * 3] = x;
      base[n * 3 + 1] = groundHeight(x, z) - 0.002;
      base[n * 3 + 2] = z;
      const outer = ra / spread; // outer blades are shorter and lean outward more
      // Heading: mostly away from the tuft center, so it opens like a real clump.
      shape[n * 4] = aa + (rand() - 0.5) * 1.2;
      shape[n * 4 + 1] = tall * (1.05 - 0.45 * outer) * (0.7 + rand() * 0.5);
      shape[n * 4 + 2] = 0.004 + rand() * 0.004;
      shape[n * 4 + 3] = 0.3 + outer * 0.9 + rand() * 0.5; // curl (radians over the length)
      look[n * 3] = rand();
      look[n * 3 + 1] = Math.min(1, dryTuft + (rand() - 0.5) * 0.06 + (rand() < 0.05 ? 0.4 : 0));
      look[n * 3 + 2] = rand() * Math.PI * 2;
      n++;
    }
  }
  // Shuffle so a lower density thins every tuft a bit instead of dropping whole areas.
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    for (const [arr, s] of [[base, 3], [shape, 4], [look, 3]] as const) {
      for (let c = 0; c < s; c++) {
        const t = arr[i * s + c];
        arr[i * s + c] = arr[j * s + c];
        arr[j * s + c] = t;
      }
    }
  }
  geo.setAttribute("gBase", new THREE.InstancedBufferAttribute(base, 3));
  geo.setAttribute("gShape", new THREE.InstancedBufferAttribute(shape, 4));
  geo.setAttribute("gLook", new THREE.InstancedBufferAttribute(look, 3));
  geo.instanceCount = n;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius + 0.5);

  const uniforms = grassUniforms();
  const material = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
  patchShader(material, "grass-v2", (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
attribute vec3 gBase;
attribute vec4 gShape;
attribute vec3 gLook;
uniform float uWdAmt, uWdTime;
uniform vec3 uWdDir;
uniform float uGsH, uGsW, uGsCurl, uGsTip;
varying float vGT;
varying vec3 vGLook;
vec3 gP, gN;
void grassBlade() {
  float t = position.y, side = position.x;
  float h = gShape.y * uGsH;
  // Pointed: tapers to a fine point; round: stays wide and closes in a round end.
  float taper = mix(1.0 - t * t * 0.85, sqrt(max(1.0 - pow(t, 6.0), 0.0)), uGsTip);
  float w = gShape.z * uGsW * taper;
  // Wind: the plant's gust wave (anGust) plus a fast per-blade flutter; it adds to the blade's own curl in the
  // wind direction and drags the tip downwind.
  float wave = 0.5 + 0.5 * sin(uWdTime * 1.1 - dot(gBase, uWdDir) * 1.6);
  float gust = (0.3 + 0.7 * wave * wave) * uWdAmt;
  float flut = (sin(uWdTime * 5.3 + gLook.z * 7.0) + 0.5 * sin(uWdTime * 8.9 + gLook.z * 3.0)) * uWdAmt * 0.12;
  // Resting curl as a circular arc of angle A (GrassSystemThreeJS), along the blade's heading.
  float A = gShape.w * uGsCurl;
  float y, z, c, s;
  if (abs(A) > 0.001) { y = h * sin(A * t) / A; z = h * (1.0 - cos(A * t)) / A; c = cos(A * t); s = sin(A * t); }
  else { y = h * t; z = 0.0; c = 1.0; s = 0.0; }
  vec3 p = vec3(side * w, y, z);
  vec3 nrm = vec3(0.0, -s, c);
  float cy = cos(gShape.x), sy = sin(gShape.x);
  p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  nrm = vec3(nrm.x * cy + nrm.z * sy, nrm.y, -nrm.x * sy + nrm.z * cy);
  // Lean downwind, more at the tip; keep the length about the same by lowering the tip as it leans.
  float lean = (gust * 0.9 + flut) * t * t;
  p += uWdDir * lean * h;
  p.y -= 0.35 * lean * lean * h;
  gP = gBase + p;
  // Lean the normal up: a tuft shades as one soft mass, not as glittering strips.
  gN = normalize(mix(nrm, vec3(0.0, 1.0, 0.0), 0.3));
  vGT = t;
  vGLook = gLook;
}
`,
      )
      .replace("#include <beginnormal_vertex>", "grassBlade();\nvec3 objectNormal = gN;")
      .replace("#include <begin_vertex>", "vec3 transformed = gP;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
varying float vGT;
varying vec3 vGLook;
uniform vec3 uGsBase, uGsTipC;
uniform float uGsDry, uGsRough, uGsGlow, uGsWhite;
float gsDry;
`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
{
  vec3 dryC = vec3(0.42, 0.36, 0.2);
  vec3 gc = mix(uGsBase, uGsTipC, smoothstep(0.0, 0.9, vGT));
  gc *= (0.65 + 0.7 * vGLook.x) * vec3(1.0 + (vGLook.x - 0.5) * 0.5, 1.0, 1.0); // shade and hue
  gsDry = smoothstep(1.0 - uGsDry, 1.0 - uGsDry + 0.12, vGLook.y) * step(0.001, uGsDry);
  gc = mix(gc, dryC * (0.75 + 0.4 * vGLook.x), gsDry * smoothstep(0.1, 0.8, vGT + 0.3));
  // White world: plain white blades, only a soft shade between blades.
  gc = mix(gc, vec3(0.9) * (0.88 + 0.12 * vGLook.x), uGsWhite);
  gc *= mix(mix(0.35, 0.75, uGsWhite), 1.0, smoothstep(0.0, 0.45, vGT)); // dark in the heart of the tuft
  diffuseColor.rgb = gc;
}
`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor = mix(uGsRough, 0.85, gsDry);",
      )
      .replace(
        "#include <lights_fragment_end>",
        /* glsl */ `#include <lights_fragment_end>
// Sun through the blade (it is thin): glows when the light is behind it, as seen from the camera.
#if NUM_DIR_LIGHTS > 0
{
  vec3 L = directionalLights[0].direction;
  vec3 V = normalize(-vViewPosition);
  float back = pow(clamp(dot(-V, L), 0.0, 1.0), 3.0);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * back * uGsGlow * vGT;
}
#endif
`,
      );
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = false; // thin blades: skip the shadow pass (cost); AO darkens their roots in the photo look
  return {
    mesh,
    uniforms,
    setDensity(d) {
      geo.instanceCount = Math.floor(n * THREE.MathUtils.clamp(d, 0, 1));
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}
