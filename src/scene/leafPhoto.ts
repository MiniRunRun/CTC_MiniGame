// Leaf photo → maps 叶片照片贴图 (like the Owl lab's "registered maps": a photo + a few hand marks → normal / depth /
// UV data computed in the browser). The player uploads a flat photo of a real leaf (best: scanned on a plain
// background, even light) and marks its base (叶柄) and tip (叶尖). From that we build, once per photo + marks:
//
//   UV        the leaf is "straightened" into a rectangle: row = along the leaf (base → tip), column = across it
//             from its left edge to its right edge at that row. Every blade already has the same coordinates
//             (aAcross, aAlong), so the photo fits any leaf outline — and exactly when the outline comes from it.
//   albedo    the photo's colors in that rectangle (RGB) + thickness (A: veins and the midrib are thicker)
//   height    fine: veins found as thin lines brighter (or darker) than their surroundings, sunk into the face;
//             broad: the leaf blade bulging between veins. Or an uploaded height map, straightened the same way.
//   normal    from the height map (central differences), or an uploaded normal map (its xy turned with the leaf).
//             Packed as RGB = normal, A = height (A also drives Displacement in the vertex shader).
//   outline   half-width at each row → a "Drawn" profile, so the 3D leaf can take the photo's shape.
import * as THREE from "three";
import type { LeafPhotoSpec } from "../plant/spec";
import { PROFILE_SAMPLES } from "../plant/profile";

export const MAP_W = 256; // across
export const MAP_H = 512; // along

export interface LeafMaps {
  albedo: THREE.CanvasTexture; // rgb = color (sRGB), a = thickness
  normal: THREE.CanvasTexture; // rgb = tangent-space normal (x across, y along), a = height
  outline: number[]; // half-width profile (fraction of length), PROFILE_SAMPLES long
  ready: boolean;
}

interface Pixels {
  data: Uint8ClampedArray;
  w: number;
  h: number;
}

const cache = new Map<string, LeafMaps>();

function keyOf(p: LeafPhotoSpec) {
  return [p.src.length, p.src.slice(-64), p.normalSrc.length, p.normalSrc.slice(-32), p.heightSrc.length, p.heightSrc.slice(-32),
    p.base.join(","), p.tip.join(","), p.cut, p.darkVeins].join("|");
}

function blankCanvas() {
  const c = document.createElement("canvas");
  c.width = MAP_W;
  c.height = MAP_H;
  return c;
}

/** Maps for a photo, made once and cached. Textures start blank and fill in when the photo has loaded. */
export function leafMaps(p: LeafPhotoSpec): LeafMaps {
  const key = keyOf(p);
  const hit = cache.get(key);
  if (hit) return hit;
  const a = blankCanvas();
  const n = blankCanvas();
  const ax = a.getContext("2d")!;
  ax.fillStyle = "#5a8a3a";
  ax.fillRect(0, 0, MAP_W, MAP_H);
  const nx = n.getContext("2d")!;
  nx.fillStyle = "rgb(128,128,255)";
  nx.fillRect(0, 0, MAP_W, MAP_H);
  const albedo = new THREE.CanvasTexture(a);
  albedo.colorSpace = THREE.NoColorSpace; // decoded to linear in the shader (leafLook.ts): rgb stays exact next to the alpha data
  const normal = new THREE.CanvasTexture(n);
  normal.colorSpace = THREE.NoColorSpace;
  for (const t of [albedo, normal]) {
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
    t.premultiplyAlpha = false;
  }
  const maps: LeafMaps = { albedo, normal, outline: [], ready: false };
  if (cache.size > 12) cache.delete(cache.keys().next().value!); // keep a few (Lab + garden + undo)
  cache.set(key, maps);
  build(p, maps, ax, nx).catch((e) => console.warn("leaf photo:", e));
  return maps;
}

function loadPixels(src: string, max = 512): Promise<Pixels | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * s));
      c.height = Math.max(1, Math.round(img.height * s));
      const x = c.getContext("2d", { willReadFrequently: true })!;
      x.drawImage(img, 0, 0, c.width, c.height);
      resolve({ data: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height });
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Background = the median color of the border pixels; leaf = pixels far enough from it. */
export function leafMask(px: Pixels, cut: number): Uint8Array {
  const { data, w, h } = px;
  const rs: number[] = [], gs: number[] = [], bs: number[] = [];
  const push = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]);
  };
  for (let x = 0; x < w; x += 2) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y += 2) { push(0, y); push(w - 1, y); }
  const med = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];
  const br = med(rs), bg = med(gs), bb = med(bs);
  const t = (cut * 441) ** 2;
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const dr = data[i * 4] - br, dg = data[i * 4 + 1] - bg, db = data[i * 4 + 2] - bb;
    m[i] = dr * dr + dg * dg + db * db > t && data[i * 4 + 3] > 128 ? 1 : 0;
  }
  // Open (erode, then dilate) once: removes specks and thin dust.
  const er = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    er[i] = m[i] & m[i - 1] & m[i + 1] & m[i - w] & m[i + w];
  }
  const out = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    out[i] = er[i] | er[i - 1] | er[i + 1] | er[i - w] | er[i + w];
  }
  return out;
}

/**
 * Guess base and tip (fractions of the photo's width / height) from the leaf's long axis: the two ends of the
 * mask along its principal direction; the lower end is the base. Returns null if no leaf was found.
 */
export async function guessMarks(src: string, cut: number): Promise<{ base: [number, number]; tip: [number, number] } | null> {
  const px = await loadPixels(src);
  if (!px) return null;
  const m = leafMask(px, cut);
  let n = 0, sx = 0, sy = 0;
  for (let y = 0; y < px.h; y++) for (let x = 0; x < px.w; x++) if (m[y * px.w + x]) { n++; sx += x; sy += y; }
  if (n < 50) return null;
  const cx = sx / n, cy = sy / n;
  let xx = 0, yy = 0, xy = 0;
  for (let y = 0; y < px.h; y++) for (let x = 0; x < px.w; x++) if (m[y * px.w + x]) {
    const dx = x - cx, dy = y - cy;
    xx += dx * dx; yy += dy * dy; xy += dx * dy;
  }
  const ang = 0.5 * Math.atan2(2 * xy, xx - yy); // principal axis
  const ux = Math.cos(ang), uy = Math.sin(ang);
  let lo = Infinity, hi = -Infinity;
  for (let y = 0; y < px.h; y++) for (let x = 0; x < px.w; x++) if (m[y * px.w + x]) {
    const t = (x - cx) * ux + (y - cy) * uy;
    lo = Math.min(lo, t); hi = Math.max(hi, t);
  }
  let a: [number, number] = [(cx + ux * lo) / px.w, (cy + uy * lo) / px.h];
  let b: [number, number] = [(cx + ux * hi) / px.w, (cy + uy * hi) / px.h];
  if (a[1] < b[1]) [a, b] = [b, a]; // base = the lower end
  return { base: a, tip: b };
}

function sample(px: Pixels, x: number, y: number, out: number[]) {
  x = Math.min(px.w - 1.001, Math.max(0, x));
  y = Math.min(px.h - 1.001, Math.max(0, y));
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const i00 = (y0 * px.w + x0) * 4, i10 = i00 + 4, i01 = i00 + px.w * 4, i11 = i01 + 4;
  for (let c = 0; c < 3; c++) {
    const top = px.data[i00 + c] * (1 - fx) + px.data[i10 + c] * fx;
    const bot = px.data[i01 + c] * (1 - fx) + px.data[i11 + c] * fx;
    out[c] = top * (1 - fy) + bot * fy;
  }
}

/** Separable box blur, repeated (≈ Gaussian), on a W × H float field. */
function blur(src: Float32Array, w: number, h: number, r: number, passes = 2): Float32Array {
  let a = src.slice();
  const b = new Float32Array(w * h);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0, n = 0;
        for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += a[y * w + xx]; n++; } }
        b[y * w + x] = s / n;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0, n = 0;
        for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += b[yy * w + x]; n++; } }
        a[y * w + x] = s / n;
      }
    }
  }
  return a;
}

async function build(p: LeafPhotoSpec, maps: LeafMaps, ax: CanvasRenderingContext2D, nx: CanvasRenderingContext2D) {
  const [px, nPx, hPx] = await Promise.all([loadPixels(p.src), loadPixels(p.normalSrc), loadPixels(p.heightSrc)]);
  if (!px) return;
  const mask = leafMask(px, p.cut);

  // Leaf axis in photo pixels.
  const bx = p.base[0] * px.w, by = p.base[1] * px.h;
  const tx = p.tip[0] * px.w, ty = p.tip[1] * px.h;
  const len = Math.max(1, Math.hypot(tx - bx, ty - by));
  const ux = (tx - bx) / len, uy = (ty - by) / len; // base → tip
  const nxp = -uy, nyp = ux; // across: from the leaf's left to its right as seen in the photo (tip up)
  const reach = len * 0.9;

  // Left / right edge at every row, measured from the axis.
  const W = MAP_W, H = MAP_H;
  const left = new Float32Array(H), right = new Float32Array(H);
  const inMask = (x: number, y: number) => {
    const xi = Math.round(x), yi = Math.round(y);
    return xi >= 0 && yi >= 0 && xi < px.w && yi < px.h && mask[yi * px.w + xi] === 1;
  };
  for (let r = 0; r < H; r++) {
    const v = (r + 0.5) / H;
    const cx = bx + ux * len * v, cy = by + uy * len * v;
    // Walk out from the axis; stop after a gap of 3 px (the edge), so a neighbouring leaf isn't picked up.
    const walk = (dir: number) => {
      let last = 0, gap = 0;
      for (let s = 0; s <= reach; s += 0.5) {
        if (inMask(cx + nxp * s * dir, cy + nyp * s * dir)) { last = s; gap = 0; }
        else if (++gap > 6 && last > 0) break;
        else if (s > reach * 0.25 && last === 0) break;
      }
      return last;
    };
    left[r] = -walk(-1);
    right[r] = walk(1);
  }
  // Smooth the edges a little (photo noise), keep real teeth.
  const smooth = (e: Float32Array) => {
    const o = e.slice();
    for (let r = 1; r < H - 1; r++) o[r] = (e[r - 1] + 2 * e[r] + e[r + 1]) / 4;
    return o;
  };
  const L = smooth(left), R = smooth(right);

  // Outline → profile (half-width as a fraction of length; the photo's leaf may be asymmetric, we use the mean).
  maps.outline = Array.from({ length: PROFILE_SAMPLES }, (_, i) => {
    const r = Math.min(H - 1, Math.round((i / (PROFILE_SAMPLES - 1)) * (H - 1)));
    return Math.min(0.8, (R[r] - L[r]) / 2 / len);
  });

  // Straighten: row = along (canvas top row = tip, since the texture is flipped), column = across.
  const rgb = new Float32Array(W * H * 3);
  const lum = new Float32Array(W * H);
  const hUp = hPx ? new Float32Array(W * H) : null;
  const nUp = nPx ? new Float32Array(W * H * 3) : null;
  const tmp = [0, 0, 0];
  const at = (q: Pixels, x: number, y: number) => {
    sample(q, (x / px.w) * q.w, (y / px.h) * q.h, tmp);
    return tmp;
  };
  for (let row = 0; row < H; row++) {
    const r = H - 1 - row; // r = along index (0 base)
    const v = (r + 0.5) / H;
    const cx = bx + ux * len * v, cy = by + uy * len * v;
    for (let c = 0; c < W; c++) {
      const u = 0.025 + 0.95 * ((c + 0.5) / W); // a hair inside the edge, so no background shows
      const s = L[r] + (R[r] - L[r]) * u;
      const x = cx + nxp * s, y = cy + nyp * s;
      const i = row * W + c;
      sample(px, x, y, tmp);
      rgb[i * 3] = tmp[0]; rgb[i * 3 + 1] = tmp[1]; rgb[i * 3 + 2] = tmp[2];
      lum[i] = (0.3 * tmp[0] + 0.59 * tmp[1] + 0.11 * tmp[2]) / 255;
      if (hPx && hUp) hUp[i] = at(hPx, x, y)[0] / 255;
      if (nPx && nUp) {
        const t = at(nPx, x, y);
        nUp[i * 3] = t[0] / 127.5 - 1; nUp[i * 3 + 1] = t[1] / 127.5 - 1; nUp[i * 3 + 2] = t[2] / 127.5 - 1;
      }
    }
  }

  // Veins: thin lines brighter than their surroundings (most leaves), or darker (darkVeins).
  const fine = blur(lum, W, H, 1, 1);
  const wide = blur(lum, W, H, 6);
  const sign = p.darkVeins ? -1 : 1;
  const hp = new Float32Array(W * H);
  let sd = 0;
  for (let i = 0; i < W * H; i++) { hp[i] = sign * (fine[i] - wide[i]); sd += hp[i] * hp[i]; }
  sd = Math.sqrt(sd / (W * H)) || 1;
  const vein = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) vein[i] = Math.min(1, Math.max(0, hp[i] / (2.5 * sd)));
  const veinSoft = blur(vein, W, H, 2, 1);

  // Height (0 … 1, 0.5 = flat): veins sunk (front), blade bulging a little between them, flat toward the edge.
  const broad = blur(veinSoft, W, H, 10);
  let height: Float32Array;
  if (hUp) {
    height = hUp;
  } else {
    height = new Float32Array(W * H);
    for (let row = 0; row < H; row++) for (let c = 0; c < W; c++) {
      const i = row * W + c;
      const edge = Math.sin(Math.PI * ((c + 0.5) / W)); // 0 at the edges
      height[i] = 0.5 - 0.35 * veinSoft[i] + 0.25 * (0.35 - broad[i]) * edge;
    }
  }

  // Normal map from height (x across = columns, y along = up the leaf = −rows), or the uploaded one turned with
  // the leaf: the photo's "up" is turned onto the leaf axis.
  const ang = Math.atan2(ux, -uy); // angle of base → tip from photo-up, clockwise
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const nOut = new Uint8ClampedArray(W * H * 4);
  const aOut = new Uint8ClampedArray(W * H * 4);
  const k = 6; // slope gain of the computed normal
  for (let row = 0; row < H; row++) for (let c = 0; c < W; c++) {
    const i = row * W + c;
    let nx_ = 0, ny_ = 0, nz_ = 1;
    if (nUp) {
      const x0 = nUp[i * 3], y0 = nUp[i * 3 + 1];
      nx_ = x0 * ca + y0 * sa; ny_ = -x0 * sa + y0 * ca; nz_ = nUp[i * 3 + 2];
    } else {
      const hl = height[row * W + Math.max(0, c - 1)], hr = height[row * W + Math.min(W - 1, c + 1)];
      const hd = height[Math.min(H - 1, row + 1) * W + c], hu = height[Math.max(0, row - 1) * W + c]; // hu = toward tip
      nx_ = -(hr - hl) * k; ny_ = -(hu - hd) * k * 0.5; nz_ = 1;
    }
    const l = Math.hypot(nx_, ny_, nz_) || 1;
    nOut[i * 4] = (nx_ / l) * 127.5 + 127.5;
    nOut[i * 4 + 1] = (ny_ / l) * 127.5 + 127.5;
    nOut[i * 4 + 2] = (nz_ / l) * 127.5 + 127.5;
    nOut[i * 4 + 3] = height[i] * 255;
    aOut[i * 4] = rgb[i * 3]; aOut[i * 4 + 1] = rgb[i * 3 + 1]; aOut[i * 4 + 2] = rgb[i * 3 + 2];
    // Thickness: veins and the midrib thick, the blade thin, thinning toward the edge.
    const edge = Math.sin(Math.PI * ((c + 0.5) / W));
    aOut[i * 4 + 3] = Math.min(1, 0.15 + 0.85 * veinSoft[i] * 1.6 + 0.1 * edge) * 255;
  }
  ax.putImageData(new ImageData(aOut, W, H), 0, 0);
  nx.putImageData(new ImageData(nOut, W, H), 0, 0);
  maps.albedo.needsUpdate = true;
  maps.normal.needsUpdate = true;
  maps.ready = true;
  for (const f of listeners) f(maps);
}

const listeners = new Set<(m: LeafMaps) => void>();
/** Called when a photo's maps are done (the panel uses it to offer the outline). */
export function onLeafMaps(f: (m: LeafMaps) => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Debug / panel preview: the straightened maps as data URLs. */
export function mapPreview(m: LeafMaps): { albedo: string; normal: string } {
  // Alpha holds thickness / height: show opaque.
  const opaque = (src: HTMLCanvasElement) => {
    const c = document.createElement("canvas");
    c.width = src.width;
    c.height = src.height;
    const x = c.getContext("2d")!;
    const d = src.getContext("2d")!.getImageData(0, 0, src.width, src.height);
    for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255;
    x.putImageData(d, 0, 0);
    return c.toDataURL();
  };
  return { albedo: opaque(m.albedo.image as HTMLCanvasElement), normal: opaque(m.normal.image as HTMLCanvasElement) };
}

/** Shrinks an uploaded photo for storage in the flower (JPEG ≤ 512 px; maps keep their own 256 × 512). */
export function shrinkPhoto(file: File, max = 512, type = "image/jpeg"): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * s));
      c.height = Math.max(1, Math.round(img.height * s));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL(type, 0.88));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read that image")); };
    img.src = url;
  });
}
