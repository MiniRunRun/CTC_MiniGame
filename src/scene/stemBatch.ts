// Garden stems drawn together (owner, 2026-12-13: "merge the stems"). A garden stem is a shared template plus its
// plant's own rings (stemRings.ts), but every plant still drew its stem itself: one draw for each of its layers and
// one for its shadow, ≈ 4 calls a plant, seedlings too. Now plants of a kind whose stems have the same tubes hand
// them to the garden (like their petals and leaves, gardenBatch.ts), which draws them as one instanced mesh:
//   plant texture  one row per plant: the garden batch's 5 texels (matrix, clock, dissolve, fade; batchPatch.ts), then
//                  (wither, dissolve top, lowest point, height) and (bounds center, radius), which used to be uniforms
//   ring texture   the plants' ring textures one under another; a stem reads from its own plant's lines
// It is a plain Mesh over an InstancedBufferGeometry, not an InstancedMesh, so three doesn't define USE_INSTANCING
// and every layer (dissolve, wither, sway …) keeps treating the stem as one mesh measured in the plant's space.
import * as THREE from "three";
import { patchShader } from "./shaderPatch";
import type { StemRings } from "./stemRings";
import { PLANT_ROW, put, writePlantRow, type BatchedPlant } from "./plantRow";

export interface StemSlice extends BatchedPlant {
  template: THREE.BufferGeometry;
  material: THREE.Material;
  castShadow: boolean;
  renderOrder: number;
  rings: StemRings;
  /** Where the dissolve starts (dissolve.ts uDsTop). */
  dsTop: number;
  wither: number;
  /** Around the stem as it was when its colors were set (Color → Direction, masks). */
  bounds: THREE.Sphere;
}

const ROW = PLANT_ROW + 2;
const MAIN = /void\s+main\s*\(\s*\)\s*\{/;
const DECL = /uniform\s+((?:(?:lowp|mediump|highp)\s+)?(?:float|vec2|vec3))\s+([^;]+);/g;

/** Turns the listed uniforms into plain globals; returns which were there. */
function ununiform(src: string, names: Set<string>): { src: string; found: string[] } {
  const found: string[] = [];
  const out = src.replace(DECL, (m, type: string, list: string) => {
    const parts = list.split(",").map((s) => s.trim());
    const hit = parts.filter((n) => names.has(n));
    if (!hit.length) return m;
    found.push(...hit);
    const rest = parts.filter((n) => !names.has(n));
    return `${rest.length ? `uniform ${type} ${rest.join(", ")};\n` : ""}${type} ${hit.join(", ")};`;
  });
  return { src: out, found };
}

const VERT: Record<string, string> = { uWither: "sbA.x", uDsTop: "sbA.y", uStRange: "sbA.zw" };
const boundsOf = (n: string, v: string) => (n.endsWith("Center") ? `${v}.xyz` : `max(${v}.w, 1e-3)`);

function patchOne(material: THREE.Material) {
  if (material.userData.stemBatch) return;
  material.userData.stemBatch = true;
  const rows = (material.userData.sbRows = { value: 1 });
  const rings = (material.userData.sbRings = { value: null as THREE.Texture | null });
  patchShader(material, "stem-batch", (shader) => {
    shader.uniforms.uStRings = rings;
    shader.uniforms.uSbRows = rows;
    const around = new Set(Object.keys(shader.uniforms).filter((n) => /^u[A-Z]\w*(Center|Radius)$/.test(n)));
    const v = ununiform(shader.vertexShader, new Set([...Object.keys(VERT), ...around]));
    const f = ununiform(shader.fragmentShader, around);
    const share = f.found.length > 0;
    const set = [...new Set(v.found)].map((n) => `${n} = ${VERT[n] ?? boundsOf(n, "sbB")};`);
    // runs before the rings are read (stemRings.ts stSetup) and after the garden batch found the plant's row (bkRow)
    shader.vertexShader = `uniform float uSbRows;\nint sbRow;\n${share ? "varying vec4 vSbB;\n" : ""}` + v.src.replace(MAIN, (m) => `${m}
  sbRow = bkRow * int(uSbRows + 0.5);
  vec4 sbA = texelFetch(uBkPlants, ivec2(${PLANT_ROW}, bkRow), 0);
  vec4 sbB = texelFetch(uBkPlants, ivec2(${PLANT_ROW + 1}, bkRow), 0);
  ${set.join("\n  ")}${share ? "\n  vSbB = sbB;" : ""}`);
    if (share) shader.fragmentShader = "varying vec4 vSbB;\n" + f.src.replace(MAIN, (m) => `${m}\n  ${[...new Set(f.found)].map((n) => `${n} = ${boundsOf(n, "vSbB")};`).join("\n  ")}`);
  });
}

/** Makes a stem material (already patched by applyStemRings) read its plant's own values from the batch. */
export function applyStemBatch(material: THREE.Material) {
  patchOne(material);
  if (material.userData.dsDepth) patchOne(material.userData.dsDepth as THREE.Material);
}

export class StemBatch {
  readonly slices = new Set<StemSlice>();
  dirty = true;
  private mesh: THREE.Mesh | null = null;
  private geometry: THREE.InstancedBufferGeometry | null = null;
  private plants: THREE.DataTexture | null = null;
  private rings: THREE.DataTexture | null = null;
  private capacity = 0;
  private lines = 0; // ring texture lines per plant
  constructor(readonly group: THREE.Group, readonly template: THREE.BufferGeometry, readonly material: THREE.Material) {}

  private build(capacity: number, width: number, lines: number) {
    this.dispose();
    const g = new THREE.InstancedBufferGeometry();
    for (const [name, attr] of Object.entries(this.template.attributes)) g.setAttribute(name, attr);
    g.setIndex(this.template.index);
    g.setAttribute("iSl", new THREE.InstancedBufferAttribute(Float32Array.from({ length: capacity }, (_, i) => i), 1));
    g.boundingSphere = this.template.boundingSphere;
    const texture = (w: number, h: number) => {
      const t = new THREE.DataTexture(new Float32Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.FloatType);
      t.minFilter = t.magFilter = THREE.NearestFilter;
      return t;
    };
    this.plants = texture(ROW, capacity);
    this.rings = texture(width, lines * capacity);
    const mesh = new THREE.Mesh(g, this.material);
    mesh.frustumCulled = false; // the stems stand all over the garden
    mesh.raycast = () => {}; // its raw positions mean nothing
    const depth = this.material.userData.dsDepth as THREE.Material | undefined;
    mesh.customDepthMaterial = depth;
    // right before it draws, also for the shadow: a material may also belong to the seed warm-up's batch
    const own = () => {
      this.material.userData.bkPlants.value = this.plants;
      for (const m of depth ? [this.material, depth] : [this.material]) {
        m.userData.sbRings.value = this.rings;
        m.userData.sbRows.value = this.lines;
      }
    };
    mesh.onBeforeRender = own;
    mesh.onBeforeShadow = own;
    Object.assign(this, { geometry: g, mesh, capacity, lines });
    this.group.add(mesh);
  }

  /** `send`: hands a changed texture to the card (gardenBatch.ts update). */
  update(send: (t: THREE.Texture) => void) {
    if (!this.slices.size) return;
    const image = this.slices.values().next().value!.rings.uStRings.value?.image as { width: number; height: number } | undefined;
    if (!image) return;
    if (this.slices.size > this.capacity || image.height !== this.lines) {
      let c = Math.max(8, this.capacity);
      while (c < this.slices.size) c *= 2;
      this.build(c, image.width, image.height);
      this.dirty = true;
    }
    const data = this.plants!.image.data as Float32Array;
    const lines = this.rings!.image.data as Float32Array;
    const each = image.width * image.height * 4;
    let r = 0, moved = this.plants!.version === 0;
    for (const s of this.slices) {
      if (this.dirty) {
        lines.set(s.rings.uStRings.value!.image.data as Float32Array, r * each);
        this.mesh!.castShadow = s.castShadow;
        this.mesh!.renderOrder = s.renderOrder;
      }
      const o = r * ROW * 4;
      moved = writePlantRow(data, o, s) || moved;
      const a = o + PLANT_ROW * 4, range = s.rings.uStRange.value, c = s.bounds.center;
      const more = [s.wither, s.dsTop, range.x, range.y, c.x, c.y, c.z, s.bounds.radius];
      for (let i = 0; i < 8; i++) moved = put(data, a + i, more[i]) || moved;
      r++;
    }
    this.geometry!.instanceCount = r;
    if (moved) { this.plants!.needsUpdate = true; send(this.plants!); }
    if (this.dirty) { this.rings!.needsUpdate = true; send(this.rings!); }
    this.dirty = false;
  }

  dispose() {
    if (this.mesh) this.group.remove(this.mesh);
    const g = this.geometry;
    if (g) {
      // only the batch's own rows: the template is shared
      for (const name of Object.keys(this.template.attributes)) g.deleteAttribute(name);
      g.setIndex(null);
      g.dispose();
    }
    this.plants?.dispose();
    this.rings?.dispose();
    this.mesh = this.geometry = this.plants = this.rings = null;
    this.capacity = 0;
  }
}
