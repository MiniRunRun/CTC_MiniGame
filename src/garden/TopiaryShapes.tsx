// Topiary shapes (topiary.ts) drawn while the Topiary tool is in hand: a faint see-through body and its edges, the
// picked one in the brush green. Hidden otherwise, so only the shaped plants are left in the picture.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useGroundAt } from "./terrain";
import { useGarden } from "./gardenStore";
import { ARCH_HOLE_H, ARCH_HOLE_W, type Topiary } from "./topiary";

const GREEN = "#2bff5e", GREY = "#8a93a3";

/** The shape at size 1 × 1 × 1, standing on y = 0 (scaled by w, h, d where it is drawn). */
function unitGeometry(t: Topiary): THREE.BufferGeometry {
  switch (t.kind) {
    case "sphere": return new THREE.SphereGeometry(0.5, 32, 20).translate(0, 0.5, 0);
    case "cube": return new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    case "cone": return new THREE.ConeGeometry(0.5, 1, 40).translate(0, 0.5, 0);
    case "arch": {
      // the arch's face in x–y (outer half ellipse less the opening), 1 deep along z
      const s = new THREE.Shape();
      s.moveTo(0.5, 0);
      s.absellipse(0, 0, 0.5, 1, 0, Math.PI, false);
      s.lineTo(-ARCH_HOLE_W / 2, 0);
      s.absellipse(0, 0, ARCH_HOLE_W / 2, ARCH_HOLE_H, Math.PI, 0, true);
      s.lineTo(0.5, 0);
      return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 32 }).translate(0, 0, -0.5);
    }
    case "outline": {
      // the outline (its own box, −0.5 … 0.5) on the ground, raised 1: shape (x, −z) extruded, then stood up
      const s = new THREE.Shape((t.outline ?? []).map(([x, z]) => new THREE.Vector2(x, -z)));
      return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2);
    }
  }
}

function Shape({ t, on }: { t: Topiary; on: boolean }) {
  const gy = useGroundAt(t.x, t.z); // on a mound, from the ground under its middle
  const geo = useMemo(() => unitGeometry(t), [t.kind, t.outline]); // eslint-disable-line react-hooks/exhaustive-deps
  const edges = useMemo(() => new THREE.EdgesGeometry(geo, 30), [geo]);
  useEffect(() => () => { geo.dispose(); edges.dispose(); }, [geo, edges]);
  const color = on ? GREEN : GREY;
  return (
    <group position={[t.x, gy + 0.003, t.z]} rotation={[0, t.rot, 0]} scale={[t.w, t.h, t.d]}>
      <mesh geometry={geo} raycast={() => null} renderOrder={7}>
        <meshBasicMaterial color={color} transparent opacity={on ? 0.12 : 0.07} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <lineSegments geometry={edges} raycast={() => null} renderOrder={8}>
        <lineBasicMaterial color={color} transparent opacity={on ? 0.9 : 0.5} depthWrite={false} toneMapped={false} />
      </lineSegments>
    </group>
  );
}

export default function TopiaryShapes() {
  const shown = useGarden((s) => s.brush.mode === "topiary");
  const list = useGarden((s) => s.topiaries);
  const sel = useGarden((s) => s.selTopiary);
  if (!shown) return null;
  return <>{list.map((t) => <Shape key={t.id} t={t} on={t.id === sel} />)}</>;
}
