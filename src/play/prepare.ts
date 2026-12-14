// Makes a scene's shaders without stopping the page (2026-12-14, "freezes on the first visit"). Two steps: all programs side
// by side, also the second set that glass needs; then a first drawing a few pieces at a time, because the graphics card
// finishes a shader only when it is first drawn with, and doing all of a plant at once stood still for seconds.
import * as THREE from "three";

type Mat = THREE.Material & { transmission?: number };
const matOf = (o: THREE.Object3D) => { const m = (o as THREE.Mesh).material as Mat | Mat[] | undefined; return m && !Array.isArray(m) ? m : null; };

/** Starts making every program `root` needs in `scene`; the function it gives back says whether they are there. */
export function makeShaders(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, root: THREE.Object3D = scene): () => boolean {
  gl.debug.checkShaderErrors = false; // asking the driver for its error text makes the page wait for each shader
  const glass: Mat[] = [], solid: THREE.Object3D[] = [];
  root.traverse((o) => { const m = matOf(o); if (m) { if ((m.transmission ?? 0) > 0) { if (m.side === THREE.DoubleSide) solid.push(o); glass.push(m); } else if (!m.transparent) solid.push(o); } });
  if (glass.length) {
    // For glass, three draws the solid things (and the back of the glass) into a picture of its own first. That picture has no
    // screen colors, so it needs programs of its own; compileAsync doesn't know of them and they were made one by one.
    const list = new THREE.Object3D(), target = new THREE.WebGLRenderTarget(1, 1), was = gl.getRenderTarget(), both = glass.filter((m) => m.side === THREE.DoubleSide);
    list.children = solid; // only listed here, they stay where they are
    gl.setRenderTarget(target);
    both.forEach((m) => { m.side = THREE.BackSide; m.needsUpdate = true; });
    try { gl.compile(list, camera, scene); } finally {
      both.forEach((m) => { m.side = THREE.DoubleSide; m.needsUpdate = true; });
      gl.setRenderTarget(was);
      target.dispose();
    }
  }
  if (root === scene) gl.compile(scene, camera); else gl.compile(root, camera, scene);
  return () => (gl.info.programs ?? []).every((p) => (p as unknown as { isReady(): boolean }).isReady());
}

/** Draws `root` for the first time, a few materials a picture (`draw` draws the scene somewhere nobody sees it). Call the
 *  function it gives back once a picture until it says true. The page never waits for the graphics card here. */
export function drawInSteps(gl: THREE.WebGLRenderer, root: THREE.Object3D, draw: () => void): () => boolean {
  const ctx = gl.getContext() as WebGL2RenderingContext, meshes: THREE.Object3D[] = [], first: THREE.Object3D[] = [], had = new Set<string>();
  root.traverseVisible((o) => {
    const m = matOf(o);
    if (!(o as THREE.Mesh).isMesh || !m) return;
    meshes.push(o);
    const key = m.uuid + ((o as THREE.InstancedMesh).isInstancedMesh ? "i" : "");
    if (!had.has(key)) { had.add(key); first.push(o); }
  });
  const glass = first.find((o) => (matOf(o)!.transmission ?? 0) > 0); // with it in the picture, the solid ones are drawn for glass too
  let next = 0, many = 1, sync: WebGLSync | null = null, t0 = 0;
  return () => {
    if (sync) {
      if (ctx.getSyncParameter(sync, ctx.SYNC_STATUS) !== ctx.SIGNALED && performance.now() - t0 < 5000) return false;
      ctx.deleteSync(sync);
      sync = null;
      many = performance.now() - t0 < 40 ? many * 2 : 1; // quick: they were made in an earlier visit
    }
    if (next >= first.length) return true;
    const now = new Set(first.slice(next, next += many)), masks = meshes.map((o) => o.layers.mask);
    if (glass) now.add(glass);
    meshes.forEach((o) => { if (!now.has(o)) o.layers.mask = 0; }); // layers, not `visible`: that would hide what hangs on it
    try { draw(); } finally { meshes.forEach((o, i) => { o.layers.mask = masks[i]; }); }
    sync = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
    ctx.flush();
    t0 = performance.now();
    return false;
  };
}

/** Says true once the graphics card is done with everything it was given so far; the page doesn't wait. */
export function cardDone(gl: THREE.WebGLRenderer): () => boolean {
  const ctx = gl.getContext() as WebGL2RenderingContext, sync = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 = performance.now();
  ctx.flush();
  return () => !sync || ctx.getSyncParameter(sync, ctx.SYNC_STATUS) === ctx.SIGNALED || performance.now() - t0 > 8000;
}

/** A small picture nobody sees to draw things in for the first time; of the same kind as the screen's, or the card makes
 *  its shaders twice. */
export function unseen() {
  const t = new THREE.WebGLRenderTarget(64, 64, { samples: 4, stencilBuffer: true });
  t.texture.colorSpace = THREE.SRGBColorSpace;
  t.texture.internalFormat = "RGBA8";
  (t as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true;
  return {
    draw: (gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => { gl.setRenderTarget(t); gl.render(scene, camera); gl.setRenderTarget(null); },
    dispose: () => t.dispose(),
  };
}
