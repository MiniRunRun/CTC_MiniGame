// #pattern — trial page (owner, 2026-12-13): are a few generators with sliders different enough to replace the 54 patterns
// and 26 Looks? Left: the sliders (scene/field.ts). Right: today's Look and the new pattern on the same flower, and twelve
// variations of it; click one to go on from there. Players never see it; nothing here changes a saved flower.
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import ModeTabs from "../ui/ModeTabs";
import { Choice, Slider } from "../ui/controls";
import { LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, DEFAULT_SPEC, type MaterialSpec, type PartName, type PlantSpec } from "../plant/spec";
import { PlantView } from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { FIELD_DEFAULT, FIELD_MAX, type FieldSpec, type FieldType } from "../scene/field";
import { buildPartMaterials, tickMaterials } from "../scene/partMaterial";
import { STILL, makeSpecimens } from "../lab/LabView";
import { STARTERS, type Recipe } from "../lab/labStore";
import { roomOf } from "../play/fit";
import FLOWERS from "../play/starters.json";
import { vary, type Lock, type Style, type SurfaceSpec } from "./randomField";
import "../motion/motion.css";
import "./pattern.css";

const flowers = FLOWERS as unknown as { name: string; spec: PlantSpec }[];
const PARTS: PartName[] = ["stem", "leaves", "petals", "center", "sepals", "fruit"];
type Where = "whole" | "petals" | "leaves" | "stem";
const START: Style = { field: FIELD_DEFAULT, surface: { gloss: 0.5, metal: 0, glass: 0, iridescence: 0, sheen: 0 } };

const materialOf = (part: PartName, s: Style): MaterialSpec => {
  const m = DEFAULT_SPEC.parts[part].material;
  return { ...m, ...s.surface, type: "natural", plain: true /* without the global Drawing */, field: s.field, pattern: { ...m.pattern, type: "none" }, input: undefined };
};
function dressed(spec: PlantSpec, where: Where, s: Style): PlantSpec {
  const parts = { ...spec.parts };
  for (const p of PARTS) if (where === "whole" || p === where) parts[p] = { ...parts[p], material: materialOf(p, s), mix: { ...parts[p].mix, on: false } } as never;
  return { ...spec, parts };
}
function looked(spec: PlantSpec, where: Where, r: Recipe): PlantSpec {
  const parts = { ...spec.parts };
  for (const p of PARTS) if (where === "whole" || p === where) parts[p] = { ...parts[p], color: r.a.color, material: { ...r.a.material, plain: true }, mix: r.mix.on ? { ...r.mix, material: { ...r.mix.material, plain: true } } : r.mix } as never;
  return { ...spec, parts };
}

/** Fits the flower once it is built, or its highest part (`near`); after that the camera is the viewer's. */
function Fit({ flower, near }: { flower: string; near: boolean }) {
  const { camera, scene, controls, size } = useThree() as unknown as { camera: THREE.PerspectiveCamera; scene: THREE.Scene; controls: { target: THREE.Vector3; update: () => void } | null; size: { width: number; height: number } };
  const n = useRef(0);
  useEffect(() => { n.current = 0; }, [flower, near]);
  useFrame(() => {
    if (++n.current !== 4 || !controls) return;
    const g = scene.getObjectByName("flower"), room = g && roomOf(g as THREE.Group);
    if (!room) return;
    if (near) {
      const box = new THREE.Box3(), top = new THREE.Box3();
      g.traverse((o) => { const m = o as THREE.InstancedMesh; if (!m.isMesh || !m.visible || (m.isInstancedMesh && !m.count)) return; box.setFromObject(m); if (!box.isEmpty() && (top.isEmpty() || box.min.y + box.max.y > top.min.y + top.max.y)) top.copy(box); });
      const size = top.getSize(new THREE.Vector3()).length();
      top.getCenter(controls.target);
      camera.position.copy(controls.target).add(new THREE.Vector3(0.35, 0.75, 0.75).multiplyScalar(size * 1.35));
      controls.update();
      return;
    }
    const tall = Math.max(room.top - room.bottom, (2 * room.side * size.height) / size.width) * 1.15;
    const far = tall / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) + room.side * 0.4;
    controls.target.set(0, (room.top + room.bottom) / 2, 0);
    camera.position.set(far * 0.35, controls.target.y + far * 0.3, far * 0.9);
    controls.update();
  });
  return null;
}
function Stage({ spec, flower, title, spin, near }: { spec: PlantSpec; flower: string; title: string; spin: boolean; near: boolean }) {
  return (
    <div className="pt-stage">
      <Canvas camera={{ fov: 34 }} dpr={[1, 2]}>
        <color attach="background" args={["#e9edf5"]} />
        <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
        <group name="flower"><PlantView spec={spec} /></group>
        <OrbitControls makeDefault autoRotate={spin} autoRotateSpeed={1.2} minDistance={0.05} maxDistance={12} />
        <Fit flower={flower} near={near} />
      </Canvas>
      <span>{title}</span>
    </div>
  );
}

const PETAL = makeSpecimens()[0], buffer = new THREE.Vector2();
const COLS = 6, ROWS = 2, STEP = 0.27;
function Tile({ style, at, onPick }: { style: Style; at: number; onPick: () => void }) {
  const mats = useMemo(() => {
    if (!PETAL.geometry.boundingSphere) PETAL.geometry.computeBoundingSphere();
    const paint = DEFAULT_SPEC.parts.petals.color;
    return buildPartMaterials(materialOf("petals", style), { vertexColors: PETAL.geometry.hasAttribute("color"), color: "#ffffff", doubleSide: true, across: true, petal: true, roughness: 0.55, paint, size: PETAL.size, bounds: PETAL.geometry.boundingSphere! },
      { spec: { ...DEFAULT_SPEC.parts.petals.animation, type: "none" }, part: "petals", kind: PETAL.kind, size: PETAL.size, plant: STILL, follow: false });
  }, [style]);
  useEffect(() => () => mats.disposables.forEach((d) => d.dispose()), [mats]);
  useFrame((st) => { st.gl.getDrawingBufferSize(buffer); tickMaterials([mats], st.clock.elapsedTime, buffer); });
  const x = ((at % COLS) - (COLS - 1) / 2) * STEP, y = ((ROWS - 1) / 2 - Math.floor(at / COLS)) * STEP;
  const point = (on: boolean) => (e: ThreeEvent<PointerEvent>) => { (e.nativeEvent.target as HTMLElement).style.cursor = on ? "pointer" : ""; };
  return (
    <group position={[x, y, 0]} onClick={onPick} onPointerOver={point(true)} onPointerOut={point(false)}>
      <group rotation={[0.25, 0, 0]}>
        <mesh geometry={PETAL.geometry} material={mats.material} rotation={new THREE.Euler(0, Math.PI / 2, Math.PI / 2, "YXZ")} position={[0, -PETAL.size / 2, 0]} />
      </group>
      <mesh visible={false}><planeGeometry args={[STEP, STEP]} /></mesh>
    </group>
  );
}
function FitTiles() {
  const { camera, size } = useThree() as unknown as { camera: THREE.OrthographicCamera; size: { width: number; height: number } };
  useEffect(() => { camera.zoom = Math.min(size.width / (COLS * STEP), size.height / (ROWS * STEP)); camera.updateProjectionMatrix(); }, [camera, size]);
  return null;
}

const TYPES: { value: FieldType; label: string }[] = [{ value: "noise", label: "Noise 噪声" }, { value: "wave", label: "Wave 波" }, { value: "cells", label: "Cells 细胞" }, { value: "veins", label: "Veins 叶脉" }];
const SHAPE: Record<FieldType, string> = { noise: "Shape 形状：云 → 棱线", wave: "Shape 形状：直线 → 圆环", cells: "Shape 形状：点 → 色块 → 网", veins: "Shape 形状：羽状 → 网状" };
type NumKey = { [K in keyof FieldSpec]: FieldSpec[K] extends number ? K : never }[keyof FieldSpec];
const unit = (k: NumKey, label: string): [NumKey, string, number, number, number] => [k, label, 0, 1, 0.01];
const MAIN = [["scale", "Scale 大小（右边更密）", 1, FIELD_MAX.scale, 0.1], unit("distort", "Distortion 扭曲"), unit("coverage", "Coverage 覆盖"), unit("stretch", "Stretch 拉长"), ["layers", "Layers 层数", 1, FIELD_MAX.layers, 0.1]] as [NumKey, string, number, number, number][];
const MORE = [unit("softness", "Softness 软硬"), unit("detail", "Detail 细节"), unit("random", "Irregular 不规则"), ["direction", "Direction 方向", -90, 90, 1], ["steps", "Color steps 分几色（0 = 平滑）", 0, 8, 1], ["seed", "Seed 换一块", 0, 100, 1]] as typeof MAIN;
const DRIVE = [unit("color", "Color 颜色"), unit("relief", "Bumps 凹凸"), unit("gloss", "Gloss 光泽"), unit("metal", "Metal 金属"), unit("glow", "Glow 发光"), unit("holes", "Holes 镂空")];
const SURFACE: [keyof SurfaceSpec, string][] = [["gloss", "Roughness 粗糙"], ["metal", "Metal 金属"], ["glass", "Clarity 透明"], ["iridescence", "Color shift 虹彩"], ["sheen", "Edge glow 边缘光"]];
const LOCKS: [Lock, string][] = [["pattern", "Pattern 图案"], ["color", "Color 颜色"], ["drives", "Drives 控制什么"], ["surface", "Surface 材质"]];
const num = (v: number) => `${Math.round(v * 100) / 100}`;

export default function PatternPage() {
  const [style, setStyle] = useState(START), [past, setPast] = useState<Style[]>([]);
  const [amount, setAmount] = useState(1), [locks, setLocks] = useState<Lock[]>([]);
  const [tiles, setTiles] = useState(() => Array.from({ length: COLS * ROWS }, () => vary(START, 1, [])));
  const [flower, setFlower] = useState("0"), [where, setWhere] = useState<Where>("whole"), [old, setOld] = useState("0");
  const [more, setMore] = useState(false), [spin, setSpin] = useState(true), [near, setNear] = useState(true), [msg, setMsg] = useState("");
  const f = style.field;
  const put = (patch: Partial<FieldSpec>) => setStyle((s) => ({ ...s, field: { ...s.field, ...patch } }));
  const jump = (to: Style) => { setPast((p) => [...p.slice(-30), style]); setStyle(to); };
  const roll = (a = amount) => setTiles(Array.from({ length: COLS * ROWS }, () => vary(style, a, locks)));
  const base = flowers[+flower].spec;
  const fresh = useMemo(() => dressed(base, where, style), [base, where, style]);
  const before = useMemo(() => looked(base, where, STARTERS[+old]), [base, where, old]);
  const row = ([k, label, min, max, step]: (typeof MAIN)[number]) => <Slider key={k} label={label} value={f[k]} min={min} max={max} step={step} format={num} onChange={(v) => put({ [k]: v })} />;
  return (
    <div className="app">
      <aside className="panel pt-panel">
        <ModeTabs />
        <div className="panel-head"><h1>Pattern <span className="zh">图案试验</span></h1></div>
        <p className="mo-note">四个生成器加滑杆，能不能代替现在的 Looks？这里怎么拖都不会改到你存的花。</p>

        <h2>Variation 变化</h2>
        <Slider label="离现在这个多远" value={amount} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(a) => { setAmount(a); roll(a); }} />
        <p className="mo-note">低于 50% 只动数值；往上会换生成器、颜色和控制的东西。点下面任何一片花瓣就用它。</p>
        <div className="pt-locks"><span>Keep 保留</span>{LOCKS.map(([k, label]) => <button key={k} type="button" aria-pressed={locks.includes(k)} className={locks.includes(k) ? "on" : ""} onClick={() => setLocks((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]))}>{label}</button>)}</div>
        <div className="mo-actions"><button type="button" className="mo-save" onClick={() => roll()}>再来 12 个</button><button type="button" disabled={!past.length} onClick={() => { setStyle(past[past.length - 1]); setPast(past.slice(0, -1)); }}>退回上一个</button></div>

        <h2>Pattern 图案</h2>
        <Choice label="Generator 生成器" value={f.type} options={TYPES} onChange={(type) => put({ type })} />
        <Slider label={SHAPE[f.type]} value={f.shape} min={0} max={1} step={0.01} format={num} onChange={(shape) => put({ shape })} />
        {MAIN.filter(([k]) => k !== "stretch" || f.type !== "veins").map(row)}
        <button type="button" className="pt-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Less 收起" : "Advanced 更多"}</button>
        {more && MORE.map(row)}

        <h2>Drives 图案控制什么</h2>
        <p className="mo-note">可以同时开几个。这一组最能拉开差别。</p>
        {DRIVE.map(row)}

        <h2>Colors 颜色</h2>
        <div className="pt-ramp">
          {f.ramp.map((c, i) => <input key={i} type="color" aria-label={`Color ${i + 1}`} value={c} onChange={(e) => put({ ramp: f.ramp.map((x, k) => (k === i ? e.target.value : x)) })} />)}
          <button type="button" disabled={f.ramp.length > 4} onClick={() => put({ ramp: [...f.ramp, "#ffffff"] })} aria-label="Add a color">+</button>
          <button type="button" disabled={f.ramp.length < 3} onClick={() => put({ ramp: f.ramp.slice(0, -1) })} aria-label="Remove the last color">−</button>
        </div>
        <p className="mo-note">左边是底色，右边是图案最强的地方。</p>

        <h2>Surface 材质</h2>
        {SURFACE.map(([k, label]) => <Slider key={k} label={label} value={style.surface[k]} min={0} max={1} step={0.01} format={num} onChange={(v) => setStyle((s) => ({ ...s, surface: { ...s.surface, [k]: v } }))} />)}

        <div className="mo-actions">
          <button type="button" onClick={() => navigator.clipboard.writeText(JSON.stringify(style)).then(() => setMsg("已复制，发给我就能还原"), () => setMsg("复制没有成功"))}>Copy 复制这个</button>
          <button type="button" onClick={() => jump(START)}>Reset 重来</button>
        </div>
        {msg && <p className="mo-msg">{msg}</p>}
      </aside>
      <main className="viewport pt-view">
        <div className="pt-bar">
          <label>Flower 花 <select value={flower} onChange={(e) => setFlower(e.target.value)}>{flowers.map((x, i) => <option key={i} value={i}>{x.name}</option>)}</select></label>
          <label>Part 部位 <select value={where} onChange={(e) => setWhere(e.target.value as Where)}><option value="whole">Whole 整株</option><option value="petals">Petals 花瓣</option><option value="leaves">Leaves 叶子</option><option value="stem">Stem 茎</option></select></label>
          <label>Old Look 旧的 <select value={old} onChange={(e) => setOld(e.target.value)}>{STARTERS.map((x, i) => <option key={i} value={i}>{x.name}</option>)}</select></label>
          <button type="button" onClick={() => setNear(!near)}>{near ? "Whole plant 看整株" : "Close-up 近看"}</button>
          <button type="button" onClick={() => setSpin(!spin)}>{spin ? "Stop 停转" : "Spin 旋转"}</button>
        </div>
        <div className="pt-two">
          <Stage spec={before} flower={flower} title="现在的 Look" spin={spin} near={near} />
          <Stage spec={fresh} flower={flower} title="新的图案" spin={spin} near={near} />
        </div>
        <div className="pt-tiles">
          <Canvas orthographic camera={{ position: [0, 0, 2], near: 0.1, far: 5 }} dpr={[1, 2]}>
            <color attach="background" args={["#f4f6fa"]} />
            <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
            <FitTiles />
            {tiles.map((t, i) => <Tile key={i} style={t} at={i} onPick={() => jump(t)} />)}
          </Canvas>
        </div>
      </main>
    </div>
  );
}
