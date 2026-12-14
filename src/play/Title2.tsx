// The title screen (the second version; the first, plants climbing big letters, was dropped by the owner 2026-12-13 and is
// in git as Title.tsx): one small word in the middle that glows and bends
// away into the haze (glowWord.ts). Nothing grows by itself: where the mouse has passed, the owner's plant "6" grows
// along the line it drew, one plant after another: the stem keeps up with the mouse (owner, 2026-12-13: "it should reach
// the mouse sooner"), then a small bud opens slowly, stays, dries, and crumbles away where it stands, from the root toward the flower. Nothing is scaled down. A fine, quiet film grain
// lies over all of it, so plants, word and haze read as one picture. On a touch screen a finger draws the line; a tap
// starts the game.
//
// The plants are built once and take turns, so nothing has to be built while others grow: a turn only gives a plant a
// new line (the vine skeleton is filled in again, always with the same number of parts). No two look alike (owner,
// 2026-12-13): every turn has its own sizes of leaves, flower and stem, and every plant its own petals and center.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { flushSync } from "react-dom";
import { PlantView, type PlantDriver } from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { WITHER_UI } from "../scene/wither";
import { LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, type PlantSpec } from "../plant/spec";
import { VINE_DAYS, type VineOrgan, type VineSkeleton } from "../plant/vineLayout";
import { PageBackground } from "./haze";
import { loadTurn, sceneDone } from "./hold";
import { drawInSteps, makeShaders, unseen } from "./prepare";
import { usePlay } from "./playStore";
import PLANT from "./titlePlant.json";
import { glowMaterial, SHEET, tuneWord, wordField } from "./glowWord";
import { entrance, titleTune, useTitleTune } from "./titleTune";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A plant on a given line: its own look and proportions, its flowers and leaves scaled to the sizes asked for. */
function climber(spec: PlantSpec, vine: VineSkeleton, big?: { head: number; leaf: number; stem: number }): PlantSpec {
  const p = spec.parts, petals = p.petals.shape;
  const head = Math.max(petals.size * (1 + 0.35 * (petals.layers - 1)), p.center.shape.size, 0.05);
  return {
    ...spec,
    parts: { ...p, stem: { ...p.stem, shape: { ...p.stem.shape, thickness: big?.stem ?? THREE.MathUtils.clamp(p.stem.shape.thickness, 0.011, 0.016) } } },
    vine,
    look: { flower: (big?.head ?? 0.12) / head, leaf: (big?.leaf ?? 0.14) / Math.max(0.03, p.leaves.shape.size), open: 1, thick: 1, height: 1, leafDroop: 0, lean: 0, leanDir: 0, sunDir: 0, face: 0, vigor: 1 },
    plantAnimation: { ...spec.plantAnimation, wind: 0.12 },
    growth: { ...spec.growth, on: true, auto: false, day: 0, underground: false },
  };
}

/** Keeps the word almost as wide as the window, and lets the view follow the pointer a little, so the depth shows. */
function Frame({ sheet, fill = { w: 0.93, h: 0.66 } }: { sheet: { wordW: number; wordH: number }; fill?: { w: number; h: number } }) {
  const at = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const move = (e: PointerEvent) => { at.current = { x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1 }; };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);
  const { camera, size } = useThree();
  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera, tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const z = Math.max(sheet.wordW / fill.w / (2 * tan * (size.width / size.height)), sheet.wordH / fill.h / (2 * tan));
    const k = still() ? 1 : 1 - Math.exp(-dt * 2.5), to = still() ? { x: 0, y: 0 } : at.current;
    cam.position.set(THREE.MathUtils.lerp(cam.position.x, to.x * z * 0.07, k), THREE.MathUtils.lerp(cam.position.y, -to.y * z * 0.05, k), z);
    cam.lookAt(0, 0, 0);
  });
  return null;
}

const FOV = 24;
const TALL = 1.44; // the word's width (titleTune size, × the window) is this much more in a tall window: a phone
const STAGE = { wordW: 2.7, wordH: 0.62 }, FILL = { w: 1, h: 0.36 }; // set how far the camera stands (Frame)
const distanceFor = (s: { width: number; height: number }) => Math.max(STAGE.wordW / FILL.w / (s.width / s.height), STAGE.wordH / FILL.h) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
const HEAD = 0.35; // width of a flower, × the window's shorter side
const POOL = 8; // plants at most at a time
const FIRST_AT = 4, MORE = 0.5; // the first is built so many pictures after the word has begun; then one more every so many s
const HURRY = 2.5; // s a plant takes to leave when its place is needed (the other times: titleTune)
const STEM = 0.3; // growth (0 – 1) at the end of a full stem: until there it follows the hand, then the flower takes its time
const FIRST = 0.04, SHORT = 0.14; // line needed to begin, and the least before a pause ends it, × the window's height
const STEPS = 60, LEAVES = 8;

interface Plant {
  vine: VineSkeleton; spec: PlantSpec; driver: PlantDriver; up: THREE.Vector3;
  turn: number; on: boolean; grown: number; tip: number; stood: number; gone: number; hurry: boolean; age: number;
  last: number; redo: boolean;
}
/** Evenly mixed numbers, 0 – 1: neighbors in a row always differ a lot. */
const mix = (n: number, k: number) => (n * 0.618034 + k * 0.754878 + ((n * 7 + k * 13) % 5) * 0.11) % 1;
const between = (lo: number, hi: number, t: number) => (lo * (hi / lo) ** t) ** titleTune().variation;

/** One of the pool's plants: the owner's flower with other proportions. */
function variant(spec: PlantSpec, i: number): PlantSpec {
  const p = spec.parts, pe = p.petals.shape, ce = p.center.shape;
  return { ...spec, parts: { ...p,
    petals: { ...p.petals, shape: { ...pe, count: Math.round(3 * (11 / 3) ** mix(i, 1)), layers: 1 + Math.floor(mix(i, 2) * 4), spread: pe.spread * between(0.45, 1.1, mix(i, 3)), curvature: pe.curvature * between(0.3, 1.15, mix(i, 4)) } },
    center: { ...p.center, shape: { ...ce, size: ce.size * between(0.25, 1.1, mix(i, 5)) } },
  } };
}
const arr = (v: THREE.Vector3) => v.toArray() as [number, number, number];

const lengthOf = (l: THREE.Vector3[]) => { let n = 0; for (let i = 1; i < l.length; i++) n += l[i].distanceTo(l[i - 1]); return n; };
/** Gives a plant its line: the path the mouse took, smoothed, waving a little over and under the others. Called again as
 *  the line gets longer: what has grown stays where it is. `far`: how far the camera stands, so the line lies under the
 *  mouse although the plant stands in front of the word. Returns where the stem ends, as growth (0 – STEM). */
function lay(p: Pick<Plant, "vine" | "turn" | "up">, line: THREE.Vector3[], unit: number, far: number) {
  const { vine, turn } = p, { stem, plant } = titleTune();
  const curve = new THREE.CatmullRomCurve3(line.filter((_, i) => i % 3 === 0 || i === line.length - 1), false, "centripetal");
  const z = 0.2 + (turn % 4) * 0.11, phase = turn * 2.4, part = lengthOf(line) / (stem * unit); // of a full stem
  const pts = Array.from({ length: STEPS + 1 }, (_, k) => {
    const u = k / STEPS, at = curve.getPointAt(u), zk = z + Math.sin(u * part * 8 + phase) * unit * 0.03;
    return at.multiplyScalar(1 - zk / far).setZ(zk);
  });
  const end = Math.min(1, part) * STEM;
  vine.paths = [{ pts: pts.flatMap(arr), born: pts.map((_, k) => (k / STEPS) * end), depth: 0, segs: 90, thick: plant * between(0.5, 2.4, mix(turn, 6)) }];
  const count = 2 + Math.floor(mix(turn, 7) * (LEAVES - 1)), big = between(0.3, 2.3, mix(turn, 8));
  vine.leaves = Array.from({ length: LEAVES }, (_, i): VineOrgan => {
    const at = 0.1 + (0.8 * (i + 0.5 * mix(turn * 3 + i, 9))) / count; // along a full stem
    const there = i < count && at < part, k = there ? THREE.MathUtils.clamp(Math.round((STEPS * at) / part), 1, STEPS - 1) : 1, s = (i + turn) % 2 ? 1 : -1;
    const along = pts[k + 1].clone().sub(pts[k - 1]).normalize();
    return {
      p: arr(pts[k]), n: [0, 0.2, 1], d: arr(new THREE.Vector3(-along.y * s, along.x * s, 0.25).addScaledVector(along, 0.2 + mix(turn + i * 2, 10)).normalize()),
      born: there ? at * STEM + 0.01 : 9, size: plant * THREE.MathUtils.clamp(big * between(0.45, 1.8, mix(turn * 5 + i, 11)), 0.18, 2.8),
    };
  });
  p.up = pts[STEPS].clone().sub(pts[STEPS - 8]).setZ(0).normalize();
  vine.flowers = [{ p: arr(pts[STEPS]), n: arr(new THREE.Vector3(p.up.x * 0.35, p.up.y * 0.35 - 0.5, 1).normalize()), d: [0, 1, 0], born: end + 0.02, open: 0.66, size: plant * between(0.35, 1.7, mix(turn, 12)) }];
  vine.gone = 0;
  return end;
}

function Trail({ onMove }: { onMove: () => void }) {
  const { camera, size, gl } = useThree();
  const [plants, setPlants] = useState<Plant[] | null>(null);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const [count, setCount] = useState(1), more = useRef(0); // how many are built
  const made = useRef<boolean[]>([]), prep = useRef<{ i: number; made: () => boolean; drawn?: () => boolean } | null>(null), dark = useRef<ReturnType<typeof unseen> | null>(null);
  useEffect(() => () => { dark.current?.dispose(); dark.current = null; }, []);
  const clock = useRef(0), frames = useRef(0), turn = useRef(0), unit = useRef(1);
  const line = useRef<THREE.Vector3[]>([]), moved = useRef(0), fresh = useRef(false), held = useRef<Plant | null>(null);
  const ray = useMemo(() => new THREE.Raycaster(), []);

  useEffect(() => {
    const flat = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), at = new THREE.Vector3(), ndc = new THREE.Vector2();
    const move = (e: PointerEvent) => {
      const box = gl.domElement.getBoundingClientRect(); // not always the whole window (the #motion page)
      ray.setFromCamera(ndc.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
      if (!ray.ray.intersectPlane(flat, at)) return;
      const l = line.current, end = l[l.length - 1];
      // a jump (the mouse came back from outside, or the next finger): a new line
      if (end && end.distanceTo(at) > unit.current * 0.35) { l.length = 0; held.current = null; }
      else if (end && end.distanceTo(at) < unit.current * 0.006) return;
      l.push(at.clone());
      moved.current = clock.current;
      fresh.current = true;
      onMove();
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [camera, ray, gl, onMove]);

  /** A plant that is free to grow along a new line; if that was the last one, the oldest makes room for the next. */
  const take = () => {
    const there = plants!.slice(0, count), i = there.findIndex((p, k) => !p.on && made.current[k]);
    if (count === POOL && there.filter((p) => !p.on).length < 2) {
      const old = plants!.filter((p) => p.on && !p.hurry && p !== held.current).sort((a, b) => a.age - b.age)[0];
      if (old && !plants!.some((p) => p.hurry)) old.hurry = true;
    }
    if (i < 0) return null;
    const p = plants![i];
    Object.assign(p, { on: true, turn: turn.current++, grown: 0, tip: 0, stood: 0, gone: 0, hurry: false, age: clock.current, last: -1, redo: true });
    if (groups.current[i]) groups.current[i]!.visible = true;
    return p;
  };

  useFrame(({ scene }, dt) => {
    if (!plants) {
      if (++frames.current < FIRST_AT) return; // the letters first
      const cam = camera as THREE.PerspectiveCamera, h = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.position.length();
      unit.current = h;
      const head = HEAD * h * Math.min(1, size.width / size.height);
      const spec = PLANT.spec as unknown as PlantSpec; // the owner's first "6"; the flower in the row has changed since (2026-12-14)
      setPlants(Array.from({ length: POOL }, (_, i) => {
        const vine: VineSkeleton = { paths: [], leaves: [], flowers: [] };
        const p: Plant = { vine, up: new THREE.Vector3(), turn: i, spec: climber(variant(spec, i), vine, { head, leaf: head * 1.05, stem: head * 0.045 }), driver: { day: 0 }, on: false, grown: 0, tip: 0, stood: 0, gone: 0, hurry: false, age: 0, last: -1, redo: false };
        lay(p, [0, 1, 2, 3].map((k) => new THREE.Vector3(0, k * 0.1 * h, 0)), h, cam.position.length());
        return p;
      }));
      return;
    }
    // only what grows is drawn (a plant of specks costs the graphics card as much as a grown one). The word doesn't wait for the
    // plants (owner, 2026-12-15: "the animation has to start as soon as one comes in"): each is made ready unseen meanwhile, its
    // shaders first, then drawn once where nobody looks, and takes part from then on
    const next = prep.current, g = groups.current[next?.i ?? made.current.length];
    if (!next) { if (g && made.current.length < count) prep.current = { i: made.current.length, made: makeShaders(gl, scene, camera, g) }; }
    else if (g && next.made()) {
      g.visible = true; // only for the unseen picture
      next.drawn ??= drawInSteps(gl, g, () => (dark.current ??= unseen()).draw(gl, scene, camera));
      const done = next.drawn();
      g.visible = false;
      if (done) { made.current[next.i] = true; prep.current = null; if (next.i === POOL - 1) { dark.current?.dispose(); dark.current = null; } }
    }
    if (count < POOL && made.current.length === count && (more.current += dt) > MORE) { more.current = 0; setCount(count + 1); }
    const step = Math.min(dt, 0.1), now = (clock.current += step), h = unit.current, l = line.current, tune = titleTune(), far = camera.position.length();
    if (still() && !turn.current && made.current[0]) { // no motion wanted: one plant stands there
      const p = take()!;
      lay(p, [[-0.5, -0.5], [-0.38, -0.3], [-0.34, -0.15], [-0.25, -0.02], [-0.2, 0.1]].map(([x, y]) => new THREE.Vector3(x * h, y * h, 0)), h, far);
      p.grown = 1;
    }
    if (!still()) {
      const len = lengthOf(l);
      if (!held.current && len > FIRST * h && l.length >= 4 && now - moved.current < 0.3) { held.current = take(); fresh.current = true; }
      const p = held.current;
      if (p && fresh.current && l.length >= 4) { p.tip = lay(p, l, h, far); p.redo = true; fresh.current = false; }
      // the stem is done: full length, or the mouse rests. The next one grows on from here
      if (p ? len >= tune.stem * h || (len > SHORT * h && now - moved.current > 0.15) : false) { held.current = null; l.splice(0, l.length - 1); }
      if (!p) while (l.length > 4 && lengthOf(l) > SHORT * h) l.shift(); // none free: keep the newest stretch
    }
    plants.forEach((p, i) => {
      if (!p.on) return;
      if (!still()) {
        if (p.hurry || p.stood >= tune.stay) p.gone = Math.min(1, p.gone + step / (p.hurry ? HURRY : tune.leave));
        else if (p.grown < p.tip - 0.002) p.grown += (p.tip - p.grown) * (1 - Math.exp(-step * tune.follow));
        else if (p === held.current) { /* waits for the hand */ }
        else if (p.grown < 1) p.grown = Math.min(1, p.grown + step / tune.grow);
        else p.stood += step;
      }
      const off = p.gone, rise = 0.03 * THREE.MathUtils.smoothstep(p.grown, 0.4, 1) + 0.12 * off * off; // always on its way up
      const g = groups.current[i];
      if (g) { g.position.set(p.up.x * rise * h * 0.5, Math.abs(p.up.y * 0.5 + 0.5) * rise * h, 0); g.rotation.z = p === held.current ? 0 : Math.sin((now - p.age) * 0.5) * 0.012; }
      const day = p.grown * VINE_DAYS, state = off >= 1 ? -2 : day + off * 1000;
      if (p.redo || Math.abs(state - p.last) >= 0.05) {
        p.last = state;
        p.redo = false;
        p.vine.gone = off;
        // a day of its own for every state, so the plant is drawn again (also when only its line got longer)
        const d = off >= 1 ? 0 : day + off * 0.5 + (p.driver.day === day ? 1e-4 : 0);
        if (p.driver.apply) flushSync(() => p.driver.apply!(d));
        p.driver.day = d;
      }
      if (off >= 1) { p.on = false; if (g) g.visible = false; }
    });
  });
  return <>{plants?.slice(0, count).map((p, i) => <group key={i} visible={false} ref={(g) => { groups.current[i] = g; }}><PlantView spec={p.spec} driver={p.driver} /></group>)}</>;
}

const SKIP = 0.9; // s: the beginning of the entrance, in which nothing can be seen yet, is left out (owner, 2026-12-15)
/** The word: lit inside and out, its aura bending away into the haze (glowWord.ts). */
function Word({ font }: { font: string }) {
  const { field, mat } = useMemo(() => { const field = wordField("Phytopia", font); return { field, mat: glowMaterial(field) }; }, [font]);
  useEffect(() => () => { mat.dispose(); field.texture.dispose(); field.ink.dispose(); field.fog.dispose(); }, [mat, field]);
  const tune = useTitleTune();
  const since = useRef(SKIP), round = useRef(entrance);
  useFrame((_, dt) => {
    const u = mat.uniforms, t = titleTune();
    tuneWord(mat, t);
    if (round.current !== entrance) { round.current = entrance; since.current = SKIP; }
    if (!still()) { u.uT.value += dt * t.speed; since.current += Math.min(dt, 0.1); } // the plants being built doesn't swallow it
    const x = still() ? 1 : THREE.MathUtils.clamp((since.current - t.enterDelay) / Math.max(0.05, t.enterTime), 0, 1);
    u.uIn.value = t.enter === 1 ? x : x * x * (3 - 2 * x); // slow in, slow out; written letters each have their own
  });
  const { camera, size } = useThree();
  const view = 2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)) * distanceFor(size); // height of the view, m
  const k = (view * (size.width / size.height) * (size.width < size.height ? Math.min(0.95, tune.size * TALL) : tune.size)) / field.word;
  return <mesh material={mat} scale={k}><planeGeometry args={[field.w + SHEET * 2, field.h + SHEET * 2]} /></mesh>;
}

/** The whole title plays at 15 pictures a second (owner, 2026-12-13), like stop motion. */
const FPS = 15;
function Beat() {
  const advance = useThree((s) => s.advance);
  useEffect(() => {
    const t0 = performance.now();
    let frame = 0, last = -1;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const n = Math.floor(((now - t0) / 1000) * FPS);
      if (n !== last) { last = n; advance((now - t0) / 1000); }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [advance]);
  return null;
}

/** The screen is shown as soon as the word is drawn, whatever else is still being made. */
function Shown() {
  const [turn] = useState(loadTurn), n = useRef(0);
  useFrame(() => { if (++n.current === 2) sceneDone(turn); });
  return null;
}

/** Film grain over the whole picture, drawn last: fine, faint specks that change slowly, and a thin
 *  veil that takes the plastic shine off the plants. */
function Grain() {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { uT: { value: 0 }, uPx: { value: 1 }, uGrain: { value: 0.2 } },
    vertexShader: "void main() { gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform float uT, uPx, uGrain;
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        // two patterns, one fading into the other: it simmers, it doesn't jump
        vec2 p = floor(gl_FragCoord.xy / uPx * 1.5);
        float k = floor(uT), f = smoothstep(0.0, 1.0, uT - k);
        float g = mix(h(p + k * 17.0), h(p + k * 17.0 + 17.0), f) - 0.5;
        g /= sqrt(f * f + (1.0 - f) * (1.0 - f)); // as strong halfway between two as at each
        float a = abs(g) * uGrain, veil = min(0.04, uGrain * 0.2);
        vec3 c = g > 0.0 ? vec3(0.97, 0.98, 1.0) : vec3(0.2, 0.18, 0.25);
        gl_FragColor = vec4(mix(c, vec3(0.8, 0.83, 0.9), veil / (a + veil)), a + veil);
      }`,
  }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ clock, gl }) => {
    mat.uniforms.uPx.value = gl.getPixelRatio();
    mat.uniforms.uGrain.value = titleTune().grain;
    mat.uniforms.uT.value = still() ? 0 : (clock.elapsedTime * 3) % 64;
  });
  return <mesh material={mat} renderOrder={999} frustumCulled={false}><planeGeometry /></mesh>;
}

/** `demo`: on the #motion page, where a click starts nothing. */
export function Title2({ font, demo }: { font: string; demo?: boolean }) {
  const [moved, setMoved] = useState(false);
  const onMove = useMemo(() => () => setMoved(true), []);
  useLayoutEffect(() => { WITHER_UI.value = 1; return () => { WITHER_UI.value = 0; }; }, []); // withers in the interface's colors
  return (
    <button type="button" className="pl-title-screen two" onClick={() => { if (!demo) usePlay.getState().go("construct"); }}>
      <h1>Phytopia</h1>
      <Canvas frameloop="never" camera={{ fov: FOV, position: [0, 0, 8], near: 0.1, far: 60 }} dpr={[1, 1.5]} aria-hidden>
        <Beat />
        <PageBackground kind="title" always />
        <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
        <Frame sheet={STAGE} fill={FILL} />
        <Word font={font} />
        <Trail onMove={onMove} />
        <Grain />
        {!demo && <Shown />}
      </Canvas>
      <span className="pl-t start" style={{ opacity: moved ? 0 : undefined, transition: "opacity 0.6s ease-in-out" }}>Move, and it grows</span>
    </button>
  );
}
