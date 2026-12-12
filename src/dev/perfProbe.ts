// Dev only (not imported by the app): the performance probe used for the audit (docs/PERF_AUDIT.md). Load it in a
// test tab with `const P = await import("/src/dev/perfProbe.ts")`, then e.g. `await P.frame()`, `await P.garden(30)`.
// A hidden tab's own frame loop is throttled, so frames are driven by hand: R3F's advance() (every useFrame, then
// the render), then a 1-pixel readPixels so the GPU's work is inside the timing too.
import * as THREE from "three";
import { _roots } from "@react-three/fiber";
import type { useGarden as UseGarden } from "../garden/gardenStore";

/** The app's own copy of a module (after a hot reload its URL carries ?t=…, and a plain import is a second copy). */
export async function appModule<T = Record<string, unknown>>(path: string): Promise<T> {
  const url = performance.getEntriesByType("resource").map((e) => e.name).filter((n) => n.includes(path)).pop();
  return import(/* @vite-ignore */ url ?? path) as Promise<T>;
}

type RootState = ReturnType<NonNullable<ReturnType<typeof _roots.get>>["store"]["getState"]>;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return +s[s.length >> 1].toFixed(1); };

/** The biggest live canvas (the view the player is looking at). */
export function root(): RootState {
  const all = [..._roots.values()].map((r) => r.store.getState()).filter((s) => s.gl.domElement.isConnected);
  return all.sort((a, b) => b.gl.domElement.width * b.gl.domElement.height - a.gl.domElement.width * a.gl.domElement.height)[0];
}

/** Whole frames (useFrame + render + GPU), the React frame work alone, and the render without shadows. */
export async function frame(n = 15) {
  const st = root();
  const gl = st.gl, ctx = gl.getContext(), px = new Uint8Array(4);
  const sync = () => ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px);
  const whole: number[] = [], subs: number[] = [], render: number[] = [], noShadow: number[] = [];
  for (let i = 0; i < n; i++) {
    let a = performance.now(); st.advance(a); sync(); whole.push(performance.now() - a);
    const info = { calls: gl.info.render.calls, tris: gl.info.render.triangles };
    a = performance.now(); for (const s of st.internal.subscribers) s.ref.current(st, 1 / 60, undefined); subs.push(performance.now() - a);
    a = performance.now(); gl.render(st.scene, st.camera); sync(); render.push(performance.now() - a);
    Object.assign(frame, { last: info });
    await wait(0);
  }
  const se = gl.shadowMap.enabled;
  gl.shadowMap.enabled = false;
  for (let i = 0; i < 6; i++) { const a = performance.now(); gl.render(st.scene, st.camera); sync(); noShadow.push(performance.now() - a); }
  gl.shadowMap.enabled = se;
  gl.shadowMap.needsUpdate = true;
  const last = (frame as unknown as { last: { calls: number; tris: number } }).last;
  return { frameMs: med(whole), fps: Math.min(120, Math.round(1000 / med(whole))), useFrameMs: med(subs), renderMs: med(render), renderNoShadowMs: med(noShadow), calls: last.calls, trisM: +(last.tris / 1e6).toFixed(2), ...memory(st) };
}

/** What the scene holds: meshes, distinct geometries / materials / textures and their bytes, the GPU's counts. */
export function memory(st = root()) {
  const geos = new Set<THREE.BufferGeometry>(), mats = new Set<THREE.Material>(), texs = new Set<THREE.Texture>();
  let meshes = 0, inst = 0;
  st.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    meshes++;
    if ((m as THREE.InstancedMesh).isInstancedMesh) inst++;
    geos.add(m.geometry);
    for (const mat of ([] as THREE.Material[]).concat(m.material)) {
      mats.add(mat);
      for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) texs.add(v as THREE.Texture);
      const u = (mat as THREE.ShaderMaterial).uniforms;
      if (u) for (const x of Object.values(u)) if ((x.value as THREE.Texture)?.isTexture) texs.add(x.value as THREE.Texture);
    }
  });
  let gb = 0, tb = 0;
  for (const g of geos) { for (const a of Object.values(g.attributes)) gb += (a.array as ArrayLike<number> & { byteLength: number }).byteLength ?? 0; if (g.index) gb += g.index.array.byteLength; }
  for (const t of texs) { const im = t.image as { width?: number; height?: number } | undefined; tb += (im?.width ?? 0) * (im?.height ?? 0) * 4 * (t.generateMipmaps ? 1.33 : 1); }
  const i = st.gl.info;
  return { meshes, instanced: inst, geos: geos.size, mats: mats.size, tex: texs.size, geoMB: +(gb / 1e6).toFixed(1), texMB: +(tb / 1e6).toFixed(1), glGeos: i.memory.geometries, glTex: i.memory.textures, programs: i.programs?.length ?? 0, heapMB: Math.round(((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1e6), dpr: st.gl.getPixelRatio() };
}

/** Garden batches: how many, and how many would remain if plants of a kind shared geometry or material. */
export function batches(st = root()) {
  const list: THREE.InstancedMesh[] = [];
  st.scene.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh && m.geometry.getAttribute("iCp") && m.count > 0) list.push(m); });
  const byGeo = new Set(list.map((m) => m.geometry.getAttribute("position")));
  const byMat = new Set(list.map((m) => (m.material as THREE.Material).uuid));
  const copies = list.map((m) => m.count).sort((a, b) => a - b);
  return { batches: list.length, distinctGeometry: byGeo.size, distinctMaterial: byMat.size, copiesMedian: copies[copies.length >> 1] ?? 0, copiesTotal: copies.reduce((s, c) => s + c, 0) };
}

type G = typeof UseGarden;
let saved: { plants: ReturnType<G["getState"]>["plants"]; vines: ReturnType<G["getState"]>["vines"] } | null = null;
/** The garden with n of its plants (plants and vines in their share), then a wait while they grow in. In memory only
 *  (a test tab blocks localStorage writes first). */
export async function garden(n: number, settle = 9000) {
  const { useGarden } = await appModule<{ useGarden: G }>("/src/garden/gardenStore.ts");
  const s = useGarden.getState();
  if (!saved) saved = { plants: s.plants, vines: s.vines };
  const all = saved.plants.length + saved.vines.length;
  const nv = Math.round((n * saved.vines.length) / all);
  useGarden.setState({ plants: saved.plants.slice(0, Math.max(0, n - nv)), vines: saved.vines.slice(0, nv), selected: [] });
  await wait(settle);
  return { plants: n, total: all };
}
