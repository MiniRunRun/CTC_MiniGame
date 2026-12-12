// Dev page (form.html): the natural blade form (scene/bladeForm.ts) in plain clay, one flower and three leaves per
// plant family, under a raking key light, so the form is judged without color (owner, 2026-12-12: "test every petal
// and leaf as a white clay render first"). Uses the game's own geometry and shader patches in the same order as
// partMaterial.ts. Not part of the game build.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { buildPetalGeometry, petalPlacements } from "../plant/petal";
import { buildLeafGeometry, leafMaxHalf } from "../plant/leaf";
import { ringMatrix } from "../plant/assemble";
import { CLASS_HABIT } from "../plant/habit";
import { CLASS_LEAF_POSE } from "../plant/leafPose";
import { formsLeaf, leafForm, petalForm, widthProfile, FORM_FLAT, type BladeForm } from "../plant/bladeForm";
import type { ClassId } from "../plant/taxonomy";
import type { LeafSpec, PetalSpec } from "../plant/spec";
import { applyBloom, setBloomHabit } from "../scene/bloom";
import { applyLeafPose, setLeafPose } from "../scene/leafPose";
import { applyUnfold } from "../scene/unfold";
import { applyWither } from "../scene/wither";
import { applyBladeForm, setBladeForm } from "../scene/bladeForm";
import { applyCenterGrow, applyTipLook } from "../scene/centerGrow";
import { buildCenter } from "../plant/center";
import { CENTER_ARRANGEMENTS, CENTER_BODIES, CENTER_TIPS, FILAMENT_PATHS, makeCenterForm, type CenterForm } from "../plant/centerForm";
import type { CenterSpec, SepalSpec } from "../plant/spec";
import { buildBudGeometry } from "../plant/bud";
import { BUD_FORMS, type BudChoice } from "../plant/budForm";

const params = new URLSearchParams(location.search);
const OFF = params.has("off");
const RELIEF = params.get("relief"); // override the shading depth, e.g. ?relief=0 to compare
const PLAY = params.has("play");
const OPEN = Number(params.get("open") ?? 1);
const only = params.get("only")?.split(",");

const petal = (shape: PetalSpec["shape"], count: number, layers: number, spread: number, curvature: number, size = 0.1): PetalSpec =>
  ({ shape, count, layers, size, curvature, spread, color: "#ffffff", drawn: [], stack: false, layerGap: 0, symmetry: "radial" });
const leaf = (shape: LeafSpec["shape"], size = 0.16): LeafSpec =>
  ({ shape, count: 3, size, arrangement: "alternate", angle: 45, color: "#ffffff", drawn: [] } as unknown as LeafSpec);

// a representative flower and leaf per family (shapes as the game's starters use them)
type Fam = { id: ClassId; label: string; petal: PetalSpec; leaf: LeafSpec };
// centers as the game's starters give each family (plant/taxonomy.ts), sized to the petals here
const CENTERS: Partial<Record<ClassId, Partial<CenterSpec>>> = {
  liliaceae: { type: "stamens", size: 0.03, height: 0.03, density: 6 },
  rosaceae: { type: "stamens", size: 0.04, height: 0.012, density: 80 },
  asteraceae: { type: "disc", size: 0.05, height: 0.012, density: 260 },
  solanaceae: { type: "stamens", size: 0.03, height: 0.02, density: 5 },
  cucurbitaceae: { type: "stamens", size: 0.03, height: 0.025, density: 3 },
  orchidaceae: { type: "stamens", size: 0.025, height: 0.02, density: 1 },
  brassicaceae: { type: "stamens", size: 0.02, height: 0.015, density: 6 },
  lamiaceae: { type: "stamens", size: 0.02, height: 0.012, density: 4 },
  musaceae: { type: "stamens", size: 0.03, height: 0.03, density: 5 },
  moraceae: { type: "stamens", size: 0.02, height: 0.012, density: 4 },
};
const ALL: Fam[] = [
  { id: "liliaceae", label: "Lily", petal: petal("pointed", 6, 1, 100, -0.1, 0.13), leaf: leaf("slender", 0.22) },
  { id: "rosaceae", label: "Rose", petal: petal("round", 5, 3, 70, 0.2, 0.08), leaf: leaf("serrated", 0.12) },
  { id: "asteraceae", label: "Daisy", petal: petal("pointed", 16, 1, 88, 0, 0.09), leaf: leaf("oval", 0.14) },
  { id: "solanaceae", label: "Tomato", petal: petal("pointed", 5, 1, 95, -0.1, 0.07), leaf: leaf("oval", 0.12) },
  { id: "cucurbitaceae", label: "Squash", petal: petal("round", 5, 1, 55, -0.2, 0.09), leaf: leaf("heart", 0.2) },
  { id: "orchidaceae", label: "Orchid", petal: petal("wavy", 5, 1, 85, 0, 0.08), leaf: leaf("oval", 0.18) },
  { id: "brassicaceae", label: "Kale", petal: petal("round", 4, 1, 85, 0, 0.05), leaf: leaf("serrated", 0.2) },
  { id: "lamiaceae", label: "Sage", petal: petal("round", 5, 1, 70, 0.1, 0.04), leaf: leaf("oval", 0.1) },
  { id: "musaceae", label: "Banana", petal: petal("pointed", 5, 1, 40, 0, 0.08), leaf: leaf("paddle", 0.3) },
  { id: "moraceae", label: "Fig", petal: petal("round", 6, 1, 60, 0, 0.05), leaf: leaf("heart", 0.18) },
];
const CENTERS_MODE = params.has("centers");
const BUDS_MODE = params.has("buds");
const FAMILIES = CENTERS_MODE || BUDS_MODE ? [] : ALL.filter((f) => !only || only.includes(f.id));

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color("#4f5258");
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 50);
const controls = new OrbitControls(camera, renderer.domElement);
// clay studio: a raking key light (shapes read from their shading), a cool fill from the sky, a rim from behind
scene.add(new THREE.HemisphereLight("#dfe6ee", "#3a3936", 0.9));
const key = new THREE.DirectionalLight("#fff4e6", 2.6);
key.position.set(-2.5, 3, 2);
key.castShadow = true;
key.shadow.mapSize.set(4096, 4096);
key.shadow.normalBias = 0.02;
const COLS = Math.min(5, FAMILIES.length), CELL = 0.62;
const rows = Math.ceil(FAMILIES.length / COLS);
Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.1, far: 10 });
scene.add(key);
const rim = new THREE.DirectionalLight("#cfe0ff", 1.1);
rim.position.set(2, 1.5, -3);
scene.add(rim);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: "#5a5d62", roughness: 1 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const relief = (f: BladeForm): BladeForm => (RELIEF === null ? f : { ...f, relief: Number(RELIEF) });
const clay = () => new THREE.MeshStandardMaterial({ color: "#c9c6c0", roughness: 0.6, side: THREE.DoubleSide });
const labels = document.getElementById("labels")!;
const bloomAttrs: THREE.InstancedBufferAttribute[] = [];

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], open: 1 | 2, seed0: number) {
  const g = geo.clone();
  const n = mats.length;
  const one = (v: number) => new THREE.InstancedBufferAttribute(new Float32Array(n).fill(v), 1);
  g.setAttribute("aWither", one(0));
  g.setAttribute("aUnfold", one(1));
  const bloom = one(OPEN);
  g.setAttribute("aBloom", bloom);
  if (open === 1) bloomAttrs.push(bloom);
  g.setAttribute("aGone", new THREE.InstancedBufferAttribute(Float32Array.from(mats.map((_, i) => 1 + ((seed0 * 131 + i * 37) % 996))), 1));
  g.setAttribute("anchor", new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
  const mesh = new THREE.InstancedMesh(g, mat, n);
  mats.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

FAMILIES.forEach((fam, k) => {
  const cx = (k % COLS - (COLS - 1) / 2) * CELL, cz = (Math.floor(k / COLS) - (rows - 1) / 2) * CELL * 1.1;
  const group = new THREE.Group();
  group.position.set(cx, 0, cz);
  scene.add(group);

  // the flower: its ring of petals at the flower's openness, facing up on a short stalk, a little tilted to the camera
  const ps = fam.petal;
  const pMat = clay();
  applyWither(pMat);
  applyBloom(pMat, ps.size);
  const pu = applyBladeForm(pMat, ps.size, 1);
  const habit = CLASS_HABIT[fam.id];
  setBloomHabit([pMat], habit.cup, habit.hook, habit.reflex);
  setBladeForm([pMat], OFF ? FORM_FLAT : relief(petalForm(fam.id, ps)), widthProfile("petal", ps), !OFF);
  void pu;
  const flower = new THREE.Group();
  flower.position.set(0, 0.2, -0.08);
  flower.rotation.x = 0.35;
  flower.scale.setScalar(0.1 / ps.size);
  const rings = petalPlacements(ps, 0.008, OPEN).map(ringMatrix);
  flower.add(instanced(buildPetalGeometry(ps), pMat, rings, 1, k + 1));
  // the family's own center (plant/centerForm.ts), in flower space (petals are scaled by 0.1 / size)
  const cs = { ...CENTERS[fam.id], color: "#ffffff" } as CenterSpec;
  const cg = new THREE.Group();
  for (const part of buildCenter(cs, fam.id)) {
    const mesh = new THREE.Mesh(part.geometry, clay());
    mesh.castShadow = mesh.receiveShadow = true;
    cg.add(mesh);
  }
  flower.add(cg);
  group.add(flower);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.2, 8), clay());
  stalk.position.set(0, 0.1, -0.08);
  stalk.castShadow = true;
  group.add(stalk);

  // three leaves fanning out low in front
  const ls = fam.leaf;
  const lMat = clay();
  applyWither(lMat);
  const pose = CLASS_LEAF_POSE[fam.id];
  const lu = applyLeafPose(lMat, ls.size, leafMaxHalf(ls));
  applyUnfold(lMat, ls.size);
  applyBladeForm(lMat, ls.size, 2);
  const formed = formsLeaf(ls.shape) && !OFF;
  setLeafPose([lMat], formed ? { ...pose, wave: 0 } : pose);
  setBladeForm([lMat], OFF ? FORM_FLAT : relief(leafForm(fam.id, ls, pose)), widthProfile("leaf", ls), !OFF);
  void lu;
  const lmats = [-0.7, 0, 0.7].map((a) => new THREE.Matrix4().makeTranslation(0, 0.02, 0.02).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2 + a)).multiply(new THREE.Matrix4().makeRotationZ(0.35)).multiply(new THREE.Matrix4().makeScale(0.16 / ls.size, 0.16 / ls.size, 0.16 / ls.size)));
  group.add(instanced(buildLeafGeometry(ls), lMat, lmats, 2, k + 50));

  const span = document.createElement("span");
  span.textContent = fam.label + (OFF ? " (off)" : "");
  labels.appendChild(span);
  span.dataset.x = String(cx);
  span.dataset.z = String(cz + 0.26);
});

// ?centers: the center's parts, one row per choice (body, arrangement, filament, tip), each cell changing only that
// part of a plain base form, so each option is judged on its own
const GROW: [string, [number, number]][] = [["bud 0", [0, 0]], ["0.25", [0.25, 0]], ["0.5", [0.5, 0]], ["0.75", [0.75, 0]], ["open 1", [1, 0]], ["wilting", [1, 1]]];
const centerMats: THREE.Material[] = [];
const growAttrs: [THREE.InstancedBufferAttribute, number][] = [];
if (CENTERS_MODE) {
  const base = makeCenterForm("dome", "ring", "curved", "bead", { count: 18, length: 1.4, spread: 0.5, curl: 0.5, pistil: "bead" });
  const rows: { name: string; cells: [string, CenterForm][] }[] = [
    { name: "body", cells: CENTER_BODIES.map((b) => [b, { ...base, body: b, arrangement: b === "tube" || b === "spadix" || b === "cone" ? "helical" : "ring", count: b === "spadix" ? 90 : 18 }]) },
    { name: "arrangement", cells: CENTER_ARRANGEMENTS.map((a) => [a, { ...base, arrangement: a, body: a === "helical" ? "cone" : a === "fountain" ? "none" : "dome", count: a === "ring" || a === "unilateral" ? 8 : 60, layers: 3, filament: a === "pendant" ? "drooping" : a === "fountain" ? "recurved" : "curved", tip: a === "pendant" ? "teardrop" : "bead", tipSize: a === "pendant" ? 2.4 : 1 }]) },
    { name: "filament", cells: FILAMENT_PATHS.map((f) => [f, { ...base, filament: f, count: 10, curl: 0.7 }]) },
    { name: "tip", cells: CENTER_TIPS.map((t) => [t, { ...base, tip: t, count: 7, tipSize: 2.2, filament: "curved", curl: 0.4 }]) },
    // forks, feathers, nets
    { name: "branch", cells: ([
      ["bifurcated", { branching: 1, forks: 2 }], ["trifurcated", { branching: 1, forks: 3 }], ["dendritic", { branching: 3, forks: 2 }],
      ["coral", { branching: 2, forks: 2, thickness: 2.6, filament: "branched", irregular: 0.8 }], ["stellate", { branching: 1, forks: 5 }],
      ["antler", { branching: 2, forks: 2, filament: "branched", irregular: 1 }], ["feathered", { filament: "feathered" }], ["web", { web: true, count: 12, spread: 0.8 }],
    ] as [string, Partial<CenterForm>][]).map(([label, o]) => [label, { ...base, count: 8, tip: "bead", filament: "straight", spread: 0.6, ...o } as CenterForm]) },
    // corona, ovary, nectary, styles
    { name: "layers", cells: ([
      ["corona ring", { corona: "ring" }], ["corona crown", { corona: "crown" }], ["corona threads", { corona: "threads" }], ["corona cup", { corona: "cup" }],
      ["ovary swollen", { ovary: "swollen", pistil: "lobed" }], ["ovary lobed", { ovary: "lobed", lobes: 5, pistil: "bead", styles: 5 }],
      ["nectary bumps", { nectary: "bumps" }], ["nectary ring", { nectary: "ring" }], ["nectary grains", { nectary: "grains" }],
      ["styles 3 twist", { styles: 3, styleTwist: 0.7, pistil: "bead", pistilLength: 2 }],
    ] as [string, Partial<CenterForm>][]).map(([label, o]) => [label, { ...base, count: 10, ...o } as CenterForm]) },
    // growth (centerGrow.ts): the flower's openness 0 → 1, then wilting; ?play runs it
    { name: "grow", cells: GROW.map(([label]) => [label, { ...base, arrangement: "concentric", count: 40, layers: 2, tip: "capsule", tipSize: 1.6, pistil: "lobed", lobes: 3 }]) },
    // each flower's own seed: how much of its center ever comes out (centerGrow.ts), all fully open
    { name: "flowers", cells: [1, 2, 3, 4, 5, 6, 7, 8].map((k) => [`seed ${k * 113}`, { ...base, arrangement: "concentric", count: 40, layers: 2, tip: "capsule", tipSize: 1.6 }]) },
  ];
  const only = params.get("row");
  rows.filter((r) => !only || r.name === only).forEach((row, ri, all) => {
    const z = (ri - (all.length - 1) / 2) * 0.3;
    row.cells.forEach(([label, form], k) => {
      const x = (k - (row.cells.length - 1) / 2) * 0.16;
      const spec: CenterSpec = { type: "stamens", size: 0.04, height: 0.035, density: 60, color: "#ffffff", form };
      const g = new THREE.Group();
      g.position.set(x, 0.08, z);
      const [open, wilt] = row.name === "grow" ? GROW[k][1] : [1, 0];
      for (const part of buildCenter(spec)) {
        const mat = clay();
        const tip = part.geometry.hasAttribute("aTip");
        applyCenterGrow(mat, 1, undefined, tip);
        if (part.geometry.userData.tipLook) applyTipLook(mat, part.geometry.userData.tipLook);
        centerMats.push(mat);
        const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
        applyCenterGrow(depth, 1, mat.userData.centerTime, tip);
        const mesh = new THREE.InstancedMesh(part.geometry, mat, 1);
        mesh.customDepthMaterial = depth;
        mesh.setMatrixAt(0, new THREE.Matrix4());
        const b = new THREE.InstancedBufferAttribute(new Float32Array([open]), 1);
        part.geometry.setAttribute("aBloom", b);
        part.geometry.setAttribute("aWither", new THREE.InstancedBufferAttribute(new Float32Array([wilt]), 1));
        part.geometry.setAttribute("aGone", new THREE.InstancedBufferAttribute(new Float32Array([row.name === "flowers" ? (k + 1) * 113 : 0]), 1));
        if (row.name === "grow" && k < GROW.length - 1) growAttrs.push([b, open]);
        mesh.castShadow = mesh.receiveShadow = true;
        g.add(mesh);
      }
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.08, 8), clay());
      stalk.position.set(x, 0.04, z);
      scene.add(g, stalk);
      const span = document.createElement("span");
      span.textContent = k === 0 ? `${row.name}: ${label}` : label;
      labels.appendChild(span);
      span.dataset.x = String(x);
      span.dataset.z = String(z + 0.09);
    });
  });
  camera.position.set(0, only ? 0.45 : 1.0, only ? 0.75 : 1.55);
  controls.target.set(0, 0.08, 0);
  controls.update();
}

// ?buds: the bud forms in plain clay (plant/bud.ts): one row per form as set, one row as Auto gives each family
if (BUDS_MODE) {
  const sep = (budShape: BudChoice, count = 5): SepalSpec =>
    ({ count, shape: "pointed", budShape, budCount: 1, color: "#ffffff", drawnSepal: [], drawnBud: [0, 0.18, 0.3, 0.36, 0.34, 0.26, 0.14, 0] });
  const ctr = (c: Partial<CenterSpec> = {}): CenterSpec => ({ type: "stamens", size: 0.03, height: 0.02, density: 6, color: "#fff", ...c });
  const rowsB: { name: string; cells: [string, THREE.BufferGeometry][] }[] = [
    { name: "form", cells: BUD_FORMS.map((f) => [f, buildBudGeometry(sep(f), petal("pointed", 5, 1, 80, 0, 0.12), ctr())]) },
    { name: "auto", cells: ALL.map((fam) => [fam.label, buildBudGeometry(sep("auto"), { ...fam.petal, size: 0.12 }, ctr(CENTERS[fam.id]), fam.id)]) },
  ];
  rowsB.forEach((row, ri, all) => {
    const z = (ri - (all.length - 1) / 2) * 0.32;
    row.cells.forEach(([label, geo], k) => {
      const x = (k - (row.cells.length - 1) / 2) * 0.13;
      const m = new THREE.Mesh(geo, clay());
      m.position.set(x, 0.03, z);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      const span = document.createElement("span");
      span.textContent = k === 0 ? `${row.name}: ${label} (${geo.userData.bud})` : `${label}${row.name === "auto" ? ` (${geo.userData.bud})` : ""}`;
      labels.appendChild(span);
      span.dataset.x = String(x);
      span.dataset.z = String(z + 0.07);
    });
  });
  camera.position.set(0, 0.55, 1.1);
  controls.target.set(0, 0.06, 0);
}

// one family: close up on its flower; several: the whole grid
if (CENTERS_MODE || BUDS_MODE) { /* set above */ }
else if (FAMILIES.length === 1) { camera.position.set(0.05, 0.42, 0.42); controls.target.set(0, 0.17, -0.08); }
else { camera.position.set(0, 0.55 * COLS, 0.75 * COLS + rows * 0.3); controls.target.set(0, 0.08, 0); }
controls.update();

// for scripted checks: view from an angle (degrees around, degrees up) at a distance
(window as unknown as { view: (az: number, el: number, d: number, at?: number[]) => void }).view = (az, el, d, at) => {
  if (at) controls.target.set(at[0], at[1], at[2]);
  const t = controls.target, a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  camera.position.set(t.x + d * Math.cos(e) * Math.sin(a), t.y + d * Math.sin(e), t.z + d * Math.cos(e) * Math.cos(a));
  controls.update();
};
const v = new THREE.Vector3();
renderer.setAnimationLoop((t) => {
  if (PLAY) {
    const o = Math.min(1, Math.max(0, 0.5 - 0.6 * Math.cos(t * 0.0006)));
    for (const a of bloomAttrs) { a.array.fill(o); a.needsUpdate = true; }
    for (const [a] of growAttrs) { a.array.fill(o); a.needsUpdate = true; }
  }
  for (const m of centerMats) (m.userData.centerTime as { value: number }).value = t / 1000;
  renderer.render(scene, camera);
  for (const s of labels.children as HTMLCollectionOf<HTMLElement>) {
    v.set(Number(s.dataset.x), 0, Number(s.dataset.z)).project(camera);
    s.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
    s.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
  }
});
addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});
