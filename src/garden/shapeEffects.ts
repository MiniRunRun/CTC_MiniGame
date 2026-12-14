// What shapes do to the ground around them (Shape tool phase 2, owner 2026-12-12; research: rocks store heat on
// their sunny side and keep the soil under and beside them moist; gravel keeps moisture in; walls and rocks shade the
// side away from the sun and calm the wind in their lee). Worked out on the 64 × 64 field grid into envField's
// `shapeFx`, which sunAt / waterAt / windAt add in; so care (stressOf, careQuality), the plants' look and the Sun /
// Water / Wind overlays all see it. Recomputed only when the shapes, the pebbles, the sun or the wind direction move.
import { FIELD_N, shapeFx } from "./envField";
import { wallLine, type GardenProp, type PropType } from "./props";
import { lookOf } from "./shapeMaterials";

/** Sun (0 – 100 scale) lost in a solid shape's full shadow (a plant's own full shade is 55). */
export const SHAPE_SHADE = 40;
/** Sun added right at a rock's sunny side (warm stone), fading over half its size. */
const ROCK_WARM = 12;
/** Water added right beside a rock (under-stone moisture), fading over a third of its size. */
const ROCK_WET = 10;
/** Materials (2026-12-12): sun a chrome shape throws onto its sunny side; water a porous one gives to the soil round it. */
const CHROME_BOUNCE = 7, POROUS_WET = 14;
/** Water kept under a full bed of pebbles (and just beside it). */
const PEBBLE_WET = 10;
/** Wind taken away just behind a solid barrier; it comes back over 4 × the barrier's height downwind. */
const SHELTER = 0.75;

/** Each type at size 1: height, width (its x), depth (its z) in metres, and how solid it is (1 = blocks sun and wind,
 *  less for open frames). */
const FORM: Record<PropType, [number, number, number, number]> = {
  rock: [0.55, 0.9, 0.8, 1],
  wall: [0.8, 1.2, 0.08, 1],
  pillar: [1.6, 0.18, 0.18, 0.9],
  arch: [1.35, 1.0, 0.1, 0.45],
  grid: [1.6, 1.0, 0.03, 0.35],
  tower: [1.7, 0.5, 0.5, 0.3],
  sphere: [1, 1, 1, 1],
  box: [1, 1, 1, 1],
  cylinder: [1, 0.6, 0.6, 1],
  cone: [1, 0.8, 0.8, 0.8],
  torus: [0.88, 0.76, 0.24, 0.5],
  tube: [0.6, 0.6, 0.6, 0.4],
  scholar: [1.2, 0.5, 0.5, 0.7], // as large as it was drawn, in computeShapeFx
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Fill shapeFx for these shapes and pebbles; `half` = the ground's half width, sun / wind directions in degrees. */
/** Mounds (phase 3; research: a berm's top is drier and its foot wetter, a slope facing the sun warmer, the far
 *  side cooler; wind sweeps the top and is calmer behind it). Sun on a slope at 45° facing the sun / turned away. */
const SLOPE_SUN = 30;
/** Water lost on a mound's top / gained at its foot, per 0.3 m it stands above / below the ground around it. */
const TOP_DRY = 14, FOOT_WET = 12;

export function computeShapeFx(props: GardenProp[], pebble: Float32Array | undefined, half: number, sunDir: number, windDir: number, height?: Float32Array) {
  const { sun, water, shelter } = shapeFx;
  sun.fill(0); water.fill(0); shelter.fill(1);
  const cell = (half * 2) / FIELD_N;
  const sa = (sunDir * Math.PI) / 180, sx = Math.cos(sa), sz = Math.sin(sa); // toward the sun
  const wa = (windDir * Math.PI) / 180, wx = Math.cos(wa), wz = Math.sin(wa); // the way the wind blows
  // a curved wall (drawn along a line) counts as a run of short straight pieces along it, each its own length
  const pieces: (GardenProp & { w?: number })[] = props.flatMap((p) => {
    if (p.type !== "wall" || !p.path) return [p];
    const line = wallLine(p.path), out: (GardenProp & { w?: number })[] = [];
    const c = Math.cos(p.rot), s = Math.sin(p.rot);
    for (let i = 0; i + 1 < line.length; i += 4) {
      const a = line[i], b = line[Math.min(line.length - 1, i + 4)];
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 1e-4) continue;
      out.push({ ...p, path: undefined, x: p.x + p.size * (mx * c + mz * s), z: p.z + p.size * (-mx * s + mz * c), rot: p.rot + Math.atan2(-(b.z - a.z), b.x - a.x), w: len });
    }
    return out;
  });
  const forms = pieces.map((p) => {
    let [h, w0, d, solid] = FORM[p.type] ?? FORM.box;
    if (p.type === "scholar" && p.path) {
      const most = (a: number) => Math.max(...p.path!.filter((_, i) => i % 3 === a).map(a === 1 ? (v) => v : Math.abs)), t = p.thick ?? 0.16;
      h = most(1) + t; w0 = 2 * (most(0) + t); d = 2 * (most(2) + t);
    }
    const w = p.w ?? w0;
    const c = Math.cos(p.rot), s = Math.sin(p.rot);
    const hw = (w * p.size) / 2, hd = (d * p.size) / 2, H = p.y + h * p.size;
    // half its width across the wind: the footprint's corners projected on the line across the wind
    const across = hw * Math.abs(-wz * c + wx * -s) + hd * Math.abs(-wz * s + wx * c);
    return { p, look: lookOf(p.mat, p.type), c, s, hw, hd, H, solid, across, reach: Math.max(hw, hd) + Math.max(H * 4, 0.6 * p.size) + 0.3 };
  });
  /** Distance from (x, z) to a shape's footprint (0 inside). */
  const footDist = (f: (typeof forms)[number], x: number, z: number) => {
    const dx = x - f.p.x, dz = z - f.p.z;
    const lx = dx * f.c - dz * f.s, lz = dx * f.s + dz * f.c;
    return Math.hypot(Math.max(0, Math.abs(lx) - f.hw), Math.max(0, Math.abs(lz) - f.hd));
  };
  const hasH = !!height && height.some((v) => v > 0);
  const H = (i: number, j: number) => height![Math.max(0, Math.min(FIELD_N - 1, j)) * FIELD_N + Math.max(0, Math.min(FIELD_N - 1, i))];
  for (let j = 0; j < FIELD_N; j++)
    for (let i = 0; i < FIELD_N; i++) {
      const x = -half + (i + 0.5) * cell, z = -half + (j + 0.5) * cell, k = j * FIELD_N + i;
      let shade = 0, warm = 0, wet = 0, through = 1;
      for (const f of forms) {
        const dx = x - f.p.x, dz = z - f.p.z;
        if (Math.abs(dx) > f.reach || Math.abs(dz) > f.reach) continue;
        // Shade: does a line from here toward the sun meet the shape before it has risen above it? (the sun ~45° up,
        // so its shadow runs about 0.6 × as long as it is tall, as for plants)
        const L = f.H * 0.6, soft = 0.1 + 0.08 * f.p.size;
        // only where the shape lies toward the sun (walking sunward brings it nearer): its sunny side stays lit
        const dist = footDist(f, x, z);
        let sh = 0;
        for (let t = 1; t <= 4; t++) {
          const tt = (t / 4) * L, dd = footDist(f, x + sx * tt, z + sz * tt);
          if (dd < soft && dd < dist - 0.02) sh = Math.max(sh, (1 - dd / soft) * (1 - 0.35 * (t / 4)));
        }
        // frosted glass lets most of the light through (it still blocks the wind)
        shade = Math.max(shade, sh * f.solid * (f.look === "frosted" ? 0.3 : 1));
        const r = Math.hypot(dx, dz) || 1, facing = clamp01((dx * sx + dz * sz) / r);
        if (f.look === "stone") {
          // stone (any shape in it): warm on the sunny side, moist all round at its foot
          warm = Math.max(warm, ROCK_WARM * clamp01(1 - dist / (0.5 * f.p.size)) * facing);
          wet = Math.max(wet, ROCK_WET * clamp01(1 - dist / (0.35 * f.p.size)));
        } else if (f.look === "bronze" || f.look === "glaze") {
          // a polished or glazed face throws some sun back onto the ground on its sunny side
          warm = Math.max(warm, CHROME_BOUNCE * clamp01(1 - dist / (0.6 * f.p.size)) * facing);
        } else if (f.look === "coral") {
          // a porous body soaks up water and gives it back to the soil around it, a little further than stone
          wet = Math.max(wet, POROUS_WET * clamp01(1 - dist / (0.5 * f.p.size)));
        }
        // Wind: calmer in its lee (downwind), for 4 × its height, as wide as it stands across the wind
        const along = dx * wx + dz * wz, side = Math.abs(-dx * wz + dz * wx);
        const lee = f.H * 4;
        if (along > 0 && along < lee && f.p.y < 0.5) {
          const edge = clamp01(1 - (side - f.across) / 0.25);
          through = Math.min(through, 1 - SHELTER * f.solid * (1 - along / lee) * edge);
        }
      }
      // pebbles keep the soil moist under them and just beside them
      if (pebble) {
        let near = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ii = i + di, jj = j + dj;
          if (ii >= 0 && jj >= 0 && ii < FIELD_N && jj < FIELD_N) near = Math.max(near, pebble[jj * FIELD_N + ii] * (di || dj ? 0.7 : 1));
        }
        wet = Math.max(wet, PEBBLE_WET * Math.min(1, near));
      }
      let slopeSun = 0, slopeWet = 0;
      if (hasH) {
        const h = H(i, j);
        // slope (rise per metre) and which way it faces: the ground's normal leans downhill
        const gx = (H(i + 1, j) - H(i - 1, j)) / (2 * cell), gz = (H(i, j + 1) - H(i, j - 1)) / (2 * cell);
        slopeSun = SLOPE_SUN * Math.max(-1, Math.min(1, -(gx * sx + gz * sz)));
        // how far it stands above the ground around it (about 1 m round)
        let sum = 0, n = 0;
        for (let dj = -8; dj <= 8; dj += 2) for (let di = -8; di <= 8; di += 2) { sum += H(i + di, j + dj); n++; }
        const rel = h - sum / n;
        slopeWet = rel > 0 ? -TOP_DRY * Math.min(1.5, rel / 0.3) : FOOT_WET * Math.min(1.5, -rel / 0.3);
        // wind: calmer behind higher ground upwind (as a wall: back over 4 × the rise), windier on the top
        let lee = 0;
        for (let t = 1; t <= 12; t++) {
          const ii = Math.round(i - wx * t), jj = Math.round(j - wz * t);
          lee = Math.max(lee, H(ii, jj) - h - (t * cell) / 4);
        }
        through = Math.min(through, 1 - SHELTER * Math.min(1, lee / 0.3));
        if (rel > 0) through *= 1 + 0.3 * Math.min(1, rel / 0.3);
      }
      sun[k] = warm - SHAPE_SHADE * shade + slopeSun;
      water[k] = wet + slopeWet;
      shelter[k] = through;
    }
  shapeFx.any = props.length > 0 || !!pebble?.some((v) => v > 0) || hasH;
}
