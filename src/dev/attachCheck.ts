// Attachment check 连接检查 (owner, 2026-12-13: "从源头找问题并且杜绝类似的问题继续发生"): does everything on a plant hold
// on to the plant? Runs the real layout, assembly and part building (no browser) on every family, the owner's flowers
// and many random ones, at several days, in the garden and out of it, whole and cut to a shape. `npm run build` runs
// it first (scripts/attach-check.mjs), so a change that leaves something hanging in the air is not published.
// The rules it checks are in src/plant/joints.ts.
import * as THREE from "three";
import { assemble } from "../plant/assemble";
import { buildPart } from "../plant/build";
import { makeGrower, timingOf } from "../plant/growth";
import { allowedGap, CORE, coreTubes, joinedTubes, offTubes, receptacleRadius, ripplePush, thinnestStem } from "../plant/joints";
import { clipLayout, disposeLayout, layoutPlant, tubesGeometry, type PlantLayout } from "../plant/layout";
import { randomizeMedium, randomizeWild } from "../plant/randomize";
import { shapesOf, type PlantLook, type PlantSpec } from "../plant/spec";
import { CLASSES } from "../plant/taxonomy";
import { gardenParts } from "../garden/gardenParts";
import { growVine } from "../garden/vine";
import { vineLayout, VINE_DAYS } from "../plant/vineLayout";
import { flowerFused, PART_MESHES } from "../scene/parts";
import PRESETS from "../play/presets.json";
import STARTERS from "../play/starters.json";

const _x = new THREE.Vector3();
/** How much of the view around the origin a triangle covers: over a closed shape, 4π when the origin is inside it. */
function viewOf(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): number {
  const la = a.length(), lb = b.length(), lc = c.length();
  return 2 * Math.atan2(a.dot(_x.crossVectors(b, c)), la * lb * lc + a.dot(b) * lc + b.dot(c) * la + c.dot(a) * lb);
}

const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;

/** The stem as drawn: what organs can hold on to. */
function drawnTubes(spec: PlantSpec, l: PlantLayout) {
  const on = (id: string) => { const d = PART_MESHES.find((m) => m.id === id); return !!d && (d.on?.(spec) ?? true); };
  if (spec.parts.stem.build.mode === "smooth") return l.stemTubes;
  return on("stemCore") ? coreTubes(l.stemTubes) : [];
}

/** Every organ of a layout sits on a stem that is joined to the main one. */
function checkLayout(spec: PlantSpec, l: PlantLayout, whole = true): string[] {
  const bad: string[] = [];
  const tubes = drawnTubes(spec, l);
  const near = spec.parts.stem.shape.thickness * 0.5 + 0.0005;
  if (joinedTubes(tubes, near).length < tubes.length) bad.push("a branch or stalk is off the stem");
  // the flower that ends the main stem is at its very end: no bare stub past it
  const { mode } = spec.architecture, top = l.flowers.find((f) => f.scale >= 1e-3);
  if (whole && top && (mode === "single" || mode === "branched" || mode === "tree")) {
    const d = top.position.distanceTo(l.stemTubes[0].curve.getPointAt(1));
    if (d > near) bad.push(`the stem goes on ${cm(d)} past its flower`);
  }
  for (const k of ["flowers", "buds", "leaves", "fruits"] as const)
    for (const o of l[k]) {
      if (o.scale < 1e-3) continue;
      const d = offTubes(o.position, tubes);
      if (d > near) { bad.push(`${k}: ${d === Infinity ? "no stem at all" : cm(d) + " off the stem"}`); break; }
    }
  return bad;
}

/** Every petal and sepal starts on something its flower has there: the receptacle or a joint, joined to each other. */
function checkFlowers(spec: PlantSpec, l: PlantLayout): string[] {
  const s = shapesOf(spec), rec = receptacleRadius(s);
  const a = assemble(s, l, undefined, { fusedFlower: flowerFused(spec) });
  const bad: string[] = [];
  const per = l.flowers.length;
  if (!per) return bad;
  const holders = [...a.receptacles, ...a.joints].map((m) => ({ inv: m.clone().invert(), m }));
  const perFlower = a.joints.length / per;
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  l.flowers.forEach((f, i) => {
    if (bad.length || f.scale < 1e-3) return;
    const own = [holders[i], ...holders.slice(per + i * perFlower, per + (i + 1) * perFlower)];
    /** Distance to a flattened ball: straight in, or straight down onto it. */
    const off = (x: THREE.Vector3) => Math.min(...own.map((h) => {
      q.copy(x).applyMatrix4(h.inv);
      const d = q.length(), flat = Math.hypot(q.x, q.z);
      if (d <= rec) return 0;
      const down = flat < rec ? x.distanceTo(new THREE.Vector3(q.x, Math.sign(q.y) * Math.sqrt(rec * rec - flat * flat), q.z).applyMatrix4(h.m)) : Infinity;
      return Math.min(down, x.distanceTo(q.multiplyScalar(rec / d).applyMatrix4(h.m)));
    }));
    // joints: each touches another one or the receptacle, all the way down
    const inv = new THREE.Matrix4().compose(f.position, f.quaternion, new THREE.Vector3(f.scale, f.scale, f.scale)).invert();
    const spans = own.map((h) => { const e = inv.clone().multiply(h.m).elements; return [e[13] - Math.abs(e[5]) * rec, e[13] + Math.abs(e[5]) * rec] as const; });
    const reached = new Set([0]);
    for (let more = true; more; ) { more = false; spans.forEach((b, j) => { if (!reached.has(j) && [...reached].some((r) => b[0] <= spans[r][1] && b[1] >= spans[r][0])) { reached.add(j); more = true; } }); }
    if (reached.size < own.length) bad.push("a petal layer is not joined to its flower");
    if (flowerFused(spec)) return; // one melted shape, checked with the parts
    const tol = (rec * 0.6 + 0.001) * f.scale;
    for (const list of ["petals", "sepals"] as const)
      a[list].forEach((m, k) => {
        if (bad.length || a.anchors[list][k] !== f.position) return;
        const d = off(p.setFromMatrixPosition(m));
        if (d > tol) bad.push(`${list}: ${cm(d)} off their flower`);
      });
  });
  return bad;
}

/** Evenly spread points on a geometry's triangles, with the connected piece (shared corners) each belongs to. */
function sampleParts(g: THREE.BufferGeometry, step: number, pts: number[], ids: number[], base: number, view: { sum: number }, seen: Set<number>, low: THREE.Vector3, melted: boolean): number {
  const pos = g.getAttribute("position");
  if (!pos) return 0;
  const n = pos.count, up = new Int32Array(n);
  const weld = new Map<string, number>();
  const find = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1e6)},${Math.round(pos.getY(i) * 1e6)},${Math.round(pos.getZ(i) * 1e6)}`;
    const w = weld.get(k);
    if (w === undefined) weld.set(k, i);
    up[i] = w ?? i;
  }
  const idx = g.index, count = idx ? idx.count : n, at = (i: number) => (idx ? idx.getX(i) : i);
  for (let i = 0; i < count; i += 3) { const a = find(at(i)); up[find(at(i + 1))] = a; up[find(at(i + 2))] = a; }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), x = new THREE.Vector3();
  const volume = new Map<number, number>();
  const load = (i: number) => { a.fromBufferAttribute(pos, at(i)); b.fromBufferAttribute(pos, at(i + 1)); c.fromBufferAttribute(pos, at(i + 2)); };
  for (let i = 0; i < count; i += 3) {
    load(i);
    const id = find(at(i));
    volume.set(id, (volume.get(id) ?? 0) + a.dot(x.crossVectors(b, c)));
    view.sum += viewOf(a, b, c);
  }
  // a melted shape can have hollows inside: their walls are not loose bits (they face the other way round)
  const outer = Math.sign([...volume.values()].reduce((p, v) => (Math.abs(v) > Math.abs(p) ? v : p), 0));
  for (let i = 0; i < count; i += 3) {
    load(i);
    if (melted && Math.sign(volume.get(find(at(i)))!) !== outer) continue;
    const m = Math.min(48, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / step));
    const id = base + find(at(i));
    for (let u = 0; u <= m; u++)
      for (let v = 0; v <= m - u; v++) {
        const x = u / m || 0, y = v / m || 0, z = 1 - x - y;
        const px = a.x * z + b.x * x + c.x * y, py = a.y * z + b.y * x + c.y * y, pz = a.z * z + b.z * x + c.z * y;
        // one point per piece and half step: crowded parts gave more points than an array can hold
        const q = (o: number) => Math.floor((o / step) * 2);
        const key = ((id * 1024 + q(px - low.x)) * 1024 + q(py - low.y)) * 1024 + q(pz - low.z);
        if (seen.has(key)) continue;
        seen.add(key);
        pts.push(px, py, pz);
        ids.push(id);
      }
  }
  return n;
}

/** Every organ, as built, is one thing (gaps up to `tol` read as a mosaic) that reaches its own base. */
function checkParts(spec: PlantSpec, l: PlantLayout): string[] {
  const bad: string[] = [];
  const s = shapesOf(spec);
  for (const def of PART_MESHES) {
    const stem = def.id === "stem";
    if (stem ? spec.parts.stem.build.mode === "smooth" : !def.place(spec).list || ["seed", "cotyledon", "husk"].includes(def.id) || !(def.on?.(spec) ?? true)) continue;
    const b = spec.parts[def.part].build;
    const src = def.source(spec, l);
    const smooth = src.built || def.smooth || b.mode === "smooth";
    const pts: number[] = [], ids: number[] = [];
    const view = { sum: 0 };
    const box = new THREE.Box3();
    let base = 0;
    const geos = src.pieces.map(({ geometry, color }) => (smooth ? geometry : buildPart(geometry, { spec: b, color, axis: def.axis, fine: false, linked: !stem })));
    // a stem in pieces: each one on the core inside it
    if (stem) geos.push(tubesGeometry(coreTubes(l.stemTubes)));
    for (const g of geos) if (g.getAttribute("position")?.count) { g.computeBoundingBox(); box.union(g.boundingBox!); }
    if (box.isEmpty()) continue;
    const span = Math.max(...box.getSize(new THREE.Vector3()).toArray());
    const step = span / 70;
    // the widest gap the build leaves between its biggest pieces, seen through samples `step` apart
    const cell = (span / Math.max(1, b.count)) * 1.1;
    const big = new THREE.Vector3(1, b.thickness, b.width).multiplyScalar(cell * b.scale * (1 + b.variation * 0.8));
    const grown = b.budget ? 1.8 : 1;
    const tol = (b.mode === "pieces" && !stem ? allowedGap({ center: big, quat: new THREE.Quaternion(), dims: big }) * grown : 0) + step * (smooth ? 2.5 : 1.5);
    const seen = new Set<number>();
    for (const g of geos) { base += sampleParts(g, step, pts, ids, base, view, seen, box.min, b.mode === "fused"); g.dispose(); }
    // join pieces with points in the same or a neighbouring cell of size tol
    const up = new Map<number, number>();
    const find = (i: number): number => { let r = i; while ((up.get(r) ?? r) !== r) r = up.get(r)!; up.set(i, r); return r; };
    const grid = new Map<string, Set<number>>();
    for (let i = 0; i < ids.length; i++) {
      const k = `${Math.floor(pts[i * 3] / tol)},${Math.floor(pts[i * 3 + 1] / tol)},${Math.floor(pts[i * 3 + 2] / tol)}`;
      let c = grid.get(k);
      if (!c) grid.set(k, (c = new Set()));
      c.add(ids[i]);
    }
    for (const [k, set] of grid) {
      const [x, y, z] = k.split(",").map(Number);
      const first = find(set.values().next().value!);
      for (let dx = 0; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const o = dx || dy || dz ? grid.get(`${x + dx},${y + dy},${z + dz}`) : set;
        if (o) for (const id of o) up.set(find(id), find(first));
      }
    }
    const groups = new Map<number, number>();
    let toBase = Infinity;
    for (let i = 0; i < ids.length; i++) {
      const d = Math.hypot(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
      const r = find(ids[i]);
      groups.set(r, Math.min(groups.get(r) ?? Infinity, d));
      toBase = Math.min(toBase, d);
    }
    // one piece big enough to swallow the whole stem is joined to it, though their surfaces never meet
    if (stem && groups.size === 2) {
      const [one, two] = [...groups.keys()].map((r) => { const x = new THREE.Box3(); ids.forEach((id, i) => { if (find(id) === r) x.expandByPoint(new THREE.Vector3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2])); }); return x; });
      if (one.containsBox(two) || two.containsBox(one)) continue;
    }
    if (groups.size > 1) bad.push(`${def.id} (${b.mode}, ${b.primitive} × ${b.count}): ${groups.size} separate bits`);
    // a dome sits on its base with its rim: open underneath, around the axis
    const sits = smooth && def.axis === "y" && Math.abs(box.min.y) < span * 0.1 && box.min.x < 0 && box.max.x > 0 && box.min.z < 0 && box.max.z > 0;
    if (!stem && toBase > (smooth ? Math.max(tol, span * 0.03) : tol) && Math.abs(view.sum) < 2 * Math.PI && !sits) bad.push(`${def.id} (${b.mode}, ${b.primitive} × ${b.count}): starts ${cm(toBase)} from its base (allowed ${cm(tol)})`);
  }
  void s;
  return bad;
}

/** The moving surface stays inside the thinnest stem it moves. */
function checkMotion(spec: PlantSpec, l: PlantLayout): string[] {
  const s = shapesOf(spec), k = spec.parts.stem.build.mode === "smooth" ? 1 : CORE;
  let thin = Infinity;
  for (const t of l.stemTubes) thin = Math.min(thin, t.radius ? t.radius(0.99) : t.r1);
  const push = ripplePush(s.stem.length, thinnestStem(s) * k);
  return push > thin * k * 0.5 ? [`stem: the moving surface (${cm(push)}) squeezes its thinnest tube (${cm(thin * k)})`] : [];
}

const LOOK: PlantLook = { flower: 1.3, open: 1, leaf: 1.2, thick: 0.8, height: 1.25, leafDroop: 10, lean: 25, leanDir: 70, sunDir: 135, face: 0.5, vigor: 1.4, seed: 4711 };

/** Everything wrong with one plant, at several days and cuts. */
export function checkPlant(given: PlantSpec, rnd: () => number = Math.random): string[] {
  const bad = new Set<string>();
  const say = (when: string, list: string[]) => list.forEach((x) => bad.add(`${when}: ${x}`));
  const { timing } = timingOf(given.growth, shapesOf(given));
  for (const garden of [false, true]) {
    const spec = garden ? { ...given, parts: gardenParts(given.parts) } : given;
    const s = shapesOf(spec), where = garden ? "garden" : "Construct";
    const whole = layoutPlant(s, undefined, garden ? LOOK : undefined);
    say(where, [...checkLayout(spec, whole), ...checkFlowers(spec, whole), ...checkParts(spec, whole), ...checkMotion(spec, whole)]);
    const L = s.stem.length;
    for (const u of [0.15, 0.4, 0.7, 1, 1.15]) {
      const day = Math.min(timing.life + timing.decline, (timing.germinate + timing.vegetative + timing.flowering + timing.open + timing.bloom) * u);
      const g = makeGrower({ ...timing, hold: garden }, day, L, "scatter");
      const l = layoutPlant(s, g, garden ? LOOK : undefined);
      say(`${where}, day ${Math.round(day)}`, checkLayout(spec, l));
      if (garden) {
        // growth stops wherever a plant's fate says: no flower may be caught losing its petals
        if (l.flowers.some((f) => (f.blow ?? 0) > 0 || (f.petals ?? 1) < 1)) bad.add(`${where}, day ${Math.round(day)}: petals on their way off when growth stops`);
        say(`${where}, day ${Math.round(day)}`, checkFlowers(spec, l));
        // cut to a shape: a ball somewhere on it, and a slanted plane
        const c = new THREE.Vector3((rnd() - 0.5) * 0.3 * L, L * rnd(), (rnd() - 0.5) * 0.3 * L), r = L * (0.2 + 0.4 * rnd());
        const n = new THREE.Vector3(rnd() - 0.5, 0.6, rnd() - 0.5).normalize();
        for (const keep of [(p: THREE.Vector3, stem: boolean) => p.distanceTo(c) < r || (stem && p.y < c.y), (p: THREE.Vector3) => p.dot(n) < L * 0.5])
          say(`${where}, cut to a shape`, checkLayout(spec, clipLayout(l, keep, s.leaves.size), false));
      }
      disposeLayout(l);
    }
    disposeLayout(whole);
  }
  return [...bad];
}

/** A vine on the ground, at several days: its leaves and flowers on its stems. */
function checkVine(spec: PlantSpec, seed: number): string[] {
  const stroke: number[] = [];
  for (let i = 0; i <= 40; i++) stroke.push(i * 0.04, 0, Math.sin(i * 0.2) * 0.2, 0, 1, 0);
  const vine = growVine(stroke, [], seed);
  const bad: string[] = [];
  for (const u of [0.2, 0.5, 1]) {
    const l = vineLayout(shapesOf(spec), vine, VINE_DAYS * u);
    const tubes = drawnTubes(spec, l);
    for (const k of ["leaves", "flowers"] as const)
      for (const o of l[k]) {
        if (o.scale < 0.02) continue;
        const d = offTubes(o.position, tubes, 64);
        if (d > 0.02) { bad.push(`vine, ${Math.round(u * 100)} %: ${k} ${cm(d)} off the stem`); break; }
      }
  }
  return bad;
}

/** The whole check. `random` = how many random flowers, always the same ones for a seed. */
export function checkAll(random = 60, seed = 20261213, log?: (plant: string, ms: number) => void): { checked: number; problems: { plant: string; list: string[] }[] } {
  let x = seed >>> 0;
  const rnd = () => { x = (x + 0x6d2b79f5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const real = Math.random;
  Math.random = rnd; // the randomizers draw from it
  try {
    const plants: [string, PlantSpec][] = CLASSES.map((c) => [`family ${c.id}`, c.preset]);
    for (const [from, list] of [["preset", PRESETS], ["starter", STARTERS]] as const)
      for (const f of list as unknown as { name: string; spec: PlantSpec }[]) plants.push([`${from} ${f.name}`, f.spec]);
    const base = CLASSES[4].preset;
    for (let i = 0; i < random; i++) plants.push(i % 3 ? [`random wild ${i}`, randomizeWild(base)] : [`random medium ${i}`, randomizeMedium(base)]);
    const problems: { plant: string; list: string[] }[] = [];
    for (const [plant, spec] of plants) {
      const t = performance.now();
      const list = checkPlant(spec, rnd);
      log?.(plant, performance.now() - t);
      if (list.length) problems.push({ plant, list });
    }
    for (let i = 0; i < 4; i++) {
      const list = checkVine(CLASSES[i * 4].preset, i + 1);
      if (list.length) problems.push({ plant: `vine ${i}`, list });
    }
    return { checked: plants.length + 4, problems };
  } finally {
    Math.random = real;
  }
}
