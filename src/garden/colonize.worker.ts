// Runs the space colonization (colonize.ts) off the main thread, so drawing a big volume never freezes the garden.
import { colonize, type ColonizeInput } from "./colonize";

self.onmessage = (e: MessageEvent<{ id: number; input: ColonizeInput }>) => {
  const t0 = performance.now();
  const sk = colonize(e.data.input);
  const ms = performance.now() - t0;
  (self as unknown as Worker).postMessage({ id: e.data.id, sk, ms }, [sk.xyz.buffer, sk.parent.buffer, sk.born.buffer, sk.radius.buffer, sk.tip.buffer]);
};
