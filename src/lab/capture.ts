// Lab thumbnails: Save calls captureLab() for a small square picture (JPEG, ~96 px) of the 3D tray, kept with the
// recipe in localStorage. It reads the tray's canvas from the page (LabView keeps its drawing buffer for this), so
// it needs no shared state with LabView (module state broke when Vite hot-reloaded one side).

/** A small square picture of the tray right now, or undefined if the 3D view isn't on the page. */
export function captureLab(size = 96, type: "image/jpeg" | "image/png" = "image/jpeg"): string | undefined {
  try {
    const src = document.querySelector<HTMLCanvasElement>(".lab-view canvas");
    if (!src || !src.width || !src.height) return undefined;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const side = Math.min(src.width, src.height) * 0.8; // center crop to a square, a bit in: the tray sits in the middle
    const ctx = c.getContext("2d")!;
    ctx.drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, size, size);
    // Nothing drawn yet (e.g. saved right after the page opened): no picture, the tile shows a color swatch instead.
    if (ctx.getImageData(0, 0, 1, 1).data[3] === 0) return undefined;
    return c.toDataURL(type, 0.8);
  } catch {
    return undefined;
  }
}

/** Download the whole tray picture as a PNG (Lab Screen effect → Save PNG). */
export function downloadLab(name = "lab") {
  const src = document.querySelector<HTMLCanvasElement>(".lab-view canvas");
  if (!src) return;
  const a = document.createElement("a");
  a.href = src.toDataURL("image/png");
  a.download = `${name}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`;
  a.click();
}
