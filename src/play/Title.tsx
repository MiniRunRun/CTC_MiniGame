// Title screen (owner, 2026-12-13): the word PHYTOPIA in big grotesk letters on silver haze, and three of the player's
// own plants, picked at random on every visit, growing up the letters: each stem winds round a letter's strokes, in
// front of it and behind it, with the plant's own leaves and flowers. The whole screen is the Start button.
//
// The letters are real type drawn on a flat sheet at z = 0 that hides what is behind it; the strokes the stems wind
// round are laid into each glyph's measured box, so they fit whichever font of the stack the browser has. The plants
// are ordinary vines (plant/vineLayout.ts) on a skeleton made here instead of on a garden shape.
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { flushSync } from "react-dom";
import { PlantView, type PlantDriver } from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, type PlantSpec } from "../plant/spec";
import { VINE_DAYS, type VineOrgan, type VinePath, type VineSkeleton } from "../plant/vineLayout";
import { PageBackground } from "./haze";
import { usePlay, type Flower } from "./playStore";

const WORD = "PHYTOPIA";
const FONT = '"ABC Favorit", "Neue Haas Grotesk Display Pro", "Neue Haas Grotesk Text", "Helvetica Neue", Helvetica, Arial, sans-serif';
const CAP = 0.62; // height of the letters in the scene, m (the plants keep their real size beside it)
const TRACK = -0.012; // letter spacing, × the letters' height
const PX = 560; // height of the letters on the sheet, px
const GROW_TIME = 11; // s until everything has grown
const PLANTS = 3;

// ── type ────────────────────────────────────────────────────────────────────────────────────────────────────
interface Glyph { ch: string; x: number; y: number; w: number; h: number } // ink box in the scene, x / y = lower left
interface Sheet { texture: THREE.CanvasTexture; w: number; h: number; weight: number; glyphs: Glyph[]; wordW: number; wordH: number }

/** The word set on one line, or on two when the window is tall: the sheet's picture and every letter's ink box. */
export function setType(rows: string[], leading = 1.14): Sheet {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d")!;
  const font = (px: number) => `500 ${px}px ${FONT}`;
  g.font = font(1000);
  const size = (PX / g.measureText("H").actualBoundingBoxAscent) * 1000; // font size that gives capitals PX high
  g.font = font(size);
  const ink = (ch: string) => { const m = g.measureText(ch); return { l: -m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, up: m.actualBoundingBoxAscent, down: m.actualBoundingBoxDescent }; };
  const stem = ink("I"), weight = stem.r - stem.l;
  const pad = Math.round(PX * 0.04), lead = PX * leading;
  const lines = rows.map((row) => {
    let pen = 0, right = 0;
    const at = [...row].map((ch, i) => {
      const m = ink(ch);
      if (!i) pen = -m.l; // the first letter's ink starts at the margin
      // kerning: the advance of the pair minus the second letter's own
      else pen += g.measureText(row[i - 1] + ch).width - g.measureText(ch).width + TRACK * PX;
      right = pen + m.r;
      return { ch, pen, ...m };
    });
    return { at, right };
  });
  const wordW = Math.max(...lines.map((l) => l.right)), wordH = PX + lead * (rows.length - 1);
  canvas.width = Math.ceil(wordW + pad * 2);
  canvas.height = Math.ceil(wordH + pad * 2);
  g.font = font(size);
  g.fillStyle = "#24141a";
  const k = CAP / PX, cx = canvas.width / 2, cy = canvas.height / 2;
  const glyphs: Glyph[] = [];
  lines.forEach((l, r) => {
    const base = pad + PX + r * lead;
    for (const c of l.at) {
      const x = pad + c.pen;
      g.fillText(c.ch, x, base);
      glyphs.push({ ch: c.ch, x: (x + c.l - cx) * k, y: (cy - base - c.down) * k, w: (c.r - c.l) * k, h: (c.up + c.down) * k });
    }
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, w: canvas.width * k, h: canvas.height * k, weight: weight * k, glyphs, wordW: wordW * k, wordH: wordH * k };
}

/** The middle lines of a letter's strokes, each from where a stem would start (the foot) upward. x, y in the ink box;
 *  `i`, `j` = half a stroke's thickness across and up it. */
function strokes(ch: string, i: number, j: number): [number, number][][] {
  const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, n = 28) =>
    Array.from({ length: n + 1 }, (_, k): [number, number] => {
      const a = ((from + ((to - from) * k) / n) * Math.PI) / 180;
      return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
    });
  switch (ch) {
    case "P": return [[[i, 0], [i, 1 - j], [0.55, 1 - j], ...arc(0.55, (1 - j + 0.46) / 2, 0.45 - i, (1 - j - 0.46) / 2, 90, -90), [i * 2, 0.46]]];
    case "H": return [[[i, 0], [i, 1]], [[1 - i, 0], [1 - i, 1]], [[i * 2, 0.53], [1 - i * 2, 0.53]]];
    case "Y": return [[[0.5, 0], [0.5, 0.4], [i, 1]], [[0.5, 0.42], [1 - i, 1]]];
    case "T": return [[[0.5, 0], [0.5, 1 - j * 2]], [[0.5, 1 - j], [0.02, 1 - j]], [[0.5, 1 - j], [0.98, 1 - j]]];
    case "O": return [arc(0.5, 0.5, 0.5 - i, 0.5 - j, -100, 80, 48), arc(0.5, 0.5, 0.5 - i, 0.5 - j, -80, -260, 48)];
    case "I": return [[[0.5, 0], [0.5, 1]]];
    case "A": return [[[i, 0], [0.5, 0.96]], [[1 - i, 0], [0.5, 0.96]], [[0.27, 0.29], [0.73, 0.29]]];
    default: return [];
  }
}

// ── stems winding round the letters ─────────────────────────────────────────────────────────────────────────
export const rnd = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

function windRound(sheet: Sheet, glyphs: Glyph[]): VineSkeleton {
  const paths: VinePath[] = [], leaves: VineOrgan[] = [], flowers: VineOrgan[] = [];
  const front = new THREE.Vector3(0, 0, 1);
  for (const g of glyphs) strokes(g.ch, sheet.weight / 2 / g.w, sheet.weight / 2 / g.h).forEach((line, s) => {
    const mid = new THREE.CurvePath<THREE.Vector3>();
    const pts = line.map(([x, y]) => new THREE.Vector3(g.x + x * g.w, g.y + y * g.h, 0));
    for (let i = 1; i < pts.length; i++) mid.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
    const len = mid.getLength(), n = Math.max(12, Math.round(len / 0.011));
    const pitch = rnd(0.15, 0.22), spin = Math.random() < 0.5 ? 1 : -1, phase = rnd(0, 6.28);
    const start = s === 0 ? rnd(0, 0.12) : rnd(0.16, 0.32), time = 0.5 * Math.min(1.2, 0.5 + len); // birth, 0 – 1
    const P: THREE.Vector3[] = [], born: number[] = [], out: THREE.Vector3[] = [], along: THREE.Vector3[] = [];
    const t = new THREE.Vector3(), side = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const c = mid.getPointAt(u);
      // the direction over a short stretch, so the stem swings round a corner of the letter instead of jumping
      t.copy(mid.getPointAt(Math.min(1, u + 0.05 / len))).sub(mid.getPointAt(Math.max(0, u - 0.05 / len))).normalize();
      side.set(-t.y, t.x, 0);
      const a = phase + (spin * 2 * Math.PI * u * len) / pitch;
      const r = sheet.weight / 2 + 0.014 + 0.006 * Math.sin(u * len * 23 + phase);
      P.push(c.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(front, Math.sin(a) * 0.04));
      out.push(side.clone().multiplyScalar(Math.cos(a)).addScaledVector(front, Math.sin(a)).normalize());
      along.push(t.clone());
      born.push(start + u * time);
    }
    paths.push({ pts: P.flatMap((v) => v.toArray()), born, depth: 0, segs: Math.min(260, Math.round(n * 0.9)) });
    const arr = (v: THREE.Vector3) => v.toArray() as [number, number, number];
    const step = len / n;
    // leaves: outward from the letter, their faces toward us
    for (let d = rnd(0.02, 0.06); d < len; d += rnd(0.045, 0.085)) {
      const i = Math.min(n, Math.round(d / step));
      if (out[i].z < -0.6) continue; // right behind the letter: nobody would see it
      const dir = out[i].clone().setZ(0.25).addScaledVector(along[i], rnd(0.2, 0.9)).normalize();
      leaves.push({ p: arr(P[i]), n: arr(front.clone().addScaledVector(out[i], 0.3).normalize()), d: arr(dir), born: Math.min(0.92, born[i] + 0.02) });
    }
    // flowers: on the side toward us, and one at the end
    for (let d = rnd(0.08, 0.2); d < len; d += rnd(0.17, 0.3)) {
      let i = Math.min(n, Math.round(d / step));
      while (i < n && out[i].z < 0.5) i++;
      if (out[i].z < 0.3) break;
      flowers.push({ p: arr(P[i].clone().addScaledVector(out[i], 0.012)), n: arr(out[i].clone().addScaledVector(front, 1.1).normalize()), d: [0, 1, 0], born: Math.min(0.9, born[i] + 0.1) });
      d = i * step;
    }
    // side shoots that let go of the letter and curl into the air, a flower at their tip
    for (let d = rnd(0.1, 0.3); d < len - 0.02; d += rnd(0.28, 0.5)) {
      const i = Math.round(d / step);
      const away = out[i].clone().setZ(0).normalize(), reach = rnd(0.07, 0.17), curl = Math.random() < 0.5 ? 1 : -1;
      const Q: number[] = [], B: number[] = [];
      let p = P[i].clone(), a = Math.atan2(away.y, away.x);
      a += Math.atan2(Math.sin(Math.PI / 2 - a), Math.cos(Math.PI / 2 - a)) * 0.35; // a little toward the light
      for (let k = 0; k <= 12; k++) {
        Q.push(p.x, p.y, p.z);
        B.push(Math.min(0.93, born[i] + 0.04 + k * 0.009));
        a += curl * (0.04 + 0.028 * k);
        p = p.clone().add(new THREE.Vector3(Math.cos(a), Math.sin(a), 0.35).multiplyScalar(reach / 12));
      }
      paths.push({ pts: Q, born: B, depth: 1 });
      const tip = new THREE.Vector3(Q[36], Q[37], Q[38]);
      if (Math.random() < 0.6) flowers.push({ p: arr(tip), n: arr(new THREE.Vector3(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 1).normalize()), d: [0, 1, 0], born: Math.min(0.9, B[12] + 0.02) });
      for (const k of [4, 8]) leaves.push({ p: [Q[k * 3], Q[k * 3 + 1], Q[k * 3 + 2]], n: arr(front), d: [Math.cos(a + (k === 4 ? 1 : -1)), Math.sin(a + (k === 4 ? 1 : -1)), 0.3], born: Math.min(0.92, B[k] + 0.02) });
    }
  });
  return { paths, leaves, flowers };
}

/** The plant as it climbs the letters: its own look and proportions, its flowers and leaves scaled to sit beside the
 *  letters (a palm's leaf is longer than the whole word is high, a full double flower would hide two letters). */
export function climber(spec: PlantSpec, vine: VineSkeleton, big?: { head: number; leaf: number; stem: number }): PlantSpec {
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

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How far the growth has come, 0 – 1. Counted in frames shown, not by the clock: building the plants can hold the
 *  first frames up for a second or more, and the growing should start from nothing all the same. */
type Progress = React.RefObject<number>;
const grownDay = (u: number) => u * (2 - u) * VINE_DAYS; // quick at first, then settling
function Grow({ progress }: { progress: Progress }) {
  const wait = useRef(0.4);
  useFrame((_, dt) => {
    if (still()) progress.current = 1;
    else if (wait.current > 0) wait.current -= Math.min(dt, 0.05);
    else progress.current = Math.min(1, progress.current + Math.min(dt, 0.05) / GROW_TIME);
  });
  return null;
}
export function Climber({ spec, progress }: { spec: PlantSpec; progress: Progress }) {
  const driver = useMemo<PlantDriver>(() => ({ day: 0 }), []);
  useFrame(() => {
    const u = progress.current, day = grownDay(u) * 1.1;
    if (day === driver.day || (u < 1 && day - driver.day < 0.05)) return;
    if (driver.apply) flushSync(() => driver.apply!(day));
    else driver.day = day;
  });
  return <PlantView spec={spec} driver={driver} />;
}

/** Keeps the word almost as wide as the window, and lets the view follow the pointer a little, so the depth shows. */
export function Frame({ sheet, fill = { w: 0.93, h: 0.66 } }: { sheet: Pick<Sheet, "wordW" | "wordH">; fill?: { w: number; h: number } }) {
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

export function shuffled<T>(xs: readonly T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Day of growth as the small type on the screen shows it. */
function Counter({ progress }: { progress: Progress }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN(Math.round(grownDay(progress.current))), 80);
    return () => clearInterval(id);
  }, [progress]);
  return <>Day {String(n).padStart(2, "0")}:{VINE_DAYS}</>;
}

export function Title() {
  const [tall, setTall] = useState(() => innerWidth < innerHeight);
  useEffect(() => {
    const on = () => setTall(innerWidth < innerHeight);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  // picked once per visit: the plants, and which letters each one climbs (dealt out in turn, so neighbours differ)
  const picked = useMemo<Flower[]>(() => shuffled(usePlay.getState().flowers).slice(0, PLANTS), []);
  const sheet = useMemo(() => setType(tall ? ["PHYTO", "PIA"] : [WORD]), [tall]);
  useEffect(() => () => sheet.texture.dispose(), [sheet]);
  const specs = useMemo(() => {
    const from = Math.floor(Math.random() * 3);
    return picked.map((f, i) => climber(f.spec, windRound(sheet, sheet.glyphs.filter((_, k) => (k + from) % picked.length === i))));
  }, [picked, sheet]);
  const progress = useRef(0);
  return (
    <button type="button" className="pl-title-screen" onClick={() => usePlay.getState().go("construct")}>
      <h1>Phytopia</h1>
      <Canvas key={tall ? "tall" : "wide"} camera={{ fov: 24, position: [0, 0, 8], near: 0.1, far: 60 }} dpr={[1, 2]} aria-hidden>
        <PageBackground kind="title" drift />
        <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
        <mesh>
          <planeGeometry args={[sheet.w, sheet.h]} />
          <meshBasicMaterial map={sheet.texture} alphaTest={0.02} alphaToCoverage toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        {specs.map((s, i) => <Climber key={picked[i].id} spec={s} progress={progress} />)}
        <Grow progress={progress} />
        <Frame sheet={sheet} />
      </Canvas>
      <span className="pl-t tl">Phytopia<br />A garden you draw, then grow</span>
      <span className="pl-t tr"><i>Construct</i><i>Plant</i><i>Grow</i></span>
      <span className="pl-t bl">Growing now<br />{picked.map((f) => f.name).join(", ")}</span>
      <span className="pl-t br"><Counter progress={progress} /></span>
      <span className="pl-t start">Click to start</span>
    </button>
  );
}
