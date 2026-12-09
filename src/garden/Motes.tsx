// Motes 光尘 (owner, 2026-12-09: "fireflies, floating dust, tiny glowing points rising to the sky, more dreamy").
// Two point clouds over the garden, all motion in the vertex shader (one draw call each, nothing per frame on the CPU):
//   dust       many tiny soft specks that rise slowly, sway a little and fade in at the bottom / out at the top,
//              then start again from below
//   fireflies  a few bigger warm lights that wander in loops at plant height and blink slowly
// At night they glow (additive); in daylight they are faint warm specks (normal blending), so they never wash out
// the white world.
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

const VERT = /* glsl */ `
uniform float uTime, uHeight, uSize, uPx, uFly;
attribute vec4 aSeed; // x, z (start), phase, speed
varying float vA;
void main() {
  float t = uTime * aSeed.w + aSeed.z * 50.0;
  vec3 p;
  if (uFly > 0.5) {
    // fireflies: loops around their spot at 0.2 – 1.4 m, slow blink
    p = vec3(aSeed.x + sin(t * 0.31) * 0.6 + sin(t * 0.73 + 1.0) * 0.25,
             0.25 + 0.6 * (0.5 + 0.5 * sin(t * 0.21 + aSeed.z * 6.0)) + 0.15 * sin(t * 0.9),
             aSeed.y + cos(t * 0.27) * 0.6 + sin(t * 0.61 + 2.0) * 0.25);
    float b = 0.5 + 0.5 * sin(t * 1.3 + aSeed.z * 9.0);
    vA = smoothstep(0.35, 1.0, b);
  } else {
    // dust: rises from the floor to uHeight, then starts again; sways sideways
    float y = mod(aSeed.z * uHeight + uTime * 0.05 * aSeed.w, uHeight);
    p = vec3(aSeed.x + sin(t * 0.5) * 0.15, y, aSeed.y + cos(t * 0.43) * 0.15);
    vA = smoothstep(0.0, 0.25, y / uHeight) * (1.0 - smoothstep(0.65, 1.0, y / uHeight)) * (0.55 + 0.45 * sin(t * 2.0));
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPx / -mv.z;
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uGlow;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float core = smoothstep(0.35, 0.0, d);          // small bright centre
  float halo = pow(max(1.0 - d, 0.0), 2.5) * 0.55; // wide soft glow around it
  float a = (core + halo) * vA * uGlow;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor * (0.7 + 0.6 * core), min(a, 1.0));
}`;

function Cloud({ count, radius, height, size, color, fly, night, speed }: {
  count: number; radius: number; height: number; size: number; color: string; fly: boolean; night: number; speed: [number, number];
}) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = radius * Math.sqrt(Math.random());
      seed.set([Math.cos(a) * r, Math.sin(a) * r, Math.random(), speed[0] + Math.random() * (speed[1] - speed[0])], i * 4);
    }
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3)); // unused, sets the count
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height / 2, 0), radius + height);
    return g;
  }, [count, radius, height, speed]);
  const glowing = night > 0.35;
  const mat = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: glowing ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 }, uHeight: { value: height }, uSize: { value: size }, uPx: { value: 1 }, uFly: { value: fly ? 1 : 0 },
        uColor: { value: new THREE.Color(color) }, uGlow: { value: 1 },
      },
    }),
    [glowing, height, size, fly, color],
  );
  const ref = useRef(mat);
  ref.current = mat;
  useFrame((state) => {
    const u = ref.current.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uPx.value = state.size.height * state.viewport.dpr * 0.5;
    // brighter at night; in daylight a soft hint
    u.uGlow.value = 0.35 + 0.65 * night;
  });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

const DUST_SPEED: [number, number] = [0.5, 1.4];
const FLY_SPEED: [number, number] = [0.6, 1.1];

export default function Motes({ night = 0, radius = 5 }: { night?: number; radius?: number }) {
  return (
    <group>
      <Cloud count={650} radius={radius} height={3.2} size={0.09} color="#fff2c8" fly={false} night={night} speed={DUST_SPEED} />
      <Cloud count={45} radius={radius * 0.85} height={1.6} size={0.4} color="#ffd46b" fly night={night} speed={FLY_SPEED} />
    </group>
  );
}
