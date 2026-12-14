// Garden batching (owner, 2026-12-09, docs/INSTANCING_RESEARCH.md C: fewer draw calls). Each garden plant used to
// draw its own petals, leaves, sepals … as small InstancedMeshes of ~5 copies (≈1 300 draw calls for 82 plants).
// Now a plant's part hands its copies to the garden (a "slice": the shared geometry and material, the copies'
// matrices and states, the plant's clock and dissolve, and a marker object whose world matrix is the plant's
// space), and the garden draws all slices with the same geometry and material as ONE InstancedMesh. The plant's
// own matrix, clock and dissolve go per copy (scene/batchPatch.ts). Plant.tsx does this only inside a
// BatchContext (the garden); the Builder draws plants as before.
import { createContext } from "react";
import * as THREE from "three";
import { writeCopyState } from "./copyState";
import { tickMaterials, type PartMaterials } from "./partMaterial";
import { applyGardenBatch } from "./batchPatch";
import { PLANT_ROW, writePlantRow } from "./plantRow";
import { applyStemBatch, StemBatch, type StemSlice } from "./stemBatch";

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
}

// per copy: anchor, the packed states (wither, unfold, bloom, gone) and the row of its plant in the plant texture
const PER_COPY = [
  ["cpAnchor", 4],
  ["iCp", 4],
  ["iSl", 1],
] as const;
/** The garden's shared clock (seconds): one for every batcher, since a material's patch keeps the first it gets. */
const GARDEN_TIME = { value: 0 };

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
  update(send: (t: THREE.Texture) => void) {
    const total = [...this.slices].reduce((s, x) => s + x.matrices.length, 0);
    if (this.slices.size > this.rows) {
      let r = Math.max(16, this.rows);
      while (r < this.slices.size) r *= 2;
      this.plants?.dispose();
      const tex = new THREE.DataTexture(new Float32Array(PLANT_ROW * r * 4), PLANT_ROW, r, THREE.RGBAFormat, THREE.FloatType);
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
      let i = 0, shadow = false, order = 0;
      for (const s of this.slices) {
        shadow ||= s.castShadow;
        order = s.renderOrder;
      }
      // per copy, packed (copyState.ts): anchor + tint, and wither / unfold / bloom / gone
      const anchor = g.getAttribute("cpAnchor").array as Float32Array;
      const state = g.getAttribute("iCp").array as Float32Array;
      const row = g.getAttribute("iSl").array as Float32Array;
      let r = 0;
      for (const s of this.slices) {
        for (let k = 0; k < s.matrices.length; k++, i++) {
          mesh.setMatrixAt(i, s.matrices[k]);
          writeCopyState(anchor, state, i, s.anchors[k], s.tint[k] ?? 0, s.wither[k] ?? 0, s.unfold[k] ?? 0, s.bloom[k] ?? 0, s.gone[k] ?? 0);
          row[i] = r;
        }
        r++;
      }
      mesh.count = i;
      mesh.castShadow = shadow;
      mesh.renderOrder = order;
      mesh.instanceMatrix.needsUpdate = true;
      for (const [name] of PER_COPY) g.getAttribute(name).needsUpdate = true;
    }
    // per plant (one texture row per slice): matrix (breeze lean moves it every frame), clock, dissolve
    const data = this.plants!.image.data as Float32Array;
    let r = 0, moved = this.plants!.version === 0;
    for (const s of this.slices) {
      moved = writePlantRow(data, r * PLANT_ROW * 4, s) || moved;
      r++;
    }
    if (moved) { this.plants!.needsUpdate = true; send(this.plants!); }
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
  private stems = new Map<string, StemBatch>();
  private stemOf = new Map<StemSlice, StemBatch>();

  /** Adds or updates a slice (call again after changing it). */
  set(slice: BatchSlice) {
    const key = `${slice.base.uuid}|${slice.material.uuid}`;
    let b = this.batches.get(key);
    if (!b) {
      if (!this.materials.has(slice.material)) {
        applyGardenBatch(slice.material, this.time);
        this.materials.add(slice.material);
      }
      b = new Batch(this, slice.base, slice.material);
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
      this.materials.delete(b.material);
    }
  }

  /** Adds or updates a plant's stem (stemBatch.ts); call again when its rings or materials changed. */
  setStem(slice: StemSlice) {
    const key = `${slice.template.uuid}|${slice.material.uuid}`;
    let b = this.stems.get(key);
    if (!b) {
      applyStemBatch(slice.material);
      applyGardenBatch(slice.material, this.time);
      b = new StemBatch(this.group, slice.template, slice.material);
      this.stems.set(key, b);
    }
    if (this.stemOf.get(slice) !== b) this.removeStem(slice);
    b.slices.add(slice);
    b.dirty = true;
    this.stemOf.set(slice, b);
  }

  removeStem(slice: StemSlice) {
    const b = this.stemOf.get(slice);
    if (!b) return;
    this.stemOf.delete(slice);
    b.slices.delete(slice);
    b.dirty = true;
    if (b.slices.size) return;
    b.dispose();
    this.stems.delete(`${b.template.uuid}|${b.material.uuid}`);
  }

  /** Every frame: the shared clock, the materials' clock constants (ticked at time 1), then the batches. Textures that changed go
   *  to the card here, before the picture is begun: sent while it is being drawn, each one made the card break off and take up
   *  the whole picture again (2026-12-15: most of the time of a full garden). */
  update(elapsed: number, bufferSize: THREE.Vector2, gl: THREE.WebGLRenderer) {
    const send = (t: THREE.Texture) => gl.initTexture(t);
    this.time.value = elapsed;
    const list: PartMaterials[] = [];
    for (const b of this.batches.values()) list.push({ material: b.material, halo: null, mix: null, disposables: [] });
    for (const b of this.stems.values()) list.push({ material: b.material, halo: null, mix: null, disposables: [] });
    tickMaterials(list, 1, bufferSize);
    for (const b of this.batches.values()) b.update(send);
    for (const b of this.stems.values()) b.update(send);
  }

  /** Draw calls this frame would issue for the batches (debugging). */
  get count() {
    return this.batches.size + this.stems.size;
  }
}

export const BatchContext = createContext<GardenBatcher | null>(null);
