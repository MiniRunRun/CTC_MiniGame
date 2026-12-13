// Dev page (tissue.html): the default Natural petals and leaves at a near, middle and far distance, through the game's
// own material pipeline (partMaterial.ts) under the Soft light, to judge the fine texture: no stair steps, broken
// lines, moiré or hard scratches. `shot(part, view)` draws one picture, `noise(part, view)` measures shimmer (mean
// change per pixel when the camera moves by a third of a pixel). Not part of the game build.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildPetalGeometry } from "../plant/petal";
import { buildLeafGeometry, leafMaxHalf } from "../plant/leaf";
import { CLASS_LEAF_POSE } from "../plant/leafPose";
import { leafForm, petalForm, widthProfile } from "../plant/bladeForm";
import { CLASS_HABIT } from "../plant/habit";
import { DEFAULT_SPEC, LEAF_OFF, type AnimationSpec, type LeafSpec, type MaterialSpec, type PetalSpec } from "../plant/spec";
import type { ClassId } from "../plant/taxonomy";
import type { PlantMotion } from "../scene/animation";
import { buildPartMaterials } from "../scene/partMaterial";
import { setBladeForm } from "../scene/bladeForm";
import { setBloomHabit } from "../scene/bloom";
import { setLeafPose } from "../scene/leafPose";

const W = 720, H = 480;
const params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color("#ffffff");
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
scene.add(new THREE.HemisphereLight("#e8f0ff", "#e6e6e6", 0.45));
const sun = (p: [number, number, number], c: string, i: number) => { const l = new THREE.DirectionalLight(c, i); l.position.set(...p); scene.add(l); };
sun([3, 5, 3], "#fff3e2", 1.6);
sun([-2, 3, -3], "#ffe6c8", 0.7);
sun([-3, 1.5, 2], "#d6e4ff", 0.3);
const camera = new THREE.PerspectiveCamera(35, W / H, 0.005, 50);

const still: AnimationSpec = { type: "none", amount: 0, glitchBlock: 0, speed: 0 };
const plant: PlantMotion = { stemSway: 0, stemGlitch: 0, stemGlitchBlock: 0.4, stemSpeed: 0, stemLength: 1, whole: { ...still, glitch: 0 } };
const P = DEFAULT_SPEC.parts;

interface Item { name: string; group: THREE.Object3D; size: number }
function blade(name: string, family: ClassId, kind: "petal" | "leaf", spec: PetalSpec | LeafSpec, material: MaterialSpec): Item {
  const geo = (kind === "petal" ? buildPetalGeometry(spec as PetalSpec) : buildLeafGeometry(spec as LeafSpec)).clone();
  geo.computeBoundingSphere();
  const size = spec.size, pose = CLASS_LEAF_POSE[family];
  const pm = buildPartMaterials(material,
    { vertexColors: geo.hasAttribute("color"), color: geo.hasAttribute("color") ? undefined : spec.color, doubleSide: true, petal: kind === "petal", across: true, roughness: 0.6, paint: P[kind === "petal" ? "petals" : "leaves"].color, size, bounds: geo.boundingSphere! },
    { spec: still, part: kind === "petal" ? "petals" : "leaves", kind: "blade" as never, size, plant, follow: false },
    undefined, kind === "leaf" ? size : undefined, kind === "petal" ? size : undefined, false,
    kind === "leaf" ? { length: size, half: leafMaxHalf(spec as LeafSpec), across: true } : undefined, { length: size, open: kind === "petal" ? 1 : 2 });
  if (kind === "petal") {
    const h = CLASS_HABIT[family];
    setBloomHabit([pm.material], h.cup, h.hook, h.reflex);
    setBladeForm([pm.material], petalForm(family, spec as PetalSpec), widthProfile("petal", spec));
  } else {
    setLeafPose([pm.material], { ...pose, wave: 0 });
    setBladeForm([pm.material], leafForm(family, spec as LeafSpec, pose, material.leaf?.veinCount), widthProfile("leaf", spec));
  }
  const g = geo;
  const one = (v: number) => new THREE.InstancedBufferAttribute(new Float32Array([v]), 1);
  g.setAttribute("aWither", one(0)); g.setAttribute("aUnfold", one(1)); g.setAttribute("aBloom", one(1)); g.setAttribute("aGone", one(114));
  g.setAttribute("anchor", new THREE.InstancedBufferAttribute(new Float32Array(3), 3));
  const mesh = new THREE.InstancedMesh(g, pm.material, 1);
  mesh.setMatrixAt(0, new THREE.Matrix4());
  mesh.frustumCulled = false;
  const group = new THREE.Group();
  group.add(mesh);
  mesh.position.x = -size / 2;
  group.rotation.set(0.95, 0, 0.35, "ZXY");
  group.scale.setScalar(0.2 / size);
  scene.add(group);
  return { name, group, size: 0.2 };
}
const petal = (shape: PetalSpec["shape"], color: string): PetalSpec => ({ ...P.petals.shape, shape, color });
const leaf = (shape: LeafSpec["shape"], color = P.leaves.shape.color): LeafSpec => ({ ...P.leaves.shape, shape, color });
const items: Item[] = [
  blade("rose petal", "rosaceae", "petal", petal("round", "#e98bb0"), P.petals.material),
  blade("lily petal", "liliaceae", "petal", petal("pointed", "#f2d9c8"), P.petals.material),
  blade("leaf", "rosaceae", "leaf", leaf("oval"), P.leaves.material),
  blade("plain leaf", "lamiaceae", "leaf", leaf("oval"), { ...P.leaves.material, leaf: LEAF_OFF }),
  blade("lily leaf", "liliaceae", "leaf", leaf("slender"), { ...P.leaves.material, leaf: LEAF_OFF }),
  blade("banana leaf", "musaceae", "leaf", leaf("paddle"), { ...P.leaves.material, leaf: LEAF_OFF }),
];
const DIST: Record<string, number> = { near: 0.14, mid: 0.5, far: 2.2 };

function draw(part: number, view: string, shift = 0) {
  items.forEach((it, i) => (it.group.visible = i === part));
  const d = DIST[view];
  camera.position.set(0, 0, d);
  camera.lookAt(0, 0, 0);
  if (shift) camera.setViewOffset(W, H, shift, shift * 0.7, W, H); else camera.clearViewOffset();
  renderer.render(scene, camera);
}
const gl = renderer.getContext();
function pixels() { const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; }
/** Shimmer: mean change (0 – 255) over the part's pixels between camera positions a third of a pixel apart. */
function noise(part: number, view: string) {
  let sum = 0, n = 0;
  draw(part, view);
  let a = pixels();
  for (let k = 1; k <= 6; k++) {
    draw(part, view, k / 3);
    const b = pixels();
    for (let i = 0; i < a.length; i += 4) if (a[i + 2] < 250 || b[i + 2] < 250) { sum += Math.abs(a[i + 1] - b[i + 1]); n++; }
    a = b;
  }
  return +(sum / Math.max(n, 1)).toFixed(2);
}
Object.assign(window, { names: items.map((i) => i.name), draw, noise, scene, shot: (p: number, v: string) => { draw(p, v); return renderer.domElement.toDataURL("image/png"); } });
draw(Number(params.get("part") ?? 0), params.get("view") ?? "mid");
