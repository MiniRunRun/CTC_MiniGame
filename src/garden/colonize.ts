// Space colonization 空间殖民 (Runions, Lane & Prusinkiewicz 2007; docs/GROWTH_TOOL_RESEARCH.md idea 2): the player
// draws a volume (a union of spheres), attraction points are scattered inside it, and branches grow from a seed on
// the ground toward the nearest points, step by step, removing the points they reach, until the volume is filled.
// Every node keeps the step it was born on, so "the plant on day t" is just "the nodes born by then": the garden
// timeline can still be dragged anywhere. Pure logic (runs in a Web Worker, colonize.worker.ts), no three.js.

export interface Blob {
  x: number;
  y: number;
  z: number;
  r: number;
}

export interface ColonizeInput {
  blobs: Blob[];
  /** Where it starts, on the ground. */
  root: { x: number; z: number };
  points: number; // attraction points, 300 – 4000
  step: number; // m per growth step
  seed: number;
}

/** Flat node table: for node i, pos = xyz[3i..], parent[i] (−1 = root), born[i] = 0 – 1 (step / last step),
 *  radius[i] (pipe model), tip[i] = 1 when it has no children. */
export interface Skeleton {
  count: number;
  xyz: Float32Array;
  parent: Int32Array;
  born: Float32Array;
  radius: Float32Array;
  tip: Uint8Array;
}

const MAX_NODES = 4000;
const MAX_STEPS = 600;

function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export function inside(blobs: Blob[], x: number, y: number, z: number): boolean {
  for (const b of blobs) if ((x - b.x) ** 2 + (y - b.y) ** 2 + (z - b.z) ** 2 <= b.r * b.r) return true;
  return false;
}

export function colonize(o: ColonizeInput): Skeleton {
  const R = rand(o.seed);
  // Attraction points: rejection sampling in the blobs' bounding box.
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const b of o.blobs) {
    x0 = Math.min(x0, b.x - b.r); y0 = Math.min(y0, b.y - b.r); z0 = Math.min(z0, b.z - b.r);
    x1 = Math.max(x1, b.x + b.r); y1 = Math.max(y1, b.y + b.r); z1 = Math.max(z1, b.z + b.r);
  }
  y0 = Math.max(0.02, y0);
  const ax: number[] = [];
  for (let tries = 0; ax.length < o.points * 3 && tries < o.points * 60; tries++) {
    const x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0), z = z0 + R() * (z1 - z0);
    if (inside(o.blobs, x, y, z)) ax.push(x, y, z);
  }
  const nA = ax.length / 3;
  const alive = new Uint8Array(nA).fill(1);
  let left = nA;

  const D = o.step;
  const influence = D * 9; // a point pulls on nodes within this
  const kill = D * 2; // and is reached within this
  const xyz = new Float32Array(MAX_NODES * 3);
  const parent = new Int32Array(MAX_NODES).fill(-1);
  const bornStep = new Float32Array(MAX_NODES);
  let n = 1;
  xyz[0] = o.root.x; xyz[1] = 0; xyz[2] = o.root.z;

  // Trunk: straight up toward the points' centre until the first node is within reach of one.
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < nA; i++) { cx += ax[i * 3]; cy += ax[i * 3 + 1]; cz += ax[i * 3 + 2]; }
  if (nA) { cx /= nA; cy /= nA; cz /= nA; }
  const near = (i: number) => {
    for (let a = 0; a < nA; a++) {
      const dx = ax[a * 3] - xyz[i * 3], dy = ax[a * 3 + 1] - xyz[i * 3 + 1], dz = ax[a * 3 + 2] - xyz[i * 3 + 2];
      if (dx * dx + dy * dy + dz * dz < influence * influence) return true;
    }
    return false;
  };
  let step = 0;
  while (nA && !near(n - 1) && n < 200) {
    const p = n - 1;
    let dx = cx - xyz[p * 3], dy = cy - xyz[p * 3 + 1], dz = cz - xyz[p * 3 + 2];
    dy = Math.max(dy, Math.hypot(dx, dz)); // mostly up
    const l = Math.hypot(dx, dy, dz) || 1;
    xyz[n * 3] = xyz[p * 3] + (dx / l) * D; xyz[n * 3 + 1] = xyz[p * 3 + 1] + (dy / l) * D; xyz[n * 3 + 2] = xyz[p * 3 + 2] + (dz / l) * D;
    parent[n] = p; bornStep[n] = ++step; n++;
  }

  // Colonize. Each live point keeps its nearest node (nodes never move, so only new nodes need checking). Each
  // step, every node that is some point's nearest within `influence` grows one step toward the average direction of
  // its points (+ a little up, so it reads as a plant, not a ball of hair). A point is reached within `kill`.
  const nearest = new Int32Array(nA).fill(-1);
  const nearD = new Float32Array(nA).fill(Infinity);
  const update = (from: number, to: number) => {
    for (let a = 0; a < nA; a++) {
      if (!alive[a]) continue;
      const px = ax[a * 3], py = ax[a * 3 + 1], pz = ax[a * 3 + 2];
      for (let i = from; i < to; i++) {
        const dx = px - xyz[i * 3], dy = py - xyz[i * 3 + 1], dz = pz - xyz[i * 3 + 2];
        const d = dx * dx + dy * dy + dz * dz;
        if (d < nearD[a]) { nearD[a] = d; nearest[a] = i; }
      }
      if (nearD[a] < kill * kill) { alive[a] = 0; left--; }
    }
  };
  update(0, n);
  const dirs = new Float32Array(MAX_NODES * 3);
  const pulls = new Uint16Array(MAX_NODES);
  while (step < MAX_STEPS && left > 0 && n < MAX_NODES) {
    dirs.fill(0, 0, n * 3); pulls.fill(0, 0, n);
    for (let a = 0; a < nA; a++) {
      if (!alive[a] || nearD[a] > influence * influence) continue;
      const i = nearest[a], l = Math.sqrt(nearD[a]) || 1;
      dirs[i * 3] += (ax[a * 3] - xyz[i * 3]) / l; dirs[i * 3 + 1] += (ax[a * 3 + 1] - xyz[i * 3 + 1]) / l; dirs[i * 3 + 2] += (ax[a * 3 + 2] - xyz[i * 3 + 2]) / l;
      pulls[i]++;
    }
    step++;
    const before = n;
    for (let i = 0; i < before && n < MAX_NODES; i++) {
      if (!pulls[i]) continue;
      let dx = dirs[i * 3], dy = dirs[i * 3 + 1], dz = dirs[i * 3 + 2];
      const l0 = Math.hypot(dx, dy, dz);
      if (l0 < 0.2 * pulls[i]) continue; // pulled from opposite sides: it would only jitter in place
      dx /= l0; dy = dy / l0 + 0.15; dz /= l0;
      const l = Math.hypot(dx, dy, dz);
      dx /= l; dy /= l; dz /= l;
      xyz[n * 3] = xyz[i * 3] + dx * D; xyz[n * 3 + 1] = xyz[i * 3 + 1] + dy * D; xyz[n * 3 + 2] = xyz[i * 3 + 2] + dz * D;
      parent[n] = i; bornStep[n] = step; n++;
    }
    if (n === before) break; // nothing could grow any more
    update(before, n);
  }

  // Pipe model (da Vinci): r² of a node = sum of its children's r²; tips are thin.
  const radius = new Float32Array(n);
  const tip = new Uint8Array(n).fill(1);
  for (let i = 1; i < n; i++) tip[parent[i]] = 0;
  const TIP_R = D * 0.12;
  const r2 = new Float32Array(n);
  for (let i = n - 1; i >= 0; i--) {
    if (tip[i]) r2[i] += TIP_R * TIP_R;
    if (parent[i] >= 0) r2[parent[i]] += r2[i];
  }
  for (let i = 0; i < n; i++) radius[i] = Math.min(D * 1.6, Math.sqrt(r2[i]));
  const last = Math.max(1, step);
  const born = new Float32Array(n);
  for (let i = 0; i < n; i++) born[i] = bornStep[i] / last;
  return { count: n, xyz: xyz.slice(0, n * 3), parent: parent.slice(0, n), born, radius, tip };
}
