// How the cover's word is written (owner, 2026-12-13: "all letters at about the same time, a little offset, drawn stroke
// by stroke"): the middle line of every stroke, in the order a hand writes them. 0 – 1 across the letter's own box, from
// the middle of its leftmost stroke to the middle of its rightmost (and bottom to top), box less
// half a stroke on every side. They only say when a spot is written, the font says what it looks like.
import * as THREE from "three";

type Pt = readonly [x: number, y: number];
const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number): Pt[] =>
  Array.from({ length: 25 }, (_, i) => { const a = ((from + ((to - from) * i) / 24) * Math.PI) / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

/** Any plain sans serif: what the title falls back to where Michaux is missing. */
const SANS: Record<string, Pt[][]> = {
  P: [[[0, 1], [0, 0]], [[0, 1], [0.55, 1], ...arc(0.58, 0.735, 0.42, 0.265, 90, -90), [0, 0.47]]],
  h: [[[0, 1], [0, 0]], [[0, 0.45], ...arc(0.5, 0.45, 0.5, 0.23, 180, 0), [1, 0]]],
  y: [[[0, 1], [0.42, 0.28]], [[1, 1], [0.2, 0]]],
  t: [[[0.42, 1], [0.42, 0.2], ...arc(0.72, 0.2, 0.3, 0.2, 180, 270), [1, 0]], [[0, 0.74], [1, 0.74]]],
  o: [arc(0.5, 0.5, 0.5, 0.5, 90, 450)],
  p: [[[0, 1], [0, 0]], arc(0.5, 0.64, 0.5, 0.36, 180, -180)],
  i: [[[0.5, 0.7], [0.5, 0]], [[0.5, 1], [0.5, 0.99]]],
  a: [[...arc(0.48, 0.7, 0.44, 0.3, 160, 0), [0.92, 0.2], [0.95, 0.03], [1, 0]], [[0.92, 0.58], [0.45, 0.54], ...arc(0.42, 0.27, 0.42, 0.27, 100, 290), [0.92, 0.25]]],
};

/** Michaux: the owner's typeface, itself written with one pen. Points along each stroke, joined by a smooth curve. */
const MICHAUX: Record<string, Pt[][]> = {
  P: [[[0.12, 1.07], [0.12, 0.88], [0.2, 0.67], [0.33, 0.52], [0.49, 0.45], [0.57, 0.4], [0.45, 0.33], [0.32, 0.29], [-0.01, 0.19]], [[-0.08, 0.99], [0.98, 0.845]],
    [[1.07, 0.785], [0.73, 0.635], [0.47, 0.486], [0.32, 0.36], [0.28, 0.22], [0.31, 0.08], [0.37, -0.07]]],
  h: [[[0.52, 1.07], [0.42, 0.64], [0.32, 0.33], [0.21, 0.18], [0.06, 0.15], [-0.09, 0.19]], [[0.21, 0.29], [0.86, 0.51]], [[0.86, 0.62], [1.03, -0.075]]],
  y: [[[-0.02, 0.7], [0, 0.93]], [[-0.1, 0.95], [1.05, 0.57]], [[1.05, 1.05], [0.8, 0.72], [0.59, 0.42], [0.53, 0.15], [0.63, 0.01], [0.82, 0.03], [0.91, 0.15], [0.93, 0.27]]],
  t: [[[0.47, 1.07], [0.5, 0.72], [0.51, 0.28], [0.55, 0.11], [0.7, 0.05], [0.9, 0.07], [1.09, 0.14]], [[0.9, 0.07], [1.03, -0.04]], [[-0.1, 0.52], [0.84, 0.6]]],
  o: [[[-0.12, 0.92], [0.2, 1.03], [0.55, 1.05], [0.9, 0.92], [1.07, 0.65], [0.95, 0.42]], [[0.1, 0.85], [-0.02, 0.5], [-0.03, 0.25], [0.07, 0], [0.22, -0.04], [0.38, 0.1], [0.42, 0.3], [0.35, 0.5], [0.15, 0.7]],
    [[0.55, 0.46], [0.58, 0.22], [0.7, 0.14], [0.9, 0.15], [1.04, 0.35], [1, 0.5], [0.85, 0.7]]],
  p: [[[0.42, 1.07], [0.46, -0.07]], [[0.51, 1.04], [-0.06, 0.55]], [[0.34, 0.33], [0.54, 0.46], [0.68, 0.73], [0.84, 0.78], [0.96, 0.67], [1.07, 0.54]]],
  i: [[[-0.11, 0.22], [0.4, 0.39]], [[0.58, 0.68], [0.55, 0.43], [0.63, 0.17], [0.78, 0.02], [0.99, -0.03], [1.07, 0.05]], [[0.62, 1.08], [0.58, 0.86]]],
  a: [[[-0.08, 1.04], [0.7, 0.74]], [[0.7, 0.66], [0.55, 0.3], [0.4, 0.05], [0.28, 0.03], [0.18, 0.2], [0.2, 0.4]], [[-0.02, 0.3], [0.1, 0.44], [0.3, 0.55], [0.48, 0.47], [0.6, 0.25], [0.72, 0.02], [0.82, -0.04], [0.93, 0.08], [1.04, 0.3]]],
};
const smooth = (l: Pt[]): Pt[] => l.length < 3 ? l
  : new THREE.CatmullRomCurve3(l.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "centripetal").getPoints(l.length * 6).map((v) => [v.x, v.y] as const);

/** The strokes of a letter in a font (a CSS family list), and the pen's radius, × a capital's height: a little more than
 *  half a stroke, so its corners are reached. */
export function strokesOf(ch: string, font: string): Pt[][] {
  const own = font.includes("Michaux");
  return (own ? MICHAUX[ch]?.map(smooth) : SANS[ch]) ?? [[[0, 0.5], [1, 0.5]]];
}
export const penOf = (font: string) => (font.includes("Michaux") ? 0.085 : 0.115);
