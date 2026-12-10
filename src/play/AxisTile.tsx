// Editor's XYZ tile (owner, 2026-12-09): a view gizmo for the editor camera.
//   At rest: six grey dots, the two ends of each axis as the camera sees them.
//   Press and drag on the tile (or orbit the 3D view): lines grow from the middle out to the dots, the axes are
//   labelled X / Y / Z and shaded by depth (nearer = darker). Dragging the tile orbits the camera.
// Z is drawn as the vertical axis (world up), Y as depth, like CAD tools.
import { useEffect, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

type Orbit = {
  enableRotate: boolean; target: THREE.Vector3;
  getAzimuthalAngle(): number; getPolarAngle(): number;
  setAzimuthalAngle(a: number): void; setPolarAngle(a: number): void; update(): void;
  addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void;
};
const view: { camera?: THREE.Camera; controls?: Orbit } = {};

/** Put inside the editor's <Canvas>: shares its camera and OrbitControls (makeDefault) with the tile. */
export function ViewBridge() {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as Orbit | null;
  useEffect(() => {
    view.camera = camera;
    view.controls = controls ?? undefined;
    return () => { view.camera = undefined; view.controls = undefined; };
  }, [camera, controls]);
  return null;
}

const AXES = [
  { name: "X", v: new THREE.Vector3(1, 0, 0) },
  { name: "Y", v: new THREE.Vector3(0, 0, -1) },
  { name: "Z", v: new THREE.Vector3(0, 1, 0) },
];
const W = 131, H = 135, CX = W / 2, CY = H / 2, R = 42;
const shade = (depth: number) => { // depth −1 (far) … 1 (near) → light … dark grey
  const t = (depth + 1) / 2;
  const c = Math.round(236 - t * 66);
  return `rgb(${c},${c},${c})`;
};

export function AxisTile() {
  const [q, setQ] = useState(() => new THREE.Quaternion());
  const [held, setHeld] = useState(false);     // dragging the tile
  const [orbiting, setOrbiting] = useState(false); // orbiting the 3D view
  const drag = useRef<{ x: number; y: number } | null>(null);

  // Follow the camera (only re-render when it actually turns); listen to the view's own orbiting too.
  useEffect(() => {
    let id = 0, last = "", bound: Orbit | undefined;
    const on = () => setOrbiting(true), off = () => setOrbiting(false);
    const tick = () => {
      const c = view.camera;
      if (c) {
        const k = c.quaternion.toArray().map((n) => n.toFixed(3)).join();
        if (k !== last) { last = k; setQ(c.quaternion.clone()); }
      }
      if (view.controls !== bound) {
        bound?.removeEventListener("start", on); bound?.removeEventListener("end", off);
        bound = view.controls;
        bound?.addEventListener("start", on); bound?.addEventListener("end", off);
      }
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(id); bound?.removeEventListener("start", on); bound?.removeEventListener("end", off); };
  }, []);

  const inv = q.clone().invert();
  const ends = AXES.map((a) => {
    const p = a.v.clone().applyQuaternion(inv);
    return { name: a.name, x: p.x * R, y: -p.y * R, z: p.z };
  });
  const active = held || orbiting;

  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY };
    setHeld(true);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current, c = view.controls;
    if (!d || !c || !c.enableRotate) return; // the Top view is locked
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    drag.current = { x: e.clientX, y: e.clientY };
    c.setAzimuthalAngle(c.getAzimuthalAngle() - dx * 0.012);
    c.setPolarAngle(Math.min(Math.PI - 0.05, Math.max(0.05, c.getPolarAngle() - dy * 0.012)));
    c.update();
  };
  const up = () => { drag.current = null; setHeld(false); };

  // Draw far things first so near dots sit on top.
  const parts = ends.flatMap((a) => [
    { key: a.name + "+", x: a.x, y: a.y, z: a.z, name: a.name, label: true },
    { key: a.name + "-", x: -a.x, y: -a.y, z: -a.z, name: a.name, label: false },
  ]).sort((m, n) => m.z - n.z);

  return (
    <div className={active ? "ed-tile ed-axes active" : "ed-tile ed-axes"} aria-label="View axes: drag to turn the view"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
        <g transform={`translate(${CX} ${CY})`}>
          {parts.map((p) => (
            <line key={"l" + p.key} x1={0} y1={0} x2={p.x} y2={p.y} pathLength={1} className="ax-line" style={{ stroke: shade(p.z) }} />
          ))}
          {parts.map((p) => (
            <circle key={"c" + p.key} cx={p.x} cy={p.y} r={6.5} className="ax-dot" style={active ? { fill: shade(p.z) } : undefined} />
          ))}
          {parts.filter((p) => p.label).map((p) => {
            const len = Math.hypot(p.x, p.y) || 1;
            return (
              <text key={"t" + p.key} x={p.x + (p.x / len) * 15} y={p.y + (p.y / len) * 15} className="ax-label" style={{ fill: shade(p.z) }}
                textAnchor="middle" dominantBaseline="central">{p.name}</text>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

// ── View switch (owner, 2026-12-10, "care as the picture"): 3D (turn freely) or Top (locked, straight down) ──────
// Top is for planning water and planting in patterns (the professor: irrigation is planned from above; a fixed view
// lets people make pictures). The camera eases there and back (slow in, slow out); 3D returns to where it was.
const TOP_DISTANCE = 10.5; // the whole 8 m bed in view at fov 42
const EASE_MS = 700;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
let saved: { polar: number; azim: number; dist: number } | null = null;
let easing = 0;

function moveCamera(to: { polar: number; azim: number; dist: number }, done?: () => void) {
  const c = view.controls, cam = view.camera;
  if (!c || !cam) return;
  cancelAnimationFrame(easing);
  const off = cam.position.clone().sub(c.target);
  const from = { polar: c.getPolarAngle(), azim: c.getAzimuthalAngle(), dist: off.length() };
  let da = to.azim - from.azim;
  da = ((da + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; // the short way round
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const t0 = performance.now();
  const step = () => {
    const t = still ? 1 : Math.min(1, (performance.now() - t0) / EASE_MS), k = ease(t);
    const sph = new THREE.Spherical(from.dist + (to.dist - from.dist) * k, Math.max(1e-4, from.polar + (to.polar - from.polar) * k), from.azim + da * k);
    cam.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(sph));
    cam.lookAt(c.target);
    c.update();
    if (t < 1) easing = requestAnimationFrame(step);
    else done?.();
  };
  step();
}

/** `auto` (owner, 2026-12-10): while true the view goes to Top on its own (the Sun / Water / Feed / Wind brushes paint
 *  the ground, best seen from above), and back to 3D when it ends, unless the player picked a view in between. */
export function ViewSwitch({ auto = false }: { auto?: boolean }) {
  const [top, setTop] = useState(false);
  const autoTop = useRef(false); // the view is Top because of `auto`, not the player
  useEffect(() => () => { cancelAnimationFrame(easing); if (view.controls) view.controls.enableRotate = true; saved = null; }, []);
  const go = (next: boolean, byAuto = false) => {
    const c = view.controls, cam = view.camera;
    autoTop.current = byAuto && next;
    if (!c || !cam || next === top) return;
    setTop(next);
    if (next) {
      saved = { polar: c.getPolarAngle(), azim: c.getAzimuthalAngle(), dist: cam.position.distanceTo(c.target) };
      c.enableRotate = false;
      moveCamera({ polar: 0, azim: 0, dist: TOP_DISTANCE });
    } else {
      moveCamera(saved ?? { polar: 0.98, azim: 0, dist: 9.8 }, () => { c.enableRotate = true; });
      saved = null;
    }
  };
  useEffect(() => {
    if (auto && !top) go(true, true);
    else if (!auto && top && autoTop.current) go(false, true);
  }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pl-view" role="group" aria-label="View">
      <button type="button" className={top ? "" : "on"} aria-pressed={!top} onClick={() => go(false)}>3D</button>
      <button type="button" className={top ? "on" : ""} aria-pressed={top} onClick={() => go(true)}>Top</button>
    </div>
  );
}
