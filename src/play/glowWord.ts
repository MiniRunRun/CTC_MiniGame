// The word of the second title (owner, 2026-12-13: "glow inside the letters and outside them, the outermost part
// distorted so it blends into the background; alien"). The word becomes a distance field once (how far every point is
// from the letters' edge), and the shader draws everything from that distance: strokes of pure light, as white as the glow around them (owner,
// 2026-12-13; they had a dark core before), then an aura in the haze's own smoke color that is bent more the farther out it is, with
// thin echoes of the outline in it, until nothing is left.
import * as THREE from "three";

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
function distances(grid: Float64Array, w: number, h: number) {
  const m = Math.max(w, h), f = new Float64Array(m), d = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = grid[y * w + x]; pass(f, h, d, v, z); for (let y = 0; y < h; y++) grid[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = grid[y * w + x]; pass(f, w, d, v, z); for (let x = 0; x < w; x++) grid[y * w + x] = d[x]; }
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
  return { texture, w: w / CAP, h: h / CAP, word: wide / CAP };
}

export function glowMaterial(f: ReturnType<typeof wordField>) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { uMap: { value: f.texture }, uSize: { value: new THREE.Vector2(f.w, f.h) }, uT: { value: 0 },
      uWeight: { value: 0 }, uSoft: { value: 0.004 }, uDark: { value: 0 }, uGlow: { value: 0.02 }, uAura: { value: 0.85 }, uAuraDark: { value: 0.46 }, uReach: { value: 0.29 }, uBend: { value: 1 } }, // titleTune.ts
    vertexShader: "uniform vec2 uSize; varying vec2 vP; void main() { vP = (uv - 0.5) * uSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec2 uSize; uniform float uT, uWeight, uSoft, uDark, uGlow, uAura, uAuraDark, uReach, uBend; varying vec2 vP;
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
      float sd(vec2 p) { return texture2D(uMap, p / uSize + 0.5).r; }
      void main() {
        float d0 = sd(vP), far = smoothstep(0.03, 0.7, d0);
        // the aura is bent: not at all at the letters, strongly far out, and drawn up and down into long threads
        vec2 q = vP * 1.3 + vec2(0.0, uT * 0.09);
        vec2 bend = vec2(n(q + 3.1), n(q * 1.2 + 17.0)) + 0.5 * vec2(n(q * 2.7 - uT * 0.11), n(q * 2.9 + 41.0));
        vec2 p = vP + far * bend * uBend * vec2(1.0, 0.8);
        p.y *= 1.0 - far * 0.55 * min(uBend, 1.4) * smoothstep(0.0, 0.4, n(vec2(vP.x * 3.0 + bend.x * 1.4, uT * 0.1)));
        float d = max(sd(p), 0.0), e = sd(vP + 0.012 * vec2(n(vP * 7.0 + uT * 0.2), n(vP * 7.0 + 9.0 - uT * 0.2))) - uWeight;
        float aa = fwidth(e) * 0.8 + uSoft;
        float inside = 1.0 - smoothstep(-aa, aa, e);
        // every color is one of the haze's own (haze.tsx STOPS): how dark it is, 0 white light to 1 smoke
        float lit = exp(-max(e, 0.0) / max(uGlow, 0.001));
        float away = 1.0 - smoothstep(0.1, 1.15 + bend.x * 0.5, d0);
        float aura = exp(-d / uReach) * away * away;
        float echo = smoothstep(0.6, 1.0, sin(d * 40.0 - uT * 0.6)) * far;
        // outside: white light on the letters' edge, then smoke that thins out, with the outline's echoes in it
        float outD = mix(uAuraDark, uAuraDark * 0.43, smoothstep(0.0, 0.35, d)) * (1.0 - clamp(lit * 0.95 + echo * 0.45, 0.0, 1.0));
        float outA = clamp(max(aura * uAura, lit), 0.0, 1.0);
        vec2 rim = smoothstep(vec2(0.5), vec2(0.36), abs(vP / uSize)); // nothing reaches the sheet's own edge
        gl_FragColor = vec4(haze(mix(outD, uDark, inside)), mix(outA * rim.x * rim.y, 1.0, inside));
      }`,
  });
}
