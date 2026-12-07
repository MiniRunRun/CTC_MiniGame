// Dev page (compare.html): all TSL Textures on spheres in a 7-wide grid, same order as the gallery sheet used to
// check the port. Not part of the game build.
import * as THREE from "three";
import { applySurface } from "../scene/surface";
import { TSL } from "../scene/tslTextures";
import type { PatternSpec, PatternType } from "../plant/spec";

const ORDER = "marble wood brain bricks camouflage caustics circleDecor circles clouds concrete cork crumpled dalmatian entangled fordite grid halftone isolayers isolines karst neon perlin polka processedWood protozoa veins paving clay eggs rust satin static tiger smoke voronoi drops watermelon waves zebra stars gasGiant photosphere".split(" ");
const params = new URLSearchParams(location.search);
const only = params.get("only")?.split(",");
const list = only ?? ORDER;
const COLS = Number(params.get("cols") ?? 7), CELL = Number(params.get("cell") ?? 114);
const rows = Math.ceil(list.length / COLS);
const W = COLS * CELL, H = rows * CELL;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(W, H);
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color("#222222");
const cam = new THREE.OrthographicCamera(0, COLS, 0, -rows, -10, 10);
cam.position.z = 5;
// Same lights as the TSL Textures demo page: ambient 2 + a directional light from the camera, 1.5.
scene.add(new THREE.AmbientLight("#ffffff", 2));
const sun = new THREE.DirectionalLight("#ffffff", 1.5);
sun.position.set(0, 0, 1);
scene.add(sun);
const geo = new THREE.SphereGeometry(1, 96, 64);
const labels = document.getElementById("labels")!;
const bounds = new THREE.Sphere(new THREE.Vector3(), 1);
const extra: Record<string, number[]> = {};
for (const kv of params.getAll("p")) { const [k, v] = kv.split("="); extra[k] = v.split(":").map(Number); }

list.forEach((type, i) => {
  const def = TSL[type];
  const pattern: PatternSpec = {
    type: type as PatternType, scale: 4, color: "#000000", amount: 1, bump: def?.height ? 0.8 : 0, holes: 0, depth: 0, fade: 0, glow: 0, flow: 0,
    params: extra[type] ? { [type]: extra[type] } : undefined,
  };
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 });
  applySurface(m, { pattern, size: 2, bounds });
  const mesh = new THREE.Mesh(geo, m);
  // Our textures read (x, y, z) = (part z, part x, part y): turn the sphere so they line up with the world like
  // the originals (part x → up, part y → toward the camera, part z → right).
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
  mesh.scale.setScalar(0.45);
  mesh.position.set((i % COLS) + 0.5, -Math.floor(i / COLS) - 0.5, 0);
  scene.add(mesh);
  const s = document.createElement("span");
  s.textContent = `${i + 1} ${type}`;
  s.style.left = `${(i % COLS) * CELL + 2}px`;
  s.style.top = `${Math.floor(i / COLS) * CELL}px`;
  labels.appendChild(s);
});
renderer.render(scene, cam);
