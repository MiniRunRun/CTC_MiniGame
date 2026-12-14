// "+ New flower": the species wear the colors of the interface, pale to slate blue (owner, 2026-12-14), not their natural ones:
// a form to start from. Every color keeps how light it was, so petals, leaves and bark still differ.
import * as THREE from "three";
import type { PlantSpec } from "../plant/spec";

const FROM = new THREE.Color("#454e60"), MID = new THREE.Color("#93a3c8"), TO = new THREE.Color("#f1f3f9");
function tint(hex: string) {
  const c = new THREE.Color(hex).convertLinearToSRGB(), l = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
  const t = THREE.MathUtils.clamp((l - 0.12) / 0.72, 0, 1), out = t < 0.5 ? FROM.clone().lerp(MID, t * 2) : MID.clone().lerp(TO, t * 2 - 1);
  return "#" + out.getHexString();
}
const walk = (v: unknown): unknown =>
  typeof v === "string" ? (/^#[0-9a-f]{6}$/i.test(v) ? tint(v) : v)
    : Array.isArray(v) ? v.map(walk)
      : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
const made = new WeakMap<PlantSpec, PlantSpec>();
export function uiPlant(spec: PlantSpec): PlantSpec {
  let out = made.get(spec);
  if (!out) made.set(spec, (out = { ...spec, parts: walk(spec.parts) as PlantSpec["parts"] }));
  return out;
}
