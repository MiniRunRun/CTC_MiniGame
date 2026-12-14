// The word of the second title (owner, 2026-12-13: "glow inside the letters and outside them, the outermost part
// distorted so it blends into the background; alien"). The word becomes a distance field once (how far every point is
// from the letters' edge), and the shader draws everything from that distance: strokes of pure light, as white as the glow around them (owner,
// 2026-12-13; they had a dark core before), then an aura in the haze's own smoke color that is bent more the farther out it is, with
// thin echoes of the outline in it, until nothing is left.
import * as THREE from "three";
import type { TitleTune } from "./titleTune";
import { penOf, strokesOf } from "./letterStrokes";

const CAP = 190; // height of a capital on the field, px
const PAD = 1.35; // field around the word, × a capital's height

/** Squared distance to the nearest marked cell along one row or column (Felzenszwalb & Huttenlocher). */
function pass(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = 0;
    do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  for (let q = 0, i = 0; q < n; q++) { while (z[i + 1] < q) i++; d[q] = f[v[i]] + (q - v[i]) ** 2; }
}
export function distances(grid: Float64Array, w: number, h: number) {
  const m = Math.max(w, h), f = new Float64Array(m), d = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = grid[y * w + x]; pass(f, h, d, v, z); for (let y = 0; y < h; y++) grid[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = grid[y * w + x]; pass(f, w, d, v, z); for (let x = 0; x < w; x++) grid[y * w + x] = d[x]; }
}

/** When each spot of the word is written: red = when along its letter's strokes (0 – 1), green = which letter. `ink` holds
 *  the moment the pen first touches a spot, `fog` the same spread softly over the letters' surroundings. `at` is where each
 *  letter stands on the field, px. */
function writing(text: string, font: string, at: { x0: number; x1: number; y0: number; y1: number }[], w: number, h: number) {
  const PEN = penOf(font), dots: { x: number; y: number; s: number; i: number }[] = [];
  [...text].forEach((ch, i) => {
    const b = at[i], half = CAP * 0.07, strokes = strokesOf(ch, font);
    const px = strokes.map((l) => l.map(([x, y]) => [b.x0 + half + x * (b.x1 - b.x0 - half * 2), b.y0 + half + y * (b.y1 - b.y0 - half * 2)]));
    const step = 3, mine: typeof dots = [];
    let gone = 0;
    for (const l of px) {
      for (let k = 1; k < l.length; k++) {
        const [ax, ay] = l[k - 1], [bx, by] = l[k], len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(len / step));
        for (let j = 0; j <= n; j++) mine.push({ x: ax + ((bx - ax) * j) / n, y: ay + ((by - ay) * j) / n, s: gone + (len * j) / n, i });
        gone += len;
      }
      gone += CAP * 0.12; // the pen is lifted
    }
    const last = gone - CAP * 0.12;
    for (const d of mine) { d.s /= Math.max(1, last); dots.push(d); }
  });
  const map = (cell: number, of: (x: number, y: number) => [number, number]) => {
    const mw = Math.ceil(w / cell), mh = Math.ceil(h / cell), data = new Uint16Array(mw * mh * 2);
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
      const [s, i] = of(((x + 0.5) * w) / mw, ((y + 0.5) * h) / mh), o = (y * mw + x) * 2;
      data[o] = THREE.DataUtils.toHalfFloat(s); data[o + 1] = THREE.DataUtils.toHalfFloat(i);
    }
    const t = new THREE.DataTexture(data, mw, mh, THREE.RGFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  const pen = (PEN * CAP) ** 2;
  // Only the dots that can matter to a square of the map are looked through for its spots: the same result, and the word is
  // there in a tenth of the time (2026-12-15).
  const SQUARE = 24, reach = SQUARE * Math.SQRT1_2, squares = new Map<number, typeof dots>();
  const around = (x: number, y: number) => {
    const i = Math.floor(x / SQUARE), j = Math.floor(y / SQUARE), key = j * 4096 + i;
    let l = squares.get(key);
    if (!l) {
      const cx = (i + 0.5) * SQUARE, cy = (j + 0.5) * SQUARE, far = dots.map((d) => Math.hypot(d.x - cx, d.y - cy));
      const most = Math.max(far.reduce((m, v) => Math.min(m, v), Infinity) + reach * 2, PEN * CAP + reach) + 0.01;
      squares.set(key, (l = dots.filter((_, k) => far[k] <= most)));
    }
    return l;
  };
  const ink = map(3, (x, y) => {
    const dots = around(x, y);
    let near = Infinity, best = dots[0], first: typeof best | null = null;
    for (const d of dots) { const q = (d.x - x) ** 2 + (d.y - y) ** 2; if (q < near) { near = q; best = d; } }
    if (near < pen) for (const d of dots) if (d.i === best.i && (!first || d.s < first.s) && (d.x - x) ** 2 + (d.y - y) ** 2 < pen) first = d;
    // the pen's round tip: a spot at the stroke's side is reached as soon as one on its middle beside it
    return [first ? Math.min(best.s, first.s + PEN * 0.25) : best.s, best.i];
  });
  const few = dots.filter((_, k) => k % 4 === 0), soft = (CAP * 0.2) ** 2;
  const fog = map(14, (x, y) => {
    let sum = 0, s = 0, i = 0;
    for (const d of few) { const k = 1 / ((d.x - x) ** 2 + (d.y - y) ** 2 + soft) ** 2; sum += k; s += k * d.s; i += k * d.i; }
    return [s / sum, i / sum];
  });
  return { ink, fog };
}

/** The word's distance field, in capitals' heights (inside negative); `w`, `h` its size and `word` the word's width, in
 *  the same unit. */
export function wordField(text: string, font: string) {
  const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
  g.font = `500 1000px ${font}`;
  const px = (CAP / g.measureText("H").actualBoundingBoxAscent) * 1000;
  g.font = `500 ${px}px ${font}`;
  const m = g.measureText(text), pad = Math.round(CAP * PAD), wide = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
  const w = (c.width = wide + pad * 2), h = (c.height = CAP + pad * 2);
  g.font = `500 ${px}px ${font}`;
  g.fillText(text, pad + m.actualBoundingBoxLeft, pad + CAP);
  const a = g.getImageData(0, 0, w, h).data;
  const out = new Float64Array(w * h), inn = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) { // the edge's own softness gives the distance below one pixel
    const k = a[i * 4 + 3] / 255;
    out[i] = k === 1 ? 0 : k === 0 ? 1e20 : Math.max(0, 0.5 - k) ** 2;
    inn[i] = k === 0 ? 0 : k === 1 ? 1e20 : Math.max(0, k - 0.5) ** 2;
  }
  distances(out, w, h); distances(inn, w, h);
  const data = new Uint16Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    data[(h - 1 - y) * w + x] = THREE.DataUtils.toHalfFloat((Math.sqrt(out[i]) - Math.sqrt(inn[i])) / CAP);
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const left = pad + m.actualBoundingBoxLeft, foot = h - pad - CAP; // the base line, from below
  const at = [...text].map((ch, i) => {
    const x = left + g.measureText(text.slice(0, i + 1)).width - g.measureText(ch).width, b = g.measureText(ch); // kerning counted
    return { x0: x - b.actualBoundingBoxLeft, x1: x + b.actualBoundingBoxRight, y0: foot - b.actualBoundingBoxDescent, y1: foot + b.actualBoundingBoxAscent };
  });
  return { texture, ...writing(text, font, at, w, h), letters: text.length, w: w / CAP, h: h / CAP, word: wide / CAP };
}

/** How far the sheet reaches past the field on every side, in capitals' heights: room for a fog that goes far. */
export const SHEET = 2.2;

/** Everything about it is a uniform (titleTune.ts), set by `tuneWord` as it draws. `half`: half the word's width. */
export function glowMaterial(f: ReturnType<typeof wordField>) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: {
      uMap: { value: f.texture }, uSize: { value: new THREE.Vector2(f.w, f.h) }, uHalf: { value: f.word / 2 }, uT: { value: 0 }, uIn: { value: 1 }, uInk: { value: f.ink }, uMist: { value: f.fog },
      uNear: { value: new THREE.Color() }, uFar: { value: new THREE.Color() },
      ...Object.fromEntries(Object.keys(NUMBERS).map((k) => [k, { value: 0 }])),
    },
    vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap, uInk, uMist; uniform vec2 uSize; uniform vec3 uNear, uFar; uniform float uHalf, uT, uIn, ${Object.keys(NUMBERS).join(", ")}; varying vec2 vP;
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y) - 0.5; }
      vec3 haze(float t) {
        vec3 c = mix(vec3(1.0), vec3(0.957, 0.969, 0.996), smoothstep(0.0, 0.12, t));
        c = mix(c, vec3(0.808, 0.843, 0.918), smoothstep(0.12, 0.28, t));
        c = mix(c, vec3(0.533, 0.569, 0.635), smoothstep(0.28, 0.5, t));
        c = mix(c, vec3(0.275, 0.298, 0.345), smoothstep(0.5, 0.75, t));
        return mix(c, vec3(0.11, 0.118, 0.141), smoothstep(0.75, 1.0, t));
      }
      float sd(vec2 p) { vec2 e = uSize * 0.5 - 0.01, c = clamp(p, -e, e); return texture2D(uMap, c / uSize + 0.5).r + length(p - c); }
      // the pressed word (after the owner's RELIEF tool): how deep the paper is pressed at p, unevenly and eaten away
      float pressed(vec2 p) {
        float e = sd(p) - uWeight + uCorrode * (0.035 * n(p * 17.0) + 0.022 * n(p * 43.0));
        float t = clamp(-e / 0.055, 0.0, 1.0), worn = 0.7 * (n(p * 4.0 + 19.0) + 0.5) + 0.3 * (n(p * 11.0 + 41.0) + 0.5);
        float pits = smoothstep(0.12, 0.4, n(p * 26.0 + 7.0)) * 0.6 + n(p * 70.0) * 0.16;
        return t * t * (3.0 - 2.0 * t) * (1.0 - uCorrode * (1.1 * (1.0 - worn) + pits));
      }
      // when a letter starts, 0 – 1: not in their order and never the same step, so every offset differs (owner, 2026-12-13)
      float lag(float i) { return fract(i * 0.618034); }
      float slow(float t) { return mix(t, t * t * t * (t * (t * 6.0 - 15.0) + 10.0), 0.6); } // a slow start and end, and in between a pen one can follow
      /** How long ago the pen passed the stroke nearest to p (negative: not yet), in lengths of the letter's writing. */
      float since(vec2 p) {
        vec2 ink = texture2D(uInk, clamp(p / uSize + 0.5, 0.002, 0.998)).rg;
        float spread = uEnterStagger * ${f.letters - 1}.0;
        float t = slow(clamp(uIn * (1.0 + spread) - lag(floor(ink.g + 0.5)) * spread, 0.0, 1.0));
        return t * 1.15 - ink.r;
      }
      /** The same for the fog around, without edges between one stroke's and the next's. */
      float sinceFog(vec2 p) {
        vec2 fog = texture2D(uMist, clamp(p / uSize + 0.5, 0.002, 0.998)).rg;
        float spread = uEnterStagger * ${f.letters - 1}.0, late = mix(lag(floor(fog.g)), lag(floor(fog.g) + 1.0), fract(fog.g));
        return slow(clamp(uIn * (1.0 + spread) - late * spread, 0.0, 1.0)) * 1.4 - fog.r;
      }
      /** The band of smoke along a line written \`age\` ago, at distance d from it. */
      float band(float age, float d) { return smoothstep(0.0, 0.07, age) * (1.0 - smoothstep(0.03, 0.21, d)); }
      void main() {
        // ── the eye: calm and sharp around the middle, bulging, bent and soft toward the ends
        float r = length(vP) / uHalf, out_ = smoothstep(uClear, 1.08, r);
        vec2 L = vP * (1.0 - uEye * 0.42 * (1.0 - min(r * r, 1.0)));

        // ── the entrance. What has not come yet is bent, soft and unseen; it comes as fog, then light, then the word itself
        float here = 1.0, mist = 1.0, glow = 1.0;
        if (uEnter > 0.5 && uIn < 1.0) {
          if (uEnter > 1.5) {
            float order = uEnter < 2.5 ? (vP.x + uHalf + 0.5) / (uHalf * 2.0 + 1.0) // left to right
              : n(vP * 1.9 + 5.0) + 0.5 + n(vP * 6.0) * 0.25;                      // in patches
            float front = uIn * (1.0 + uEnterSoft);
            here = uEnter > 3.5 ? uIn : 1.0 - smoothstep(front - uEnterSoft, front, order); // or all at once, out of the mist
            mist = smoothstep(0.0, 0.7, here);
          }
        }
        float early = uEnter < 1.5 ? 0.0 : 1.0 - here; // written letters are never bent

        vec2 wob = vec2(n(vP * 2.3 + vec2(uT * 0.13, 3.0)), n(vP * 2.3 + vec2(9.0, -uT * 0.13))) + 0.4 * vec2(n(vP * 6.1 + 1.0), n(vP * 6.1 + 23.0));
        L += wob * (out_ * uEdgeBend * 0.5 + early * uEnterBend * 0.7);
        float soft = out_ * uEdgeBlur * 0.17 + early * uEnterSoft * 0.2;

        float d0 = sd(L), far = smoothstep(0.03, 0.7 * uRange, d0);
        if (uEnter > 0.5 && uEnter < 1.5 && uIn < 1.0) { // written: every letter along its strokes, each starting at its own moment
          float edge = 0.008 + uEnterSoft * 0.05, age = since(L);
          here = smoothstep(0.0, edge, age);
          // A band of smoke right along the line, so the pen can be followed, and the wide fog with its rings, bends and
          // threads right behind it, spreading out from what is written (owner, 2026-12-14: both at the same time)
          float a = 0.0;
          for (int k = 0; k < 8; k++) { float c = float(k) * 0.7854; a += band(since(L + (k % 2 == 0 ? 0.035 : 0.07) * vec2(cos(c), sin(c))), d0); }
          float old = sinceFog(L), reach = 2.8 * smoothstep(0.02, 0.4, old);
          float wide = smoothstep(0.02, 0.2, old) * mix(1.0 - smoothstep(reach * 0.25, reach + 0.01, d0), 1.0, smoothstep(0.3, 0.4, old));
          glow = mix(a / 8.0, band(age, d0), 0.35);
          mist = 1.0 - (1.0 - glow) * (1.0 - wide); glow = mist;
        }
        float e = sd(L + 0.012 * vec2(n(vP * 7.0 + uT * 0.2), n(vP * 7.0 + 9.0 - uT * 0.2))) - uWeight;
        float aa = fwidth(e) * 0.8 + uSoft + soft;
        float inside = 1.0 - smoothstep(-aa, aa, e + soft * 0.35);
        float lit = exp(-max(e, 0.0) / max(uGlow + soft * 0.4, 0.001)) * glow * min(1.0, uGlow * 200.0) * (1.0 - 0.4 * min(soft * 6.0, 1.0));

        // ── the fog: the word's aura, not bent at the letters, strongly far out, drawn up and down into long threads;
        //    every further layer lies over the one before, larger, bent more and thinner
        float fa = 0.0, fd = 0.0, fg = 0.0, fe = 0.0;
        for (int i = 0; i < 6; i++) {
          float k = float(i);
          if (k >= uLayers) break;
          float s = uBlob * (1.0 + 0.4 * k);
          vec2 q = L * 1.3 / s + vec2(k * 13.7, k * 7.1 + uT * 0.09);
          vec2 bend = vec2(n(q + 3.1), n(q * 1.2 + 17.0)) + 0.5 * vec2(n(q * 2.7 - uT * 0.11), n(q * 2.9 + 41.0));
          vec2 p = L + far * bend * uBend * uRange * (1.0 + 0.35 * k) * vec2(1.0, 0.8);
          p.y *= 1.0 - far * 0.55 * min(uBend, 1.4) * smoothstep(0.0, 0.4, n(vec2(L.x * 3.0 / s + bend.x * 1.4 + k * 5.0, uT * 0.1)));
          float d = max(sd(p), 0.0), away = 1.0 - smoothstep(0.1 * uRange, (1.15 + bend.x * 0.5) * uRange, d0);
          float a = clamp(exp(-d / uReach) * away * away * uAura * pow(0.78, k), 0.0, 1.0), g = smoothstep(0.0, uFade, d);
          float ring = smoothstep(0.6, 1.0, sin(d * uRings - uT * 0.6 + k * 2.0)) * far * uEcho;
          float all = fa + a * (1.0 - fa), w = a / max(all, 1e-4);
          fd = mix(fd, mix(uAuraDark, uAuraFar, g), w); fg = mix(fg, g, w); fe = mix(fe, ring, w);
          fa = all;
        }
        // light in the fog itself, around the whole word
        float bloom = glow * uFogGlow * exp(-max(d0, 0.0) / uFogGlowReach);
        float white = 1.0 - (1.0 - clamp(lit * 0.95 + fe, 0.0, 1.0)) * (1.0 - bloom);
        vec3 fog = mix(haze(fd * (1.0 - white)), mix(mix(uNear, uFar, fg), vec3(1.0), white), uTint);
        float fogA = clamp(max(max(fa, lit), bloom * 0.95), 0.0, 1.0) * mist;

        // ── the word's material: light (or smoke, by its darkness), or pressed into the paper
        vec3 word = haze(uDark);
        if (uMaterial > 0.5 && inside > 0.0) {
          float t = max(fwidth(vP.x) * 1.2, 0.006), a = radians(uLight);
          float m = pressed(L);
          vec2 slope = vec2(pressed(L + vec2(t, 0.0)) - m, pressed(L + vec2(0.0, t)) - m) / t * uDepth * 0.075;
          vec3 N = normalize(vec3(slope, 1.0)); // pressed in: the walls face the middle
          vec3 S = normalize(vec3(cos(a), sin(a), 0.75)), H = normalize(S + vec3(0.0, 0.0, 1.0));
          // in the shadow of the wall on the light's side
          float shade = smoothstep(-0.03, 0.03, sd(L + S.xy * 0.045 * uDepth) - uWeight) * step(0.0, uDepth);
          float b = (dot(N, S) - S.z) * 0.85 + (pow(max(dot(N, H), 0.0), 26.0) - pow(H.z, 26.0)) * 0.22 - shade * 0.2 * min(uDepth, 1.0) - m * 0.07 * abs(uDepth);
          word = clamp(haze(0.16 + uDark * 0.84) + b * vec3(0.9, 0.94, 1.0), 0.0, 1.0);
        }
        gl_FragColor = vec4(mix(fog, word, inside * here), mix(fogA, 1.0, inside * here));
      }`,
  });
}

/** Uniform → its number in title.json. */
const NUMBERS = {
  uMaterial: "material", uDepth: "depth", uCorrode: "corrode", uLight: "light", uWeight: "weight", uSoft: "soft", uDark: "dark", uGlow: "glow",
  uEye: "eye", uClear: "clear", uEdgeBlur: "edgeBlur", uEdgeBend: "edgeBend",
  uAura: "aura", uAuraDark: "auraDark", uAuraFar: "auraFar", uFade: "fade", uReach: "auraReach", uBend: "bend", uRange: "range", uBlob: "blob", uLayers: "layers",
  uEcho: "echo", uRings: "rings", uFogGlow: "fogGlow", uFogGlowReach: "fogGlowReach", uTint: "tint",
  uEnter: "enter", uEnterSoft: "enterSoft", uEnterBend: "enterBend", uEnterStagger: "enterStagger",
} as const;
export function tuneWord(mat: THREE.ShaderMaterial, t: TitleTune) {
  for (const [u, k] of Object.entries(NUMBERS)) mat.uniforms[u].value = t[k];
  mat.uniforms.uNear.value.setHex(t.colorNear, THREE.LinearSRGBColorSpace); // as it is on the screen: this shader writes screen colors
  mat.uniforms.uFar.value.setHex(t.colorFar, THREE.LinearSRGBColorSpace);
}
