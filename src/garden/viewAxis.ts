// Built along the view's axis (owner, 2026-12-15: "when the player uses Top / Front / Side, what they build follows
// that axis"). While the garden is looked at from Front, a wall, a row of pillars, a path or a channel runs straight
// left – right (along x); from Side straight front – back (along z); from Top along whichever of the two the drag
// is nearer to. A drawn tube keeps its depth (Front: its z, Side: its x). Free views: as drawn.
export type AxisView = "top" | "front" | "side";
/** The garden's fixed view, if one is on (AxisTile.tsx ViewSwitch sets it). */
export const viewAxis: { id: AxisView | null } = { id: null };
/** Where (x, z) goes, on a stroke that started at (sx, sz). */
export function alongAxis(sx: number, sz: number, x: number, z: number): [number, number] {
  const v = viewAxis.id;
  if (v === "front") return [x, sz];
  if (v === "side") return [sx, z];
  if (v === "top") return Math.abs(x - sx) >= Math.abs(z - sz) ? [x, sz] : [sx, z];
  return [x, z];
}
