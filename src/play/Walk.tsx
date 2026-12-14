// Walk 第一视角 (owner, 2026-12-14: "a first person view, so the user can stroll through their own little garden"). "Walk"
// is a notch on the frame's left side, across from "?". The camera glides down to the garden's edge (onto a path, if there is one) and stands
// at the height of a small animal, so the plants rise over it. W A S D or the arrows walk, dragging looks round, a click on
// the ground goes there, the wheel stands up or crouches; Esc or Leave glides back to where the view was. Everything
// starts and stops slowly, nothing bobs. Plants lean out of the way like from the mouse (GardenView moveBreeze); solid
// objects are walked round. The tools work down there too (owner, same day: "care, plant and build as well; above all
// clean"): the bar stays, and with a tool in hand dragging over the ground uses it; dragging the sky, or with the right
// button, looks round. The panels no tool needs are gone meanwhile (play.css ".walking").
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { create } from "zustand";
import { moveBreeze } from "../garden/GardenView";
import { GROUND_HALF, useGarden } from "../garden/gardenStore";
import { FIELD_N } from "../garden/envField";
import { groundAt } from "../garden/ground";
import { type GardenProp, propGeometryOf, propMatrix } from "../garden/props";
import { stopCamera } from "./AxisTile";

/** in: gliding down; on: walking; out: gliding back. */
type Phase = "off" | "in" | "on" | "out";
export const useWalk = create<{ phase: Phase }>(() => ({ phase: "off" }));
export const startWalk = () => { if (useWalk.getState().phase === "off") useWalk.setState({ phase: "in" }); };
export const endWalk = () => { const p = useWalk.getState().phase; if (p === "in" || p === "on") useWalk.setState({ phase: "out" }); };

const EYE = 0.42, LOW = 0.14, HIGH = 1.4; // m above the ground
const FOV = 60, NEAR = 0.02;
const SPEED = 0.85, FAST = 1.8; // m/s; × with Shift
const GLIDE = 1.9; // s, down and back
const EDGE = GROUND_HALF - 0.12, BODY = 0.16; // m: how far it may go; how near to a wall
const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
const KEYS: Record<string, [ahead: number, side: number]> = {
  KeyW: [1, 0], ArrowUp: [1, 0], KeyS: [-1, 0], ArrowDown: [-1, 0], KeyA: [0, -1], ArrowLeft: [0, -1], KeyD: [0, 1], ArrowRight: [0, 1],
};

/** Where the walk starts: at the bed's edge on the side the view comes from, on the path that is nearest to there. */
function startAt(cam: THREE.Vector3): { x: number; z: number; yaw: number } {
  const far = Math.max(Math.abs(cam.x), Math.abs(cam.z), 1e-3), k = (GROUND_HALF - 0.5) / far, s = useGarden.getState();
  let x = cam.x * k, z = cam.z * k, best = Infinity;
  const from = { x, z };
  s.field.path.forEach((v, i) => {
    if (v < 0.9) return;
    const px = (((i % FIELD_N) + 0.5) / FIELD_N) * 2 * GROUND_HALF - GROUND_HALF, pz = ((Math.floor(i / FIELD_N) + 0.5) / FIELD_N) * 2 * GROUND_HALF - GROUND_HALF;
    const d = Math.hypot(px - from.x, pz - from.z);
    if (d < best) { best = d; x = px; z = pz; }
  });
  // looking to where most plants stand
  let mx = 0, mz = 0, n = 0;
  for (const p of s.plants) if (p.fate === "bloom" || !p.fate) { mx += p.x; mz += p.z; n++; }
  if (n) { mx /= n; mz /= n; }
  if (Math.hypot(mx - x, mz - z) < 0.6) { mx = 0; mz = 0; }
  return { x, z, yaw: Math.atan2(x - mx, z - mz) };
}

/** The solid objects, only to be felt (never drawn). From the outside only: whoever is built in can walk out. */
function solids(props: GardenProp[]): THREE.Mesh[] {
  const mat = new THREE.MeshBasicMaterial();
  return props.map((p) => {
    const m = new THREE.Mesh(propGeometryOf(p), mat);
    m.matrixAutoUpdate = false;
    m.matrixWorld.copy(propMatrix(p));
    return m;
  });
}

/** Inside the garden's Canvas: takes the camera while walking. */
export function WalkCamera() {
  const phase = useWalk((s) => s.phase);
  useEffect(() => () => useWalk.setState({ phase: "off" }), []); // left the garden in the middle of a walk
  return phase === "off" ? null : <Walker />;
}

function Walker() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera, scene = useThree((s) => s.scene), dom = useThree((s) => s.gl.domElement);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const still = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const st = useRef<ReturnType<typeof begin> | null>(null);
  const begin = () => {
    const at = startAt(camera.position);
    return {
      home: { pos: camera.position.clone(), turn: camera.quaternion.clone(), fov: camera.fov, near: camera.near },
      from: { pos: camera.position.clone(), turn: camera.quaternion.clone(), fov: camera.fov }, // where this glide began
      t: 0, phase: "in" as Phase, sky: 0,
      x: at.x, z: at.z, y: groundAt(at.x, at.z), vx: 0, vz: 0, eye: EYE, eyeTo: EYE,
      yaw: at.yaw, pitch: 0.04, yawTo: at.yaw, pitchTo: 0.04, goal: null as { x: number; z: number } | null, stuck: 0,
    };
  };
  const keys = useRef(new Set<string>());
  const props = useGarden((s) => s.props), walls = useMemo(() => solids(props), [props]);
  const solid = useRef(walls);
  solid.current = walls;
  useEffect(() => () => { (walls[0]?.material as THREE.Material | undefined)?.dispose(); }, [walls]);

  useEffect(() => {
    stopCamera();
    const s = (st.current = begin()), held = keys.current;
    if (controls) controls.enabled = false;
    camera.near = NEAR;
    // the haze is a picture behind everything: it turns along with the view (mirrored, so it has no seam)
    const sky = scene.background as THREE.Texture | null, pan = sky?.isTexture ? sky : null;
    if (pan) { pan.wrapS = pan.wrapT = THREE.MirroredRepeatWrapping; pan.needsUpdate = true; }
    const typing = (e: Event) => (e.target as Element | null)?.matches?.("input, textarea, select");
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Escape") return endWalk();
      if (!KEYS[e.code]) return;
      e.preventDefault();
      held.add(e.code);
      s.goal = null;
    };
    const up = (e: KeyboardEvent) => { held.delete(e.code); };
    const letGo = () => held.clear();
    let drag: { x: number; y: number; far: boolean; id: number } | null = null;
    const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
    const aim = (e: PointerEvent) => {
      const r = dom.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      ground.constant = -s.y;
      return ray.ray.intersectPlane(ground, hit);
    };
    const holding = () => useGarden.getState().brush.mode !== "look";
    /** For the tool in hand: on the bed or on an object. */
    const works = (e: PointerEvent) => {
      if (e.button !== 0 || !holding()) return false;
      const on = aim(e);
      return (!!on && Math.max(Math.abs(on.x), Math.abs(on.z)) <= GROUND_HALF) || ray.intersectObjects(solid.current, false).length > 0;
    };
    const press = (e: PointerEvent) => { if (works(e)) return; drag = { x: e.clientX, y: e.clientY, far: false, id: e.pointerId }; dom.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id || useWalk.getState().phase !== "on") return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.far && Math.hypot(dx, dy) < 5) return; // a click may shake a little
      drag.far = true; drag.x = e.clientX; drag.y = e.clientY;
      // the picture follows the hand
      s.yawTo += dx * 0.0032;
      s.pitchTo = Math.max(-1.2, Math.min(1.2, s.pitchTo + dy * 0.0026));
    };
    const release = (e: PointerEvent) => {
      const d = drag;
      drag = null;
      if (!d || d.far || e.button !== 0 || holding() || e.type !== "pointerup" || useWalk.getState().phase !== "on") return;
      // above the horizon: a few steps that way
      const to = aim(e) ?? hit.copy(ray.ray.origin).addScaledVector(ray.ray.direction, 2);
      s.goal = { x: Math.max(-EDGE, Math.min(EDGE, to.x)), z: Math.max(-EDGE, Math.min(EDGE, to.z)) };
      s.stuck = 0;
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); s.eyeTo = Math.max(LOW, Math.min(HIGH, s.eyeTo * Math.exp(-e.deltaY * 0.0012))); };
    const noMenu = (e: Event) => e.preventDefault();
    dom.addEventListener("contextmenu", noMenu);
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", letGo);
    dom.addEventListener("pointerdown", press); dom.addEventListener("pointermove", move); dom.addEventListener("pointerup", release); dom.addEventListener("pointercancel", release);
    dom.addEventListener("wheel", wheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", letGo);
      dom.removeEventListener("pointerdown", press); dom.removeEventListener("pointermove", move); dom.removeEventListener("pointerup", release); dom.removeEventListener("pointercancel", release);
      dom.removeEventListener("wheel", wheel); dom.removeEventListener("contextmenu", noMenu);
      held.clear();
      camera.position.copy(s.home.pos); camera.quaternion.copy(s.home.turn); camera.fov = s.home.fov; camera.near = s.home.near;
      camera.updateProjectionMatrix();
      if (pan) { pan.offset.set(0, 0); pan.wrapS = pan.wrapT = THREE.ClampToEdgeWrapping; pan.needsUpdate = true; }
      if (controls) controls.enabled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tmp = useMemo(() => ({ e: new THREE.Euler(0, 0, 0, "YXZ"), q: new THREE.Quaternion(), p: new THREE.Vector3(), d: new THREE.Vector3(), ray: new THREE.Raycaster() }), []);
  /** Something solid within a body's width that way? Felt at the knee and at the eye. */
  const blocked = (x: number, z: number, y: number, eye: number, dx: number, dz: number) => {
    if (!walls.length) return false;
    tmp.d.set(dx, 0, dz).normalize();
    tmp.ray.far = BODY;
    return [0.35, 1].some((k) => { tmp.ray.set(tmp.p.set(x, y + eye * k, z), tmp.d); return tmp.ray.intersectObjects(walls, false).length > 0; });
  };
  useFrame((_, frame) => {
    const s = st.current, now = useWalk.getState().phase;
    if (!s || now === "off") return;
    const dt = Math.min(0.05, frame);
    if (now !== s.phase) { // a new glide starts from where the camera is
      s.phase = now;
      if (now === "out") { s.t = 0; s.from = { pos: camera.position.clone(), turn: camera.quaternion.clone(), fov: camera.fov }; }
    }
    if (now === "on") {
      // which way: the keys, or on to the clicked spot
      let ahead = 0, side = 0;
      for (const k of keys.current) if (KEYS[k]) { ahead += KEYS[k][0]; side += KEYS[k][1]; }
      const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw);
      let wx = -sin * ahead + cos * side, wz = -cos * ahead - sin * side, pace = SPEED;
      const l = Math.hypot(wx, wz);
      if (l) { wx /= l; wz /= l; }
      else if (s.goal) {
        wx = s.goal.x - s.x; wz = s.goal.z - s.z;
        const d = Math.hypot(wx, wz);
        if (d < 0.04 || s.stuck > 0.5) s.goal = null;
        wx /= d || 1; wz /= d || 1;
        pace = Math.min(SPEED * 1.25, d * 1.6); // slows down toward it
        // and turns that way, unless it is behind or beside: then it only goes
        if (d > 0.5) { const turn = Math.atan2(-wx, -wz) - s.yawTo, a = Math.atan2(Math.sin(turn), Math.cos(turn)); if (Math.abs(a) < 1.2) s.yawTo += a * (1 - Math.exp(-dt * 0.9)); }
      }
      const go = l || s.goal ? pace : 0, soft = 1 - Math.exp(-dt / 0.22);
      s.vx += (wx * go - s.vx) * soft; s.vz += (wz * go - s.vz) * soft;
      const dx = s.vx * dt, dz = s.vz * dt, was = { x: s.x, z: s.z };
      if (Math.hypot(s.vx, s.vz) > 0.01) {
        // each way on its own, so it slides along a wall
        if (!blocked(s.x, s.z, s.y, s.eye, Math.sign(dx) || 1, 0)) s.x = Math.max(-EDGE, Math.min(EDGE, s.x + dx)); else s.vx = 0;
        if (!blocked(s.x, s.z, s.y, s.eye, 0, Math.sign(dz) || 1)) s.z = Math.max(-EDGE, Math.min(EDGE, s.z + dz)); else s.vz = 0;
        if (s.goal) s.stuck = Math.hypot(s.x - was.x, s.z - was.z) < 0.1 * dt ? s.stuck + dt : 0;
        moveBreeze(s.x, s.z);
      }
    }
    const k = 1 - Math.exp(-dt / 0.11);
    s.yaw += (s.yawTo - s.yaw) * k; s.pitch += (s.pitchTo - s.pitch) * k;
    s.eye += (s.eyeTo - s.eye) * (1 - Math.exp(-dt / 0.2));
    s.y += (groundAt(s.x, s.z) - s.y) * (1 - Math.exp(-dt / 0.12)); // over mounds
    const eyeAt = tmp.p.set(s.x, s.y + s.eye, s.z), turn = tmp.q.setFromEuler(tmp.e.set(s.pitch, s.yaw, 0));
    let fov = FOV;
    if (now === "on") { camera.position.copy(eyeAt); camera.quaternion.copy(turn); s.sky = 1; }
    else {
      s.t = still ? 1 : Math.min(1, s.t + dt / GLIDE);
      const e = ease(s.t), to = now === "in" ? { pos: eyeAt, turn, fov: FOV } : s.home;
      camera.position.lerpVectors(s.from.pos, to.pos, e);
      camera.quaternion.slerpQuaternions(s.from.turn, to.turn, e);
      fov = s.from.fov + (to.fov - s.from.fov) * e;
      s.sky = now === "in" ? e : 1 - e;
      if (s.t >= 1) useWalk.setState({ phase: now === "in" ? "on" : "off" });
    }
    if (camera.fov !== fov || now === "in") { camera.fov = fov; camera.updateProjectionMatrix(); }
    // four pictures side by side go once round: the same place behind the same plants every time
    const sky = scene.background as THREE.Texture | null, yaw = Math.atan2(Math.sin(s.yaw), Math.cos(s.yaw));
    if (sky?.isTexture) sky.offset.set(((-yaw / (2 * Math.PI)) * 4) * s.sky, s.pitch * 0.5 * s.sky);
  });
  return null;
}

/** Over the garden while walking: how it works (it fades after a while) and the way out. */
export function WalkBar({ tool }: { tool: boolean }) {
  const phase = useWalk((s) => s.phase);
  if (phase === "off") return null;
  return (
    <div className={`pl-walk ${phase}`}>
      {tool ? <p key="tool">Drag over the ground to use your tool. Drag the sky, or with the right button, to look around. WASD to walk.</p>
        : <p key="walk">WASD or arrows to walk, drag to look around. Click the ground to go there, scroll to stand taller.</p>}
      <button type="button" onClick={endWalk}>Leave</button>
    </div>
  );
}
