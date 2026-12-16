/// <reference types="node" />
// Vite build config. base './' makes asset paths relative, so the build works under
// the GitHub Pages sub-path (https://minirunrun.github.io/phytopia/).
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Dev only: owner pages POST here and the body is written into a file under src/play/, so the saved
// values become the site's real settings once committed. configureServer runs only under `vite` (dev),
// so the built site has no such endpoints.
//   /__motion   — the #motion page's tuned numbers  → src/play/motion.json
//   /__title    — the #motion page's Cover numbers   → src/play/title.json
//   /__starters — Builder "My presets" → the player's first Construct flowers → src/play/starters.json
//   /__classification — Builder "My presets" → the editor's Classification thumbnails → src/play/classification.json
//   /__presets  — every Builder "My presets" save, automatically → src/play/presets.json (player Classification)
//   /__recipes  — every Lab recipe save, automatically → src/play/recipes.json (player Styling)
//   /__ranges   — the Lab's Random ranges per pattern → src/play/patternRanges.json (Lab Random, Styling Wild)
//   /__publish  — the Builder's "⬆ Publish all to the player page" (owner, 2026-12-09: "make it obvious"): the
//                 owner's presets become the player's default flowers, Classification and presets, plus the Lab
//                 recipes; those four files are committed (only them) and pushed, so the live site gets them.
const isFlowerList = (d: unknown) =>
  Array.isArray(d) && d.every((f) => f && typeof f.name === "string" && f.spec && typeof f.spec === "object");
const isRecipeList = (d: unknown) => Array.isArray(d) && d.every((r) => r && typeof r.name === "string" && r.a && typeof r.a === "object");
const isNumbers = (d: unknown) =>
  !!d && typeof d === "object" && Object.values(d as object).every((v) => typeof v === "number" && Number.isFinite(v));

function devSave(): Plugin {
  const routes: Record<string, { file: string; ok: (d: unknown) => boolean }> = {
    "/__motion": { file: "./src/play/motion.json", ok: isNumbers },
    "/__title": { file: "./src/play/title.json", ok: isNumbers },
    "/__starters": { file: "./src/play/starters.json", ok: isFlowerList },
    "/__classification": { file: "./src/play/classification.json", ok: isFlowerList },
    "/__presets": { file: "./src/play/presets.json", ok: isFlowerList },
    "/__recipes": { file: "./src/play/recipes.json", ok: isRecipeList },
    "/__ranges": { file: "./src/play/patternRanges.json", ok: (d) => !!d && typeof d === "object" && !Array.isArray(d) },
  };
  const root = fileURLToPath(new URL(".", import.meta.url));
  const PUBLISHED = ["src/play/starters.json", "src/play/classification.json", "src/play/presets.json", "src/play/recipes.json"];
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  return {
    name: "dev-save",
    configureServer(server) {
      server.middlewares.use("/__publish", (req, res) => {
        if (req.method !== "POST") { res.statusCode = 405; res.end(); return; }
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", () => {
          res.setHeader("content-type", "application/json");
          try {
            const data = JSON.parse(body) as { presets: unknown; recipes: unknown };
            if (!isFlowerList(data.presets) || !(data.presets as unknown[]).length) throw new Error("no presets to publish");
            if (!isRecipeList(data.recipes)) throw new Error("unexpected recipes");
            const text = (d: unknown) => JSON.stringify(d, null, 2) + "\n";
            const [starters, classification, presets, recipes] = PUBLISHED.map((f) => fileURLToPath(new URL(f, import.meta.url)));
            writeFileSync(starters, text(data.presets));
            writeFileSync(classification, text(data.presets));
            writeFileSync(presets, text(data.presets));
            writeFileSync(recipes, text(data.recipes));
            git("add", "--", ...PUBLISHED);
            if (!git("diff", "--cached", "--name-only", "--", ...PUBLISHED)) { res.end(JSON.stringify({ ok: true, live: true, note: "already live" })); return; }
            // commit only these four files, whatever else is staged or changed
            git("commit", "-m", `Publish ${(data.presets as unknown[]).length} presets to the player page`, "--", ...PUBLISHED);
            const sha = git("rev-parse", "--short", "HEAD");
            git("push");
            res.end(JSON.stringify({ ok: true, live: false, sha }));
          } catch (e) {
            res.statusCode = 500;
            const err = e as { stderr?: string; message?: string };
            res.end(JSON.stringify({ ok: false, error: (err.stderr || err.message || String(e)).toString().slice(0, 400) }));
          }
        });
      });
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

/** The flowers stand in three files with the same text (Publish writes all three): the website gets them once, half the script. */
function oneCopy(): Plugin {
  const at = (n: string) => fileURLToPath(new URL(`./src/play/${n}.json`, import.meta.url));
  return {
    name: "one-copy", apply: "build", enforce: "pre",
    async resolveId(id, from) {
      if (!/\/(presets|classification)\.json$/.test(id)) return null;
      const file = (await this.resolve(id, from, { skipSelf: true }))?.id;
      return (file === at("presets") || file === at("classification")) && readFileSync(file, "utf8") === readFileSync(at("starters"), "utf8") ? at("starters") : null;
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), devSave(), oneCopy()],
  // Pre-bundle these up front. Otherwise Vite discovers them mid-session and the dev page can load
  // two copies of React ("Invalid hook call"). If that happens anyway: stop the dev server,
  // delete node_modules/.vite, start again.
  optimizeDeps: {
    include: ["react", "react-dom/client", "three", "@react-three/fiber", "@react-three/drei", "zustand",
      "three/addons/utils/BufferGeometryUtils.js"],
  },
});
