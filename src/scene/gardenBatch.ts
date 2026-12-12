// Garden batching (owner, 2026-12-09, docs/INSTANCING_RESEARCH.md C: fewer draw calls). Each garden plant used to
// draw its own petals, leaves, sepals … as small InstancedMeshes of ~5 copies (≈1 300 draw calls for 82 plants).
// Now a plant's part hands its copies to the garden (a "slice": the shared geometry and material, the copies'
// matrices and states, the plant's clock and dissolve, and a marker object whose world matrix is the plant's
// space), and the garden draws all slices with the same geometry and material as ONE InstancedMesh. The plant's
// own matrix, clock and dissolve go per copy (scene/batchPatch.ts). Plant.tsx does this only inside a
// BatchContext (the garden); the Builder draws plants as before.
import { createContext } from "react";
import * as THREE from "three";
import { tintRGB } from "./tint";
import { tickMaterials, type PartMaterials } from "./partMaterial";
import { applyGardenBatch } from "./batchPatch";

export interface BatchSlice {
  /** The shared part geometry (not a plant's wrapper of it). */
  base: THREE.BufferGeometry;
  material: THREE.Material;
  castShadow: boolean;
  renderOrder: number;
  /** Its world matrix is this plant's space (where the copies' matrices and anchors are measured). */
  marker: THREE.Object3D;
  matrices: THREE.Matrix4[];
  anchors: THREE.Vector3[];
  wither: number[];
  unfold: number[];
  bloom: number[];
  tint: number[];
  gone: number[];
  clock: { rate: number; offset: number };
  dissolve: number;
  /** The plant's look cross-fade (fade.ts), read every frame. */
  fade?: { value: number } | null;
  /** The plant's own wind (local painted wind): amount, then the world direction it blows toward (x, z). Per plant,
   *  so plants of a kind keep sharing their materials (batchPatch.ts); read every frame. */
  wind?: [number, number, number];
  /** Level of detail: coarser copies of `base` (mid, low) drawn while the plant's blades are small on screen, and
   *  the part's size (its own space) to measure that by. */
  levels?: THREE.BufferGeometry[];
  lodSize?: number;
  /** Which geometry draws it now: 0 base, 1 levels[0], 2 levels[1] (set by the batcher). */
  level?: number;
}

// per copy: anchor, the packed states (wither, unfold, bloom, gone) and the row of its plant in the plant texture
const PER_COPY = [
  ["anchor", 3],
  ["iCp", 4],
  ["iSl", 1],
] as const;
/** Texels per plant row: 4 matrix columns, then (rate, offset, dissolve, look fade), then (wind, wind dir x, z, –). */
const ROW = 6;

const tintColor = new THREE.Color();
/** The garden's shared clock (seconds): one for every batcher, since a material's patch keeps the first it gets. */
const GARDEN_TIME = { value: 0 };
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _cam = new THREE.Vector3(), _at = new THREE.Vector3(), _sc = new THREE.Vector3();
/** Blade length on screen (fraction of half the view height) below which a plant's blades step down a level: mid
 *  below 0.22 (≈ 88 px on an 800 px tall view; still enough rows for the margin waves), low below 0.06 (≈ 24 px;
 *  the blade form has faded flat by then, bladeForm.ts), far below 0.025 (≈ 10 px). A plant steps back up only at
 *  LOD_GAP × the threshold. (2026-12-12, owner "it is laggy": was [0.15, 0.032], blades were ~3.4 M triangles.) */
export const LOD_STEPS = [0.22, 0.06, 0.025];
const LOD_GAP = 1.2;

/** Drawn at all: the marker and every parent visible. */
function shown(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}

class Batch {
  mesh: THREE.InstancedMesh | null = null;
  geometry: THREE.BufferGeometry | null = null;
  capacity = 0;
  rows = 0;
  plants: THREE.DataTexture | null = null;
  slices = new Set<BatchSlice>();
  dirty = true;
  constructor(readonly owner: GardenBatcher, readonly base: THREE.BufferGeometry, readonly material: THREE.Material) {}

  private build(capacity: number) {
    this.dispose();
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(this.base.attributes)) g.setAttribute(name, attr);
    if (this.base.index) g.setIndex(this.base.index);
    for (const gr of this.base.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
    for (const [name, n] of PER_COPY) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
    }
    const mesh = new THREE.InstancedMesh(g, this.material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; // copies are spread over the whole garden
    mesh.userData.batch = this; // for the dev probe (src/dev/perfProbe.ts)
    mesh.customDepthMaterial = this.material.userData.dsDepth;
    // One material can be drawn by two batches (the garden's and the seed warm-up's), each with its own plant
    // texture: hand over this batch's right before it draws (also for the shadow pass).
    const own = () => {
      const u = this.material.userData.bkPlants as { value: unknown };
      if (u.value === this.plants) return;
      u.value = this.plants; // uniforms are read by reference at every draw
    };
    mesh.onBeforeRender = own;
    mesh.onBeforeShadow = own;
    this.geometry = g;
    this.mesh = mesh;
    this.capacity = capacity;
    this.owner.group.add(mesh);
  }

  /** Writes every copy (when a slice changed), then each plant's matrix, clock and dissolve (every frame). */
  update() {
    const total = [...this.slices].reduce((s, x) => s + x.matrices.length, 0);
    if (this.slices.size > this.rows) {
      let r = Math.max(16, this.rows);
      while (r < this.slices.size) r *= 2;
      this.plants?.dispose();
      const tex = new THREE.DataTexture(new Float32Array(ROW * r * 4), ROW, r, THREE.RGBAFormat, THREE.FloatType);
      tex.minFilter = tex.magFilter = THREE.NearestFilter;
      this.plants = tex;
      this.rows = r;
      (this.material.userData.bkPlants as { value: unknown }).value = tex;
    }
    if (total > this.capacity) {
      let c = Math.max(16, this.capacity);
      while (c < total) c *= 2;
      this.build(c);
      this.dirty = true;
    }
    const mesh = this.mesh;
    if (!mesh || !this.geometry) return;
    const g = this.geometry;
    if (this.dirty) {
      this.dirty = false;
      let i = 0, shadow = false, order = 0, tinted = false;
      for (const s of this.slices) {
        shadow ||= s.castShadow;
        order = s.renderOrder;
        // flower-center tips (aTip) go without the per-copy tint: with a busy Styling their program would pass WebGL's
        // 16 vertex attributes ("Too many attributes", 2026-12-12)
        tinted ||= !this.base.getAttribute("aTip") && s.tint.some((v) => v !== 0);
      }
      if (tinted && !mesh.instanceColor) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 3).fill(1), 3);
      const anchor = g.getAttribute("anchor").array as Float32Array;
      const state = g.getAttribute("iCp").array as Float32Array;
      const row = g.getAttribute("iSl").array as Float32Array;
      let r = 0;
      for (const s of this.slices) {
        for (let k = 0; k < s.matrices.length; k++, i++) {
          mesh.setMatrixAt(i, s.matrices[k]);
          s.anchors[k].toArray(anchor, i * 3);
          state[i * 4] = s.wither[k] ?? 0;
          state[i * 4 + 1] = s.unfold[k] ?? 0;
          state[i * 4 + 2] = s.bloom[k] ?? 0;
          state[i * 4 + 3] = s.gone[k] ?? 0;
          row[i] = r;
          if (mesh.instanceColor) {
            const v = s.tint[k] ?? 0;
            mesh.setColorAt(i, tintRGB(v, tintColor));
          }
        }
        r++;
      }
      mesh.count = i;
      mesh.castShadow = shadow;
      mesh.renderOrder = order;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      for (const [name] of PER_COPY) g.getAttribute(name).needsUpdate = true;
    }
    // per plant (one texture row per slice): matrix (breeze lean moves it every frame), clock, dissolve
    const data = this.plants!.image.data as Float32Array;
    let r = 0;
    for (const s of this.slices) {
      s.marker.updateWorldMatrix(true, false);
      const e = (shown(s.marker) ? s.marker.matrixWorld : ZERO).elements;
      const o = r * ROW * 4;
      for (let c = 0; c < 16; c++) data[o + c] = e[c];
      data[o + 16] = s.clock.rate;
      data[o + 17] = s.clock.offset;
      data[o + 18] = s.dissolve;
      data[o + 19] = s.fade?.value ?? 0;
      const w = s.wind;
      data[o + 20] = w ? w[0] : -1; // −1: keep the material's own wind
      data[o + 21] = w ? w[1] : 0;
      data[o + 22] = w ? w[2] : 0;
      r++;
    }
    this.plants!.needsUpdate = true;
  }

  dispose() {
    if (this.mesh) {
      this.owner.group.remove(this.mesh);
      this.mesh.dispose();
    }
    if (this.geometry) {
      // free only the batch's own per-copy buffers: the part geometry is shared
      const g = this.geometry;
      for (const name of Object.keys(this.base.attributes)) g.deleteAttribute(name);
      g.setIndex(null);
      g.dispose();
    }
    this.mesh = null;
    this.geometry = null;
    this.capacity = 0;
  }

  /** Gone for good: also the plant texture. */
  destroy() {
    this.dispose();
    this.plants?.dispose();
    this.plants = null;
    this.rows = 0;
  }
}

export class GardenBatcher {
  /** Add to the scene: holds the batch meshes. Its world matrix must be the identity (the plant matrices are world). */
  readonly group = new THREE.Group();
  /** The shared clock every plant's time is measured from (seconds). */
  readonly time = GARDEN_TIME;
  private batches = new Map<string, Batch>();
  private of = new Map<BatchSlice, Batch>();
  private materials = new Set<THREE.Material>();

  /** Adds or updates a slice (call again after changing it). */
  set(slice: BatchSlice) {
    const lv = Math.min(slice.level ?? 0, slice.levels?.length ?? 0);
    slice.level = lv;
    const base = lv > 0 ? slice.levels![lv - 1] : slice.base;
    const key = `${base.uuid}|${slice.material.uuid}`;
    let b = this.batches.get(key);
    if (!b) {
      if (!this.materials.has(slice.material)) {
        applyGardenBatch(slice.material, this.time);
        this.materials.add(slice.material);
      }
      b = new Batch(this, base, slice.material);
      this.batches.set(key, b);
    }
    const was = this.of.get(slice);
    if (was && was !== b) this.drop(was, slice);
    b.slices.add(slice);
    b.dirty = true;
    this.of.set(slice, b);
  }

  remove(slice: BatchSlice) {
    const b = this.of.get(slice);
    if (b) this.drop(b, slice);
    this.of.delete(slice);
  }

  private drop(b: Batch, slice: BatchSlice) {
    b.slices.delete(slice);
    b.dirty = true;
    if (b.slices.size === 0) {
      b.destroy();
      this.batches.delete(`${b.base.uuid}|${b.material.uuid}`);
      // the material stays patched while another batch (the plant's far or near copy) still draws it
      if (![...this.batches.values()].some((x) => x.material === b.material)) this.materials.delete(b.material);
    }
  }

  /** Level of detail, a few times a second: each plant's blades drawn coarse while they are small on screen. Measured
   *  as the part's size over its distance (× the lens), so it holds for every zoom; a gap between the two thresholds
   *  keeps a plant from flickering between them. The blade form (bladeForm.ts) has faded flat before the switch. */
  private lodTick = 0;
  private updateLod(camera: THREE.Camera) {
    if (++this.lodTick % 8 !== 0) return;
    const cam = camera as THREE.PerspectiveCamera | THREE.OrthographicCamera;
    const p11 = cam.projectionMatrix.elements[5];
    const ortho = cam.projectionMatrix.elements[15] > 0.5;
    camera.getWorldPosition(_cam);
    const moves: BatchSlice[] = [];
    for (const s of this.of.keys()) {
      if (!s.levels?.length || !s.lodSize) continue;
      s.marker.getWorldPosition(_at);
      s.marker.getWorldScale(_sc);
      const size = s.lodSize * Math.max(_sc.x, _sc.y, _sc.z) * p11;
      const onScreen = ortho ? size : size / Math.max(1e-3, _at.distanceTo(_cam));
      // the level this size wants, kept where it is while the size sits in a threshold's gap
      const cur = s.level ?? 0;
      let lv = 0;
      LOD_STEPS.forEach((t, i) => { if (onScreen < t * (cur > i ? LOD_GAP : 1)) lv = i + 1; });
      lv = Math.min(lv, s.levels.length);
      if (lv !== cur) { s.level = lv; moves.push(s); }
    }
    for (const s of moves) this.set(s);
  }

  /** Every frame: the shared clock, the materials' clock constants (ticked at time 1), then the batches. */
  update(elapsed: number, bufferSize: THREE.Vector2, camera?: THREE.Camera) {
    this.time.value = elapsed;
    if (camera) this.updateLod(camera);
    const list: PartMaterials[] = [];
    for (const b of this.batches.values()) list.push({ material: b.material, halo: null, mix: null, disposables: [] });
    tickMaterials(list, 1, bufferSize);
    for (const b of this.batches.values()) b.update();
  }

  /** Draw calls this frame would issue for the batches (debugging). */
  get count() {
    return this.batches.size;
  }
}

export const BatchContext = createContext<GardenBatcher | null>(null);
