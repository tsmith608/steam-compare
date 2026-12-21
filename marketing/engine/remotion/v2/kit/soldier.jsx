// Articulated soldier rig with a procedural run/walk cycle and five looks that share one pose:
//   suit (mocap performer) · points (tracking markers only) · rig (skeleton) · clay (untextured mesh) · final.
// Two looks can be shown at once with a world-height wipe (clipping planes) for match transformations.
import { useMemo } from "react";
import * as THREE from "three";
import { Glow, P } from "./core.jsx";

const SKIN = "#C49A78";
// Pose from a gait phase. mode: "run" | "walk" | "stand" | "plant" (boot comes down on contact).
export function gaitPose(phase, mode = "run", plant = 0) {
  const s = Math.sin(phase), c = Math.cos(phase);
  const run = mode === "run";
  const amp = run ? 0.9 : mode === "walk" ? 0.5 : 0;
  const leg = (ph) => {
    const sp = Math.sin(ph), cp = Math.cos(ph);
    return { thigh: -amp * sp - (run ? 0.12 : 0), knee: amp ? (run ? 0.25 + 1.45 * Math.max(0, cp) ** 1.3 : 0.1 + 0.7 * Math.max(0, cp) ** 1.5) : 0.05, foot: -0.35 * cp * (amp ? 1 : 0) };
  };
  const L = leg(phase), R = leg(phase + Math.PI);
  const arm = (ph) => ({ upper: (run ? 0.8 : 0.4) * Math.sin(ph) * (amp ? 1 : 0), fore: run ? -1.35 : -0.35 });
  const pose = {
    hipY: (run ? 0.98 : 1.0) + (amp ? (run ? 0.06 : 0.025) * Math.cos(2 * phase) : 0),
    lean: run ? 0.22 : 0.04, twist: 0.12 * s * (amp ? 1 : 0),
    L, R, armL: arm(phase), armR: arm(phase + Math.PI), head: -0.1 * (run ? 1 : 0),
  };
  if (mode === "plant") {
    // hero stance: right boot lifted then stamped down on plant=1 (0 → lifted)
    pose.hipY = 1.0 - 0.04 * plant; pose.lean = 0.05; pose.twist = 0;
    pose.L = { thigh: 0.05, knee: 0.08, foot: 0 };
    pose.R = { thigh: -0.95 * (1 - plant) - 0.15, knee: 1.1 * (1 - plant) + 0.12, foot: 0.25 * (1 - plant) };
    pose.armL = { upper: -0.12, fore: -0.35 }; pose.armR = { upper: 0.18, fore: -0.55 }; pose.head = 0.02;
  }
  return pose;
}

function useMats(look, clip) {
  return useMemo(() => {
    const m = (o) => new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.05, ...o, clippingPlanes: clip, clipShadows: true });
    if (look === "suit") return { body: m({ color: "#16181B", roughness: 0.55 }), head: m({ color: "#16181B", roughness: 0.55 }), gear: null, boot: m({ color: "#16181B" }), marker: new THREE.MeshBasicMaterial({ color: "#FFFFFF", clippingPlanes: clip }) };
    if (look === "clay") return { body: m({ color: "#A7A9AC", roughness: 0.9 }), head: m({ color: "#A7A9AC", roughness: 0.9 }), gear: m({ color: "#9C9EA1", roughness: 0.9 }), boot: m({ color: "#96989B" }), skin: m({ color: "#A7A9AC" }) };
    if (look === "final") return { body: m({ color: P.olive, roughness: 0.85 }), head: m({ color: "#4A5236", roughness: 0.6 }), gear: m({ color: "#5E5A42", roughness: 0.8 }), boot: m({ color: "#211C17", roughness: 0.6 }), skin: m({ color: SKIN, roughness: 0.6 }), dark: m({ color: "#191A17", roughness: 0.5 }) };
    if (look === "rig") return { bone: new THREE.MeshBasicMaterial({ color: "#7FE7FF", clippingPlanes: clip }), joint: new THREE.MeshBasicMaterial({ color: "#E6FBFF", clippingPlanes: clip }) };
    return { marker: new THREE.MeshBasicMaterial({ color: "#FFFFFF", clippingPlanes: clip }) };
  }, [look, clip]);
}

// Tapered limb segment hanging along -y from its joint (two blended capsules = a muscle taper).
function Seg({ len, r, r2 = r * 0.82, mat, rig, look, sx = 1, sz = 1 }) {
  if (look === "rig") return <mesh position={[0, -len / 2, 0]} material={rig.bone}><cylinderGeometry args={[0.016, 0.016, len, 6]} /></mesh>;
  if (!mat) return null;
  return (
    <group scale={[sx, 1, sz]}>
      <mesh material={mat} castShadow><sphereGeometry args={[r * 1.02, 16, 12]} /></mesh>
      <mesh position={[0, -len * 0.3, 0]} material={mat} castShadow><capsuleGeometry args={[r, Math.max(0.01, len * 0.55 - r), 6, 14]} /></mesh>
      <mesh position={[0, -len * 0.68, 0]} material={mat} castShadow><capsuleGeometry args={[r2, Math.max(0.01, len * 0.5 - r2), 6, 14]} /></mesh>
    </group>
  );
}
const Mk = ({ mats, look, at = [0, 0, 0], s = 0.03 }) => (look === "suit" || look === "points") ? (
  <group position={at}>
    <mesh material={mats.marker}><sphereGeometry args={[look === "points" ? s * 1.4 : s, 10, 8]} /></mesh>
    {look === "points" ? <Glow size={0.2} color="#CFF6FF" opacity={0.9} /> : null}
  </group>
) : look === "rig" ? <mesh position={at} material={mats.joint}><sphereGeometry args={[0.035, 10, 8]} /></mesh> : null;

const TORSO = (() => {
  // lathe profile (radius vs height) for a tapered torso: waist → ribcage → chest → shoulders
  const pts = [[0.001, -0.02], [0.13, 0.0], [0.135, 0.08], [0.15, 0.2], [0.17, 0.32], [0.175, 0.42], [0.15, 0.5], [0.08, 0.56], [0.001, 0.57]].map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, 20);
})();

function Body({ pose, look, clip }) {
  const mats = useMats(look, clip);
  const fleshy = look === "suit" || look === "clay" || look === "final";
  const gear = look === "clay" || look === "final";
  const fin = look === "final";
  const limb = (side, p, isArm) => {
    const sx = side === "L" ? 1 : -1;
    if (isArm) {
      return (
        <group position={[sx * 0.215, 0.47, -0.01]} rotation={[p.upper, 0, sx * 0.06]}>
          <Mk mats={mats} look={look} />
          {fleshy ? <mesh material={gear ? mats.gear : mats.body} castShadow><sphereGeometry args={[0.072, 14, 10]} /></mesh> : null}
          <Seg len={0.29} r={0.058} r2={0.048} mat={fleshy ? mats.body : null} rig={mats} look={look} />
          <group position={[0, -0.29, 0]} rotation={[p.fore, 0, -sx * 0.05]}>
            <Mk mats={mats} look={look} />
            <Seg len={0.26} r={0.047} r2={0.038} mat={fleshy ? mats.body : null} rig={mats} look={look} />
            {gear ? <mesh position={[0, -0.05, 0]} material={mats.gear} castShadow><cylinderGeometry args={[0.052, 0.05, 0.07, 12]} /></mesh> : null}
            <group position={[0, -0.28, 0]}>
              <Mk mats={mats} look={look} />
              {fleshy ? <mesh position={[0, -0.03, 0.005]} scale={[0.8, 1.15, 0.5]} material={fin ? mats.dark : mats.body} castShadow><sphereGeometry args={[0.055, 12, 10]} /></mesh> : null}
            </group>
          </group>
        </group>
      );
    }
    return (
      <group position={[sx * 0.1, -0.03, 0]} rotation={[p.thigh, 0, sx * 0.02]}>
        <Mk mats={mats} look={look} />
        <Seg len={0.45} r={0.088} r2={0.068} mat={fleshy ? mats.body : null} rig={mats} look={look} sz={1.05} />
        {gear ? <mesh position={[sx * 0.085, -0.22, 0.0]} material={mats.gear} castShadow><boxGeometry args={[0.05, 0.13, 0.11]} /></mesh> : null}
        <group position={[0, -0.45, 0]} rotation={[p.knee, 0, 0]}>
          <Mk mats={mats} look={look} />
          {gear ? <mesh position={[0, -0.02, 0.06]} material={fin ? mats.dark : mats.gear} castShadow><capsuleGeometry args={[0.055, 0.05, 4, 10]} /></mesh> : null}
          <Seg len={0.43} r={0.062} r2={0.048} mat={fleshy ? mats.body : null} rig={mats} look={look} />
          <group position={[0, -0.43, 0]} rotation={[p.foot, 0, 0]}>
            <Mk mats={mats} look={look} />
            {fleshy ? (
              <group>
                <mesh position={[0, 0.02, 0]} material={mats.boot} castShadow><cylinderGeometry args={[0.058, 0.064, 0.13, 12]} /></mesh>
                <mesh position={[0, -0.04, 0.055]} material={mats.boot} castShadow receiveShadow><boxGeometry args={[0.115, 0.085, 0.25]} /></mesh>
                <mesh position={[0, -0.03, 0.17]} rotation={[Math.PI / 2, 0, 0]} material={mats.boot} castShadow><capsuleGeometry args={[0.055, 0.01, 4, 10]} /></mesh>
                <mesh position={[0, -0.085, 0.06]} material={fin ? mats.dark : mats.boot} castShadow receiveShadow><boxGeometry args={[0.125, 0.025, 0.3]} /></mesh>
              </group>
            ) : null}
            {look === "rig" ? <mesh position={[0, -0.05, 0.1]} rotation={[Math.PI / 2, 0, 0]} material={mats.bone}><cylinderGeometry args={[0.014, 0.014, 0.2, 6]} /></mesh> : null}
            <Mk mats={mats} look={look} at={[0, -0.06, 0.2]} />
          </group>
        </group>
      </group>
    );
  };
  return (
    <group position={[0, pose.hipY, 0]}>
      <Mk mats={mats} look={look} />
      {fleshy ? <mesh rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.75]} material={mats.body} castShadow><capsuleGeometry args={[0.12, 0.1, 6, 14]} /></mesh> : null}
      {gear ? <mesh position={[0, 0.06, 0]} material={fin ? mats.dark : mats.gear} castShadow><cylinderGeometry args={[0.165, 0.165, 0.05, 20]} /></mesh> : null}
      {limb("L", pose.L, false)}{limb("R", pose.R, false)}
      <group rotation={[pose.lean, pose.twist, 0]}>
        {look === "rig" ? <mesh position={[0, 0.3, 0]} material={mats.bone}><cylinderGeometry args={[0.018, 0.018, 0.6, 6]} /></mesh> : null}
        {look === "rig" ? <mesh position={[0, 0.47, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.bone}><cylinderGeometry args={[0.014, 0.014, 0.43, 6]} /></mesh> : null}
        {fleshy ? <mesh geometry={TORSO} scale={[1, 1, 0.72]} material={mats.body} castShadow /> : null}
        {gear ? (
          <group>
            {/* plate carrier: front + back plates, cummerbund, pouches, shoulder straps */}
            <mesh position={[0, 0.3, 0.1]} material={mats.gear} castShadow><boxGeometry args={[0.31, 0.33, 0.07]} /></mesh>
            <mesh position={[0, 0.31, -0.11]} material={mats.gear} castShadow><boxGeometry args={[0.31, 0.35, 0.06]} /></mesh>
            <mesh position={[0, 0.19, 0]} scale={[1, 1, 0.78]} material={mats.gear} castShadow><cylinderGeometry args={[0.165, 0.16, 0.11, 18]} /></mesh>
            {[-0.1, 0, 0.1].map((x) => <mesh key={x} position={[x, 0.22, 0.15]} material={mats.gear} castShadow><boxGeometry args={[0.085, 0.12, 0.06]} /></mesh>)}
            {[-1, 1].map((sx) => <mesh key={sx} position={[sx * 0.11, 0.49, 0.0]} rotation={[0, 0, sx * 0.25]} material={mats.gear} castShadow><boxGeometry args={[0.07, 0.04, 0.26]} /></mesh>)}
            <mesh position={[0, 0.32, -0.21]} material={mats.gear} castShadow><boxGeometry args={[0.26, 0.3, 0.12]} /></mesh>
            {fin ? <mesh position={[0.06, 0.37, 0.14]} material={mats.dark}><boxGeometry args={[0.06, 0.06, 0.02]} /></mesh> : null}
          </group>
        ) : null}
        <Mk mats={mats} look={look} at={[0, 0.46, 0.11]} />
        <Mk mats={mats} look={look} at={[0, 0.38, -0.15]} />
        <Mk mats={mats} look={look} at={[0.13, 0.2, 0.08]} />
        <Mk mats={mats} look={look} at={[-0.13, 0.2, 0.08]} />
        {limb("L", pose.armL, true)}{limb("R", pose.armR, true)}
        <group position={[0, 0.57, 0]} rotation={[pose.head, 0, 0]}>
          {look === "rig" ? <mesh position={[0, 0.07, 0]} material={mats.bone}><cylinderGeometry args={[0.016, 0.016, 0.16, 6]} /></mesh> : null}
          {fleshy ? <mesh position={[0, 0.04, 0]} material={fin ? mats.skin : mats.body}><cylinderGeometry args={[0.048, 0.056, 0.1, 12]} /></mesh> : null}
          {fleshy ? <mesh position={[0, 0.165, 0.012]} scale={[0.9, 1.08, 0.98]} material={fin ? mats.skin : mats.head} castShadow><sphereGeometry args={[0.1, 20, 16]} /></mesh> : null}
          {fin ? <mesh position={[0, 0.16, 0.098]} material={mats.skin}><boxGeometry args={[0.022, 0.04, 0.025]} /></mesh> : null}
          {gear ? (
            <group>
              <mesh position={[0, 0.19, 0]} scale={[1, 0.92, 1.08]} material={mats.head} castShadow><sphereGeometry args={[0.13, 22, 14, 0, Math.PI * 2, 0, Math.PI / 1.9]} /></mesh>
              <mesh position={[0, 0.185, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1.08, 1]} material={mats.head}><torusGeometry args={[0.13, 0.008, 6, 28]} /></mesh>
              <mesh position={[0, 0.27, 0.115]} material={fin ? mats.dark : mats.gear} castShadow><boxGeometry args={[0.05, 0.035, 0.03]} /></mesh>
              {[-1, 1].map((sx) => <mesh key={sx} position={[sx * 0.125, 0.2, 0]} material={fin ? mats.dark : mats.gear}><boxGeometry args={[0.015, 0.03, 0.12]} /></mesh>)}
              <mesh position={[0, 0.172, 0.088]} material={fin ? mats.dark : mats.gear}><boxGeometry args={[0.15, 0.028, 0.025]} /></mesh>
            </group>
          ) : null}
          <Mk mats={mats} look={look} at={[0, 0.3, 0]} />
          <Mk mats={mats} look={look} at={[0.1, 0.17, 0]} s={0.025} />
          <Mk mats={mats} look={look} at={[-0.1, 0.17, 0]} s={0.025} />
        </group>
      </group>
    </group>
  );
}

// look: current look name; next + wipe (0..1, world height of the wipe line = wipe * 2 m) for transforms.
export function Soldier({ pose, look = "final", next = null, wipe = 0, ...rest }) {
  const y = wipe * 2.05 - 0.02;
  const below = useMemo(() => [new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)], []);
  const above = useMemo(() => [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)], []);
  // planes are in world space; the soldier stands on y=0
  below[0].constant = y; above[0].constant = -y;
  if (!next || wipe <= 0) return <group {...rest}><Body pose={pose} look={look} clip={null} /></group>;
  if (wipe >= 1) return <group {...rest}><Body pose={pose} look={next} clip={null} /></group>;
  return (
    <group {...rest}>
      <Body pose={pose} look={look} clip={above} />
      <Body pose={pose} look={next} clip={below} />
    </group>
  );
}
