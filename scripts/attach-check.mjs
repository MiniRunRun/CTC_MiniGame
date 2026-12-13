// Runs src/dev/attachCheck.ts in Node: is everything on every plant attached? `npm run check:attached`, and part of
// `npm run build`. Optional: how many random flowers, and their seed (node scripts/attach-check.mjs 300 7).
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const [random = "45", seed = "20261213"] = process.argv.slice(2);
const server = await createServer({
  root: fileURLToPath(new URL("..", import.meta.url)),
  configFile: false,
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
});
let failed = true;
try {
  const { checkAll } = await server.ssrLoadModule("/src/dev/attachCheck.ts");
  const t = performance.now();
  const { checked, problems } = checkAll(Number(random), Number(seed), process.env.VERBOSE ? (p, ms) => console.log(`${ms.toFixed(0)} ms  ${p}`) : undefined);
  for (const p of problems) console.error(`✗ ${p.plant}\n${p.list.map((l) => `    ${l}`).join("\n")}`);
  failed = problems.length > 0;
  console.log(`${failed ? "✗" : "✓"} attachment check: ${checked} plants, ${problems.length} with something hanging in the air (${((performance.now() - t) / 1000).toFixed(1)} s)`);
} finally {
  await server.close();
}
process.exit(failed ? 1 : 0);
