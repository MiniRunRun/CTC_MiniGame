// The living plants of Gallery → Plants (PlantGallery.tsx): all of them in one WebGL view over the page, each with a camera
// of its own, drawn one after the other into its own square. They turn slowly by themselves and sway a little (owner,
// 2026-12-13: "no bloom animation, they just turn, with a little movement"); the one under the mouse turns a bit faster.
// They are built one by one. A new one is first looked at from all sides: its outline is what it covers through a whole
// turn, so it never leaves the white shape round it.
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { PlantView, SightContext } from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, type PlantSpec } from "../plant/spec";
import { FRAMES, fitCamera } from "./Thumbs";
import { drawInSteps, makeShaders } from "./prepare";
import { keepOutline, outlineOf } from "./thumbStore";
import { reliefNow } from "./motion";
import { useDpr } from "../scene/dpr";

/** What a plant covers in its square: the part that has something in it (0 – 1), and which of N × N fields do. */
export interface Outline { x: number; y: number; w: number; h: number; full: Uint8Array }
export const N = 96;
const SIDES = 10; // looks from this many sides
const TURN = 0.32, TURN_HOVER = 1.15, SWAY = 0.035; // rad per s, rad

/** Where a plant is drawn now, px in the view; null = not there (yet) or out of sight. */
export type Place = (key: string) => { left: number; top: number; size: number } | null;

/** The plants' own relief (owner, 2026-12-13: "a mix of raised and pressed in, also on the pictures"): the picture of all
 *  plants is drawn once more with light and shade inside its edges, raised here and pressed in there, like mixRelief.ts.
 *  Their materials stay as they are. */
function makeRelief() {
  const rt = new THREE.WebGLRenderTarget(4, 4, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  rt.texture.internalFormat = "RGBA8"; // smooth edges need the same format in both of its buffers
  (rt as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true; // the same shaders as on screen (see look)
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: { map: { value: rt.texture }, size: { value: new THREE.Vector2(1, 1) }, dpr: { value: 1 }, lamp: { value: new THREE.Vector2() }, move: { value: 0 } },
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      uniform sampler2D map; uniform vec2 size, lamp; uniform float dpr, move; varying vec2 at;
      float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1173)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float tall(vec2 o) { vec4 c = texture2D(map, at + o / size); return c.a * 0.72 + dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)) * 0.28; }
      void main() {
        vec4 c = texture2D(map, at);
        // a soft shade round every plant, so a white one can be seen on the bright middle of its shape
        float near = 0.0;
        for (int k = 0; k < 8; k++) { float a = float(k) * 0.7854 + 0.4; vec2 d = vec2(cos(a), sin(a)) * dpr; near += texture2D(map, at + d * 2.2 / size).a + texture2D(map, at + d * 5.5 / size).a; }
        near *= 0.45 / 16.0;
        if (c.a < 0.004) { gl_FragColor = vec4(vec3(0.36, 0.43, 0.61) * near, near); return; }
        vec2 slope = vec2(0.0);
        for (int k = 0; k < 8; k++) {
          float a = float(k) * 0.7854; vec2 d = vec2(cos(a), sin(a));
          slope += d * (tall(d * 1.6 * dpr) + tall(d * 4.2 * dpr));
        }
        slope /= 8.0;
        vec2 p = (at * size / dpr + vec2(0.0, move)) / 46.0;
        float v = 0.75 * noise(p) + 0.25 * noise(p * 2.7 + 9.0), up = clamp((v - 0.48) * 7.0, -1.0, 1.0); // raised or pressed
        float s = dot(normalize(vec3(-slope * up * 2.6, 1.0)), normalize(vec3(lamp, 0.8))) - normalize(vec3(lamp, 0.8)).z;
        vec3 shade = vec3(0.36, 0.43, 0.61);
        c.rgb = s < 0.0 ? mix(c.rgb, c.rgb * shade, min(0.6, -s * 1.5)) : mix(c.rgb, vec3(c.a), min(0.6, s * 1.3));
        gl_FragColor = c + vec4(shade * near, near) * (1.0 - c.a);
      }`,
  });
  const scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  return { rt, mat, scene, cam: new THREE.Camera(), free() { rt.dispose(); mat.dispose(); quad.geometry.dispose(); } };
}

interface Live { spec: PlantSpec; group: THREE.Group; cam: THREE.PerspectiveCamera; n: number; made: (() => boolean) | null; drawn: (() => boolean) | null; looked: boolean; ready: boolean; angle: number; speed: number; phase: number }

function Director({ spare, live, place, hover, relief, begin, large, turned, onOutline }: { spare: THREE.PerspectiveCamera[]; turned?: React.RefObject<number>; large: boolean; live: Map<string, Live>; place: Place; begin: () => number; relief: boolean; hover: React.RefObject<string | null>; onOutline: (key: string, o: Outline | null) => void }) {
  const still = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const made = useRef<ReturnType<typeof makeRelief> | null>(null);
  useEffect(() => () => { made.current?.free(); made.current = null; }, []);
  useFrame(({ gl, scene, clock, size }, dt) => {
    const only = (g: THREE.Group | null) => { for (const l of live.values()) l.group.visible = l.group === g; };
    gl.autoClear = false;
    for (const [key, l] of live) {
      if (!l.group.parent) { live.delete(key); spare.push(l.cam); continue; } // no longer on the page
      if (l.ready) continue;
      l.n += 1;
      if (l.n === 3) {
        const tip = l.group, turn = tip.children[0], plant = turn.children[0];
        fitCamera(l.cam, plant);
        const c = new THREE.Box3().setFromObject(plant).getCenter(new THREE.Vector3()); // it turns about its own middle
        if (large) { // it stands on its foot and turns about it, so the foot stays where it is
          const box = new THREE.Box3().setFromObject(plant), r = Math.hypot(Math.max(box.max.x, -box.min.x), Math.max(box.max.z, -box.min.z)), half = (box.max.y - box.min.y) / 2, far = Math.hypot(half, r) / Math.tan(THREE.MathUtils.degToRad(18)) * 1.05 + r * 0.5;
          l.cam.position.set(0, c.y + far * 0.1, far);
          l.cam.near = far / 100; l.cam.far = far * 10; l.cam.updateProjectionMatrix();
          l.cam.lookAt(0, c.y, 0);
        } else {
          tip.position.copy(c);
          plant.position.copy(c).negate();
        }
        only(l.group);
        l.made = makeShaders(gl, scene, l.cam, l.group); // in the background: the others go on turning
      }
      if (l.n < FRAMES || l.looked || !l.made?.()) continue;
      if (!l.drawn) {
        if (!large) lighten(l.group, (l.cam.far / 10) * Math.tan(THREE.MathUtils.degToRad(18)) * 2 / 250); // far = 10 × the distance (fitCamera); a square is about 300 px
        only(l.group);
        l.drawn = drawInSteps(gl, l.group, () => { only(l.group); gl.setRenderTarget(sheetOf()); gl.clear(); gl.render(scene, l.cam); gl.setRenderTarget(null); });
      }
      if (!l.drawn()) continue;
      l.looked = true;
      const done = (o: Outline | null) => { if (live.get(key) === l) { l.ready = true; onOutline(key, o); } };
      const known = outlineOf(l.spec, large);
      if (known) done(known);
      else void look(gl, scene, l, () => only(l.group)).then((o) => { if (o) keepOutline(l.spec, large, o); done(o); }, () => done(null));
    }
    const from = begin();
    const r = relief ? (made.current ??= makeRelief()) : null, dpr = gl.getPixelRatio();
    if (r) {
      const w = Math.round(size.width * dpr), h = Math.round(size.height * dpr);
      if (r.rt.width !== w || r.rt.height !== h) r.rt.setSize(w, h);
      r.rt.viewport.set(0, 0, w, h);
    }
    gl.setRenderTarget(r?.rt ?? null);
    gl.setViewport(0, 0, size.width, size.height);
    gl.clear();
    for (const [key, l] of live) {
      const p = l.ready ? place(key) : null;
      if (!p || p.size < 2 || p.top > size.height || p.top + p.size < 0) continue;
      if (turned?.current) { // by hand: it waits a moment, then turns on by itself
        l.angle += turned.current;
        l.speed = turned.current = 0;
        if (still) l.group.children[0].rotation.y = l.angle;
      }
      if (!still) {
        const t = clock.elapsedTime, step = Math.min(dt, 0.05);
        l.speed += ((hover.current === key ? TURN_HOVER : TURN) - l.speed) * (1 - Math.exp(-step * 2.2));
        l.angle += l.speed * step;
        l.group.children[0].rotation.y = l.angle;
        l.group.rotation.set(SWAY * 0.6 * Math.sin(t * 0.53 + l.phase), 0, SWAY * Math.sin(t * 0.71 + l.phase * 1.7));
      }
      only(l.group);
      if (r) { // a target has a window of its own, in its pixels
        r.rt.viewport.set(p.left, size.height - p.top - p.size, p.size, p.size).multiplyScalar(dpr);
        gl.setRenderTarget(r.rt);
      } else gl.setViewport(p.left, size.height - p.top - p.size, p.size, p.size);
      gl.clearDepth();
      gl.render(scene, l.cam);
    }
    if (r) {
      gl.setRenderTarget(null);
      gl.setViewport(0, 0, size.width, size.height);
      r.mat.uniforms.size.value.set(r.rt.width, r.rt.height);
      r.mat.uniforms.dpr.value = dpr;
      r.mat.uniforms.move.value = -from; // it stays on the plants when the page is scrolled
      const a = (reliefNow().reliefAngle * Math.PI) / 180;
      r.mat.uniforms.lamp.value.set(Math.cos(a), -Math.sin(a));
      gl.clear();
      gl.render(r.scene, r.cam);
    }
    gl.setViewport(0, 0, size.width, size.height);
  }, 1);
  return null;
}

/** Plants are small here, and some have millions of triangles, most smaller than a pixel. Points that fall on the same spot
 *  (`cell`, about a pixel) and face the same way become one, and the triangles that shrink to nothing go. Only the order of
 *  points is new, on a copy: the plant itself, as the editor and the garden show it, stays as it is. */
function lighten(group: THREE.Object3D, cell: number) {
  const done = new Map<THREE.BufferGeometry, THREE.BufferGeometry>(), m4 = new THREE.Matrix4();
  group.updateWorldMatrix(true, true);
  group.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry, at = g.getAttribute("position"), nor = g.getAttribute("normal"), old = g.getIndex(), many = mesh.isInstancedMesh ? mesh.count : 1, n = old ? old.count : at.count;
    if (!nor || (n / 3) * many < 12_000 || g.drawRange.count < n || g.groups.length || Array.isArray(mesh.material)) return;
    let light = done.get(g);
    if (!light) {
      let scale = 0;
      if (mesh.isInstancedMesh) for (let i = 0; i < many; i += Math.ceil(many / 64)) { mesh.getMatrixAt(i, m4); scale = Math.max(scale, m4.getMaxScaleOnAxis()); }
      const c = cell / ((scale || 1) * mesh.matrixWorld.getMaxScaleOnAxis()), first = new Map<number, number>(), to = new Uint32Array(at.count);
      for (let i = 0; i < at.count; i++) {
        const way = (nor.getX(i) > 0 ? 1 : 0) + (nor.getY(i) > 0 ? 2 : 0) + (nor.getZ(i) > 0 ? 4 : 0);
        const key = ((Math.round(at.getX(i) / c) & 0xffff) * 0x10000 + (Math.round(at.getY(i) / c) & 0xffff)) * 0x80000 + (Math.round(at.getZ(i) / c) & 0xffff) * 8 + way;
        const f = first.get(key);
        if (f === undefined) first.set(key, to[i] = i); else to[i] = f;
      }
      const index: number[] = [];
      for (let i = 0; i < n; i += 3) {
        const a = to[old ? old.getX(i) : i], b = to[old ? old.getX(i + 1) : i + 1], d = to[old ? old.getX(i + 2) : i + 2];
        if (a !== b && b !== d && d !== a) index.push(a, b, d);
      }
      light = new THREE.BufferGeometry();
      Object.assign(light.attributes, g.attributes);
      light.setIndex(new THREE.Uint32BufferAttribute(index, 1));
      light.boundingBox = g.boundingBox; light.boundingSphere = g.boundingSphere;
      light.name = g.name; light.userData = g.userData;
      done.set(g, light);
    }
    mesh.geometry = light;
  });
}

/** Looks at the plant from all sides, every look over the one before. */
let sheet: THREE.WebGLRenderTarget | null = null;
function sheetOf() {
  if (!sheet) {
    sheet = new THREE.WebGLRenderTarget(N, N, { samples: 4 }); // as many samples as on screen, or the card makes every shader twice
    sheet.texture.internalFormat = "RGBA8"; // as in makeRelief: without it nothing arrives
    // drawn with the same shaders as on screen, or every plant's would be compiled a second time only for this look
    sheet.texture.colorSpace = THREE.SRGBColorSpace;
    (sheet as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true;
  }
  return sheet;
}
async function look(gl: THREE.WebGLRenderer, scene: THREE.Scene, l: Live, alone: () => void): Promise<Outline | null> {
  alone();
  const turn = l.group.children[0], was = gl.getClearAlpha(), sheet = sheetOf();
  gl.setRenderTarget(sheet);
  gl.setClearAlpha(0);
  gl.clear();
  for (let k = 0; k < SIDES; k++) {
    turn.rotation.y = (k / SIDES) * Math.PI * 2;
    gl.clearDepth();
    gl.render(scene, l.cam);
  }
  turn.rotation.y = 0;
  const px = new Uint8Array(N * N * 4), full = new Uint8Array(N * N);
  gl.setClearAlpha(was);
  gl.setRenderTarget(null);
  await gl.readRenderTargetPixelsAsync(sheet, 0, 0, N, N, px); // the page goes on until the card is done
  const a = (x: number, y: number) => (x < 0 || y < 0 || x >= N || y >= N ? 0 : px[(y * N + x) * 4 + 3]);
  // half covered, or see-through with more of it all round
  const inside = (x: number, y: number) => a(x, y) > 127 || (a(x, y) > 30 && a(x - 1, y) > 30 && a(x + 1, y) > 30 && a(x, y - 1) > 30 && a(x, y + 1) > 30);
  let x0 = N, y0 = N, x1 = 0, y1 = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inside(x, N - 1 - y)) {
    full[y * N + x] = 1;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
  }
  return x1 > x0 ? { x: x0 / N, y: y0 / N, w: (x1 - x0) / N, h: (y1 - y0) / N, full } : null;
}

/** The picture glass bends, next to the screen's size: half looked the same (compared pixel by pixel for the old row, docs/DECISIONS.md 2026-12-14). */
export const GLASS_PICTURE = 0.5;
export function PlantStage({ plants, place, hover, relief, begin, onOutline, large = false, turned }: { /** rad the hand has turned it since the last picture. */ turned?: React.RefObject<number>; /** One plant as high as the page: nothing is left out of it. */ large?: boolean; /** Called before every picture; the px of the sheet where the view begins now. */ begin: () => number; plants: { key: string; spec: PlantSpec }[]; place: Place; hover: React.RefObject<string | null>; relief: boolean; onOutline: (key: string, o: Outline | null) => void }) {
  const dpr = useDpr(large ? 2 : 1.5);
  const live = useRef(new Map<string, Live>()).current;
  // Cameras are used again: for glass, three keeps a picture as large as the view for every camera it ever saw, and frees none of them
  // (1 GB more with every round through the flowers, 2026-12-14).
  const spare = useRef<THREE.PerspectiveCamera[]>([]).current;
  const [, again] = useState(0);
  // half a pixel of a plant as high as the page, as a share of its height (half: some copies are drawn larger than they are built)
  const [pixel] = useState(() => 0.5 / (window.innerHeight * Math.min(2, window.devicePixelRatio || 1)));
  const first = plants.findIndex((p) => !live.get(p.key)?.ready), shown = first < 0 ? plants : plants.slice(0, first + 1);
  return (
    <Canvas gl={{ alpha: true }} dpr={dpr} resize={{ scroll: false }} onCreated={({ gl }) => { gl.debug.checkShaderErrors = false; if (large) gl.transmissionResolutionScale = GLASS_PICTURE; }}>
      {/* more light from all around than elsewhere: they turn, so their shaded side is seen too */}
      <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} env={2.4} />
      {shown.map((p, i) => (
        <group key={p.key} ref={(g) => { if (g && live.get(p.key)?.group !== g) live.set(p.key, { spec: p.spec, group: g, cam: live.get(p.key)?.cam ?? spare.pop() ?? new THREE.PerspectiveCamera(36, 1), n: 0, made: null, drawn: null, looked: false, ready: false, angle: 0, speed: 0, phase: i * 2.4 }); }}>
          <SightContext.Provider value={large ? p.spec.parts.stem.shape.length * pixel : undefined}><group><group><PlantView spec={p.spec} /></group></group></SightContext.Provider>
        </group>
      ))}
      <Director spare={spare} live={live} place={place} hover={hover} relief={relief} begin={begin} large={large} turned={turned} onOutline={(key, o) => { onOutline(key, o); again((v) => v + 1); }} />
    </Canvas>
  );
}
