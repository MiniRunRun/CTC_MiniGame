// Spectrum ball (光谱方向): Color → Spectrum sets the gradient direction by dragging on a ball.
// The ball is painted with the part's ramp exactly as the shader does it (glsl.ts partRaw, by = 7): for a ball,
// "across the shape" and "by facing" give the same picture, so what you see is the direction you get.
// Drag the handle (the end color) anywhere on the ball; outside the ball it slides along the rim (sideways).
// The handle is on the front half (toward you) unless Flip puts it on the back. The ball is the part's own space:
// right = +x, up = +y, toward you = +z (blades: x = toward the tip, y = front face, z = across).
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { pingpong, sampleRamp } from "../plant/ramp";

const SIZE = 150; // css px

export default function SpectrumBall({ dir, ramp, repeat, onChange }: {
  dir: [number, number, number];
  ramp: string[];
  repeat: number;
  onChange: (dir: [number, number, number]) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dragging = useRef(false);

  // Paint the ball + the arrow from the start color to the handle (end color).
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const px = Math.round(SIZE * (window.devicePixelRatio || 1));
    c.width = c.height = px;
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(px, px);
    const cols = ramp.map((h) => new THREE.Color().setStyle(h, THREE.SRGBColorSpace));
    const d = new THREE.Vector3(...dir).normalize();
    const out = new THREE.Color();
    const R = px / 2 - 2;
    for (let j = 0; j < px; j++) {
      for (let i = 0; i < px; i++) {
        const x = (i + 0.5 - px / 2) / R, y = -(j + 0.5 - px / 2) / R;
        const r2 = x * x + y * y;
        if (r2 > 1) continue;
        const z = Math.sqrt(1 - r2);
        const t = pingpong((x * d.x + y * d.y + z * d.z) * 0.5 + 0.5, repeat);
        sampleRamp(cols, t, out);
        const shade = 0.72 + 0.28 * (0.4 * z + 0.6 * Math.max(0, -0.4 * x + 0.5 * y + 0.77 * z)); // soft light, top-left
        const k = (j * px + i) * 4;
        const srgb = out.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
        img.data[k] = srgb.r * shade * 255;
        img.data[k + 1] = srgb.g * shade * 255;
        img.data[k + 2] = srgb.b * shade * 255;
        img.data[k + 3] = 255 * Math.min(1, (1 - Math.sqrt(r2)) * R); // anti-aliased rim
      }
    }
    ctx.putImageData(img, 0, 0);
    // Arrow: start (opposite side) → end (handle), drawn on the projected direction.
    const cx = px / 2, cy = px / 2;
    const hx = cx + d.x * R, hy = cy - d.y * R;
    const sx = cx - d.x * R, sy = cy + d.y * R;
    const front = d.z >= 0;
    const s = px / SIZE;
    ctx.lineWidth = 2 * s;
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.setLineDash(front ? [] : [4 * s, 4 * s]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.beginPath();
    ctx.arc(sx, sy, 4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = front ? "#ffffff" : "rgba(255,255,255,0.35)";
    ctx.beginPath();
    ctx.arc(hx, hy, 7 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1d1f24";
    ctx.stroke();
  }, [dir, ramp, repeat]);

  const toDir = (e: React.PointerEvent): [number, number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    let x = ((e.clientX - r.left) / r.width) * 2 - 1;
    let y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)) * (dir[2] < 0 ? -1 : 1); // stay on the same half
    const k = (v: number) => Math.round(v * 1000) / 1000;
    return [k(x), k(y), k(z)];
  };

  return (
    <canvas
      ref={canvas}
      className="spectrum-ball"
      style={{ width: SIZE, height: SIZE }}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        onChange(toDir(e));
      }}
      onPointerMove={(e) => dragging.current && onChange(toDir(e))}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    />
  );
}
