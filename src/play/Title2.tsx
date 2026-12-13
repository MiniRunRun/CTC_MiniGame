// Second title (owner, 2026-12-13; the first one, Title.tsx, is kept): one small word in the middle that glows and bends
// away into the haze (glowWord.ts). Nothing grows by itself: where the mouse has passed, the owner's plant "6" grows
// along the line it drew, one plant after another, slowly: the stem follows the line, a small bud opens, stays, dries,
// and crumbles away where it stands, from the root toward the flower. Nothing is scaled down. A fine, quiet film grain
// lies over all of it, so plants, word and haze read as one picture. On a touch screen a finger draws the line; a tap
// starts the game.
//
// The plants are built once and take turns, so nothing has to be built while others grow: a turn only gives a plant a
// new line (the vine skeleton is filled in again, always with the same number of parts).
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { flushSync } from "react-dom";
import { PlantView, type PlantDriver } from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, type PlantSpec } from "../plant/spec";
import { VINE_DAYS, type VineOrgan, type VineSkeleton } from "../plant/vineLayout";
import { PageBackground } from "./haze";
import { usePlay } from "./playStore";
import STARTERS from "./starters.json";
import { glowMaterial, wordField } from "./glowWord";
import { climber, Frame, still } from "./Title";

const FOV = 24;
const WORD = 0.32, WORD_TALL = 0.62; // width of the word, × the window (a tall window: a phone)
const STAGE = { wordW: 2.7, wordH: 0.62 }, FILL = { w: 1, h: 0.36 }; // set how far the camera stands (Frame)
const distanceFor = (s: { width: number; height: number }) => Math.max(STAGE.wordW / FILL.w / (s.width / s.height), STAGE.wordH / FILL.h) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
const PLANT = "6"; // the owner's flower (starters.json)
const HEAD = 0.35; // width of a flower, × the window's shorter side
const POOL = 7; // plants at most at a time
const IN = 12, STAY = 1.5, OUT = 12; // s
const STEM = 0.4; // birth (0 – 1) of the end of the stem: it keeps up with the hand, the flower takes its time
const LINE = 0.5, SHORT = 0.16; // length of a stem, and the shortest one if the mouse stops, × the window's height
const STEPS = 60, LEAVES = 7;

interface Plant { vine: VineSkeleton; spec: PlantSpec; driver: PlantDriver; from: number; up: THREE.Vector3; last: number }
const arr = (v: THREE.Vector3) => v.toArray() as [number, number, number];

/** Gives a plant its line: the path the mouse took, smoothed, waving a little over and under the others. */
function lay(vine: VineSkeleton, line: THREE.Vector3[], turn: number, unit: number) {
  const curve = new THREE.CatmullRomCurve3(line.filter((_, i) => i % 3 === 0 || i === line.length - 1), false, "centripetal");
  const z = 0.2 + (turn % 4) * 0.11, phase = turn * 2.4;
  const pts = Array.from({ length: STEPS + 1 }, (_, k) => {
    const u = k / STEPS;
    return curve.getPointAt(u).setZ(z + Math.sin(u * 8 + phase) * unit * 0.05 * (1 - u));
  });
  const born = pts.map((_, k) => (k / STEPS) * STEM);
  vine.paths = [{ pts: pts.flatMap(arr), born, depth: 0, segs: 90 }];
  vine.leaves = Array.from({ length: LEAVES }, (_, i): VineOrgan => {
    const k = Math.round(STEPS * (0.08 + (0.78 * i) / (LEAVES - 1))), s = (i + turn) % 2 ? 1 : -1;
    const along = pts[k + 1].clone().sub(pts[k - 1]).normalize();
    return { p: arr(pts[k]), n: [0, 0.2, 1], d: arr(new THREE.Vector3(-along.y * s, along.x * s, 0.25).addScaledVector(along, 0.7).normalize()), born: born[k] + 0.03 };
  });
  const up = pts[STEPS].clone().sub(pts[STEPS - 8]).setZ(0).normalize();
  vine.flowers = [{ p: arr(pts[STEPS]), n: arr(new THREE.Vector3(up.x * 0.35, up.y * 0.35 - 0.5, 1).normalize()), d: [0, 1, 0], born: 0.34, open: 0.66 }];
  vine.gone = 0;
  return up;
}

function Trail({ onMove }: { onMove: () => void }) {
  const { camera, size } = useThree();
  const [plants, setPlants] = useState<Plant[] | null>(null);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const clock = useRef(0), frames = useRef(0), turn = useRef(0), unit = useRef(1);
  const line = useRef<THREE.Vector3[]>([]), moved = useRef(0);
  const ray = useMemo(() => new THREE.Raycaster(), []);

  useEffect(() => {
    const flat = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), at = new THREE.Vector3(), ndc = new THREE.Vector2();
    const move = (e: PointerEvent) => {
      ray.setFromCamera(ndc.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
      if (!ray.ray.intersectPlane(flat, at)) return;
      const l = line.current, end = l[l.length - 1];
      // a jump (the mouse came back from outside, or the next finger): a new line
      if (end && end.distanceTo(at) > unit.current * 0.35) l.length = 0;
      else if (end && end.distanceTo(at) < unit.current * 0.012) return;
      l.push(at.clone());
      moved.current = clock.current;
      onMove();
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [camera, ray, onMove]);

  const start = (l: THREE.Vector3[]) => {
    const i = plants!.findIndex((p) => p.from < 0);
    if (i < 0 || l.length < 4) return false;
    const p = plants![i];
    p.up = lay(p.vine, l, turn.current++, unit.current);
    p.from = clock.current; p.last = -1;
    if (groups.current[i]) groups.current[i]!.visible = true;
    return true;
  };

  useFrame((_, dt) => {
    if (!plants) {
      if (++frames.current < 3) return; // the letters first
      const cam = camera as THREE.PerspectiveCamera, h = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.position.length();
      unit.current = h;
      const head = HEAD * h * Math.min(1, size.width / size.height);
      const own = usePlay.getState().flowers, stock = STARTERS as unknown as { name: string; spec: PlantSpec }[];
      const spec = (stock.find((f) => f.name === PLANT) ?? own.find((f) => f.name === PLANT) ?? own[0] ?? stock[0])?.spec;
      if (!spec) return;
      setPlants(Array.from({ length: POOL }, (_, i) => {
        const vine: VineSkeleton = { paths: [], leaves: [], flowers: [] };
        const up = lay(vine, [0, 1, 2, 3].map((k) => new THREE.Vector3(0, k * 0.1 * h, 0)), i, h);
        return { vine, up, spec: climber(spec, vine, { head, leaf: head * 1.05, stem: head * 0.045 }), driver: { day: 0 }, from: -1, last: -1 };
      }));
      return;
    }
    // only what grows is drawn (a plant of specks costs the graphics card as much as a grown one); all of them are drawn
    // for a moment at the start, so the card has everything ready when the first one is needed
    if (frames.current < 12 && ++frames.current === 12) plants.forEach((p, i) => { if (p.from < 0 && groups.current[i]) groups.current[i]!.visible = false; });
    const now = (clock.current += Math.min(dt, 0.1)), h = unit.current, l = line.current;
    if (still() && !turn.current) { // no motion wanted: one plant stands there
      start([[-0.5, -0.5], [-0.38, -0.3], [-0.34, -0.15], [-0.25, -0.02], [-0.2, 0.1]].map(([x, y]) => new THREE.Vector3(x * h, y * h, 0)));
    }
    let len = 0;
    for (let i = 1; i < l.length; i++) len += l[i].distanceTo(l[i - 1]);
    if (len > LINE * h || (len > SHORT * h && now - moved.current > 0.25)) {
      if (start(l)) l.splice(0, l.length - 1); // the next one grows on from here
    }
    while (len > LINE * h && l.length > 4) { len -= l[1].distanceTo(l[0]); l.shift(); } // all growing: keep the newest stretch
    plants.forEach((p, i) => {
      if (p.from < 0) return;
      const t = still() ? IN : now - p.from, u = Math.min(1, t / IN), off = THREE.MathUtils.clamp((t - IN - STAY) / OUT, 0, 1);
      const day = u * (1.5 - 0.5 * u) * VINE_DAYS;
      // always on its way up: hardly while it opens, more as it goes
      const rise = 0.03 * THREE.MathUtils.smoothstep(t, IN * 0.4, IN + STAY + OUT) + 0.12 * off * off;
      const g = groups.current[i];
      if (g) { g.position.set(p.up.x * rise * h * 0.5, Math.abs(p.up.y * 0.5 + 0.5) * rise * h, 0); g.rotation.z = Math.sin(now * 0.5 + i * 1.7) * 0.012; }
      const state = off >= 1 ? -2 : day + off * 1000;
      if (Math.abs(state - p.last) >= 0.05) {
        p.last = state;
        p.vine.gone = off;
        const d = off >= 1 ? 0 : day + off * 0.5; // a day of its own for every state, so the plant is drawn again
        if (p.driver.apply) flushSync(() => p.driver.apply!(d));
        else p.driver.day = d;
      }
      if (off >= 1) { p.from = -1; if (g) g.visible = false; }
    });
  });
  return <>{plants?.map((p, i) => <group key={i} ref={(g) => { groups.current[i] = g; }}><PlantView spec={p.spec} driver={p.driver} /></group>)}</>;
}

/** The word: lit inside and out, its aura bending away into the haze (glowWord.ts). */
function Word({ font }: { font: string }) {
  const { field, mat } = useMemo(() => { const field = wordField("Phytopia", font); return { field, mat: glowMaterial(field) }; }, [font]);
  useEffect(() => () => { mat.dispose(); field.texture.dispose(); }, [mat, field]);
  useFrame(({ clock }) => { mat.uniforms.uT.value = still() ? 0 : clock.elapsedTime; });
  const { camera, size } = useThree();
  const view = 2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)) * distanceFor(size); // height of the view, m
  const k = (view * (size.width / size.height) * (size.width < size.height ? WORD_TALL : WORD)) / field.word;
  return <mesh material={mat} scale={k}><planeGeometry args={[field.w, field.h]} /></mesh>;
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

/** Film grain over the whole picture, drawn last: fine, faint specks that change slowly, and a thin
 *  veil that takes the plastic shine off the plants. */
function Grain() {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { uT: { value: 0 }, uPx: { value: 1 } },
    vertexShader: "void main() { gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform float uT, uPx;
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        // two patterns, one fading into the other: it simmers, it doesn't jump
        vec2 p = floor(gl_FragCoord.xy / uPx * 1.5);
        float k = floor(uT), f = smoothstep(0.0, 1.0, uT - k);
        float g = mix(h(p + k * 17.0), h(p + k * 17.0 + 17.0), f) - 0.5;
        g /= sqrt(f * f + (1.0 - f) * (1.0 - f)); // as strong halfway between two as at each
        float a = abs(g) * 0.2, veil = 0.04;
        vec3 c = g > 0.0 ? vec3(0.97, 0.98, 1.0) : vec3(0.2, 0.18, 0.25);
        gl_FragColor = vec4(mix(c, vec3(0.8, 0.83, 0.9), veil / (a + veil)), a + veil);
      }`,
  }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ clock, gl }) => {
    mat.uniforms.uPx.value = gl.getPixelRatio();
    mat.uniforms.uT.value = still() ? 0 : (clock.elapsedTime * 3) % 64;
  });
  return <mesh material={mat} renderOrder={999} frustumCulled={false}><planeGeometry /></mesh>;
}

export function Title2({ font }: { font: string }) {
  const [moved, setMoved] = useState(false);
  const onMove = useMemo(() => () => setMoved(true), []);
  return (
    <button type="button" className="pl-title-screen two" style={{ fontFamily: font }} onClick={() => usePlay.getState().go("construct")}>
      <h1>Phytopia</h1>
      <Canvas frameloop="never" camera={{ fov: FOV, position: [0, 0, 8], near: 0.1, far: 60 }} dpr={[1, 1.5]} aria-hidden>
        <Beat />
        <PageBackground kind="title" drift />
        <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
        <Frame sheet={STAGE} fill={FILL} />
        <Word font={font} />
        <Trail onMove={onMove} />
        <Grain />
      </Canvas>
      <span className="pl-t start">{moved ? "Click to start" : "Move, and it grows"}</span>
    </button>
  );
}
