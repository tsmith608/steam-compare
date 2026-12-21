// Core 3D building blocks: palette, camera rig, 3D type, canvas textures, light beams.
import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FontLoader } from "three/examples/jsm/loaders/FontLoader.js";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";
import antonJson from "../../../assets/typeface/anton.json";

export const P = {
  ink: "#0B1014", bone: "#F2EFE5", amber: "#FFB33B", gold: "#FFC85A", dust: "#C98A4B",
  olive: "#4F5A3A", oliveD: "#323A25", concrete: "#8C8A84", steel: "#5B636B", night: "#0E141B",
};

const font = new FontLoader().parse(antonJson);

// The camera: position, look-at target, vertical fov, roll (radians). Set every frame.
export function Cam({ pos, target, fov = 40, roll = 0, near = 0.05, far = 900 }) {
  const camera = useThree((s) => s.camera);
  useLayoutEffect(() => {
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(target[0], target[1], target[2]);
    if (roll) camera.rotateZ(roll);
    camera.up.set(0, 1, 0);
    camera.fov = fov; camera.near = near; camera.far = far;
    camera.updateProjectionMatrix();
  });
  return null;
}

// Extruded type, centred on its origin (x centre, baseline-ish y centre). size = cap height-ish (m).
const geoCache = new Map();
export function textGeo(text, size, depth, bevel = true) {
  const k = `${text}|${size}|${depth}|${bevel}`;
  if (geoCache.has(k)) return geoCache.get(k);
  const g = new TextGeometry(text, { font, size, depth, curveSegments: 5, bevelEnabled: bevel, bevelThickness: depth * 0.12, bevelSize: size * 0.018, bevelSegments: 2 });
  g.computeBoundingBox();
  const b = g.boundingBox;
  g.translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, -depth / 2);
  geoCache.set(k, g);
  return g;
}
export function Type3D({ text, size = 1, depth = 0.2, color = P.bone, emissive = "#000", emissiveIntensity = 0, metalness = 0.1, roughness = 0.45, castShadow = true, opacity = 1, ...rest }) {
  const g = useMemo(() => textGeo(text, size, depth), [text, size, depth]);
  return (
    <mesh geometry={g} castShadow={castShadow} receiveShadow {...rest}>
      <meshStandardMaterial color={color} emissive={emissive} emissiveIntensity={emissiveIntensity} metalness={metalness} roughness={roughness} transparent={opacity < 1} opacity={opacity} />
    </mesh>
  );
}
export const textWidth = (text, size) => { const g = textGeo(text, size, 0.01, false); return g.boundingBox.max.x - g.boundingBox.min.x; };

// Canvas → texture (fonts are already loaded in the page by the time the canvas mounts).
const texCache = new Map();
export function canvasTex(key, w, h, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  texCache.set(key, t);
  return t;
}

// Soft vertical gradient texture for beams and glows.
export function beamTex() {
  return canvasTex("beam", 64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "rgba(255,255,255,0.9)");
    gr.addColorStop(0.5, "rgba(255,255,255,0.25)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const hz = g.createLinearGradient(0, 0, w, 0);
    hz.addColorStop(0, "rgba(0,0,0,1)"); hz.addColorStop(0.5, "rgba(0,0,0,0)"); hz.addColorStop(1, "rgba(0,0,0,1)");
    g.globalCompositeOperation = "destination-out"; g.fillStyle = hz; g.fillRect(0, 0, w, h);
  });
}
export function glowTex() {
  return canvasTex("glow", 128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

// A volumetric-looking light cone (additive, open-ended), apex at the group origin pointing -y.
export function Beam({ length = 10, radius = 3, color = "#FFE6B0", intensity = 0.5, ...rest }) {
  const t = beamTex();
  return (
    <group {...rest}>
      <mesh position={[0, -length / 2, 0]}>
        <cylinderGeometry args={[0.05, radius, length, 32, 1, true]} />
        <meshBasicMaterial map={t} color={color} transparent opacity={intensity} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
// Camera-facing glow sprite.
export function Glow({ size = 1, color = "#FFD27A", opacity = 1, ...rest }) {
  return (
    <sprite scale={[size, size, 1]} {...rest}>
      <spriteMaterial map={glowTex()} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} />
    </sprite>
  );
}

// Ground contact shadow: a soft dark disc (in addition to real shadow maps).
export function Contact({ r = 1, opacity = 0.55, ...rest }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} {...rest}>
      <circleGeometry args={[r, 32]} />
      <meshBasicMaterial map={glowTex()} color="#000" transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

// Standard light rig: key (shadow-casting), fill, rim. Directions/colours per shot.
export function Lights({ dir: k = [8, 14, 6], keyColor = "#FFE2B8", keyI = 2.4, fill = "#6C86A8", fillI = 0.5, rim = [-6, 5, -10], rimColor = "#FFB33B", rimI = 1.2, amb = 0.12, shadowSize = 14, target = [0, 0, 0] }) {
  const tgt = useMemo(() => new THREE.Object3D(), []);
  tgt.position.set(target[0], target[1], target[2]);
  return (
    <>
      <primitive object={tgt} />
      <ambientLight intensity={amb} />
      <hemisphereLight args={[fill, "#1A140E", fillI]} />
      <directionalLight position={[target[0] + k[0], target[1] + k[1], target[2] + k[2]]} target={tgt} color={keyColor} intensity={keyI} castShadow
        shadow-mapSize-width={2048} shadow-mapSize-height={2048} shadow-bias={-0.0004} shadow-normalBias={0.02}
        shadow-camera-left={-shadowSize} shadow-camera-right={shadowSize} shadow-camera-top={shadowSize} shadow-camera-bottom={-shadowSize} shadow-camera-near={0.5} shadow-camera-far={80} />
      <directionalLight position={[target[0] + rim[0], target[1] + rim[1], target[2] + rim[2]]} target={tgt} color={rimColor} intensity={rimI} />
    </>
  );
}

// Soft, slightly noisy smoke puff for camera-facing particles.
export function smokeTex() {
  return canvasTex("smoke", 128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(0.45, "rgba(255,255,255,0.45)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 60; i++) { const x = Math.random() * 0 + ((i * 37) % w), y = (i * 53) % h; g.fillStyle = `rgba(0,0,0,${0.08 + ((i * 7) % 10) / 60})`; g.beginPath(); g.arc(x, y, 6 + (i % 9), 0, Math.PI * 2); g.fill(); }
  });
}
export function Puff({ size = 1, color = "#888", opacity = 1, additive = false, rot = 0, ...rest }) {
  return (
    <sprite scale={[size, size, 1]} {...rest}>
      <spriteMaterial map={smokeTex()} color={color} transparent opacity={opacity} depthWrite={false} rotation={rot} blending={additive ? THREE.AdditiveBlending : THREE.NormalBlending} />
    </sprite>
  );
}
// Big gradient dome behind everything (a sky or a studio cyc). stops: [[0..1 from top, colour], ...]
export function Sky({ stops, radius = 400 }) {
  const t = canvasTex(`sky${stops.map((s) => s.join()).join("|")}`, 16, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    for (const [o, c] of stops) gr.addColorStop(o, c);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  return (
    <mesh>
      <sphereGeometry args={[radius, 32, 16]} />
      <meshBasicMaterial map={t} side={THREE.BackSide} fog={false} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

// 3D type that always fits the vertical frame. After the camera is placed (Cam must come earlier in
// the tree), it projects the text's bounding box and, if any part falls outside the safe area,
// scales it down and slides it along the camera's right axis until it fits. Nothing is ever cropped
// by the 9:16 frame. safeX / safeY are in NDC (1 = frame edge).
const _v = new THREE.Vector3();
export function FitType({ text, size = 1, depth = 0.2, safeX = 0.86, safeY = 0.9, slide = true, position = [0, 0, 0], rotation = [0, 0, 0], ...rest }) {
  const ref = useRef();
  const camera = useThree((s) => s.camera);
  const g = useMemo(() => textGeo(text, size, depth), [text, size, depth]);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    m.position.set(position[0], position[1], position[2]);
    m.scale.setScalar(1);
    camera.updateMatrixWorld(true);
    m.updateWorldMatrix(true, false); // parents too: their matrices may not be computed yet this frame
    const box = g.boundingBox;
    const corners = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const w = new THREE.Vector3(x, y, z).applyMatrix4(m.matrixWorld);
      if (w.clone().applyMatrix4(camera.matrixWorldInverse).z > -0.05) return; // behind the lens: a pass-through
      corners.push(w.project(camera));
    }
    const xs = corners.map((c) => c.x), ys = corners.map((c) => c.y);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    const sc = Math.min(1, (2 * safeX) / w, (2 * safeY) / h);
    m.scale.setScalar(sc);
    if (!slide) return;
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    const hw = (w * sc) / 2, hh = (h * sc) / 2;
    const fit = (c, half, lim) => (c + half > lim ? lim - (c + half) : c - half < -lim ? -lim - (c - half) : 0);
    const dx = fit(cx, hw, safeX), dy = fit(cy, hh, safeY);
    if (!dx && !dy) return;
    const center = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld);
    const depthC = -center.clone().applyMatrix4(camera.matrixWorldInverse).z;
    const halfH = depthC * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const target = center.add(right.multiplyScalar(dx * halfH * camera.aspect)).add(up.multiplyScalar(dy * halfH));
    if (m.parent) { m.parent.updateWorldMatrix(true, false); m.parent.worldToLocal(target); }
    m.position.copy(target);
  });
  return (
    <mesh ref={ref} geometry={g} position={position} rotation={rotation} castShadow receiveShadow>
      <meshStandardMaterial color={rest.color ?? P.bone} emissive={rest.emissive ?? "#000"} emissiveIntensity={rest.emissiveIntensity ?? 0} metalness={rest.metalness ?? 0.1} roughness={rest.roughness ?? 0.45} />
    </mesh>
  );
}
