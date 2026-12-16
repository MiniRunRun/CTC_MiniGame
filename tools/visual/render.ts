// Visual regression page (docs/STYLE_PATTERN_REFACTOR_PLAN.md §3, Phase 0). Served by `vite` (dev) at
// /tools/visual/render.html and driven by tools/visual/run.mjs in headless Chrome. It draws the Lab's four specimens
// (petal, leaf, ball, bud) through the real part-material pipeline (scene/partMaterial.ts buildPartMaterials, the
// same call as lab/LabView.tsx) with everything fixed: canvas size, DPR 1, camera, Lab lights and room light,
// background, animation time. No Random: every case is a fixed spec built below.
// For each case it returns the picture (PNG data URL) and a hash of the compiled GLSL of every program used, so a
// refactor step can prove "same pixels" and "same shader text when the new feature is off".
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { AURA_DEFAULT, DEFAULT_SPEC, LAYER_DEFAULT, type PatternLayer, FROST_DEFAULT, HEAT_DEFAULT, HYDRA_MATERIAL_DEFAULT, type AnimationSpec, type ColorSpec, type MaterialSpec, type MixSpec, type MaterialType } from "../../src/plant/spec";
import { buildPartMaterials, tickMaterials } from "../../src/scene/partMaterial";
import { makeSpecimens, STILL } from "../../src/lab/LabView";
import { PATTERNS } from "../../src/scene/patterns";
import { FIELD_DEFAULT, FIELD_TYPES } from "../../src/scene/field";
import { ENV_SOFT } from "../../src/scene/SceneLights";
import { stopPaintClock } from "../../src/scene/paintFilm";
stopPaintClock(); // Paint is a live simulation: pictures show its first quick coat only

const SIZE = 256;
const canvas = document.getElementById("c") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
const shaderErrors: string[] = [];
renderer.debug.onShaderError = (gl, program, vs, fs) => { shaderErrors.push((gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(vs) || gl.getProgramInfoLog(program) || "?").slice(0, 400)); };
renderer.setSize(SIZE, SIZE, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; // as react-three-fiber's Canvas (the Lab)
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#1d1f24");
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = ENV_SOFT;
scene.add(new THREE.HemisphereLight("#ffffff", "#5a6a5a", 1.1));
const d1 = new THREE.DirectionalLight("#ffffff", 1.8); d1.position.set(3, 5, 3); scene.add(d1);
const d2 = new THREE.DirectionalLight("#ffffff", 0.6); d2.position.set(-3, 2, -2); scene.add(d2);
const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
camera.position.set(0, 0, 1.3);
camera.lookAt(0, 0, 0);
const specimens = makeSpecimens();
for (const s of specimens) if (!s.geometry.boundingSphere) s.geometry.computeBoundingSphere();

// ---------------------------------------------------------------------------------------------------------------
// Cases
export interface Case { name: string; a: { color: ColorSpec; material: MaterialSpec }; mix: MixSpec; anim: AnimationSpec; t: number }
const base = DEFAULT_SPEC.parts.petals;
const STILL_ANIM: AnimationSpec = { type: "none", amount: 0.5, glitchBlock: 0.4, speed: 0.5 };
const MOVING: AnimationSpec = { type: "pattern", amount: 1, glitchBlock: 0.4, speed: 0.8 };
const RAMP: ColorSpec = { ...base.color, by: "along", ramp: ["#2b1d5c", "#e05a7a", "#ffd27a"], repeat: 1.5 };
const RAMP_B: ColorSpec = { ...base.color, by: "noise", ramp: ["#0f3d3e", "#7fd6c2", "#f4f1de"], repeat: 1 };
const STYLES: MaterialType[] = ["natural", "pearl", "dream", "glitch", "hydra", "frost", "heat", "aura", "halftone", "dither", "paint", "ink", "toon", "pixel", "ps1", "airbrush"];
const offMix: MixSpec = { ...base.mix, on: false };
/** Fixed non-default settings per style (variant "set"): the second set of every style's own numbers. */
function tuned(m: MaterialSpec): MaterialSpec {
  switch (m.type) {
    case "pearl": return { ...m, pearl: { ...m.pearl, highlightSize: 0.42, softness: 0.3, rim: 0.8, lightAngle: 200 } };
    case "dream": return { ...m, dream: { ...m.dream, fringe: 0.6, flow: 0.7, edge: 0.4, halo: 0.3, haloOpacity: 0.7 } };
    case "glitch": return { ...m, glitch: { ...m.glitch, levels: 5, stripes: 0.8, stripeWidth: 6, block: 0.6, accents: 0.7, grain: 0.5 } };
    case "hydra": return { ...m, hydra: { ...(m.hydra ?? HYDRA_MATERIAL_DEFAULT), source: "voronoi", warp: 0.6, rows: 9, blocks: 0.5 } };
    case "frost": return { ...m, frost: { ...(m.frost ?? FROST_DEFAULT), grain: 0.8, edge: 0.6, pattern: "stripes", patAmount: 0.8, patScale: 12 } };
    case "heat": return { ...m, heat: { ...(m.heat ?? HEAT_DEFAULT), palette: "acid", bands: 3, warp: 0.7, rings: 0.6 } };
    case "aura": return { ...m, aura: { ...(m.aura ?? AURA_DEFAULT), levels: 4, cut: 0.7, melt: 0.8, scale: 4 } };
    case "natural": return { ...m, gloss: 0.2, metal: 0.6, iridescence: 0.5, sheen: 0.3 };
    default: return { ...m, look: { ...m.look, size: 8, levels: 4, outline: 0.6 } };
  }
}
export function cases(): Case[] {
  const out: Case[] = [];
  const mat = (type: MaterialType): MaterialSpec => ({ ...base.material, type });
  for (const type of STYLES) {
    out.push({ name: `style-${type}-default`, a: { color: base.color, material: mat(type) }, mix: offMix, anim: STILL_ANIM, t: 0 });
    out.push({ name: `style-${type}-set`, a: { color: RAMP, material: tuned(mat(type)) }, mix: offMix, anim: STILL_ANIM, t: 0 });
    out.push({ name: `style-${type}-moving`, a: { color: RAMP, material: tuned(mat(type)) }, mix: offMix, anim: MOVING, t: 1.7 });
    out.push({ name: `style-${type}-withB`, a: { color: RAMP, material: tuned(mat(type)) }, mix: { ...base.mix, on: true, material: { ...base.material, type: type === "natural" ? "pearl" : "natural" }, color: RAMP_B, mask: "cells", scale: 6, balance: 0.5, softness: 0.15, blend: "cut" }, anim: STILL_ANIM, t: 0 });
  }
  for (const blend of ["cut", "mix", "add", "multiply"] as const)
    for (const mask of ["noise", "stripes"] as const)
      out.push({ name: `blend-${blend}-${mask}`, a: { color: RAMP, material: mat("natural") }, mix: { ...base.mix, on: true, material: mat("dream"), color: RAMP_B, mask, scale: 5, balance: 0.5, softness: 0.3, blend }, anim: STILL_ANIM, t: 0 });
  for (const p of PATTERNS) {
    out.push({ name: `pattern-${p.value}`, a: { color: RAMP, material: { ...mat("natural"), pattern: { ...base.material.pattern, type: p.value, scale: 6, amount: 1, color: "#14142a", sharp: 0.3 } } }, mix: offMix, anim: STILL_ANIM, t: 0 });
    out.push({ name: `mask-${p.value}`, a: { color: base.color, material: mat("natural") }, mix: { ...base.mix, on: true, material: mat("natural"), color: RAMP_B, mask: p.value, scale: 6, balance: 0.5, softness: 0.2, blend: "cut" }, anim: STILL_ANIM, t: 0 });
  }
  for (const type of FIELD_TYPES) out.push({ name: `field-${type}`, a: { color: base.color, material: { ...mat("natural"), field: { ...FIELD_DEFAULT, type, relief: 0.5 } } }, mix: offMix, anim: STILL_ANIM, t: 0 });
  // Pattern Layers (Phase 3): new pictures, reviewed by the owner (not part of the parity set)
  const L = (p: Partial<PatternLayer>): PatternLayer => ({ ...LAYER_DEFAULT, ...p });
  const four = [L({ type: "noise", blend: "multiply", color: "#2a5a8a", opacity: 0.7, scale: 4 }), L({ type: "stripes", map: "surface", blend: "screen", color: "#ffe08a", scale: 8, sharp: 0.8 }),
    L({ type: "marble", blend: "multiply", opacity: 0.6 }), L({ type: "dots", blend: "overlay", color: "#20103a", scale: 10, sharp: 0.9 })];
  out.push({ name: "layers-natural-1", a: { color: base.color, material: { ...mat("natural"), layers: [L({})] } }, mix: offMix, anim: STILL_ANIM, t: 0 });
  out.push({ name: "layers-natural-4", a: { color: RAMP, material: { ...mat("natural"), layers: four } }, mix: offMix, anim: STILL_ANIM, t: 0 });
  out.push({ name: "layers-pattern-field-4", a: { color: RAMP, material: { ...mat("natural"), pattern: { ...base.material.pattern, type: "cells", scale: 5, amount: 1, color: "#14142a" }, field: { ...FIELD_DEFAULT, type: "wave" }, layers: four } }, mix: offMix, anim: STILL_ANIM, t: 0 });
  out.push({ name: "layers-toon-2", a: { color: RAMP, material: { ...mat("toon"), layers: four.slice(0, 2) } }, mix: offMix, anim: STILL_ANIM, t: 0 });
  out.push({ name: "layers-pearl-2", a: { color: base.color, material: { ...mat("pearl"), layers: [{ ...four[1], blend: "normal", color: "#7a4aa0" }, { ...four[3], blend: "multiply", color: "#e0a0c0" }] } }, mix: offMix, anim: STILL_ANIM, t: 0 });
  out.push({ name: "layers-on-B", a: { color: RAMP, material: mat("natural") }, mix: { ...base.mix, on: true, material: { ...mat("natural"), layers: [L({ type: "tiger", blend: "multiply" })] }, color: RAMP_B, mask: "noise", scale: 5, balance: 0.5, softness: 0.3, blend: "cut" }, anim: STILL_ANIM, t: 0 });
  out.push({ name: "layers-flow", a: { color: RAMP, material: { ...mat("natural"), layers: [L({ type: "noise", flow: 1, blend: "add", color: "#402010" })] } }, mix: offMix, anim: MOVING, t: 1.7 });
  four.forEach((l, k) => out.push({ name: `layers-single-${k}-${l.type}-${l.blend}`, a: { color: RAMP, material: { ...mat("natural"), layers: [l] } }, mix: offMix, anim: STILL_ANIM, t: 0 }));
  for (const t of ["dream", "frost", "heat", "aura", "glitch", "hydra"] as const)
    out.push({ name: `layers-over-${t}`, a: { color: RAMP, material: { ...tuned(mat(t)), layers: [L({ type: "spots", color: "#20103a", opacity: 0.9 }), L({ type: "stripes", map: "surface", blend: "screen", color: "#ffe08a", scale: 8, sharp: 0.8, opacity: 0.6 })] } }, mix: offMix, anim: STILL_ANIM, t: 0 });
  out.push({ name: "layers-off", a: { color: base.color, material: { ...mat("natural"), layers: [L({ on: false })] } }, mix: offMix, anim: STILL_ANIM, t: 0 });
  out.push({ name: "field-on-pearl", a: { color: base.color, material: { ...mat("pearl"), field: { ...FIELD_DEFAULT, type: "cells" } } }, mix: offMix, anim: STILL_ANIM, t: 0 });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
const fnv = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, "0"); };
const gl = renderer.getContext();
/** Hash of the GLSL three.js compiled for this material (vertex + fragment), or "" if none. */
function programHash(m: THREE.Material): string {
  const prog = (renderer.properties.get(m) as { currentProgram?: { program: WebGLProgram } }).currentProgram;
  if (!prog) return "";
  return fnv((gl.getAttachedShaders(prog.program) ?? []).map((sh) => gl.getShaderSource(sh) ?? "").join("\n//--\n"));
}
const buffer = new THREE.Vector2(SIZE, SIZE);
function draw(c: Case): { png: string; programs: string[] } {
  const root = new THREE.Group(), made: ReturnType<typeof buildPartMaterials>[] = [];
  specimens.forEach((s, i) => {
    const vertexColors = s.geometry.hasAttribute("color");
    const pm = buildPartMaterials(c.a.material,
      { vertexColors, color: vertexColors ? undefined : "#e98bb0", doubleSide: s.blade, roughness: 0.55, paint: c.a.color, size: s.size, bounds: s.geometry.boundingSphere!, haloGeometry: s.geometry },
      { spec: c.anim, part: "petals", kind: s.kind, size: s.size, plant: STILL, follow: false }, c.mix);
    made.push(pm);
    const at = new THREE.Group(); at.position.set((i % 2 ? 1 : -1) * 0.17, i < 2 ? 0.17 : -0.17, 0);
    const inner = new THREE.Group();
    if (s.blade) { inner.rotation.set(0, Math.PI / 2, Math.PI / 2, "YXZ"); inner.position.y = -s.size * 0.5; }
    inner.add(new THREE.Mesh(s.geometry, pm.material));
    if (pm.mix) { const m = new THREE.Mesh(s.geometry, pm.mix); m.renderOrder = 1; inner.add(m); }
    if (pm.halo) { const m = new THREE.Mesh(s.geometry, pm.halo); m.renderOrder = 2; inner.add(m); }
    at.add(inner); root.add(at);
  });
  scene.add(root);
  tickMaterials(made, c.t, buffer);
  renderer.render(scene, camera);
  renderer.render(scene, camera); // second frame: programs compiled, uniforms settled
  const png = canvas.toDataURL("image/png");
  if (shaderErrors.length) throw new Error("shader: " + shaderErrors.splice(0).join(" | "));
  const programs = made.flatMap((pm) => [pm.material, pm.mix, pm.halo].filter(Boolean).map((m) => programHash(m!)));
  scene.remove(root);
  made.forEach((pm) => pm.disposables.forEach((d) => d.dispose()));
  return { png, programs };
}

/** Pixels that differ by more than `tol` (0–255, any channel) between two PNG data URLs / URLs. */
async function diff(aUrl: string, bUrl: string, tol: number): Promise<{ changed: number; max: number; heat: string }> {
  const load = (u: string) => new Promise<HTMLImageElement>((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = u; });
  const [a, b] = await Promise.all([load(aUrl), load(bUrl)]);
  const px = (im: HTMLImageElement) => { const c = document.createElement("canvas"); c.width = c.height = SIZE; const g = c.getContext("2d")!; g.drawImage(im, 0, 0); return g.getImageData(0, 0, SIZE, SIZE); };
  const A = px(a), B = px(b), H = new ImageData(SIZE, SIZE);
  let changed = 0, max = 0;
  for (let i = 0; i < A.data.length; i += 4) {
    const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2]));
    max = Math.max(max, d);
    if (d > tol) changed++;
    H.data[i] = d > tol ? 255 : B.data[i] * 0.3; H.data[i + 1] = B.data[i + 1] * 0.3; H.data[i + 2] = B.data[i + 2] * 0.3; H.data[i + 3] = 255;
  }
  const c = document.createElement("canvas"); c.width = c.height = SIZE; c.getContext("2d")!.putImageData(H, 0, 0);
  return { changed, max, heat: changed ? c.toDataURL("image/png") : "" };
}

Object.assign(window, { visual: { cases: () => cases().map((c) => c.name), draw: (name: string) => draw(cases().find((c) => c.name === name)!), diff } });
document.title = "ready";
