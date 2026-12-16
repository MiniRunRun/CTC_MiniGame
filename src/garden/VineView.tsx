// Shapes and vines in the garden (owner, 2026-12-09; reference: VegetationGeneratorThreeJS):
//   Shape tool  click the ground (or a shape, to stack) to place the chosen shape: white, matte, casting shadows
//   Vine tool   drag over the shapes or the ground: the chosen Construct plant grows along the stroke as a vine,
//               branches creeping over the surface and hanging off its edges (vine.ts), drawn with the plant's own
//               stem, leaves and flowers (plant/vineLayout.ts → PlantView, so Lab looks, batching and wind work).
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { flushSync, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { PlantView, type PlantDriver } from "../scene/Plant";
import { gardenPalette, GROUND_HALF, useGarden, worldStroke, type GardenVine } from "./gardenStore";
import { buildScholar } from "./scholar";
import { baseY, buildTube, isDrawn, pathProp, propGeometryOf, propMatrix, propsAround, strokeFrame, type GardenProp } from "./props";
import type { VineJob } from "./vine.worker";
import { VINE_DAYS, type VineSkeleton } from "../plant/vineLayout";
import { lookOf, swayOf } from "../plant/environment";
import { responseOf } from "../plant/response";
import { shapeFx, sunAt, waterAt, windAt } from "./envField";
import { useGroundAt, useGroundKey } from "./terrain";
import { lookOf as shapeLookOf, shapeMaterial, updateWeather, weatherOf } from "./shapeMaterials";
import { GLOW_GREEN, GLOW_OPACITY, glowTexture, snap } from "./brushGlow";
import type { PlantSpec } from "../plant/spec";
import { gardenParts } from "./gardenParts";

// ── vine skeletons, grown in a Web Worker (vine.worker.ts) ─────────────────────────────────────────────────────────
let vineWorker: Worker | null = null;
let nextJob = 1;
const vineJobs = new Map<number, (sk: VineSkeleton) => void>();
/** Last skeleton build time in the worker (ms), for the test harness. */
export const vineStats = { ms: 0 };
function growInWorker(job: Omit<VineJob, "id">): Promise<VineSkeleton> {
  if (!vineWorker) {
    vineWorker = new Worker(new URL("./vine.worker.ts", import.meta.url), { type: "module" });
    vineWorker.onmessage = (e: MessageEvent<{ id: number; sk: VineSkeleton; ms: number }>) => {
      vineStats.ms = e.data.ms;
      vineJobs.get(e.data.id)?.(e.data.sk);
      vineJobs.delete(e.data.id);
    };
  }
  const id = nextJob++;
  return new Promise((done) => {
    vineJobs.set(id, done);
    vineWorker!.postMessage({ id, ...job });
  });
}

/** A new vine grows in on its own over this many seconds (the timeline is there when it is wanted). */
const GROW_IN = 4;

/** The age shown: the timeline's, but a vine drawn just now (born) grows in from nothing, eased, from `start`. */
/** Past this age every vine is fully grown (vineLayout: grown at day / VINE_DAYS × reach ≥ ~1.1, reach ≥ 0.35), so
 *  its day stops there: a grown vine is never laid out again as the garden plays (2026-12-10, lag: 10 vines laid out
 *  every frame took a Let it grow from 34 to 3 frames a second). */
const VINE_FULL = (VINE_DAYS * 1.1) / 0.35;
function shownDay(v: GardenVine, start: number): number {
  const d = Math.min(VINE_FULL, Math.max(0, useGarden.getState().day - v.sowDay));
  if (v.born === undefined || Date.now() - v.born > 60_000) return d;
  const t = Math.min(1, Math.max(0, (Date.now() - Math.max(start, v.born)) / 1000 / GROW_IN));
  const e = t * t * (3 - 2 * t); // slow in, slow out
  return Math.min(d, e * VINE_DAYS);
}

const PICKED_MAT = new THREE.MeshStandardMaterial({ color: "#f2f2f0", roughness: 0.9, emissive: "#2bff5e", emissiveIntensity: 0.25 });

/** Vines being drawn right now (grown live as the stroke goes; VineView Pointer). */
const liveVines = new Set<number>();

/** The value, at most once every `ms` (the last one always comes through). */
function useThrottled<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  const last = useRef(0);
  useEffect(() => {
    if (v === value) return;
    const wait = Math.max(0, last.current + ms - Date.now());
    const t = window.setTimeout(() => { last.current = Date.now(); setV(value); }, wait);
    return () => window.clearTimeout(t);
  }, [value, v, ms]);
  return v;
}

/** The value, but only after it has stayed the same for `ms` (vines regrow once a shape stops moving). */
function useSettled<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    if (v === value) return;
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, v, ms]);
  return v;
}

function Prop({ p, register }: { p: GardenProp; register: (m: THREE.Mesh | null, id: number) => void }) {
  const ref = useRef<THREE.Mesh>(null);
  const gy = useGroundAt(p.x, p.z); // moves up with a mound under it (propMatrix reads the ground)
  useEffect(() => {
    const m = ref.current!;
    propMatrix(p, m.matrix);
    m.matrixWorldNeedsUpdate = true;
    register(m, p.id);
    return () => register(null, p.id);
  }, [p, register, gy]);
  const picked = useGarden((s) => (s.selProp === p.id && s.brush.mode === "prop") || s.pickedProps.includes(p.id));
  const look = shapeLookOf(p.mat, p.type); // shared material system (shapeMaterials.ts)
  // Terrazzo gathers the garden's flower colours into its chips
  const palette = useGarden((s) => (look === "terrazzo" ? gardenPalette(s) : ""));
  // weathering step: days since it was set (shapeMaterials weatherOf); changes only a few times over a run
  const age = useGarden((s) => weatherOf(p.born, s.day));
  // hidden (Shapes off), except while the Shape tool is in hand, to place and edit them
  const hidden = useGarden((s) => s.hideShapes && s.brush.mode !== "prop");
  const down = (e: ThreeEvent<PointerEvent>) => {
    const g = useGarden.getState();
    if (e.button !== 0 || g.brush.mode !== "prop") return;
    e.stopPropagation();
    if (g.editing) return; // Edit picks it: Pointer below
    if (isDrawn(g.propType)) g.drawAt(e.point.x, e.point.y, e.point.z); // draw on this shape
    else g.addProp(e.point.x, e.point.y, e.point.z); // stack on this shape
  };
  return <mesh ref={ref} geometry={propGeometryOf(p)} material={shapeMaterial(look, p.tint ?? null, (p.type === "rock" || p.type === "scholar"), picked, palette ? palette.split(",").map((e) => e.split("=")[1]) : [], age)} matrixAutoUpdate={false} castShadow={look !== "frosted"} receiveShadow onPointerDown={down}
    visible={!hidden} raycast={hidden ? () => null : THREE.Mesh.prototype.raycast} />;
}

/**
 * Pointer work for shapes and vines (DOM events, so a stroke can run over shapes and ground alike):
 *   Plant tool        over a shape the brush sits on its surface (snap); a stroke started there, collected as
 *                     surface points + normals, becomes a new vine (owner, 2026-12-10: Vine merged into Plant)
 *   Plant tool, Edit vines   a click picks the vine whose stroke passes nearest (within 25 cm)
 *   Shape tool, Edit  a click picks a shape; dragging moves it over the ground
 * The picked vine's stroke is shown as a green line.
 */
function Pointer({ targets }: { targets: React.RefObject<Map<number, THREE.Mesh>> }) {
  const { gl, camera } = useThree();
  const line = useMemo(() => {
    const l = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#2bff5e", depthTest: false }));
    l.renderOrder = 20;
    l.frustumCulled = false;
    return l;
  }, []);
  const selVine = useGarden((s) => (s.brush.mode === "vine" || s.brush.mode === "sow" ? s.vines.find((v) => v.id === s.selVine) : undefined));
  // the brush on a shape: the same green glow as on the ground, lying on the surface
  const disc = useMemo(() => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: GLOW_GREEN, map: glowTexture(), transparent: true, opacity: GLOW_OPACITY, toneMapped: false, depthTest: false, depthWrite: false }));
    m.renderOrder = 10;
    m.visible = false;
    m.raycast = () => {};
    return m;
  }, []);
  const selProps = useGarden((s) => (selVine?.host !== undefined ? s.props : null));
  const drawLine = useMemo(
    () => (stroke: number[] | null) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; stroke && i < stroke.length; i += 6) pts.push(new THREE.Vector3(stroke[i] + stroke[i + 3] * 0.01, stroke[i + 1] + stroke[i + 4] * 0.01, stroke[i + 2] + stroke[i + 5] * 0.01));
      line.geometry.setFromPoints(pts);
    },
    [line],
  );
  useEffect(() => drawLine(selVine ? worldStroke(selVine, selProps ?? []) : null), [selVine, selProps, drawLine]);
  useEffect(() => {
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), nm = new THREE.Matrix3();
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    let stroke: number[] | null = null;
    let strokeObj: THREE.Object3D | null = null;
    let liveId: number | null = null;
    let drag: { id: number; dx: number; dz: number; plane: THREE.Plane } | null = null;
    const aim = (e: PointerEvent) => {
      const r = gl.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
    };
    const hit = (e: PointerEvent) => {
      aim(e);
      const h = ray.intersectObjects([...targets.current!.values()], false)[0];
      if (h?.face) {
        nm.getNormalMatrix(h.object.matrixWorld);
        const n = h.face.normal.clone().applyMatrix3(nm).normalize();
        return { s: [h.point.x, h.point.y, h.point.z, n.x, n.y, n.z], obj: h.object };
      }
      const p = ray.ray.intersectPlane(ground, new THREE.Vector3());
      return p ? { s: [p.x, 0, p.z, 0, 1, 0], obj: null } : null;
    };
    const z = new THREE.Vector3(0, 0, 1);
    const showSnap = (e: PointerEvent | null) => {
      const g = useGarden.getState();
      const h = e && g.brush.mode === "sow" && !g.editing ? hit(e) : null;
      snap.on = !!h?.obj;
      disc.visible = snap.on;
      if (!h?.obj) return;
      const n = new THREE.Vector3(h.s[3], h.s[4], h.s[5]);
      disc.position.set(h.s[0], h.s[1], h.s[2]).addScaledVector(n, 0.01);
      disc.quaternion.setFromUnitVectors(z, n);
      disc.scale.setScalar(g.brush.radius);
    };
    const down = (e: PointerEvent) => {
      const g = useGarden.getState();
      if (e.button !== 0) return;
      const mode = g.brush.mode;
      if (mode !== "vine" && mode !== "prop" && mode !== "sow") return;
      const h = hit(e);
      // Plant brush: only a stroke that starts on a shape is a vine (or a click while editing vines); else it sows
      if (mode === "sow" && !g.editing && !h?.obj) return;
      if (mode === "prop") {
        if (!g.editing) return;
        const id = h?.obj ? [...targets.current!.entries()].find(([, m]) => m === h.obj)?.[0] : undefined;
        useGarden.setState({ selProp: id ?? null });
        const p = id !== undefined ? g.props.find((q) => q.id === id) : undefined;
        if (p && h) drag = { id: p.id, dx: p.x - h.s[0], dz: p.z - h.s[2], plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -h.s[1]) };
        return;
      }
      if (!h) return;
      if (g.editing) {
        // pick the vine whose stroke passes nearest the click
        let best: number | null = null, bd = 0.25 ** 2;
        for (const v of g.vines) {
          const st = worldStroke(v, g.props);
          for (let i = 0; i < st.length; i += 6) {
            const d = (st[i] - h.s[0]) ** 2 + (st[i + 1] - h.s[1]) ** 2 + (st[i + 2] - h.s[2]) ** 2;
            if (d < bd) { bd = d; best = v.id; }
          }
        }
        useGarden.setState({ selVine: best });
        return;
      }
      stroke = [...h.s];
      strokeObj = h.obj;
      drawLine(stroke);
    };
    const move = (e: PointerEvent) => {
      if (e.target === gl.domElement) showSnap(e);
      else if (snap.on) showSnap(null);
      if (drag) {
        aim(e);
        const p = ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
        if (p) useGarden.getState().updateProp(drag.id, { x: p.x + drag.dx, z: p.z + drag.dz });
        return;
      }
      if (!stroke) return;
      // strictly on the shapes (owner, 2026-12-10): off a shape the pen lifts (no point on the ground far behind);
      // a jump to another shape ends this vine and starts the next one there
      const h = hit(e);
      if (!h?.obj) return;
      const n = stroke.length;
      const d = Math.hypot(h.s[0] - stroke[n - 6], h.s[1] - stroke[n - 5], h.s[2] - stroke[n - 4]);
      if (d < 0.015) return;
      const jumped = h.obj !== strokeObj && d > 0.1;
      strokeObj = h.obj;
      if (jumped) {
        stroke = [...h.s];
        liveId = null;
      } else stroke.push(...h.s);
      // the vine shows up as it is drawn (owner, 2026-12-10): made at 3 points, then grown longer with the stroke
      const g = useGarden.getState();
      if (stroke.length >= 18) {
        if (liveId === null) { liveId = g.addVine(stroke, true); liveVines.add(liveId); }
        else g.extendVine(liveId, stroke);
      }
      drawLine(stroke);
    };
    const up = () => {
      drag = null;
      if (!stroke) return;
      stroke = null;
      liveVines.clear();
      liveId = null;
      useGarden.setState({ vines: [...useGarden.getState().vines] }); // the drawn vines leave live mode
      drawLine(null);
    };
    const el = gl.domElement;
    const leave = () => showSnap(null);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerleave", leave);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerleave", leave);
      window.removeEventListener("pointermove", move);
      snap.on = false;
      window.removeEventListener("pointerup", up);
    };
  }, [gl, camera, targets, drawLine, disc]);
  return (
    <>
      <primitive object={line} />
      <primitive object={disc} />
    </>
  );
}

/** One vine: its skeleton (regrown when the shapes change) laid out by PlantView on the garden day. */
function Vine({ v }: { v: GardenVine }) {
  // A vine on a shape grows in the shape's own frame and is drawn inside its transform (props.ts strokeFrame), so
  // moving or turning the shape carries it live with nothing rebuilt: the batch reads each plant's matrix every
  // frame. It regrows (once things settle, 250 ms; a skeleton takes ~80 ms) only when something changes as seen
  // from the shape: its size or height, another shape around it, the vine's own settings.
  const host = useGarden((s) => (v.host !== undefined ? s.props.find((p) => p.id === v.host) : undefined));
  const props = useGarden((s) => s.props);
  // the ground under the shapes (a mound raises them; propsAround and baseY read it): redo when it changes
  const groundKey = useGroundKey();
  const around = useMemo(() => (host ? propsAround(props, host) : props), [props, host, groundKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = useMemo(
    () => JSON.stringify([host ? baseY(host) : 0, around.map((p) => [p.type, p.size, p.rot, p.x, p.y, p.z, p.thick ?? 0, p.path?.length ?? 0].map((n) => (typeof n === "number" ? Math.round(n * 1000) : n)))]),
    [around, host],
  );
  // The environment shapes vines as it shapes plants (owner, 2026-12-10), sampled where the vine is (its shape, or the
  // middle of its stroke) with the local Sun / Water brushes. Water: longer branches, thicker stems, bigger leaves.
  // Sun: more branches, leaves and flowers, flowers bigger, more open and turned to the sun. Sizes are laid out
  // every time (no regrow); how long and full it is changes the skeleton, regrown in the worker once things settle.
  const env = useGarden((s) => s.env);
  const at = useMemo(() => {
    if (host) return [host.x, host.z];
    const m = Math.floor(v.stroke.length / 12) * 6;
    return [v.stroke[m], v.stroke[m + 2]];
  }, [host, v.stroke]);
  const localSun = useGarden((s) => Math.round(sunAt(s.field, at[0], at[1])));
  const localWater = useGarden((s) => Math.round(waterAt(s.field, at[0], at[1])));
  const resp = useMemo(() => responseOf(v.spec), [v.spec]);
  // in steps, as for plants (GardenView): exact painted wind gives every vine its own materials, outside the batch
  const localWind = useGarden((s) => Math.round(windAt(s.env, s.field, at[0], at[1]).wind / 10) * 10);
  const localWindDir = useGarden((s) => (Math.round(windAt(s.env, s.field, at[0], at[1]).windDir / 30) * 30) % 360);
  const here = useMemo(() => ({ ...env, wind: localWind, windDir: localWindDir }), [env, localWind, localWindDir]);
  const look = useMemo(() => lookOf(here, host?.rot ?? 0, { sun: localSun, water: localWater }, resp), [here, host?.rot, localSun, localWater, resp]);
  // The skeleton grows from the vine's own settings only, so its form stays when Sun / Water change (owner,
  // 2026-12-10: "the form changes when I use Sun and Water"); the environment decides how far along it is and how
  // full and big its leaves and flowers are (vineLayout).
  const options = v.options;
  // while it is being drawn it regrows as the stroke grows (at most every 90 ms), else once things settle
  const live = liveVines.has(v.id);
  const settledKey = useSettled(key + JSON.stringify(options), live ? 0 : 250);
  const throttled = useThrottled(v, 90);
  const settled = useSettled(v, 250);
  const grown = live ? throttled : settled;
  // grown in the worker; the old skeleton stays up until the new one arrives, so nothing blinks
  const [skeleton, setSkeleton] = useState<VineSkeleton | null>(null);
  const jobN = useRef(0), shownN = useRef(0), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    const job = host
      ? { stroke: strokeFrame(grown.stroke, host, "metres"), props: around, seed: grown.seed, options, groundY: -baseY(host) }
      : { stroke: grown.stroke, props: around, seed: grown.seed, options, groundY: 0 };
    // the newest job's skeleton wins; an older one arriving late is still shown if nothing newer has come (so a
    // vine drawn faster than it grows keeps showing up)
    const job_n = ++jobN.current;
    growInWorker(job).then((sk) => {
      if (!alive.current || job_n < shownN.current) return;
      shownN.current = job_n;
      setSkeleton(sk);
    });
  }, [grown, settledKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // the grow-in clock starts when its first skeleton arrives (not at the stroke), so it starts from nothing
  const grownAt = useRef(0);
  if (skeleton && !grownAt.current) grownAt.current = Date.now();
  const driver = useMemo<PlantDriver>(() => ({ day: shownDay(v, Date.now()) }), [v.sowDay]); // eslint-disable-line react-hooks/exhaustive-deps
  const wind = swayOf(here) * resp.flex;
  const spec = useMemo<PlantSpec>(
    () => ({
      ...grown.spec,
      parts: gardenParts(grown.spec.parts), // the garden's detail caps, as for plants (2026-12-10, lag)
      vine: skeleton ?? undefined,
      look,
      plantAnimation: { ...grown.spec.plantAnimation, wind: wind * 0.5, windDir: here.windDir },
      growth: { ...grown.spec.growth, on: true, auto: false, day: driver.day, underground: false },
    }),
    [grown.spec, skeleton, look, wind, here.windDir, driver],
  );
  useFrame(() => {
    const d = shownDay(v, grownAt.current);
    // while it grows in by hand, smoothly; as the garden plays, every half day (a vine's layout is costly)
    const growingIn = v.born !== undefined && Date.now() - v.born < 60_000;
    if (Math.abs(d - driver.day) < (growingIn ? 0.03 : 0.5) && !(d === VINE_FULL && driver.day !== d)) return;
    if (driver.apply) flushSync(() => driver.apply!(d));
    else driver.day = d;
  });
  if (!skeleton) return null;
  const view = <PlantView spec={spec} driver={driver} />;
  return host ? <group position={[host.x, baseY(host), host.z]} rotation={[0, host.rot, 0]}>{view}</group> : view;
}

/** Vines; drawn inside the garden's batch provider (GardenView Plants), so their parts batch with the plants. */
export function Vines() {
  const vines = useGarden((s) => s.vines);
  const day = useGarden((s) => Math.floor(s.day));
  return <>{vines.filter((v) => day >= v.sowDay - 1).map((v) => <Vine key={v.id} v={v} />)}</>;
}

/** The shapes, and the stroke being drawn. */
export default function Props() {
  const props = useGarden((s) => s.props);
  // weathering inputs shared by every shape: soil water (with what shapes keep) and the sun's side
  const field = useGarden((s) => s.field), fieldV = useGarden((s) => s.field.v), sunDir = useGarden((s) => s.env.sunDir);
  useEffect(() => updateWeather(field.water, shapeFx.any ? shapeFx.water : null, sunDir, GROUND_HALF), [field, fieldV, sunDir, props]);
  const targets = useRef(new Map<number, THREE.Mesh>());
  const register = useMemo(() => (m: THREE.Mesh | null, id: number) => { if (m) targets.current.set(id, m); else targets.current.delete(id); }, []);
  return (
    <>
      {props.map((p) => <Prop key={p.id} p={p} register={register} />)}
      <DrawPreview />
      <Pointer targets={targets} />
      <PickedVines />
    </>
  );
}

/** The vines picked with Select: their strokes as green lines, like the picked vine of Edit vines. */
function PickedVines() {
  const picked = useGarden((s) => s.pickedVines), vines = useGarden((s) => s.vines), props = useGarden((s) => s.props);
  const lines = useMemo(() => {
    const l = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#2bff5e", depthTest: false }));
    l.renderOrder = 20;
    l.frustumCulled = false;
    return l;
  }, []);
  useEffect(() => {
    const pts: THREE.Vector3[] = [];
    for (const v of vines) {
      if (!picked.includes(v.id)) continue;
      const st = worldStroke(v, props);
      for (let i = 6; i < st.length; i += 6) pts.push(new THREE.Vector3(st[i - 6], st[i - 5] + 0.01, st[i - 4]), new THREE.Vector3(st[i], st[i + 1] + 0.01, st[i + 2]));
    }
    lines.geometry.dispose();
    lines.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    lines.visible = pts.length > 0;
  }, [picked, vines, props, lines]);
  useEffect(() => () => { lines.geometry.dispose(); (lines.material as THREE.Material).dispose(); }, [lines]);
  return <primitive object={lines} />;
}

/** The tube or the scholar's rock (coarser) being drawn (Shape → Draw), as it will be when the pointer lets go. */
function DrawPreview() {
  const drawing = useGarden((s) => s.drawing);
  const thick = useGarden((s) => s.tubeThick);
  const rise = useGarden((s) => s.tubeRise);
  const rock = useGarden((s) => (s.propType === "scholar" ? s.rockThick : 0));
  const shown = useMemo(() => {
    const made = drawing && (rock ? pathProp(drawing, rock, 0, "scholar") : pathProp(drawing, thick, rise));
    return made && made.path ? { geo: rock ? buildScholar(made.path, rock, made.seed!, true) : buildTube(made.path, thick), x: made.x, z: made.z } : null;
  }, [drawing, thick, rise, rock]);
  useEffect(() => () => shown?.geo.dispose(), [shown]);
  if (!shown) return null;
  return <mesh geometry={shown.geo} position={[shown.x, 0, shown.z]} material={PICKED_MAT} raycast={() => null} />;
}
