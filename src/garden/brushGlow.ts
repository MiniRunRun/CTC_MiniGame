// The brush's glow (the ring under the pointer, the selection glow) and where the brush is snapped to a shape.
import * as THREE from "three";

export const GLOW_GREEN = "#2bff5e", GLOW_OPACITY = 0.9; // the brush and the selection glow (owner, 2026-12-09)
/** A white radial glow, full in the middle and fading out (a gaussian) to nothing at the edge; tinted by the material. */
let glow: THREE.CanvasTexture | null = null;
export function glowTexture() {
  if (glow) return glow;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let k = 0; k <= 10; k++) {
    const t = k / 10, a = Math.exp(-((t * 2.2) ** 2)) * (1 - t * t); // bright core, soft fall-off, 0 at the edge
    r.addColorStop(t, `rgba(255,255,255,${a.toFixed(3)})`);
  }
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  glow = new THREE.CanvasTexture(c);
  glow.colorSpace = THREE.SRGBColorSpace;
  return glow;
}

/** Plant brush over a shape (owner, 2026-12-10, "like Blender"): the brush sits on the shape's surface and a stroke
 *  there grows a vine (VineView Pointer). `on` while the pointer is over a shape with the Plant brush. */
export const snap = { on: false };
