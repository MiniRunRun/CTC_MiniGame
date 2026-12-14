// Paints the moving haze onto canvases of the page (haze.tsx HazeBackdrop), away from the page's own work.
import { FPS, SCENES, paint, type HazeKind } from "./hazePaint";

/** With a canvas: start painting it; without: stop. `start`: the page's clock, so it moves in step with the 3D screens. */
export interface Job { id: number; kind: HazeKind; canvas?: OffscreenCanvas; start: number; still: boolean }
const PACE: Partial<Record<HazeKind, number>> = { load: 6 }; // small and soon gone: it has to move faster to be seen moving
const on = new Map<number, number>();
self.onmessage = ({ data: { id, kind, canvas, start, still } }: MessageEvent<Job>) => {
  if (!canvas) { clearInterval(on.get(id)); on.delete(id); return; }
  const ctx = canvas.getContext("2d")!, img = ctx.createImageData(canvas.width, canvas.height), pace = PACE[kind] ?? 1;
  const draw = () => { paint(img, SCENES[kind], ((performance.timeOrigin + performance.now() - start) / 1000) * pace); ctx.putImageData(img, 0, 0); };
  draw();
  if (!still) on.set(id, self.setInterval(draw, 1000 / FPS));
};
