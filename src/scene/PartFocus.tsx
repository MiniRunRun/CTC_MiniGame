// Part focus (player flower editor). Owner, 2026-12-09: "no green glow; when you hover a part, the others fade so that
// part stands out, eased in and out", then "it's only a mask; I want it live, more natural".
// So the fade is real, not a screen overlay: each other part's own materials turn see-through (opacity down to
// 1 − DIM) and stop writing depth, so the hovered part shows THROUGH them, lit and moving as usual, and the faded
// parts keep their shading, wind and growth. Each part fades on its own ease-in-out clock (FADE s), so moving from
// one part to another cross-fades. Parts are found by userData.pickPart (set in Plant.tsx); every material's own
// opacity / transparent / depthWrite are kept in userData and put back when the fade ends or the editor closes.
import { useContext, useEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { PartPickContext } from "./Plant";

const DIM = 0.82; // how far the other parts fade (they keep 18%)
const FADE = 0.35; // seconds for the fade in or out

type Orig = { opacity: number; transparent: boolean; depthWrite: boolean };
const KEY = "focusOrig";

/** 0 → 1 with a slow start and a slow end. */
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function materialsOf(group: THREE.Object3D, out: Set<THREE.Material>) {
  group.traverse((o) => {
    const m = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).material : null;
    if (Array.isArray(m)) m.forEach((x) => out.add(x));
    else if (m) out.add(m);
  });
}

function setFade(mat: THREE.Material, f: number) {
  let o = mat.userData[KEY] as Orig | undefined;
  if (f <= 0) {
    if (!o) return;
    if (mat.transparent !== o.transparent) mat.needsUpdate = true;
    mat.opacity = o.opacity;
    mat.transparent = o.transparent;
    mat.depthWrite = o.depthWrite;
    delete mat.userData[KEY];
    return;
  }
  if (!o) o = mat.userData[KEY] = { opacity: mat.opacity, transparent: mat.transparent, depthWrite: mat.depthWrite };
  if (!mat.transparent) mat.needsUpdate = true;
  mat.transparent = true;
  mat.depthWrite = false;
  mat.opacity = o.opacity * (1 - DIM * f);
}

export default function PartFocus() {
  const pick = useContext(PartPickContext);
  const hover = pick?.hover ?? null;
  const scene = useThree((s) => s.scene);
  const progress = useRef(new Map<string, number>()); // part → linear 0..1 (1 = fully faded)

  useFrame((_, dt) => {
    const step = Math.min(dt, 0.1) / FADE;
    const groups = new Map<string, THREE.Object3D[]>();
    scene.traverse((o) => {
      const p = o.userData.pickPart as string | undefined;
      if (p) (groups.get(p) ?? groups.set(p, []).get(p)!).push(o);
    });
    for (const [part, objs] of groups) {
      const was = progress.current.get(part) ?? 0;
      const p = Math.min(1, Math.max(0, was + (hover && part !== hover ? step : -step)));
      progress.current.set(part, p);
      if (p === 0 && was === 0) continue;
      const mats = new Set<THREE.Material>();
      objs.forEach((g) => materialsOf(g, mats));
      const f = easeInOut(p);
      mats.forEach((m) => setFade(m, f));
    }
  });

  // put every material back when the editor closes
  useEffect(() => () => {
    const mats = new Set<THREE.Material>();
    scene.traverse((o) => { if (o.userData.pickPart) materialsOf(o, mats); });
    mats.forEach((m) => setFade(m, 0));
  }, [scene]);
  return null;
}
