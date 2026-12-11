// Plant tool, Area and Rows (owner, 2026-12-11: "1. user 可以画区域在区域里 plant, 2. 画 grid rows 一次行 plant").
// Area: draw round a patch of ground and it is filled, about one plant per spacing, in staggered rows with a little
// jitter so it doesn't look machine-set. Rows: drag a rectangle and it is planted in straight rows along its longer
// side, evenly spaced. Pure geometry: points on the ground (x, z); gardenStore plantPoints puts plants there.
export type Pt = [number, number];

/** Inside a closed polygon (even-odd rule). */
export function inside(poly: Pt[], x: number, z: number): boolean {
  let n = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) n = !n;
  }
  return n;
}

/** Fill a drawn patch: staggered rows `gap` apart, each point nudged up to 15 % of the gap (seeded, so the preview and
 *  the planting agree). */
export function areaPoints(poly: Pt[], gap: number, seed = 1): Pt[] {
  if (poly.length < 3 || gap <= 0) return [];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const rowGap = gap * 0.866, out: Pt[] = [];
  let r = 0, k = seed;
  const rnd = () => { k = (k * 16807) % 2147483647; return k / 2147483647 - 0.5; };
  for (let z = z0 + rowGap / 2; z <= z1; z += rowGap, r++) {
    for (let x = x0 + (r % 2 ? gap : gap / 2); x <= x1; x += gap) {
      const px = x + rnd() * gap * 0.3, pz = z + rnd() * gap * 0.3;
      if (inside(poly, px, pz)) out.push([px, pz]);
      if (out.length > 400) return out;
    }
  }
  return out;
}

/** Rows in the rectangle between two corners: along its longer side, plants `gap` apart, rows `rowGap` apart, centred.
 *  Each row is a list (so a mix can go row by row). */
export function rowPoints(a: Pt, b: Pt, gap: number, rowGap: number): Pt[][] {
  if (gap <= 0 || rowGap <= 0) return [];
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]);
  const alongX = x1 - x0 >= z1 - z0;
  const [l0, l1, w0, w1] = alongX ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
  const nAlong = Math.max(1, Math.floor((l1 - l0) / gap) + 1), nRows = Math.max(1, Math.floor((w1 - w0) / rowGap) + 1);
  const sl = l0 + (l1 - l0 - (nAlong - 1) * gap) / 2, sw = w0 + (w1 - w0 - (nRows - 1) * rowGap) / 2;
  const rows: Pt[][] = [];
  for (let j = 0; j < nRows && j < 40; j++) {
    const row: Pt[] = [];
    for (let i = 0; i < nAlong && i < 60; i++) {
      const l = sl + i * gap, w = sw + j * rowGap;
      row.push(alongX ? [l, w] : [w, l]);
    }
    rows.push(row);
  }
  return rows;
}
