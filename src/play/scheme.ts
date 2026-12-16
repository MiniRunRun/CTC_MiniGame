// A colour scheme to try (owner, 2026-12-15: two sets of swatches, "every screen in the preview in the same colours"). Preview only:
// `?scheme=violet` or `?scheme=mist` lays a gradient map over the whole page (an SVG filter on <body>, so things put outside the app's root are mapped too). The interface is
// nearly grey already, so its lightness decides each colour: whatever stands at a place of the usual ramp (white, ice blue,
// grey, slate, near black: hazePaint.ts) takes the scheme's colour at that place. Haze, word, panels, plants and garden alike.
// Without the query nothing happens.
type Stop = [darkness: number, hex: string];
const SCHEMES: Record<string, Stop[]> = {
  // the owner's swatches (2026-12-15), light to dark, at the usual ramp's places (0, .12, .28, .5, .75, 1)
  violet: [[0, "#efefef"], [0.12, "#f4dff7"], [0.28, "#cb97ff"], [0.5, "#5a63ff"], [0.75, "#37362b"], [1, "#201e0c"]],
  // the owner's second set: five colours, the pale one at the light and the next where the usual ramp turns grey
  mist: [[0, "#f0f6f9"], [0.28, "#727e7f"], [0.5, "#58534a"], [0.75, "#4c3524"], [1, "#141b14"]],
};
/** The usual ramp (hazePaint.ts STOPS) as lightness: where each of its places falls, 0 – 1. */
const USUAL: [number, number][] = [[0, 255, 255, 255], [0.12, 244, 247, 254], [0.28, 206, 215, 234], [0.5, 136, 145, 162], [0.75, 70, 76, 88], [1, 28, 30, 36]]
  .map(([t, r, g, b]) => [t, (0.299 * r + 0.587 * g + 0.114 * b) / 255]);
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
/** Lightness (0 – 1) → the usual ramp's place (0 light – 1 dark). */
function placeOf(l: number) {
  if (l >= USUAL[0][1]) return 0;
  for (let k = 0; k < USUAL.length - 1; k++) {
    const [ta, la] = USUAL[k], [tb, lb] = USUAL[k + 1];
    if (l >= lb) return ta + ((la - l) / (la - lb)) * (tb - ta);
  }
  return 1;
}
/** The scheme's colour at a place, 0 – 1 each. */
function colourAt(stops: Stop[], t: number) {
  let k = 0;
  while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
  const [ta, a] = stops[k], [tb, b] = stops[k + 1], u = Math.min(1, Math.max(0, (t - ta) / (tb - ta)));
  const A = hex(a), B = hex(b);
  return A.map((x, c) => x + (B[c] - x) * u);
}

/** A layer of one colour laid only over the middle tones; everything else keeps its own colour exactly.
 *  Owner, 2026-12-15: "don't change the colours, add a layer of 4C3524 in the middle". Its strength by place on the usual
 *  ramp: none at the grey (.5) and the slate (.75), full between them (.62). */
const LAYERS: Record<string, { colour: string; from: number; peak: number; to: number }> = {
  brown: { colour: "#4c3524", from: 0.5, peak: 0.62, to: 0.75 },
};
function addLayer(l: (typeof LAYERS)[string]) {
  const N = 96, a: number[] = [];
  for (let i = 0; i < N; i++) {
    const t = placeOf(i / (N - 1)), u = t <= l.peak ? (t - l.from) / (l.peak - l.from) : (l.to - t) / (l.to - l.peak);
    const k = Math.max(0, Math.min(1, u));
    a.push(k * k * (3 - 2 * k));
  }
  mount(`<feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.299 0.587 0.114 0 0" result="lum"/>
    <feComponentTransfer in="lum" result="mask"><feFuncA type="table" tableValues="${a.map((v) => v.toFixed(4)).join(" ")}"/></feComponentTransfer>
    <feFlood flood-color="${l.colour}"/><feComposite in2="mask" operator="in" result="layer"/>
    <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="layer"/></feMerge>`, null);
}
function mount(body: string, page: string | null) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "0"); svg.setAttribute("height", "0"); svg.setAttribute("aria-hidden", "true");
  svg.style.position = "absolute";
  svg.innerHTML = `<filter id="pl-scheme" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">${body}</filter>`;
  document.body.appendChild(svg);
  const style = document.createElement("style");
  style.textContent = `body { filter: url(#pl-scheme); }${page ? ` html { background: ${page}; }` : ""}`;
  document.head.appendChild(style);
}

export function applyScheme() {
  const name = new URLSearchParams(location.search).get("scheme") ?? "", stops = SCHEMES[name];
  if (LAYERS[name]) return addLayer(LAYERS[name]);
  if (!stops) return;
  const N = 96, table: number[][] = [[], [], []];
  for (let i = 0; i < N; i++) colourAt(stops, placeOf(i / (N - 1))).forEach((v, c) => table[c].push(v));
  mount(`<feColorMatrix type="matrix" values="0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0"/>
    <feComponentTransfer>${["R", "G", "B"].map((ch, c) => `<feFunc${ch} type="table" tableValues="${table[c].map((v) => v.toFixed(4)).join(" ")}"/>`).join("")}</feComponentTransfer>`,
    `rgb(${colourAt(stops, 0).map((v) => Math.round(v * 255)).join(",")})`);
}
