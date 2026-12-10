// Grows vine skeletons (vine.ts) off the main thread (owner, 2026-12-10): a stroke used to stall the garden ~80 ms.
import { growVine, type VineOptions } from "./vine";
import type { GardenProp } from "./props";

export interface VineJob {
  id: number;
  stroke: number[];
  props: GardenProp[];
  seed: number;
  options: VineOptions;
  groundY: number;
}

self.onmessage = (e: MessageEvent<VineJob>) => {
  const j = e.data;
  const t0 = performance.now();
  const sk = growVine(j.stroke, j.props, j.seed, j.options, j.groundY);
  (self as unknown as Worker).postMessage({ id: j.id, sk, ms: performance.now() - t0 });
};
