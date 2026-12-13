// A picture of the garden without its background (owner, 2026-12-13: "the saved pictures must be PNGs with no
// background"): the sky and the bed are left out, so only what grows and stands there is in it, cut to its edges.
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
  const src = gl.domElement, copy = document.createElement("canvas");
  copy.width = src.width;
  copy.height = src.height;
  const g = copy.getContext("2d", { willReadFrequently: true })!;
  try {
    scene.background = null;
    gl.setClearAlpha(0);
    gl.render(scene, camera);
    g.drawImage(src, 0, 0); // at once, before the next frame is drawn
  } finally {
    undo.reverse().forEach((f) => f());
    scene.background = background;
    gl.setClearAlpha(alpha);
    gl.render(scene, camera);
  }
  // cut to what is there
  const { width: w, height: h } = copy, px = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 8) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    y1 = y;
  }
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
