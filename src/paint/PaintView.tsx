// Paint 颜料 page's 3D view (#paint): only the Builder's plant, on a plain background, with the paint simulation
// (paintSim.ts) stepped every frame and laid over every Natural part (paintSurface.ts). No ground, grass or effects.
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import Plant from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { usePlant } from "../state/store";
import { LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT } from "../plant/spec";
import { PaintSim } from "./paintSim";
import { applyPaint, ensurePaintUv } from "./paintSurface";
import { usePaint } from "./paintStore";
import { useDpr } from "../scene/dpr";

const COAT_STEPS = 150; // a quick coat: 150 steps of 1/15 s = 10 s of painting in one go

function PaintRig({ group }: { group: React.RefObject<THREE.Group | null> }) {
  const tiles = usePaint((p) => p.s.tiles);
  const sim = useMemo(() => new PaintSim(tiles), [tiles]);
  useEffect(() => () => sim.dispose(), [sim]);
  const clearAsk = usePaint((p) => p.clearAsk);
  useEffect(() => sim.clear(), [sim, clearAsk]);
  const coatAsk = usePaint((p) => p.coatAsk);
  const pendingCoat = useRef(0);
  useEffect(() => { if (coatAsk > 0) pendingCoat.current = COAT_STEPS; }, [coatAsk]);

  useFrame((state, delta) => {
    const s = usePaint.getState().s;
    // the plant's materials are rebuilt when a slider changes: patch any new one (cheap: a handful of meshes)
    group.current?.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m || !(o as THREE.Mesh).isMesh) return;
      ensurePaintUv((o as THREE.Mesh).geometry);
      for (const mat of Array.isArray(m) ? m : [m]) applyPaint(mat, sim.look);
    });
    sim.setLook(s);
    if (pendingCoat.current > 0) {
      const n = Math.min(pendingCoat.current, 30); // spread over a few frames so the page never stalls
      for (let i = 0; i < n; i++) sim.step(state.gl, 1 / 15, s, true);
      pendingCoat.current -= n;
      return;
    }
    sim.step(state.gl, Math.min(delta, 1 / 20), s, s.painting);
  });
  return null;
}

export default function PaintView() {
  const dpr = useDpr(2);
  const stemLength = usePlant((s) => s.spec.parts.stem.shape.length);
  const group = useRef<THREE.Group>(null);
  // a new atlas size starts the view afresh: the painted materials hold the old simulation's uniforms
  const tiles = usePaint((p) => p.s.tiles);
  return (
    <Canvas key={tiles} camera={{ position: [0.9, 1.45, 1.6], fov: 40 }} shadows="percentage" dpr={dpr}>
      <color attach="background" args={["#eef0f2"]} />
      <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} env={1} />
      <group ref={group}>
        <Plant />
      </group>
      <PaintRig group={group} />
      <OrbitControls makeDefault target={[0, stemLength * 0.75, 0]} minDistance={0.15} maxDistance={6} enablePan={false} />
    </Canvas>
  );
}
