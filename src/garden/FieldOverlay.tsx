// The painted sun and water on the ground (envField.ts), shown while a Sun or Water brush is in hand: warm yellow
// where the sun was added, grey-violet shade where it was taken away; blue where water was added, dry brown where it
// was taken away. One 64 × 64 texture, rebuilt after each dab.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useGarden, GROUND_HALF } from "./gardenStore";
import { FIELD_N } from "./envField";

const COLORS = {
  sun: { add: [255, 196, 40], sub: [90, 80, 140] },
  water: { add: [40, 130, 255], sub: [150, 100, 50] },
} as const;

export default function FieldOverlay() {
  const mode = useGarden((s) => s.brush.mode);
  const field = useGarden((s) => s.field);
  const which = mode === "sun" || mode === "water" ? mode : null;
  const tex = useMemo(() => {
    const t = new THREE.DataTexture(new Uint8Array(FIELD_N * FIELD_N * 4), FIELD_N, FIELD_N, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  useEffect(() => {
    if (!which) return;
    const a = field[which], d = tex.image.data as Uint8Array, c = COLORS[which];
    for (let i = 0; i < a.length; i++) {
      const v = a[i] / 50, col = v >= 0 ? c.add : c.sub;
      const row = FIELD_N - 1 - Math.floor(i / FIELD_N), o = (row * FIELD_N + (i % FIELD_N)) * 4;
      d.set([col[0], col[1], col[2], Math.round(Math.min(1, Math.abs(v)) * 150)], o);
    }
    tex.needsUpdate = true;
  }, [which, field, tex]);
  if (!which) return null;
  // grid row j = z, column i = x; the flat plane maps texture rows to −z, so rows are written flipped above
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} renderOrder={5} raycast={() => null}>
      <planeGeometry args={[GROUND_HALF * 2, GROUND_HALF * 2]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
