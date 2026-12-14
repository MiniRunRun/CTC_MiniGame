// Pressed in, for real (owner, 2026-12-13: "make it real, no shadows; I gave you the code"): a picked button is a hollow
// worked out like in the owner's RELIEF tool (relief-core.js): its shape → a height map (flat paper, a wall that slopes
// down, a flat floor) → the surface's normals → light. Three lamps close together make one soft lamp, with a faint sheen.
// Differences from the tool: the height comes straight from the rounded rectangle's distance field, so there are no steps;
// the light stands top left, like everywhere in Haze; the result is only lighter / darker than the paper under it, so the
// same picture lies on any ground. A picture is made once per size and kept. Its numbers are set on #motion (motion.ts).
// The picture goes to the element as --relief; haze.css ("Pressed in") shows it.
import { useEffect, type RefObject } from "react";
import { onMotion, reliefNow } from "./motion";

/** What looks pressed in while it is picked. haze.css lists the same ones. */
const PICKED = ":is(.ed-grid button, .choice button, .pl-tools button, .ed-navpill button, .ed-menu-list button, .pl-look button, .ed-menu-look button, .pl-con-tools button, .pl-shape button, .ss-chips button, .ed-locks button, .pl-brush-opts button, .pl-grow-spans button, .pl-view button, .pl-chip, .pl-guide button, .ed-fine, .ed-class-row button, .pattern-tile, .pattern-picker button, .pl-pill, .pl-global, .ed-rand).on, .pl-plant.on > button:first-child, .pl-grow .pl-grow-go";
/** Always pressed in: every button that stands on its own (owner, 2026-12-13; they had an outer glow before). */
const ALWAYS = ":is(.pl-pill:not(.quiet), .pl-arrow, .pl-help, .ed-save, .ed-menu, .pl-pull-item:not(.bare) button, .ed-name, .ed-ask-row button, .pl-plants-tab, .pl-grow-go):not(.on, .asking, .framed .pl-top *, .framed .pl-arrow, .framed + .pl-help, .laid + .pl-help, .whole .pl-help, .laid .pl-pull-row *, .whole .pl-pull-row *)";
/** … and while it is held down. */
const HELD = ":is(.pl-pill, .pl-arrow, .pl-help, .ed-save, .ed-rand, .ed-menu, .pl-grow-go, .ed-grid button, .choice button, .pl-tools button, .ed-navpill button, .ed-menu-list button, .pl-look button, .pl-view button, .pl-shape button, .pl-brush-opts button, .ss-chips button)";

const DEG = Math.PI / 180, ELEV = 40 * DEG, SPREAD = 0.34, DIFFUSE = 104, SHEEN = 30, GLOSS = 22;
const lamps = (angle: number) => [0, 1, -1].map((k) => {
  const flat = Math.cos(ELEV);
  let x = Math.cos(angle) * flat - k * Math.sin(angle) * SPREAD, y = Math.sin(angle) * flat + k * Math.cos(angle) * SPREAD, z = Math.sin(ELEV);
  const l = Math.hypot(x, y, z);
  x /= l; y /= l; z /= l;
  const h = Math.hypot(x, y, z + 1);
  return { x, y, z, hx: x / h, hy: y / h, hz: (z + 1) / h, flat: ((z + 1) / h) ** GLOSS, power: k ? 0.25 : 0.5 };
});
// What the shaded side turns to, how dark the light's model makes it there, how much darker the floor is. Owner, 2026-12-13:
// the white and the blue shade of the brush circles, everywhere but on Gallery → Plants, which keeps the greyer one.
// The owner picked BLUE out of three side by side; don't go back to the grey floor.
const BLUE = { shade: [146, 163, 200], full: 72, floor: 0, rim: 9 }, GREY = { shade: [96, 112, 154], full: 129, floor: 12, rim: 0 };

/** One hollow, w × h px with corners r: the whole button, up to its edge (owner: no room round it). */
function draw(w: number, h: number, r: number, strength: number, { shade, full, floor, rim }: typeof BLUE): string {
  const set = reliefNow(), LAMPS = lamps(set.reliefAngle * DEG), light = set.reliefLight * strength;
  const px = Math.min(2.5, Math.max(1.5, devicePixelRatio || 1), 1100 / Math.max(w, h)), W = Math.max(1, Math.round(w * px)), H = Math.max(1, Math.round(h * px));
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!, im = g.createImageData(W, H), out = im.data;
  const a = w / 2, b = h / 2, R = Math.max(0, Math.min(r, a, b)), small = Math.min(a, b);
  // large things (pictures) get a hollow of the size of a large button's, not a bowl
  const about = Math.min(small, 16), wall = Math.min(small, Math.max(2, about * set.reliefWall)), deep = about * set.reliefDepth, soft = set.reliefSoft;
  const height = (x: number, y: number) => { // x, y from the middle; 0 = paper, −deep = floor
    const qx = Math.abs(x) - a + R, qy = Math.abs(y) - b + R;
    const inside = -(Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - R);
    const t = Math.min(1, Math.max(0, inside / wall));
    return -deep * (t + (t * t * t * (t * (t * 6 - 15) + 10) - t) * soft); // leaves the paper and meets the floor without an edge
  };
  const e = 0.5;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5) / px - w / 2, y = (j + 0.5) / px - h / 2, at = height(x, y);
    const dx = (height(x + e, y) - height(x - e, y)) / (2 * e), dy = (height(x, y + e) - height(x, y - e)) / (2 * e);
    const nz = 1 / Math.hypot(1, dx, dy), nx = -dx * nz, ny = -dy * nz;
    let s = (at / (deep || 1)) * floor * light; // less light reaches the floor
    for (const l of LAMPS) s += l.power * ((Math.max(0, nx * l.x + ny * l.y + nz * l.z) - l.z) * DIFFUSE * light + (Math.max(0, nx * l.hx + ny * l.hy + nz * l.hz) ** GLOSS - l.flat) * SHEEN * set.reliefSheen * light);
    // a white floor has no edge on its lit side: a faint line of the same shade runs all the way round
    if (rim && deep) { const t = -at / deep; s = Math.min(s, -rim * light * 4 * t * (1 - t)); }
    const o = (j * W + i) * 4;
    if (s < 0) { out[o] = shade[0]; out[o + 1] = shade[1]; out[o + 2] = shade[2]; out[o + 3] = Math.min(255, (-s / full) * 255); }
    else { out[o] = out[o + 1] = out[o + 2] = 255; out[o + 3] = Math.min(255, (s / 26) * 255); }
  }
  g.putImageData(im, 0, 0);
  return `url(${c.toDataURL()})`;
}

const made = new Map<string, string>();
function press(el: HTMLElement) {
  const w = el.offsetWidth, h = el.offsetHeight;
  if (w < 6 || h < 6) return;
  const corner = getComputedStyle(el).borderTopLeftRadius, r = Math.min(w / 2, h / 2, corner.includes("%") ? (parseFloat(corner) / 100) * Math.min(w, h) : parseFloat(corner) || 0);
  const strength = (el as HTMLButtonElement).disabled ? 0.45 : 1, grey = !!el.closest(".pl-screen.gallery")?.querySelector(".pl-index-page"), key = `${w} ${h} ${r.toFixed(1)} ${strength} ${grey}`;
  let pic = made.get(key);
  if (!pic) {
    if (made.size > 240) made.delete(made.keys().next().value!);
    made.set(key, pic = draw(w, h, r, strength, grey ? GREY : BLUE));
  }
  if (el.style.getPropertyValue("--relief") !== pic) el.style.setProperty("--relief", pic);
}

/** Keeps the hollows of everything picked under `root` at the right size. */
export function useRelief(root: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const el = root.current;
    if (!el || !on) return;
    let frame = 0, seen = new Set<HTMLElement>();
    const sizes = new ResizeObserver(() => later());
    const all = () => {
      frame = 0;
      const now = new Set(el.querySelectorAll<HTMLElement>(`${PICKED}, ${ALWAYS}`));
      for (const x of now) { press(x); if (!seen.has(x)) sizes.observe(x); }
      for (const x of seen) if (!now.has(x)) sizes.unobserve(x);
      seen = now;
    };
    const later = () => { frame ||= requestAnimationFrame(all); };
    const changes = new MutationObserver(later);
    changes.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "disabled"] });
    const down = (e: PointerEvent) => { const x = (e.target as Element | null)?.closest?.<HTMLElement>(HELD); if (x && !(x as HTMLButtonElement).disabled) press(x); };
    el.addEventListener("pointerdown", down, true);
    all();
    let last = "";
    const look = () => { // changed on #motion
      const { reliefDepth, reliefWall, reliefSoft, reliefLight, reliefAngle, reliefSheen } = reliefNow(), now = [reliefDepth, reliefWall, reliefSoft, reliefLight, reliefAngle, reliefSheen].join();
      if (now !== last) { last = now; made.clear(); later(); }
    };
    const unlook = onMotion(look);
    return () => { unlook(); cancelAnimationFrame(frame); sizes.disconnect(); changes.disconnect(); el.removeEventListener("pointerdown", down, true); };
  }, [root, on]);
}
