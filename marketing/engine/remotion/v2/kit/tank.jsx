// Original, unbranded main battle tank built from extruded profiles.
// Props: turretYaw, gunPitch (rad), suspension (m, + = compressed), pitch (hull rad), wheelSpin (rad), dust.
import { useMemo } from "react";
import * as THREE from "three";
import { P } from "./core.jsx";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
const RB = {};
const rbox = (w, h, d, r) => { const k = `${w}|${h}|${d}|${r}`; return RB[k] || (RB[k] = new RoundedBoxGeometry(w, h, d, 4, r)); };
// track run: a stadium (rounded ends) side profile, extruded across the track width
const trackGeo = (() => { const L = 7.0, R = 0.47, s = new THREE.Shape(); s.moveTo(-L / 2 + R, 0.03); s.lineTo(L / 2 - R, 0.03); s.absarc(L / 2 - R, 0.03 + R, R, -Math.PI / 2, Math.PI / 2, false); s.lineTo(-L / 2 + R, 0.03 + 2 * R); s.absarc(-L / 2 + R, 0.03 + R, R, Math.PI / 2, (3 * Math.PI) / 2, false); const g = new THREE.ExtrudeGeometry(s, { depth: 0.72, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3, curveSegments: 18 }); g.translate(0, 0, -0.36); return g; })();

const hullShape = () => {
  const s = new THREE.Shape();
  // side profile (x along length, y up), length ~7.2, height ~1.3
  s.moveTo(-3.6, 0.45); s.lineTo(-3.3, 1.2); s.lineTo(2.2, 1.35); s.lineTo(3.7, 0.9); s.lineTo(3.5, 0.45); s.lineTo(-3.6, 0.45);
  return s;
};
const turretShape = () => {
  const s = new THREE.Shape();
  // top view (x forward, y = lateral)
  s.moveTo(-1.9, -1.5); s.lineTo(0.9, -1.6); s.lineTo(2.1, -0.8); s.lineTo(2.1, 0.8); s.lineTo(0.9, 1.6); s.lineTo(-1.9, 1.5); s.lineTo(-2.3, 0); s.lineTo(-1.9, -1.5);
  return s;
};

export function Tank({ turretYaw = 0, gunPitch = 0, suspension = 0, pitch = 0, wheelSpin = 0, color = P.olive, emissive = "#000", emissiveIntensity = 0, ...rest }) {
  const hullGeo = useMemo(() => { const g = new THREE.ExtrudeGeometry(hullShape(), { depth: 3.3, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.12, bevelSegments: 4 }); g.translate(0, 0, -1.65); return g; }, []);
  const turGeo = useMemo(() => { const g = new THREE.ExtrudeGeometry(turretShape(), { depth: 0.85, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.16, bevelSegments: 5, curveSegments: 12 }); g.rotateX(-Math.PI / 2); return g; }, []);
  const mat = <meshStandardMaterial color={color} roughness={0.72} metalness={0.25} emissive={emissive} emissiveIntensity={emissiveIntensity} />;
  const dark = <meshStandardMaterial color="#1E2019" roughness={0.9} metalness={0.2} />;
  const wheels = [-2.6, -1.6, -0.6, 0.4, 1.4, 2.4];
  return (
    // The model faces +x. Group origin = ground under the hull centre.
    <group {...rest}>
      {/* tracks + road wheels (unsprung) */}
      {[-1, 1].map((s) => (
        <group key={s} position={[0, 0, s * 1.45]}>
          <mesh geometry={trackGeo} castShadow receiveShadow>{dark}</mesh>
          {[-3.03, 3.03].map((x) => <mesh key={x} position={[x, 0.5, s * 0.39]} rotation={[Math.PI / 2, wheelSpin, 0]} castShadow><cylinderGeometry args={[0.36, 0.36, 0.1, 20]} /><meshStandardMaterial color="#2E3128" roughness={0.6} metalness={0.4} /></mesh>)}
          {wheels.map((x) => (
            <mesh key={x} position={[x, 0.42, s * 0.39]} rotation={[Math.PI / 2, wheelSpin, 0]} castShadow>
              <cylinderGeometry args={[0.38, 0.38, 0.12, 24]} />
              <meshStandardMaterial color="#3B3F33" roughness={0.6} metalness={0.4} />
            </mesh>
          ))}
          {/* track pads read as a texture of ridges */}
          {Array.from({ length: 22 }, (_, i) => <mesh key={i} position={[-3.3 + i * 0.315 + ((wheelSpin * 0.38) % 0.315), 0.035, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow><capsuleGeometry args={[0.035, 0.7, 3, 8]} />{dark}</mesh>)}
        </group>
      ))}
      {/* sprung mass */}
      <group position={[0, -suspension, 0]} rotation={[0, 0, pitch]}>
        <mesh geometry={hullGeo} castShadow receiveShadow>{mat}</mesh>
        {/* side skirts */}
        {[-1, 1].map((s) => <mesh key={s} position={[0, 0.95, s * 1.86]} castShadow geometry={rbox(6.4, 0.55, 0.1, 0.04)}>{mat}</mesh>)}
        {/* engine deck grilles and stowage */}
        <mesh position={[-2.4, 1.36, 0]} castShadow geometry={rbox(1.4, 0.1, 2.4, 0.04)}>{dark}</mesh>
        <mesh position={[-3.0, 1.05, 1.2]} castShadow geometry={rbox(0.6, 0.5, 0.7, 0.08)}>{mat}</mesh>
        {/* turret */}
        <group position={[0.2, 1.35, 0]} rotation={[0, turretYaw, 0]}>
          <mesh geometry={turGeo} castShadow receiveShadow>{mat}</mesh>
          <mesh position={[-0.6, 1.0, -0.6]} castShadow><cylinderGeometry args={[0.42, 0.45, 0.22, 18]} />{mat}</mesh>
          <mesh position={[-0.6, 1.2, -0.6]} castShadow><cylinderGeometry args={[0.32, 0.32, 0.12, 16]} />{dark}</mesh>
          <mesh position={[-1.6, 1.4, 0.9]}><cylinderGeometry args={[0.02, 0.02, 2.2, 5]} /><meshStandardMaterial color="#111" /></mesh>
          <mesh position={[0.6, 1.05, 0.9]} castShadow geometry={rbox(0.6, 0.35, 0.45, 0.07)}>{dark}</mesh>
          {/* gun: mantlet + barrel + fume extractor + muzzle */}
          <group position={[2.0, 0.45, 0]} rotation={[0, 0, gunPitch]}>
            <mesh castShadow geometry={rbox(0.7, 0.62, 0.95, 0.14)}>{mat}</mesh>
            <mesh position={[2.6, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.12, 0.14, 5.2, 16]} />{mat}</mesh>
            <mesh position={[2.0, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.2, 0.2, 0.8, 16]} />{mat}</mesh>
            <mesh position={[5.25, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.17, 0.17, 0.3, 16]} />{dark}</mesh>
          </group>
        </group>
      </group>
    </group>
  );
}
