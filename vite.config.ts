/// <reference types="node" />
// Vite build config. base './' makes asset paths relative, so the build works under
// the GitHub Pages sub-path (https://minirunrun.github.io/CTC_MiniGame/).
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Dev only: the #motion page POSTs its tuned values here and they are written to src/play/motion.json.
// configureServer runs only under `vite` (dev), so the built site has no such endpoint.
function motionSave(): Plugin {
  const file = fileURLToPath(new URL("./src/play/motion.json", import.meta.url));
  return {
    name: "motion-save",
    configureServer(server) {
      server.middlewares.use("/__motion", (req, res) => {
        if (req.method !== "POST") { res.statusCode = 405; res.end(); return; }
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", () => {
          try {
            const data = JSON.parse(body) as Record<string, unknown>;
            if (!Object.values(data).every((v) => typeof v === "number" && Number.isFinite(v))) throw new Error("numbers only");
            writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
            res.end("ok");
          } catch (e) { res.statusCode = 400; res.end(String(e)); }
        });
      });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), motionSave()],
  // Pre-bundle these up front. Otherwise Vite discovers them mid-session and the dev page can load
  // two copies of React ("Invalid hook call"). If that happens anyway: stop the dev server,
  // delete node_modules/.vite, start again.
  optimizeDeps: {
    include: ["react", "react-dom/client", "three", "@react-three/fiber", "@react-three/drei", "zustand",
      "three/addons/utils/BufferGeometryUtils.js"],
  },
});
