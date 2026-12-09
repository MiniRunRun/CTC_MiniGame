/// <reference types="node" />
// Vite build config. base './' makes asset paths relative, so the build works under
// the GitHub Pages sub-path (https://minirunrun.github.io/CTC_MiniGame/).
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Dev only: owner pages POST here and the body is written into a file under src/play/, so the saved
// values become the site's real settings once committed. configureServer runs only under `vite` (dev),
// so the built site has no such endpoints.
//   /__motion   — the #motion page's tuned numbers  → src/play/motion.json
//   /__starters — Builder "My presets" → the player's first Construct flowers → src/play/starters.json
//   /__classification — Builder "My presets" → the editor's Classification thumbnails → src/play/classification.json
//   /__presets  — every Builder "My presets" save, automatically → src/play/presets.json (player Classification)
//   /__recipes  — every Lab recipe save, automatically → src/play/recipes.json (player Styling)
const isFlowerList = (d: unknown) =>
  Array.isArray(d) && d.every((f) => f && typeof f.name === "string" && f.spec && typeof f.spec === "object");
const isRecipeList = (d: unknown) => Array.isArray(d) && d.every((r) => r && typeof r.name === "string" && r.a && typeof r.a === "object");
const isNumbers = (d: unknown) =>
  !!d && typeof d === "object" && Object.values(d as object).every((v) => typeof v === "number" && Number.isFinite(v));

function devSave(): Plugin {
  const routes: Record<string, { file: string; ok: (d: unknown) => boolean }> = {
    "/__motion": { file: "./src/play/motion.json", ok: isNumbers },
    "/__starters": { file: "./src/play/starters.json", ok: isFlowerList },
    "/__classification": { file: "./src/play/classification.json", ok: isFlowerList },
    "/__presets": { file: "./src/play/presets.json", ok: isFlowerList },
    "/__recipes": { file: "./src/play/recipes.json", ok: isRecipeList },
  };
  return {
    name: "dev-save",
    configureServer(server) {
      for (const [route, { file, ok }] of Object.entries(routes)) {
        const path = fileURLToPath(new URL(file, import.meta.url));
        server.middlewares.use(route, (req, res) => {
          if (req.method !== "POST") { res.statusCode = 405; res.end(); return; }
          let body = "";
          req.on("data", (c) => (body += c));
          req.on("end", () => {
            try {
              const data: unknown = JSON.parse(body);
              if (!ok(data)) throw new Error("unexpected shape");
              writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
              res.end("ok");
            } catch (e) { res.statusCode = 400; res.end(String(e)); }
          });
        });
      }
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), devSave()],
  // Pre-bundle these up front. Otherwise Vite discovers them mid-session and the dev page can load
  // two copies of React ("Invalid hook call"). If that happens anyway: stop the dev server,
  // delete node_modules/.vite, start again.
  optimizeDeps: {
    include: ["react", "react-dom/client", "three", "@react-three/fiber", "@react-three/drei", "zustand",
      "three/addons/utils/BufferGeometryUtils.js"],
  },
});
