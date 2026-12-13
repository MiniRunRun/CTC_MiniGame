// Stacks several shader patches (onBeforeCompile) on one three.js material — e.g. part color and animation both
// inject code into the same MeshStandardMaterial. Each patch adds a key so three compiles a separate program for
// every combination instead of reusing a wrong cached one.
import type * as THREE from "three";

type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];

/**
 * Pattern clock 图案时钟 of a built-in (non-Shader) material: Animation → "Pattern 图案流动" runs it, other motions
 * leave it at 0 (still picture). tickMaterials (partMaterial.ts) sets it every frame; every style's own motion
 * (drawn looks, Pearl, Natural Wear) reads the same uniform, so one material has one clock.
 */
export function patternTime(material: THREE.Material): { value: number } {
  return (material.userData.patternTime ??= { value: 0 });
}

const runs = new WeakMap<THREE.Material, { first: ((s: Shader) => void)[]; late: ((s: Shader) => void)[] }>();

/**
 * `last`: the patch runs after every other patch of the material, even ones added later (copyState.ts must see every
 * per-copy attribute declaration the other layers add).
 */
export function patchShader(material: THREE.Material, key: string, patch: (shader: Shader) => void, last = false) {
  let run = runs.get(material);
  if (!run) {
    // one compile hook per material: the patches in order, then the `last` ones
    const first: ((s: Shader) => void)[] = [], late: ((s: Shader) => void)[] = [];
    const prev = material.onBeforeCompile;
    run = { first, late };
    runs.set(material, run);
    material.onBeforeCompile = (shader, renderer) => {
      prev.call(material, shader, renderer);
      for (const p of first) p(shader);
      for (const p of late) p(shader);
    };
  }
  (last ? run.late : run.first).push(patch);
  const keys: string[] = (material.userData.patchKeys ??= []);
  keys.push(key);
  material.customProgramCacheKey = () => keys.join("|");
  material.needsUpdate = true;
}
