// Stem as nodes and internodes (owner, 2026-12-12, stem redesign phase A). A real stem is a chain of internodes
// joined at nodes, where leaves, branches and buds come out. Each internode differs a little in length and the stem
// turns a little at each node (a random walk that gravitropism keeps pulling back upright), and the stem swells a
// little at a node, more where something big comes out. It tapers from the base up, not in a straight line, with a
// slight collar at the soil and a slight swelling just under the flower.
// Everything comes from the plant's seed, so each plant is its own and the same every time; nothing here adds a
// control. The designed lean, bow and spiral (plant/stem.ts) stay as they were, the walk is laid on top.
import * as THREE from "three";
import { hash01 } from "./growth";
import type { StemShape } from "./spec";

/** A node on the main stem: where it is (fraction of the stem's length) and how much it swells (0 – 1). */
export interface StemNode { at: number; swell: number }

/**
 * `count` nodes from `lo` to `hi` (stem fractions), the ends fixed. Internodes lengthen from the base up (the lowest
 * ones short, as on a real shoot) and each is ±12 % of its own.
 */
export function nodeSpacing(count: number, lo: number, hi: number, seed: number): number[] {
  if (count <= 1) return [(lo + hi) / 2];
  const w: number[] = [];
  for (let k = 0; k < count - 1; k++) {
    const rise = 0.6 + 0.4 * THREE.MathUtils.smoothstep(k / Math.max(1, count - 2), 0, 0.6);
    w.push(rise * (1 + (hash01(seed + k * 13, 21) - 0.5) * 0.24));
  }
  const sum = w.reduce((a, b) => a + b, 0);
  const out = [lo];
  let acc = 0;
  for (const x of w) { acc += x; out.push(lo + ((hi - lo) * acc) / sum); }
  return out;
}

/** Nodes above the last organ node up to near the tip (bracts): a little longer each, swelling little. */
export function upperNodes(from: number, step: number, seed: number): number[] {
  const out: number[] = [];
  let at = from, s = Math.max(0.05, step);
  for (let k = 0; k < 8; k++) {
    s *= 1.2 + (hash01(seed + k * 7, 22) - 0.5) * 0.2;
    at += s;
    if (at > 0.93) break;
    out.push(at);
  }
  return out;
}

/** How far the stem turns at each node (degrees), by shape: an upright stem only a little. */
const TURN: Record<StemShape, number> = { straight: 7, curved: 8, spiral: 4 };
/** Each node keeps this much of the turn so far (the rest is pulled back toward its course: gravitropism). */
const KEEP = 0.5;

/**
 * The walk: a sideways offset (x, z, in the stem's own length units) at stem fraction t. The turn changes at each
 * node over a short stretch after it (a soft kink, not a sharp one), and the offset is the turn summed along the stem.
 * `nodes` are fractions of the curve the offset is laid on (for a growing stem: where each node is now).
 */
export function stemWalk(shape: StemShape, nodes: number[], seed: number): (t: number) => [number, number] {
  const amp = (TURN[shape] * Math.PI) / 180;
  const n = nodes.length;
  // the turn after each node (x, z), damped toward the stem's course
  const ax: number[] = [], az: number[] = [];
  let x = 0, z = 0;
  for (let k = 0; k < n; k++) {
    x = x * KEEP + (hash01(seed + k * 31, 23) - 0.5) * 2 * amp;
    z = z * KEEP + (hash01(seed + k * 31, 24) - 0.5) * 2 * amp;
    ax.push(x); az.push(z);
  }
  const turnAt = (t: number): [number, number] => {
    let tx = 0, tz = 0;
    for (let k = 0; k < n; k++) {
      if (t <= nodes[k]) break;
      const next = k + 1 < n ? nodes[k + 1] : 1;
      const ramp = Math.max(0.01, (next - nodes[k]) * 0.35);
      const f = THREE.MathUtils.smoothstep(t, nodes[k], nodes[k] + ramp);
      const px = k > 0 ? ax[k - 1] : 0, pz = k > 0 ? az[k - 1] : 0;
      tx = px + (ax[k] - px) * f;
      tz = pz + (az[k] - pz) * f;
    }
    return [tx, tz];
  };
  // offset = the turn integrated along the stem (small angles), sampled once
  const N = 128;
  const ox = new Float32Array(N + 1), oz = new Float32Array(N + 1);
  for (let i = 1; i <= N; i++) {
    const [tx, tz] = turnAt((i - 0.5) / N);
    ox[i] = ox[i - 1] + tx / N;
    oz[i] = oz[i - 1] + tz / N;
  }
  return (t: number) => {
    const f = THREE.MathUtils.clamp(t, 0, 1) * N, i = Math.min(N - 1, Math.floor(f)), r = f - i;
    return [ox[i] + (ox[i + 1] - ox[i]) * r, oz[i] + (oz[i + 1] - oz[i]) * r];
  };
}

/**
 * Radius along the stem (u = 0 base → 1 tip): from r0 to rTip, fuller than a straight taper (a stem carries what is
 * above it), a collar at the soil, a swelling at each node (`nodes`, as curve fractions) and, with `head`, just
 * under the flower.
 */
export function stemProfile(r0: number, rTip: number, nodes: StemNode[], head: boolean): (u: number) => number {
  const ns = nodes.filter((nd) => nd.at > 0.005 && nd.at < 0.995).sort((a, b) => a.at - b.at);
  // each bump about a fifth of the shorter internode beside it, wide enough for the rings to show it
  const width = ns.map((nd, k) => {
    const prev = k > 0 ? ns[k - 1].at : 0, next = k + 1 < ns.length ? ns[k + 1].at : 1;
    return Math.max(0.012, 0.22 * Math.min(nd.at - prev, next - nd.at));
  });
  return (u: number) => {
    let r = rTip + (r0 - rTip) * Math.pow(1 - u, 0.7);
    r *= 1 + 0.12 * (1 - THREE.MathUtils.smoothstep(u, 0, 0.05)); // collar at the soil
    let bump = 0;
    for (let k = 0; k < ns.length; k++) {
      const d = (u - ns[k].at) / width[k];
      if (d > -3 && d < 3) bump = Math.max(bump, ns[k].swell * Math.exp(-d * d));
    }
    r *= 1 + 0.18 * bump;
    if (head) r *= 1 + 0.12 * THREE.MathUtils.smoothstep(u, 0.94, 0.995); // swelling under the flower
    return r;
  };
}
