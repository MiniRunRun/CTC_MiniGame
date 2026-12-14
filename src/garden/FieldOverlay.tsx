// What the Sun, Water and Feed brushes did to the ground (envField.ts marks). A spot brushed a few times is pale, one
// brushed many times has the full color: orange for sun, blue for water, green for feed; taken away (Shade, Drier,
// Deplete) is violet, brown, sand. With the brush in hand only its own color shows, with the shade of plants and shapes;
// otherwise all three stay on the ground, faint and slowly coming and going (owner, 2026-12-13: "they must not vanish
// after brushing"). One 64 × 64 texture, rebuilt after each dab.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { heightOf, shadowOf, useGarden, GROUND_HALF } from "./gardenStore";
import { FIELD_N, MARK, paintField, shapeFx, windAt } from "./envField";
import { useGroundGeometry } from "./terrain";

type RGB = readonly [number, number, number];
/** [brushed a little, brushed often] */
const COLORS: Record<keyof typeof MARK, { add: [RGB, RGB]; sub: [RGB, RGB] }> = {
  sun: { add: [[255, 221, 178], [255, 138, 20]], sub: [[214, 210, 232], [98, 88, 150]] },
  water: { add: [[196, 224, 255], [36, 122, 245]], sub: [[232, 214, 192], [158, 108, 58]] },
  nutr: { add: [[214, 232, 182], [96, 158, 52]], sub: [[243, 234, 206], [206, 182, 120]] },
};
/** Color and opacity (0 – 1) of a value v (−1 … 1). */
function shade(which: keyof typeof MARK, v: number): [number, number, number, number] {
  const [pale, full] = v >= 0 ? COLORS[which].add : COLORS[which].sub, t = Math.min(1, Math.abs(v)), e = t * t * (3 - 2 * t);
  const c = (i: number) => pale[i] + (full[i] - pale[i]) * e;
  return [c(0), c(1), c(2), Math.min(1, t / 0.1) * (0.5 + 0.32 * e)];
}
const CHANNEL = [176, 182, 192], CHANNEL_WET = [30, 100, 230];

/** Wind Brush overlay: an arrow every 40 cm showing the wind there (global + painted), longer and clearer the stronger it is.
 *  Drawn like the type of Haze: a round white stroke (owner, 2026-12-14: not dark) that melts into a blue-grey glow, over everything, so
 *  it also shows where plants stand (owner, 2026-12-13). One instanced square per arrow. */
const ARROWS = 20;
function WindArrows() {
  const env = useGarden((s) => s.env);
  const field = useGarden((s) => s.field);
  const props = useGarden((s) => s.props); // walls and rocks calm the wind in their lee (shapeEffects.ts)
  const mesh = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry(), n = ARROWS * ARROWS;
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5], 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    g.setAttribute("spot", new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)); // where it stands
    g.setAttribute("blow", new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)); // direction (x, z), length
    g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: `attribute vec3 spot, blow; varying vec2 at; varying float len;
        const float WIDE = 0.62;
        void main() {
          len = blow.z;
          at = position.xz * WIDE;
          vec2 p = at.x * blow.xy + at.y * vec2(-blow.y, blow.x);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(spot + vec3(p.x, 0.0, p.y), 1.0);
        }`,
      fragmentShader: `varying vec2 at; varying float len;
        float line(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0)); }
        void main() {
          float strong = smoothstep(0.02, 0.16, len);
          if (strong <= 0.0) discard;
          float h = min(0.085, len * 0.4);
          vec2 tip = vec2(len * 0.5, 0.0), wing = vec2(tip.x - h, h * 0.72);
          float d = min(line(at, vec2(-len * 0.5, 0.0), tip), line(vec2(at.x, abs(at.y)), tip, wing));
          float aa = fwidth(d), R = 0.0095 + 0.003 * strong;
          float ink = 1.0 - smoothstep(R - aa, R + aa, d), rim = 1.0 - smoothstep(R + 0.008, R + 0.026, d), aura = exp(-pow(max(0.0, d - R) / 0.05, 2.0)) * 0.85;
          aura *= 1.0 - smoothstep(0.2, 0.3, max(abs(at.x), abs(at.y)));
          vec3 c = vec3(0.573, 0.639, 0.784);
          float a = aura;
          c = mix(c, vec3(1.0), rim); a = mix(a, 0.95, rim);
          c = mix(c, vec3(1.0), ink); a = mix(a, 1.0, ink);
          gl_FragColor = vec4(pow(c, vec3(2.2)), a * strong);
          #include <colorspace_fragment>
        }`,
    }));
    m.renderOrder = 40;
    m.frustumCulled = false;
    m.raycast = () => {};
    return m;
  }, []);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }, [mesh]);
  useEffect(() => {
    const spot = mesh.geometry.getAttribute("spot") as THREE.InstancedBufferAttribute, blow = mesh.geometry.getAttribute("blow") as THREE.InstancedBufferAttribute;
    const step = (GROUND_HALF * 2) / ARROWS;
    for (let j = 0, k = 0; j < ARROWS; j++)
      for (let i = 0; i < ARROWS; i++, k++) {
        const x = -GROUND_HALF + (i + 0.5) * step, z = -GROUND_HALF + (j + 0.5) * step;
        const w = windAt(env, field, x, z), a = (w.windDir * Math.PI) / 180;
        spot.setXYZ(k, x, 0.01, z);
        blow.setXYZ(k, Math.cos(a), Math.sin(a), step * 0.85 * Math.min(1, w.wind / 100));
      }
    spot.needsUpdate = blow.needsUpdate = true;
  }, [env, field, props, mesh]);
  return <primitive object={mesh} />;
}

export default function FieldOverlay() {
  const windMode = useGarden((s) => s.brush.mode === "wind");
  const pathShown = useGarden((s) => s.brush.mode === "path" || s.brush.mode === "sow" || s.brush.mode === "grass");
  return (
    <>
      {windMode && <WindArrows />}
      <SunWaterOverlay />
      {pathShown && <PathOverlay />}
      <PlantingGuide />
    </>
  );
}

/** Paths (owner, 2026-12-11), while Path or Plant is in hand: a faint cool grey where they run, so the player sees
 *  where nothing will grow. Otherwise nothing is drawn: the path is the white ground between the plants. */
/** Its edge (owner, 2026-12-14: "my path is jagged"): the grid's cells are 12.5 cm, so drawn as they are their steps show.
 *  The grid is softened a little, read along smooth curves (cubic B-spline) and cut at about half. */
function pathMaterial(map: THREE.Texture) {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `
      vec2 at = vMapUv * ${FIELD_N}.0 - 0.5, f = fract(at), cell = at - f;
      vec2 f2 = f * f, f3 = f2 * f, w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w3 = f3 / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
      vec2 g0 = w0 + w1, g1 = 1.0 - g0, h0 = (cell - 0.5 + w1 / g0) / ${FIELD_N}.0, h1 = (cell + 1.5 + w3 / g1) / ${FIELD_N}.0;
      float on = g0.y * (g0.x * texture2D(map, h0).a + g1.x * texture2D(map, vec2(h1.x, h0.y)).a) + g1.y * (g0.x * texture2D(map, vec2(h0.x, h1.y)).a + g1.x * texture2D(map, h1).a);
      diffuseColor = vec4(texture2D(map, vMapUv).rgb, 0.43 * smoothstep(0.36, 0.56, on));`);
  };
  m.customProgramCacheKey = () => "path";
  return m;
}
function PathOverlay() {
  const field = useGarden((s) => s.field);
  const groundGeo = useGroundGeometry(); // drapes over mounds
  const tex = useMemo(() => {
    const t = new THREE.DataTexture(new Uint8Array(FIELD_N * FIELD_N * 4), FIELD_N, FIELD_N, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const mat = useMemo(() => pathMaterial(tex), [tex]);
  useEffect(() => () => { tex.dispose(); mat.dispose(); }, [tex, mat]);
  useEffect(() => {
    const a = field.path, d = tex.image.data as Uint8Array;
    if (!a) return;
    for (let i = 0; i < a.length; i++) {
      const row = FIELD_N - 1 - Math.floor(i / FIELD_N), o = (row * FIELD_N + (i % FIELD_N)) * 4;
      // softened: each cell with its neighbours (1 2 1); past the edge of the bed the last row goes on
      const x = i % FIELD_N, y = Math.floor(i / FIELD_N);
      let sum = 0;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) sum += Math.min(1, a[Math.min(FIELD_N - 1, Math.max(0, y + v)) * FIELD_N + Math.min(FIELD_N - 1, Math.max(0, x + u))]) * (2 - Math.abs(u)) * (2 - Math.abs(v));
      d.set([196, 202, 212, Math.round((sum / 16) * 255)], o);
    }
    tex.needsUpdate = true;
  }, [field, tex]);
  return (
    <mesh geometry={groundGeo} material={mat} position={[0, 0.0045, 0]} renderOrder={5} raycast={() => null} />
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
  const which: keyof typeof MARK | null = mode === "irrigate" ? "water" : mode === "sun" || mode === "water" || mode === "nutr" ? mode : null;
  const tex = useMemo(() => {
    const t = new THREE.DataTexture(new Uint8Array(FIELD_N * FIELD_N * 4), FIELD_N, FIELD_N, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  useEffect(() => {
    const d = tex.image.data as Uint8Array;
    const spot = (i: number) => ((FIELD_N - 1 - Math.floor(i / FIELD_N)) * FIELD_N + (i % FIELD_N)) * 4;
    if (!which) { // no care brush in hand: all three over each other
      const kinds = Object.keys(MARK) as (keyof typeof MARK)[];
      for (let i = 0; i < FIELD_N * FIELD_N; i++) {
        let R = 0, G = 0, B = 0, sum = 0, clear = 1;
        for (const k of kinds) {
          const v = field[MARK[k]][i] / 50;
          if (Math.abs(v) < 0.005) continue;
          const [cr, cg, cb, o] = shade(k, v);
          R += cr * o; G += cg * o; B += cb * o; sum += o; clear *= 1 - o;
        }
        d.set(sum ? [R / sum, G / sum, B / sum, (1 - clear) * 255] : [255, 255, 255, 0], spot(i));
      }
      tex.needsUpdate = true;
      return;
    }
    let a = field[MARK[which]];
    // what the shapes do (shapeEffects.ts): shade and a rock's warm side; moist soil by stones and pebbles
    if (shapeFx.any && which !== "nutr") { const fx = shapeFx[which]; a = a.map((v, i) => v + fx[i] * 0.4); } // quieter than what was brushed
    if (which === "sun") {
      const cast = new Float32Array(FIELD_N * FIELD_N); // the plants' shadows: pale, so the strokes lead
      const g = useGarden.getState();
      for (const p of plants) {
        const h = heightOf(g, p, day);
        if (h <= 0) continue;
        const sh = shadowOf(sunDir, p.x, p.z, h);
        paintField(cast, sh.x, sh.z, sh.r, -Math.min(30, h * 30));
      }
      a = a.map((v, i) => v + Math.max(-9, cast[i] * 0.3));
    }
    for (let i = 0; i < a.length; i++) {
      const [cr, cg, cb, al] = shade(which, a[i] / 50), o = spot(i);
      d.set([cr, cg, cb, al * 255], o);
      // channels (Irrigate): a pale grey groove, blue where water runs in it
      const ch = which === "water" ? field.chan[i] : 0;
      if (ch > 0.05) {
        const t = Math.min(1, ch), a0 = d[o + 3] / 255, wet = Math.min(1, Math.max(0, field.water[i]) / 4);
        for (let q = 0; q < 3; q++) d[o + q] = Math.round(d[o + q] * (1 - t) + (CHANNEL[q] * (1 - wet) + CHANNEL_WET[q] * wet) * t);
        d[o + 3] = Math.round(Math.max(a0, t * 0.85) * 255);
      }
    }
    tex.needsUpdate = true;
  }, [which, field, props, tex, which === "sun" ? day : 0, which === "sun" ? plants : null, which === "sun" ? sunDir : 0]); // eslint-disable-line react-hooks/exhaustive-deps
  // at rest the colors come and go slowly
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  const still = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useFrame(({ clock }, dt) => {
    if (!mat.current) return;
    const to = which ? 1 : still ? 0.42 : 0.42 + 0.2 * Math.sin(clock.elapsedTime * 0.9);
    mat.current.opacity += (to - mat.current.opacity) * (1 - Math.exp(-dt * 4));
  });
  // grid row j = z, column i = x; the flat plane maps texture rows to −z, so rows are written flipped above
  return (
    <mesh geometry={groundGeo} position={[0, 0.004, 0]} renderOrder={5} raycast={() => null}>
      <meshBasicMaterial ref={mat} map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
