// Random color ramps for the Material Lab (owner, 2026-12-09: "allow randomizing color").

/** A random palette of n colors that belong together (Material Lab, owner 2026-12-09): one random base hue, the
 *  others placed by a random scheme (close neighbours, opposite, or thirds), with light and saturation varied along
 *  the ramp so it reads as a gradient rather than flat steps. */
export function randomRamp(n: number): string[] {
  const base = Math.random() * 360;
  const scheme = [[0, 25, -25, 50, -50], [0, 180, 30, 210, -30], [0, 120, 240, 60, 180]][Math.floor(Math.random() * 3)];
  const sat = 45 + Math.random() * 45;
  const dark = 22 + Math.random() * 25, light = 62 + Math.random() * 30, up = Math.random() < 0.5;
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0;
    const h = (base + scheme[i % scheme.length] + (Math.random() - 0.5) * 16 + 360) % 360;
    const s = Math.min(100, Math.max(15, sat + (Math.random() - 0.5) * 30));
    const l = dark + (light - dark) * (up ? t : 1 - t);
    out.push(hsl(h, s, l));
  }
  return out;
}
function hsl(h: number, s: number, l: number) {
  s /= 100; l /= 100;
  const f = (k: number) => {
    const a = s * Math.min(l, 1 - l), x = (k + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1)))).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
