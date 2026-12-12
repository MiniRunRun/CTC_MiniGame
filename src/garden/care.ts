// Care 照料 (owner, 2026-12-11: "sun water 和 wind 能够更加影响 plant 的生长 … 让他更加 visually 绽放"). Brushing Sun,
// Water or Wind over a plant does two things:
//   right away (pulses, GardenView): Sun – it rises toward the light in a warm glow and its petals open, colors
//   brighten; Water – it stands up straight and its leaves lift and spread; Wind – it sways, turns and leans.
//   over its life (GardenPlant.care, careLook): Sun – more and bigger flowers, opened wider, brighter and warmer
//   color, a better bloom, heads and stem turned to the sun; Water – a bigger plant: taller, thicker, bigger leaves,
//   more branches, leaves and buds; Wind – a stem bent downwind for good, and its seed carried further that way.
// Care is what the plant received, so it stays with it (it doesn't wear off); Shade / Drier brushes take it back.
// Pure logic apart from the pulse clock; no three.js.
import type { PlantLook } from "../plant/spec";

export interface Care {
  sun: number; // −1 … 1
  water: number; // −1 … 1
  wind: number; // 0 … 1
  wx: number; // the wind it was given, world direction (summed, not normalised)
  wz: number;
}
export const CARE_NONE: Care = { sun: 0, water: 0, wind: 0, wx: 0, wz: 0 };
/** Care from one dab of the brush right over the plant (at brush strength 0.5): about a dozen dabs to the full. */
export const CARE_PER_DAB = 0.07;

const cl = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Care in steps of 0.1 (each step lays the plant out again, so a stroke redraws it a few times, not every dab). */
export const careStep = (c: Care | undefined): Care | undefined => {
  if (!c) return undefined;
  const q = (v: number) => Math.round(v * 10) / 10;
  const out = { sun: q(c.sun), water: q(c.water), wind: q(c.wind), wx: Math.round(c.wx), wz: Math.round(c.wz) };
  return out.sun || out.water || out.wind ? out : undefined;
};

/** Add one dab. `k` = brush falloff at the plant × strength factor; sign −1 for Shade / Drier. */
export function addCare(c: Care | undefined, which: "sun" | "water" | "wind", k: number, dir?: { x: number; z: number }): Care {
  const out = { ...(c ?? CARE_NONE) };
  if (which === "wind") {
    out.wind = cl(out.wind + CARE_PER_DAB * Math.abs(k), 0, 1);
    if (dir) { const l = Math.hypot(dir.x, dir.z) || 1; out.wx += (dir.x / l) * 10 * Math.abs(k); out.wz += (dir.z / l) * 10 * Math.abs(k); }
  } else out[which] = cl(out[which] + CARE_PER_DAB * k, -1, 1);
  return out;
}

/** How the care it received shapes the plant (after the environment, before its genes). `rot` = its turn about Y. */
export function careLook(look: PlantLook, c: Care | undefined, rot: number): PlantLook {
  if (!c) return look;
  const s = c.sun, w = c.water;
  const up = (v: number, a: number, b: number) => (v >= 0 ? 1 + a * v : 1 + b * v); // a for care, b for its lack
  // Sun: flowering and color; heads and stem toward the sun
  let lx = look.lean * Math.cos((look.leanDir * Math.PI) / 180), lz = look.lean * Math.sin((look.leanDir * Math.PI) / 180);
  const sa = (look.sunDir * Math.PI) / 180;
  if (s > 0) { lx += Math.cos(sa) * 14 * s; lz += Math.sin(sa) * 14 * s; }
  // Wind: bent downwind (its own space: a world angle a is a + rot)
  if (c.wind > 0 && (c.wx || c.wz)) {
    const a = Math.atan2(c.wz, c.wx) + rot;
    lx += Math.cos(a) * 26 * c.wind; lz += Math.sin(a) * 26 * c.wind;
  }
  return {
    ...look,
    flower: look.flower * up(s, 0.3, 0.25) * up(w, 0.08, 0.1),
    open: look.open * up(s, 0.18, 0.35), // past 1: wider than designed
    face: Math.min(1, look.face + 0.45 * Math.max(0, s)),
    vigor: look.vigor * up(s, 0.25, 0.3) * up(w, 0.4, 0.35),
    leaf: look.leaf * up(w, 0.28, 0.2),
    leafDroop: look.leafDroop - 18 * w,
    height: look.height * up(w, 0.18, 0.15),
    thick: look.thick * up(w, 0.22, 0.15),
    tint: (look.tint ?? 0) + 0.12 * s,
    hue: (look.hue ?? 0) + 0.25 * Math.max(0, s),
    lean: Math.min(60, Math.hypot(lx, lz)),
    leanDir: (Math.atan2(lz, lx) * 180) / Math.PI,
  };
}
/** Sun care lifts the bloom (a poor bloomer can be brought round). */
export const careBloom = (c: Care | undefined) => 0.35 * Math.max(0, c?.sun ?? 0);
/** Wind care carries its seed: extra reach downwind (0 – 0.8) and the world direction. */
export function careSeed(c: Care | undefined): { far: number; dir: number } | null {
  if (!c || c.wind <= 0 || (!c.wx && !c.wz)) return null;
  return { far: 0.8 * c.wind, dir: Math.atan2(c.wz, c.wx) };
}

// ── Pulses: what the brush does right away ─────────────────────────────────────────────────────────────────────
export interface Pulse { at: number; k: number; x?: number; z?: number }
/** id → the latest pulse of each tool (performance.now() ms). Read every frame by the plant, no React state. */
export const pulses = new Map<number, Partial<Record<"sun" | "water" | "wind", Pulse>>>();
export function pulse(id: number, which: "sun" | "water" | "wind", k: number, dir?: { x: number; z: number }) {
  const p = pulses.get(id) ?? {};
  p[which] = { at: performance.now(), k: Math.min(1, Math.abs(k)), x: dir?.x, z: dir?.z };
  pulses.set(id, p);
}
/** 0 → 1 → 0 over `ms`: slow in, slow out (a sine hump), 0 outside. */
export function hump(p: Pulse | undefined, now: number, ms: number): number {
  if (!p) return 0;
  const t = (now - p.at) / ms;
  return t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t) ** 2 * p.k;
}
