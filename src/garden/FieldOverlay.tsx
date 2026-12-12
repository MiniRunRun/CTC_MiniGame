// The painted sun and water (and the soil's nutrients) on the ground (envField.ts), shown while their brush is in hand: warm yellow
// where the sun was added, grey-violet shade where it was taken away; blue where water was added, dry brown where it
// was taken away. One 64 × 64 texture, rebuilt after each dab.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { heightOf, shadowOf, useGarden, GROUND_HALF } from "./gardenStore";
import { FIELD_N, paintField, shapeFx, windAt } from "./envField";
import { useGroundGeometry } from "./terrain";

const COLORS = {
  sun: { add: [255, 196, 40], sub: [90, 80, 140] },
  water: { add: [40, 130, 255], sub: [150, 100, 50] },
  nutr: { add: [70, 48, 30], sub: [235, 220, 175] }, // rich dark loam / poor pale sand
} as const;
const CHANNEL = [176, 182, 192], CHANNEL_WET = [30, 100, 230];

/** Wind Brush overlay: an arrow every 40 cm showing the wind there (global + painted), as long and dark as it is
 *  strong. One LineSegments of 400 arrows (3 lines each), rewritten after each dab. */
const ARROWS = 20;
function WindArrows() {
  const env = useGarden((s) => s.env);
  const field = useGarden((s) => s.field);
  const props = useGarden((s) => s.props); // walls and rocks calm the wind in their lee (shapeEffects.ts)
  const lines = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ARROWS * ARROWS * 6 * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(ARROWS * ARROWS * 6 * 3), 3));
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, toneMapped: false }));
    l.renderOrder = 6;
    l.frustumCulled = false;
    l.raycast = () => {};
    return l;
  }, []);
  useEffect(() => () => { lines.geometry.dispose(); (lines.material as THREE.Material).dispose(); }, [lines]);
  useEffect(() => {
    const pos = lines.geometry.getAttribute("position") as THREE.BufferAttribute;
    const col = lines.geometry.getAttribute("color") as THREE.BufferAttribute;
    const step = (GROUND_HALF * 2) / ARROWS, y = 0.01;
    let k = 0;
    const put = (x: number, z: number, c: number) => { pos.setXYZ(k, x, y, z); col.setXYZ(k, c, c, c); k++; };
    for (let j = 0; j < ARROWS; j++)
      for (let i = 0; i < ARROWS; i++) {
        const cx = -GROUND_HALF + (i + 0.5) * step, cz = -GROUND_HALF + (j + 0.5) * step;
        const w = windAt(env, field, cx, cz);
        const a = (w.windDir * Math.PI) / 180, dx = Math.cos(a), dz = Math.sin(a);
        const len = step * 0.85 * Math.min(1, w.wind / 100), h = Math.min(0.08, len * 0.35);
        // darker = stronger; white (invisible on white ground) when still
        const c = 1 - 0.85 * Math.min(1, w.wind / 70);
        const tx = cx + dx * len * 0.5, tz = cz + dz * len * 0.5;
        put(cx - dx * len * 0.5, cz - dz * len * 0.5, c); put(tx, tz, c);
        put(tx, tz, c); put(tx - dx * h - dz * h * 0.6, tz - dz * h + dx * h * 0.6, c);
        put(tx, tz, c); put(tx - dx * h + dz * h * 0.6, tz - dz * h - dx * h * 0.6, c);
      }
    pos.needsUpdate = col.needsUpdate = true;
  }, [env, field, props, lines]);
  return <primitive object={lines} />;
}

export default function FieldOverlay() {
  const windMode = useGarden((s) => s.brush.mode === "wind");
  const pathShown = useGarden((s) => s.brush.mode === "path" || s.brush.mode === "sow" || s.brush.mode === "grass");
  return (
    <>
      {windMode ? <WindArrows /> : <SunWaterOverlay />}
      {pathShown && <PathOverlay />}
      <PlantingGuide />
    </>
  );
}

/** Paths (owner, 2026-12-11), while Path or Plant is in hand: a faint cool grey where they run, so the player sees
 *  where nothing will grow. Otherwise nothing is drawn: the path is the white ground between the plants. */
function PathOverlay() {
  const field = useGarden((s) => s.field);
  const groundGeo = useGroundGeometry(); // drapes over mounds
  const tex = useMemo(() => {
    const t = new THREE.DataTexture(new Uint8Array(FIELD_N * FIELD_N * 4), FIELD_N, FIELD_N, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  useEffect(() => {
    const a = field.path, d = tex.image.data as Uint8Array;
    if (!a) return;
    for (let i = 0; i < a.length; i++) {
      const row = FIELD_N - 1 - Math.floor(i / FIELD_N), o = (row * FIELD_N + (i % FIELD_N)) * 4;
      d.set([196, 202, 212, Math.round(Math.min(1, a[i]) * 110)], o);
    }
    tex.needsUpdate = true;
  }, [field, tex]);
  return (
    <mesh geometry={groundGeo} position={[0, 0.0045, 0]} renderOrder={5} raycast={() => null}>
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Formal planting guides (2026-12-10), while the Plant brush is in hand: the grid seeds snap to, and the centre line
 *  Mirror repeats across. Thin grey lines on the ground. */
function PlantingGuide() {
  const grid = useGarden((s) => (s.brush.mode === "sow" && s.brush.density === 1 ? s.brush.grid ?? 0 : 0));
  const mirror = useGarden((s) => s.brush.mode === "sow" && !!s.brush.mirror);
  const lines = useMemo(() => {
    const pts: number[] = [];
    const H = GROUND_HALF;
    if (grid > 0) for (let v = -Math.floor(H / grid) * grid; v <= H + 1e-6; v += grid) pts.push(v, 0, -H, v, 0, H, -H, 0, v, H, 0, v);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [grid]);
  const centre = useMemo(() => new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -GROUND_HALF, 0, 0, GROUND_HALF], 3)), []);
  useEffect(() => () => lines.dispose(), [lines]);
  return (
    <group position={[0, 0.006, 0]} renderOrder={4}>
      {grid > 0 && <lineSegments geometry={lines} raycast={() => null}><lineBasicMaterial color="#b9bec8" transparent opacity={0.7} depthWrite={false} toneMapped={false} /></lineSegments>}
      {mirror && <lineSegments geometry={centre} raycast={() => null}><lineBasicMaterial color={GLOW} transparent opacity={0.9} depthWrite={false} toneMapped={false} /></lineSegments>}
    </group>
  );
}
const GLOW = "#2bff5e";

function SunWaterOverlay() {
  const mode = useGarden((s) => s.brush.mode);
  const groundGeo = useGroundGeometry(); // drapes over mounds
  const field = useGarden((s) => s.field);
  // With the Sun brush: the plants' shadows too (Shading), redrawn each whole day or when the plants / sun move.
  const day = useGarden((s) => Math.floor(s.day));
  const plants = useGarden((s) => s.plants);
  const sunDir = useGarden((s) => s.env.sunDir);
  const props = useGarden((s) => s.props);
  // the Water brush's Channel mode (irrigate) shows the water too
  const which = mode === "irrigate" ? "water" : mode === "sun" || mode === "water" || mode === "nutr" ? mode : null;
  const tex = useMemo(() => {
    const t = new THREE.DataTexture(new Uint8Array(FIELD_N * FIELD_N * 4), FIELD_N, FIELD_N, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  useEffect(() => {
    if (!which) return;
    let a = field[which];
    // what the shapes do (shapeEffects.ts): shade and a rock's warm side; moist soil by stones and pebbles
    if (shapeFx.any && which !== "nutr") { const fx = shapeFx[which]; a = a.map((v, i) => v + fx[i]); }
    if (which === "sun") {
      a = a.slice();
      const g = useGarden.getState();
      for (const p of plants) {
        const h = heightOf(g, p, day);
        if (h <= 0) continue;
        const sh = shadowOf(sunDir, p.x, p.z, h);
        paintField(a, sh.x, sh.z, sh.r, -Math.min(30, h * 30));
      }
    }
    const d = tex.image.data as Uint8Array, c = COLORS[which];
    for (let i = 0; i < a.length; i++) {
      const v = a[i] / 50, col = v >= 0 ? c.add : c.sub;
      const row = FIELD_N - 1 - Math.floor(i / FIELD_N), o = (row * FIELD_N + (i % FIELD_N)) * 4;
      d.set([col[0], col[1], col[2], Math.round(Math.min(1, Math.abs(v)) * 150)], o);
      // channels (Irrigate): a pale grey groove, blue where water runs in it
      const ch = which === "water" ? field.chan[i] : 0;
      if (ch > 0.05) {
        const t = Math.min(1, ch), a0 = d[o + 3] / 255, wet = Math.min(1, Math.max(0, a[i]) / 4);
        for (let q = 0; q < 3; q++) d[o + q] = Math.round(d[o + q] * (1 - t) + (CHANNEL[q] * (1 - wet) + CHANNEL_WET[q] * wet) * t);
        d[o + 3] = Math.round(Math.max(a0, t * 0.85) * 255);
      }
    }
    tex.needsUpdate = true;
  }, [which, field, props, tex, which === "sun" ? day : 0, which === "sun" ? plants : null, which === "sun" ? sunDir : 0]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!which) return null;
  // grid row j = z, column i = x; the flat plane maps texture rows to −z, so rows are written flipped above
  return (
    <mesh geometry={groundGeo} position={[0, 0.004, 0]} renderOrder={5} raycast={() => null}>
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
