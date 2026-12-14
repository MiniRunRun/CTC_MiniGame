// While the player is away the garden goes on by itself, slowly, in real hours (owner, 2026-12-13): what was sown comes up,
// what grows grows on, what stood in flower withers after some days, drops its seed and makes room. Some seedlings come out
// a little different from their parent (petals, size, hue), so the player finds other flowers when they come back.
// Nothing runs meanwhile: the hours are made up for at once when the garden is opened again (play/gardenSave.ts). Every
// chance comes from the plants themselves, so the same garden after the same hours is always the same one.
import * as THREE from "three";
import type { PlantSpec } from "../plant/spec";
import { endOf, fateEnd, hasRoom, luckOf, MAX_PLANTS, spacingOf, sproutAge, startGrowth, timingOf, GROUND_HALF, useGarden, witherAge, witherChance, type GardenPlant } from "./gardenStore";

const GROW = 30; // hours from a sprout to full flower (× 0.7 – 1.3)
const FIRST = [6, 72], LIFE = [40, 96]; // hours in flower: for what stood there when the player left; for what came up since
const ROT = 20; // hours until a withered one is gone
const MOST = 24 * 45; // a longer absence changes nothing more
const FULL = 60; // from this many plants on, one comes for each that goes
const KINDS = 7; // no new variety once the garden has this many

const rnd = (a: number, b: number) => { const v = Math.sin(a * 91.7 + b * 47.3 + 3.1) * 43758.5453; return v - Math.floor(v); };
const between = ([a, b]: number[], r: number) => a + (b - a) * r;

/** A seedling that isn't quite like its parent: other petals, another size, a shifted hue. Same family, same materials. */
function variety(spec: PlantSpec, n: number): PlantSpec {
  const p = spec.parts, pe = p.petals.shape, ce = p.center.shape, st = p.stem.shape, shift = (rnd(n, 1) - 0.5) * 0.24;
  const hue = (c: string) => `#${new THREE.Color(c).offsetHSL(shift, 0, 0).getHexString()}`;
  const color = p.petals.color as { ramp?: string[] };
  return { ...spec, parts: { ...p,
    petals: { ...p.petals, color: color.ramp ? { ...p.petals.color, ramp: color.ramp.map(hue) } : p.petals.color,
      shape: { ...pe, count: pe.count ? Math.round(Math.min(24, Math.max(3, pe.count * (0.65 + 0.8 * rnd(n, 2))))) : 0, layers: Math.min(5, Math.max(1, pe.layers + Math.round(rnd(n, 3) * 2 - 1))), size: pe.size * (0.75 + 0.55 * rnd(n, 4)), spread: Math.min(110, Math.max(25, pe.spread * (0.75 + 0.5 * rnd(n, 5)))) } },
    center: { ...p.center, shape: { ...ce, size: ce.size * (0.7 + 0.6 * rnd(n, 6)) } },
    stem: { ...p.stem, shape: { ...st, length: st.length * (0.8 + 0.4 * rnd(n, 7)) } },
  } as PlantSpec["parts"] };
}

/** How many of the garden's hours an absence counts for (owner, 2026-12-14: "it must go on growing while the player is away, so
 *  it looks different every time they come in"): a short one for much more than it is (1 minute: 1.3 hours, 10 minutes: 4,
 *  1 hour: 10, 1 day: 49), from four days on every hour for one. */
export const feltHours = (real: number) => Math.max(real, 10 * Math.sqrt(Math.max(0, real)));

/** The garden as it is `hours` later. Returns whether anything changed. */
export function growAway(hours: number): boolean {
  if (!useGarden.getState().plants.length) return false;
  startGrowth(); // seeds still waiting for Grow come up now, each as far as its place lets it
  const s = useGarden.getState(), H = Math.min(MOST, hours), day = s.day;
  const kinds = { ...s.kinds }, kindMeta = { ...s.kindMeta }, st = { kinds, env: s.env };
  let id = Math.max(0, ...s.plants.map((p) => p.id), ...Object.keys(kinds).map((k) => Number(k.slice(1)) || 0)) + 1;
  const out: GardenPlant[] = [], living = new Set<GardenPlant>(), born: Record<string, string[]> = {};
  const todo: { t: number; plant: GardenPlant; what: "live" | "seed" | "die" }[] = [];
  const at = (p: GardenPlant, age: number): GardenPlant => ({ ...p, sowDay: day - age });

  const thin = () => Math.max(0, 1 - living.size / FULL); // more seedlings than withered ones only while there is much bare ground

  for (const p of s.plants) {
    if (!kinds[p.kind]) { out.push(p); continue; }
    if (p.pulled !== undefined || p.cleared !== undefined || day >= endOf(s, p)) { if (H < ROT) out.push(p); continue; } // remains
    living.add(p);
    todo.push({ t: 0, plant: p, what: "live" });
  }
  const sow = (parent: GardenPlant, t: number, k: number, sure: boolean) => {
    if (living.size >= MAX_PLANTS) return;
    const near = [...living], spec = kinds[parent.kind], gap = spacingOf(spec), key = parent.id * 8 + k;
    let x = parent.x, z = parent.z, ok = false;
    for (let i = 0; i < 10 && !ok; i++) {
      const a = rnd(key, 20 + i) * Math.PI * 2, r = gap * (0.6 + 1.6 * rnd(key, 40 + i));
      x = parent.x + Math.cos(a) * r; z = parent.z + Math.sin(a) * r;
      ok = Math.abs(x) < GROUND_HALF - 0.2 && Math.abs(z) < GROUND_HALF - 0.2 && hasRoom(near, kinds, spec, x, z);
    }
    if (!ok) { if (!sure) return; x = parent.x; z = parent.z; } // no room: where its parent stood
    let kind = parent.kind;
    if (rnd(key, 11) < 0.4) {
      const had = (born[kind] ??= []);
      if (had.length && rnd(key, 12) < 0.55) kind = had[Math.floor(rnd(key, 13) * had.length)];
      else if (Object.keys(kinds).length < KINDS) {
        const to = `k${id++}`;
        kinds[to] = variety(spec, key);
        kindMeta[to] = { name: kindMeta[kind]?.name ?? "" };
        had.push(to);
        kind = to;
      }
    }
    const p: GardenPlant = { id: id++, kind, x, z, rot: rnd(key, 14) * Math.PI * 2, scale: 0.85 + 0.35 * rnd(key, 15), sowDay: day, staggered: true, wild: true, fate: rnd(key, 16) < 0.08 ? "seedling" : "bloom", cq: parent.cq, qh: parent.cq !== undefined ? [0, parent.cq] : undefined, care: parent.care };
    const time = timingOf(st, p);
    p.endAge = fateEnd(time, p.fate!);
    if (luckOf(p.id, 1) < witherChance(p.cq ?? 0.3) * 0.6) { p.fate = "die"; p.endAge = witherAge(time, luckOf(p.id, 2)); }
    p.sowDay = day - sproutAge(time);
    living.add(p);
    todo.push({ t, plant: p, what: "live" });
  };

  // After a few minutes already there is something new to see (owner, 2026-12-14): some seedlings beside their parents, one to
  // two thirds grown up. The more plants there are, the fewer; in a full garden an old one goes for each.
  const parents = [...living].filter((p) => p.fate !== "die" && p.fate !== "dud").sort((a, b) => rnd(a.id, day + 31) - rnd(b.id, day + 31));
  let want = H < 24 && parents.length ? Math.max(1, Math.round(Math.min(6, 1 + 0.45 * H) * Math.min(1, 0.35 + thin()))) : 0;
  const full = living.size >= FULL, old = full ? [...parents].sort((a, b) => (a.left ?? 99) - (b.left ?? 99)).slice(0, want) : [];
  for (let k = 0; k < parents.length * 3 && want > 0; k++) {
    const p = parents[k % parents.length], had = living.size;
    sow(p, H - GROW * between([0.35, 0.65], rnd(p.id, day + 41 + k)), 10 + k + Math.floor(day * 7) % 1000, false);
    if (living.size > had) want--;
  }
  for (const p of old) { const i = todo.findIndex((q) => q.plant === p); if (i >= 0) todo[i].plant = { ...p, left: Math.min(p.left ?? 99, H * 0.6) }; living.delete(p); }

  for (let guard = 0; todo.length && guard < 20_000; guard++) {
    let i = 0;
    for (let k = 1; k < todo.length; k++) if (todo[k].t < todo[i].t) i = k;
    const { t, plant: p, what } = todo.splice(i, 1)[0];
    if (what === "seed") { sow(p, t, 1, false); continue; }
    const time = timingOf(st, p), end = p.endAge ?? 0;
    if (what === "die") {
      living.delete(p);
      sow(p, t + 4 * rnd(p.id, 5), 2, true);
      if (rnd(p.id, 6) < 0.25 * thin()) sow(p, t + 6, 3, false);
      // it dries, falls and lies there for a while, like one that withered in a Grow
      if (H - t < ROT) out.push(at({ ...p, fate: "die", cut: end, left: undefined }, end + time.decline * Math.min(1.01, (H - t) / (ROT * 0.6))));
      continue;
    }
    const age = day - p.sowDay, sprout = sproutAge(time), need = Math.max(0, (GROW * (0.7 + 0.6 * rnd(p.id, 2)) * (end - age)) / Math.max(1, end - sprout)), up = t + need;
    if (up >= H) { out.push(at(p, age + (end - age) * ((H - t) / need))); continue; } // still growing
    if (p.fate === "die" || p.fate === "dud") {
      living.delete(p);
      const cut = p.cut ?? end;
      if (H - up < ROT) out.push(at({ ...p, cut }, cut + time.decline * (p.fate === "dud" ? 1.01 : Math.min(1.01, (H - up) / (ROT * 0.6)))));
      continue;
    }
    // little care, a shorter life (owner, 2026-12-14): an untended one has about 45 % of it, a well tended one nearly all
    const left = p.left ?? between(t || need ? LIFE : FIRST, rnd(p.id, 3)) * (1 - 0.85 * witherChance(p.cq ?? 0.3));
    if (up + left >= H) out.push(at({ ...p, left: up + left - H }, end));
    else todo.push({ t: up + left, plant: p, what: "die" });
    if (p.fate === "bloom" && rnd(p.id, 4) < 0.35 * thin() && up + left * 0.4 < H) todo.push({ t: up + left * 0.4, plant: p, what: "seed" });
  }
  const used = new Set(out.map((p) => p.kind)), keep = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => used.has(k)));
  useGarden.getState().restore({ kinds: keep(kinds), kindMeta: keep(kindMeta), plants: out, day, env: s.env });
  return true;
}
