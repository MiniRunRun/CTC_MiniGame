// How the silver haze is painted (haze.tsx): no page and no three.js in here, so a worker can use it too.
export const FPS = 15; // pictures a second: plenty for something this soft and slow

/** A soft dark lens: center, half-size, turn (radians), how dark (0 – 1). x and y run 0 – 1, y down. */
type Smoke = [x: number, y: number, rx: number, ry: number, turn: number, dark: number];
/** One picture: the smoke, and how bright the light between is. */
export const SCENES = {
  // title: white in the middle, where the word stands; smoke at the edges and two lenses
  title: [[-0.02, 0.27, 0.11, 0.13, 0.3, 0.9], [0.2, 0.8, 0.12, 0.13, -0.6, 0.8], [0.62, 0.15, 0.045, 0.15, 0.5, 0.62], [0.47, 0.84, 0.045, 0.12, 0.45, 0.66], [1.05, 0.76, 0.09, 0.12, 0.05, 0.85], [0.8, 0.82, 0.045, 0.13, -0.4, 0.6], [1.05, 0.2, 0.06, 0.1, 0.2, 0.6]],
  // Construct: light in the middle for the plants, smoke standing at both sides
  row: [[-0.03, 0.12, 0.09, 0.2, 0.3, 0.6], [0.2, 0.95, 0.07, 0.3, 0.2, 0.42], [1.0, 0.45, 0.15, 0.4, -0.12, 0.66], [0.79, 0.1, 0.06, 0.26, -0.25, 0.4], [0.5, 1.12, 0.5, 0.18, 0, 0.35]],
  // editor: the panels stand on light; smoke only passes behind the plant
  edit: [[0.36, 0.26, 0.07, 0.24, 0.35, 0.34], [0.65, 0.74, 0.08, 0.26, 0.3, 0.38], [0.5, 1.12, 0.4, 0.16, 0, 0.35], [0.5, -0.12, 0.3, 0.16, 0, 0.3]],
  // garden sky: slate above and to the sides, light rising from the horizon, so the white bed stands out
  garden: [[0.02, 0.1, 0.16, 0.24, 0.5, 0.42], [1.0, 0.26, 0.1, 0.26, -0.2, 0.5], [0.62, 0.02, 0.07, 0.2, 0.5, 0.5], [0.3, 0.34, 0.06, 0.14, 0.6, 0.26], [0.5, 0.34, 1.4, 0.2, 0, 0.2], [0.5, 0.7, 2, 0.5, 0, 0.16]],
  // the loading bar: a thin strip through the middle, only a touch of the haze's blue, a little deeper in two places
  load: [[0.5, 0.5, 4, 3, 0, 0.13], [0.22, 0.5, 0.1, 0.5, 0.3, 0.16], [0.72, 0.5, 0.11, 0.5, -0.3, 0.2]],
} satisfies Record<string, Smoke[]>;
export type HazeKind = keyof typeof SCENES;

/** Darkness → color: white light, ice blue at the edge of the light, grey, slate, near black. */
const STOPS: [number, number, number, number][] = [
  [0, 255, 255, 255], [0.12, 244, 247, 254], [0.28, 206, 215, 234], [0.5, 136, 145, 162], [0.75, 70, 76, 88], [1, 28, 30, 36],
];
const RAMP = (() => {
  const out = new Float32Array(257 * 3);
  for (let i = 0; i <= 256; i++) {
    const t = i / 256;
    let k = 0;
    while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
    const a = STOPS[k], b = STOPS[k + 1], u = (t - a[0]) / (b[0] - a[0]);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * u;
  }
  return out;
})();

/** Paints one moment (`t`, seconds) of a scene into `img`. Every shadow has one tight side and one that trails away,
 *  and the whole picture is bent twice, so nothing reads as an ellipse. */
export function paint(img: ImageData, smoke: Smoke[], t: number) {
  const { width: w, height: h, data } = img;
  const cs = smoke.map((s, i) => {
    const turn = s[4] + 0.12 * Math.sin(t * 0.07 + i);
    return [s[0] + 0.02 * Math.sin(t * 0.11 + i * 2.1), s[1] + 0.03 * Math.sin(t * 0.09 + i * 1.3), 1 / s[2], 1 / s[3], Math.cos(turn), Math.sin(turn), s[5], i % 2 ? 1 : -1, i * 1.7];
  });
  for (let y = 0, o = 0; y < h; y++) {
    const v = y / (h - 1);
    for (let x = 0; x < w; x++, o += 4) {
      const u0 = x / (w - 1);
      const p = Math.sin(v * 4.6 + u0 * 2.3 + t * 0.13), q = Math.sin(u0 * 5.1 - v * 2.7 + t * 0.1);
      const u = u0 + 0.05 * p + 0.022 * Math.sin(v * 10.5 + q * 1.6 - t * 0.17), vv = v + 0.07 * q + 0.03 * Math.sin(u0 * 9 + p * 1.8);
      let light = 1;
      for (const c of cs) {
        const dx = u - c[0], dy = vv - c[1];
        let a = (dx * c[4] + dy * c[5]) * c[2];
        const b = (dy * c[4] - dx * c[5]) * c[3];
        a += 0.35 * Math.sin(b * 1.9 + c[8]); // a waist: the shadow narrows and swells along its length
        if (a * c[7] > 0) a *= 0.55; // the trailing side
        const d = a * a + b * b;
        if (d < 8) light *= 1 - c[6] * Math.exp(-d * 0.95 - d * d * 0.12);
      }
      // a little noise before rounding, so the long soft ramps don't band
      const i = Math.max(0, Math.min(256, Math.round((1 - light) * 256 + (Math.random() - 0.5) * 1.6))) * 3;
      data[o] = RAMP[i]; data[o + 1] = RAMP[i + 1]; data[o + 2] = RAMP[i + 2]; data[o + 3] = 255;
    }
  }
}
