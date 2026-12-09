// Editor's XYZ tile (owner, 2026-12-09): a view gizmo for the editor camera.
//   At rest: six grey dots, the two ends of each axis as the camera sees them.
//   Press and drag on the tile (or orbit the 3D view): lines grow from the middle out to the dots, the axes are
//   labelled X / Y / Z and shaded by depth (nearer = darker). Dragging the tile orbits the camera.
// Z is drawn as the vertical axis (world up), Y as depth, like CAD tools.
import { useEffect, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

type Orbit = {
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
    if (!d || !c) return;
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
