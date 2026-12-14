// Editor's XYZ tile (owner, 2026-12-09): a view gizmo for the editor camera.
//   At rest: six grey dots, the two ends of each axis as the camera sees them.
//   Press and drag on the tile (or orbit the 3D view): lines grow from the middle out to the dots, the axes are
//   labelled X / Y / Z and shaded by depth (nearer = darker). Dragging the tile orbits the camera.
//   Click a dot (owner, 2026-12-13): the view turns there; that dot becomes a circle with its letter glowing inside. The
//   same happens to a dot under the mouse, and whenever the view looks along an axis. Clicked again: the opposite side.
// Z is drawn as the vertical axis (world up), Y as depth, like CAD tools.
import { useEffect, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

type Orbit = {
  enabled: boolean; enableRotate: boolean; target: THREE.Vector3;
  getAzimuthalAngle(): number; getPolarAngle(): number; minPolarAngle: number; maxPolarAngle: number;
  setAzimuthalAngle(a: number): void; setPolarAngle(a: number): void; update(): void;
  addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void;
};
export const view: { camera?: THREE.Camera; controls?: Orbit } = {};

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
/** Where each end of an axis looks from: the angles of the camera. */
const ENDS: Record<string, { polar: number; azim: number; title: string; set?: ViewId }> = {
  "X+": { polar: Math.PI / 2, azim: Math.PI / 2, title: "Side", set: "side" }, "X-": { polar: Math.PI / 2, azim: -Math.PI / 2, title: "Other side" },
  "Y-": { polar: Math.PI / 2, azim: 0, title: "Front", set: "front" }, "Y+": { polar: Math.PI / 2, azim: Math.PI, title: "Back" },
  "Z+": { polar: 0, azim: 0, title: "Top", set: "top" }, "Z-": { polar: Math.PI, azim: 0, title: "From below" },
};
const ALONG = 0.92; // the view looks along an axis (1 = exactly; the garden's Front and Side stand a little above)
/** `again`: the dot looked from was clicked: the opposite side (in the garden its fixed views let go, like their buttons). */
function look(end: string, again = false) {
  if (again && toSet && ENDS[end].set) return toSet(null);
  if (again) end = end[0] + (end[1] === "+" ? "-" : "+");
  const c = view.controls, cam = view.camera, to = ENDS[end];
  if (!c || !cam) return;
  if (toSet && to.set) return toSet(to.set); // the garden: the same as its Top, Front, Side buttons
  const garden = !!toSet, polar = garden && to.polar === Math.PI / 2 ? 1.2 : Math.min(c.maxPolarAngle, Math.max(c.minPolarAngle, to.polar));
  moveCamera({ polar, azim: to.azim, dist: garden ? 10 : cam.position.distanceTo(c.target) });
}
const W = 131, H = 135, CX = W / 2, CY = H / 2, R = 42;
// depth −1 (far) … 1 (near): light → dark grey, or the look's own two colors (Haze: the blues of its background)
const shade = (depth: number) => `color-mix(in srgb, var(--ax-near, #aaaaaa) ${Math.round((depth + 1) * 50)}%, var(--ax-far, #ececec))`;

export function AxisTile() {
  const [q, setQ] = useState(() => new THREE.Quaternion());
  const [held, setHeld] = useState(false);     // dragging the tile
  const [orbiting, setOrbiting] = useState(false); // orbiting the 3D view
  const [over, setOver] = useState<string | null>(null); // the dot under the mouse
  const clicked = useRef<{ x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; y: number; x0: number; y0: number; dot: string | null; far: boolean } | null>(null);

  // Follow the camera (only re-render when it actually turns); listen to the view's own orbiting too.
  useEffect(() => {
    let id = 0, last = "", bound: Orbit | undefined;
    const on = () => { cancelAnimationFrame(easing); setOrbiting(true); }, off = () => setOrbiting(false);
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
    drag.current = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, dot: (e.target as Element).getAttribute("data-dot"), far: false };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current, c = view.controls;
    if (!d || !c) return;
    if (!d.far) { // a click may shake a little
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return;
      d.far = true;
      cancelAnimationFrame(easing);
      setHeld(true);
    }
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    c.setAzimuthalAngle(c.getAzimuthalAngle() - dx * 0.012);
    c.setPolarAngle(Math.min(Math.PI - 0.05, Math.max(0.05, c.getPolarAngle() - dy * 0.012)));
    c.update();
  };
  // after a click the dots turn under a mouse that stands still: that is no hover, the dot looked from keeps the light
  const hover = (e: React.PointerEvent, key: string) => {
    if (e.pointerType === "touch") return;
    const c = clicked.current;
    if (c && Math.hypot(e.clientX - c.x, e.clientY - c.y) < 4) return;
    clicked.current = null;
    setOver(key);
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    setHeld(false);
    if (!d?.dot || d.far || e.type !== "pointerup") return;
    setOver(null); // it moves away from the mouse now
    clicked.current = { x: e.clientX, y: e.clientY };
    look(d.dot, d.dot === facing);
  };

  // Draw far things first so near dots sit on top.
  const parts = ends.flatMap((a) => [
    { key: a.name + "+", x: a.x, y: a.y, z: a.z, name: a.name, label: true },
    { key: a.name + "-", x: -a.x, y: -a.y, z: -a.z, name: a.name, label: false },
  ]).sort((m, n) => m.z - n.z);
  const front = parts[parts.length - 1], facing = front.z > ALONG ? front.key : null; // looked at along this axis
  const lit = held ? null : over ?? facing;
  // the two ends of the axis looked along lie over each other: only the near one counts
  const hits = facing ? parts.filter((p) => p.name !== facing[0] || p.key === facing) : parts;

  return (
    <div className={active ? "ed-tile ed-axes active" : "ed-tile ed-axes"} aria-label="View axes: drag to turn the view"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
        <g transform={`translate(${CX} ${CY})`}>
          {parts.map((p) => (
            <line key={"l" + p.key} x1={0} y1={0} x2={p.x} y2={p.y} pathLength={1} className="ax-line" style={{ stroke: shade(p.z) }} />
          ))}
          {parts.map((p) => (
            <circle key={"c" + p.key} cx={p.x} cy={p.y} r={6.5} className={lit === p.key ? "ax-dot lit" : "ax-dot"} style={active && lit !== p.key ? { fill: shade(p.z) } : undefined} />
          ))}
          {parts.filter((p) => p.label && p.name !== lit?.[0]).map((p) => {
            const len = Math.hypot(p.x, p.y) || 1;
            return (
              <text key={"t" + p.key} x={p.x + (p.x / len) * 15} y={p.y + (p.y / len) * 15} className="ax-label" style={{ fill: shade(p.z) }}
                textAnchor="middle" dominantBaseline="central">{p.name}</text>
            );
          })}
          {parts.map((p) => <text key={"i" + p.key} x={p.x} y={p.y} className={lit === p.key ? "ax-in lit" : "ax-in"} textAnchor="middle" dominantBaseline="central">{p.name}</text>)}
          {hits.map((p) => (
            <circle key={"h" + p.key} cx={p.x} cy={p.y} r={17} className="ax-hit" data-dot={p.key} role="button" tabIndex={0} aria-label={`${ENDS[p.key].title} (${p.name})`}
              onPointerEnter={(e) => hover(e, p.key)} onPointerMove={(e) => hover(e, p.key)} onPointerLeave={() => setOver(null)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); look(p.key, p.key === facing); } }}><title>{ENDS[p.key].title}</title></circle>
          ))}
        </g>
      </svg>
    </div>
  );
}

// ── View switch (owner, 2026-12-10, "care as the picture"): Top, Front, Side ──────
// Top is for planning water and planting in patterns (the professor: irrigation is planned from above; a fixed view
// lets people make pictures). The camera eases there and back (slow in, slow out).
const TOP_DISTANCE = 10.5; // the whole 8 m bed in view at fov 42
const EASE_MS = 700;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
let saved: { polar: number; azim: number; dist: number } | null = null;
let easing = 0, ended: (() => void) | undefined;
/** The garden's fixed views (ViewSwitch), while they are on the page: the dots use them too. */
let toSet: ((id: ViewId | null) => void) | null = null;

function moveCamera(to: { polar: number; azim: number; dist: number }, done?: () => void) {
  const c = view.controls, cam = view.camera;
  if (!c || !cam) return;
  cancelAnimationFrame(easing);
  ended?.(); // another move was on its way
  ended = done;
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
    else { ended = undefined; done?.(); }
  };
  step();
}

/** Set views (owner, 2026-12-13: only Top, Front and Side): the camera goes there, and stays free. Turning the view (or
 *  clicking the picked one again, which also goes back to where it was) lets go of it at any time. */
type ViewId = "top" | "front" | "side";
const VIEWS: { id: ViewId; label: string; title: string; at: { polar: number; azim: number; dist: number } }[] = [
  { id: "top", label: "Top", title: "Straight down: plan planting and water", at: { polar: 0, azim: 0, dist: TOP_DISTANCE } },
  { id: "front", label: "Front", title: "From the front, a little above", at: { polar: 1.2, azim: 0, dist: 10 } },
  { id: "side", label: "Side", title: "From the side, a little above", at: { polar: 1.2, azim: Math.PI / 2, dist: 10 } },
];

/** `auto` (owner, 2026-12-10): while true the view goes to Top on its own (the Sun / Water / Feed / Wind brushes paint
 *  the ground, best seen from above), and back to where it was when it ends, unless the player turned it between. */
export function ViewSwitch({ auto = false }: { auto?: boolean }) {
  const [cur, setCur] = useState<ViewId | null>(null);
  const byAuto = useRef(false);
  const moving = useRef(false);
  useEffect(() => () => { cancelAnimationFrame(easing); saved = null; }, []);
  const move = (to: { polar: number; azim: number; dist: number }) => {
    moving.current = true;
    moveCamera(to, () => { moving.current = false; });
  };
  const go = (next: ViewId | null) => {
    const c = view.controls, cam = view.camera;
    if (!c || !cam || next === cur) return;
    if (!cur) saved = { polar: c.getPolarAngle(), azim: c.getAzimuthalAngle(), dist: cam.position.distanceTo(c.target) };
    byAuto.current = false;
    setCur(next);
    if (next) move(VIEWS.find((x) => x.id === next)!.at);
    else { move(saved ?? { polar: 0.98, azim: 0, dist: 9.8 }); saved = null; }
  };
  useEffect(() => { toSet = (id) => go(id); });
  useEffect(() => () => { toSet = null; }, []);
  // turned by hand: free again, from where it is
  useEffect(() => {
    const c = view.controls;
    if (!c || !cur) return;
    const at = VIEWS.find((x) => x.id === cur)!.at;
    const start = () => { if (moving.current) { cancelAnimationFrame(easing); moving.current = false; } };
    const change = () => {
      if (moving.current) return;
      const da = Math.abs(Math.atan2(Math.sin(c.getAzimuthalAngle() - at.azim), Math.cos(c.getAzimuthalAngle() - at.azim)));
      if (Math.abs(c.getPolarAngle() - at.polar) > 0.02 || da > 0.02) { saved = null; setCur(null); }
    };
    c.addEventListener("start", start); c.addEventListener("change", change);
    return () => { c.removeEventListener("start", start); c.removeEventListener("change", change); };
  }, [cur]);
  useEffect(() => {
    if (auto && cur !== "top") { go("top"); byAuto.current = true; }
    else if (!auto && cur === "top" && byAuto.current) go(null);
  }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pl-view" role="group" aria-label="View">
      {VIEWS.map((v) => (
        <button key={v.id} type="button" className={cur === v.id ? "on" : ""} aria-pressed={cur === v.id} title={cur === v.id ? "Click again to turn freely" : v.title} onClick={() => go(cur === v.id ? null : v.id)}>{v.label}</button>
      ))}
    </div>
  );
}
