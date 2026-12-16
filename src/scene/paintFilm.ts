// Paint 颜料 on a plant part (owner, 2026-12-16: "the painting from the source-code analysis": justpainting.wtf's wet /
// dry paint, made a texture of the Lab and its Random, in place of the old posterized Paint look). The film is the
// #paint page's simulation (paint/paintSim.ts) laid over the part's Natural material by its shader patch
// (paint/paintSurface.ts), here driven by the material itself:
//   - One simulation per screen (renderer) and per set of brush settings, shared by every part and plant that paints
//     the same way: a 512² atlas of 4 × 4 squares (6 MB), each copy of a part reads one square (copies differ).
//   - It is stepped from the material's onBeforeRender, at most once a frame (three allows drawing into a target there,
//     like its Reflector). The first time a whole quick coat of 2 s is laid at once, so a small picture made in one
//     draw already shows paint.
//   - Brushes paint for `time` seconds, then the paint runs and dries; once dry the simulation stops (no cost left).
//   - At most MAX_FILMS simulations a screen: more ways of painting share the last one made.
//   - Freed about a second after its last material (PERFORMANCE_RULES 3).
// Strokes are seeded from the settings, so the same Paint looks the same every time it is drawn anew.
import * as THREE from "three";
import { PaintSim, type PaintLookUniforms } from "../paint/paintSim";
import { applyPaint, ensurePaintUv } from "../paint/paintSurface";
import { PAINT_FILM_DEFAULT, type PaintFilmSpec } from "../plant/spec";

const TILES = 4, SIZE = 512, MAX_FILMS = 6;
// Strokes only (Natural's default brush): a quarter of the atlas (256², 1.5 MB instead of 6 MB), a short first coat,
// and it stops soon after the brushes (the strokes' relief is all it shows; no colour to dry). Owner, 2026-12-16:
// "editing the flower is slow: reduce memory".
const STROKE_SIZE = 256, STROKE_COAT = 12, STROKE_SETTLE = 2;
const sizeOf = (s: PaintFilmSpec) => ((s.color ?? 1) <= 0 ? STROKE_SIZE : SIZE);
const STROKE_SHADE = 0.6; // strokes only: how far the strokes' light / dark shading shows on the part's color
const COAT = 30, COAT_DT = 1 / 15; // the first draw: 30 steps of 1/15 s = 2 s of painting

type Painting = PaintFilmSpec & { palette: string[] };
interface Film { sim: PaintSim; seed: number; s: Painting; age: number; last: number; done: boolean; users: Set<THREE.Material>; free?: ReturnType<typeof setTimeout> }
const screens = new WeakMap<THREE.WebGLRenderer, Map<string, Film>>();

const BRUSH_KEYS = ["brushes", "speed", "size", "length", "thickness", "curve", "bristles", "colourMode", "palette", "valueJitter", "hueJitter", "dry", "runs", "runDir", "time", "seed"] as const;
const keyOf = (s: Painting) => JSON.stringify(BRUSH_KEYS.map((k) => s[k]));
const hash = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return h >>> 0; };
/** Seconds after the brushes stop until the last wet paint has dried (with a margin for runs). */
const settle = (s: PaintFilmSpec) => Math.min(40, (s.thickness * 2) / Math.max(0.2, s.dry) + 2);

/** `key` = keyOf(s), worked out once a material (not every draw). */
function filmFor(gl: THREE.WebGLRenderer, s: Painting, key: string): Film {
  let films = screens.get(gl);
  if (!films) screens.set(gl, (films = new Map()));
  let f = films.get(key);
  if (!f && films.size >= MAX_FILMS) f = [...films.values()].pop()!;
  if (!f) {
    const seed = hash(key); // the settings, with the spec's seed among them
    f = { sim: new PaintSim(TILES, sizeOf(s), seed), seed, s, age: 0, last: -1, done: false, users: new Set() };
    films.set(key, f);
  }
  if (f.free) { clearTimeout(f.free); f.free = undefined; }
  // nothing showed it any more (its plant was gone): it paints anew, from a clean surface. A material rebuilt for a
  // slider takes over before the old one is freed (Plant.tsx frees a second late), so editing doesn't restart it.
  if (!f.users.size && f.last >= 0) { f.sim.clear(f.seed); f.age = 0; f.last = -1; f.done = false; }
  return f;
}

/** One frame of a film (the first time: a quick coat). */
function stepFilm(gl: THREE.WebGLRenderer, f: Film) {
  if (f.done) return;
  const now = clock();
  if (f.last >= 0 && now - f.last < 8) return; // already stepped this frame (another part, another plant)
  if (f.last < 0) {
    const coat = sizeOf(f.s) === STROKE_SIZE ? STROKE_COAT : COAT;
    for (let i = 0; i < coat; i++) f.sim.step(gl, COAT_DT, f.s, true);
    f.age = coat * COAT_DT;
  } else {
    const dt = Math.min((now - f.last) / 1000, 1 / 20);
    f.sim.step(gl, dt, f.s, f.age < f.s.time);
    f.age += dt;
  }
  f.last = now;
  if (f.age > f.s.time + (sizeOf(f.s) === STROKE_SIZE ? STROKE_SETTLE : settle(f.s))) f.done = true;
}

function release(m: THREE.Material) {
  for (const gl of known) {
    const films = screens.get(gl);
    if (!films) continue;
    for (const [key, f] of films) {
      if (!f.users.delete(m) || f.users.size) continue;
      f.free = setTimeout(() => { if (f.users.size) return; f.sim.dispose(); films.delete(key); }, 1200);
    }
  }
}
let clock = () => performance.now();
/** Tests only (tools/visual): a stopped clock, so a picture shows exactly the first quick coat. */
export const stopPaintClock = () => { clock = () => 0; };
const known = new Set<THREE.WebGLRenderer>();
/** The part's own colors as paint, with a lighter and a darker one of the first for depth. */
function paletteOf(ramp: string[]): string[] {
  const c = ramp.length ? ramp : ["#d9cbb0"], base = new THREE.Color(c[0]);
  return [...c, `#${base.clone().offsetHSL(0, -0.05, 0.18).getHexString()}`, `#${base.clone().offsetHSL(0.02, 0.05, -0.2).getHexString()}`].slice(0, 6);
} // screens that hold films (a WeakMap can't be walked)

/** Lays Paint over a Natural part material. Its look numbers are its own; the brushes are shared (see top). */
export function applyPaintFilm(material: THREE.MeshStandardMaterial, spec: PaintFilmSpec | undefined, own: string[]) {
  const strokesOnly = (spec?.color ?? 1) <= 0;
  // strokes only: no colour to paint, so every part with the same brushes shares one film (tone, a grey palette)
  // (strokes only never look wet: their film stops early; no hue: the strokes only shade the part's own color lighter / darker, STROKE_SHADE of the way)
  const s: Painting = strokesOnly ? { ...PAINT_FILM_DEFAULT, ...spec, colourMode: "tone", hueJitter: 0, palette: ["#808080"], wetGloss: spec?.dryRough ?? PAINT_FILM_DEFAULT.dryRough } : { ...PAINT_FILM_DEFAULT, ...spec, palette: spec?.palette?.length ? spec.palette : paletteOf(own) };
  const look: PaintLookUniforms = {
    uPaintWet: { value: null }, uPaintDry: { value: null },
    uPaintTiles: { value: TILES }, uPaintTileTexels: { value: sizeOf(s) / TILES },
    uPaintAmount: { value: s.amount }, uPaintRelief: { value: s.relief },
    uPaintWetRough: { value: s.wetGloss }, uPaintDryRough: { value: s.dryRough },
    uPaintPalette: { value: s.colourMode === "palette" ? 1 : 0 },
    uPaintColor: { value: strokesOnly ? STROKE_SHADE : Math.max(0, Math.min(1, s.color ?? 1)) },
  };
  applyPaint(material, look);
  const key = keyOf(s);
  const before = material.onBeforeRender;
  material.onBeforeRender = function (gl, scene, camera, geometry, object, group) {
    before.call(this, gl, scene, camera, geometry, object, group);
    ensurePaintUv(geometry);
    known.add(gl);
    const f = filmFor(gl, s, key);
    f.users.add(material);
    stepFilm(gl, f);
    look.uPaintWet.value = f.sim.look.uPaintWet.value;
    look.uPaintDry.value = f.sim.look.uPaintDry.value;
  };
  material.addEventListener("dispose", () => release(material));
}
