// Topiary 造型修剪 (owner, 2026-12-12; replaces Prune): shapes the player sets over plants: a sphere, cube, cone, arch
// or a closed outline they draw (extruded straight up, so letters and abstract figures read from above). The plants
// whose foot stands inside one take its form. Set before Grow, they grow up to it and branch out to fill it; on
// plants already grown, what sticks out is cut away. Only the plant's space changes (scene/Plant.tsx clipLayout):
// species, colors, materials and Styling stay, and care still decides how full it gets.
// All shapes stand on the ground. Sizes in m: w along the shape's own x, d along its z, h tall; rot turns it (radians,
// like three.js rotation.y). An outline is kept in its own box, −0.5 … 0.5 on both axes, scaled by w and d.

export type TopiaryKind = "sphere" | "cube" | "cone" | "arch" | "outline";
export interface Topiary {
  id: number;
  kind: TopiaryKind;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rot: number;
  outline?: [number, number][];
  /** Plants that were already grown when it was set: they are only cut. The rest grow to fill it. */
  grown: number[];
}

/** Topiary shapes shrubs only (owner, 2026-12-12): plants that branch into a bush, by their form (Construct's
 *  architecture "branched" or "tree"). Single stems, spikes, clusters, rosettes and palms are left as they are. */
export const isShrub = (spec: { architecture?: { mode?: string } } | undefined) => {
  const m = spec?.architecture?.mode;
  return m === "branched" || m === "tree";
};

/** The arch's opening: this share of its width and of its height. */
export const ARCH_HOLE_W = 0.55, ARCH_HOLE_H = 0.7;

/** A world point in the shape's own frame (x, z). */
export function localOf(t: Topiary, x: number, z: number): [number, number] {
  const dx = x - t.x, dz = z - t.z, c = Math.cos(t.rot), s = Math.sin(t.rot);
  return [dx * c - dz * s, dx * s + dz * c];
}

function inPolygon(px: number, pz: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** The shape's height span [from, to] (m) above the ground point (x, z), or null when it isn't over it. */
export function spanAt(t: Topiary, x: number, z: number): [number, number] | null {
  const [lx, lz] = localOf(t, x, z);
  const u = lx / (t.w / 2), v = lz / (t.d / 2);
  switch (t.kind) {
    case "cube":
      return Math.abs(u) <= 1 && Math.abs(v) <= 1 ? [0, t.h] : null;
    case "sphere": {
      const r2 = u * u + v * v;
      if (r2 > 1) return null;
      const half = (t.h / 2) * Math.sqrt(1 - r2);
      return [t.h / 2 - half, t.h / 2 + half];
    }
    case "cone": {
      const r = Math.hypot(u, v);
      return r <= 1 ? [0, t.h * (1 - r)] : null;
    }
    case "arch": {
      if (Math.abs(u) > 1 || Math.abs(v) > 1) return null;
      const top = t.h * Math.sqrt(1 - u * u), hu = u / ARCH_HOLE_W;
      return Math.abs(hu) < 1 ? [ARCH_HOLE_H * t.h * Math.sqrt(1 - hu * hu), top] : [0, top];
    }
    case "outline":
      return Math.abs(u) <= 1 && Math.abs(v) <= 1 && t.outline && inPolygon(lx / t.w, lz / t.d, t.outline) ? [0, t.h] : null;
  }
}

/** Keep this point (world) of a plant shaped by `t`? Inside the shape; a stem may also run below it (the bare trunk
 *  under a ball). */
export function keeps(t: Topiary, x: number, y: number, z: number, stem: boolean): boolean {
  const s = spanAt(t, x, z);
  return !!s && y <= s[1] && (y >= s[0] - 0.01 || stem);
}

/** The shape a plant standing at (x, z) takes: the newest whose foot is there (not under an arch's opening). */
export function topiaryOf(list: Topiary[], x: number, z: number): Topiary | undefined {
  for (let i = list.length - 1; i >= 0; i--) {
    const s = spanAt(list[i], x, z);
    if (s && s[0] < 0.02) return list[i];
  }
  return undefined;
}

/** The shape under the pointer (for picking it): the newest over that ground point. */
export function topiaryAt(list: Topiary[], x: number, z: number): Topiary | undefined {
  for (let i = list.length - 1; i >= 0; i--) if (spanAt(list[i], x, z)) return list[i];
  return undefined;
}

/** A drawn closed outline (world points) as a shape: its box, and the outline inside it. Null if too small. */
export function outlineShape(pts: [number, number][], h: number): Omit<Topiary, "id" | "grown"> | null {
  if (pts.length < 3) return null;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const w = x1 - x0, d = z1 - z0;
  if (w < 0.15 || d < 0.15) return null;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  return { kind: "outline", x: cx, z: cz, w, d, h, rot: 0, outline: pts.map(([x, z]) => [(x - cx) / w, (z - cz) / d]) };
}
