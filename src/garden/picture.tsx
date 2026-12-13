// A picture of the garden without its background (owner, 2026-12-13: "the saved pictures must be PNGs with no
// background"): the sky and the bed are left out, so only what grows and stands there is in it, cut to its edges.
// It is the whole garden, also what the window cuts off (owner, same day: "it must be complete, no cuts"): the same view,
// drawn on a bigger sheet until nothing touches its edges; from very close the camera also steps back.
import { useEffect } from "react";
import * as THREE from "three";
import { useThree, type RootState } from "@react-three/fiber";

let view: (() => RootState) | null = null;
/** In the garden's Canvas: lets takePicture reach it. */
export function PictureTaker() {
  const get = useThree((s) => s.get);
  useEffect(() => { view = get; return () => { view = null; }; }, [get]);
  return null;
}

export interface Picture { blob: Blob; w: number; h: number }

const MAX_PX = 4096; // the sheet's longer side
const WIDEST = 1.7; // how far the view may open (tangent of half the angle); wider would stretch what is at its edges

/** Draws the garden once more as it stands, without sky and bed; null if nothing is in sight. Objects marked
 *  `userData.picture`: "hide" = not in it; "hole" = not drawn, but what is under or behind them stays hidden (the bed
 *  covers seeds and roots). */
export async function takePicture(): Promise<Picture | null> {
  if (!view) return null;
  const { gl, scene, camera } = view();
  const undo: (() => void)[] = [];
  const { background } = scene, alpha = gl.getClearAlpha();
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (o.userData.picture === "hide") hidden.push(o);
    if (o.userData.picture === "hole") o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = [m.material].flat();
      if (mats.some((x) => x.transparent)) { hidden.push(m); return; } // the floor's shadows
      const order = m.renderOrder;
      m.renderOrder = -1000; // before everything, so nothing under it is drawn at all
      undo.push(() => { m.renderOrder = order; });
      for (const x of mats) { const write = x.colorWrite; x.colorWrite = false; undo.push(() => { x.colorWrite = write; }); }
    });
  });
  for (const o of hidden) { const v = o.visible; o.visible = false; undo.push(() => { o.visible = v; }); }
  const src = gl.domElement, copy = document.createElement("canvas"), g = copy.getContext("2d", { willReadFrequently: true })!;
  const size = gl.getSize(new THREE.Vector2()), ratio = gl.getPixelRatio();
  const lens = camera.projectionMatrix.clone(), stood = camera.position.clone(), back = camera.getWorldDirection(new THREE.Vector3()).negate();
  let w = 0, h = 0, x0 = 0, y0 = 0, x1 = -1, y1 = -1;
  /** One try on a sheet `k` times as wide and high as the window; true if nothing is cut off. */
  const shoot = (k: number) => {
    gl.setPixelRatio(Math.min(ratio, MAX_PX / (Math.max(size.x, size.y) * k)));
    gl.setSize(Math.round(size.x * k), Math.round(size.y * k), false);
    camera.projectionMatrix.premultiply(new THREE.Matrix4().makeScale(1 / k, 1 / k, 1));
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    gl.render(scene, camera);
    camera.projectionMatrix.copy(lens);
    copy.width = w = src.width; // also empties it
    copy.height = h = src.height;
    g.drawImage(src, 0, 0); // at once, before the next frame is drawn
    const px = g.getImageData(0, 0, w, h).data;
    x0 = w; y0 = h; x1 = y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 8) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
    return x1 < 0 || (x0 > 1 && y0 > 1 && x1 < w - 2 && y1 < h - 2);
  };
  try {
    scene.background = null;
    gl.setClearAlpha(0);
    const open = camera instanceof THREE.PerspectiveCamera ? WIDEST / Math.max(1 / lens.elements[0], 1 / lens.elements[5]) : 4;
    const widest = Math.max(1, Math.min(4, open));
    let k = 1, whole = shoot(k);
    while (!whole && k < widest) whole = shoot((k = Math.min(widest, k * 1.4)));
    for (let i = 0; !whole && i < 8; i++) { camera.position.addScaledVector(back, 1 + i * 0.5); whole = shoot(k); }
  } finally {
    camera.position.copy(stood);
    camera.projectionMatrix.copy(lens);
    camera.projectionMatrixInverse.copy(lens).invert();
    gl.setPixelRatio(ratio);
    gl.setSize(size.x, size.y, false);
    undo.reverse().forEach((f) => f());
    scene.background = background;
    gl.setClearAlpha(alpha);
    gl.render(scene, camera);
  }
  // cut to what is there
  if (x1 < 0) return null;
  const pad = 24;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w, x1 + 1 + pad); y1 = Math.min(h, y1 + 1 + pad);
  const out = document.createElement("canvas");
  out.width = x1 - x0;
  out.height = y1 - y0;
  out.getContext("2d")!.drawImage(copy, -x0, -y0);
  const blob = await new Promise<Blob | null>((ok) => out.toBlob(ok, "image/png"));
  return blob && { blob, w: out.width, h: out.height };
}
