// Props: generic rifle (exploded assembly), monitor room, disclosure sheet, workbench + spotlight,
// scanner gate, explosion/smoke, shock ring, glass shards, dust ring, platforms + tile + hatch,
// doorway, capture studio, battlefield terrain.
import { useMemo } from "react";
import * as THREE from "three";
import { Beam, canvasTex, Glow, P, Puff, Type3D } from "./core.jsx";
import { rand } from "../motion.js";

// ── generic, unbranded rifle (faces +x, ~1.05 m). parts[i].t = 0 exploded → 1 seated ──
// Rifle built from bevelled side profiles (no raw boxes): every part is a smooth, closed solid and
// the parts overlap at their joints so the assembled weapon reads as one object.
const shp = (pts) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(([x, y]) => s.lineTo(x, y)); s.closePath(); return s; };
const prof = (pts, depth, bevel = 0.006) => { const g = new THREE.ExtrudeGeometry(shp(pts), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -depth / 2); g.computeVertexNormals(); return g; };
const RG = {};
const rg = (k, fn) => RG[k] || (RG[k] = fn());
export const RIFLE_PARTS = [
  { id: "receiver", from: [0, 0, 0] },
  { id: "barrel", from: [1.4, 0.3, 0.2] },
  { id: "handguard", from: [0.6, 0.9, -0.5] },
  { id: "stock", from: [-1.2, 0.4, 0.4] },
  { id: "grip", from: [-0.3, -1.1, 0.3] },
  { id: "mag", from: [0.4, -1.3, -0.4] },
  { id: "optic", from: [0.1, 1.2, 0.2] },
];
export function Rifle({ parts = {}, spin = 0, glow = 0, ...rest }) {
  const m = <meshStandardMaterial color="#2A2D30" metalness={0.7} roughness={0.32} emissive={P.amber} emissiveIntensity={glow} />;
  const tan = <meshStandardMaterial color="#8C7C5E" metalness={0.1} roughness={0.62} emissive={P.amber} emissiveIntensity={glow * 0.6} />;
  const at = (id) => {
    const p = RIFLE_PARTS.find((x) => x.id === id);
    const k = 1 - (parts[id] ?? 1);
    return { position: [p.from[0] * k, p.from[1] * k, p.from[2] * k], rotation: [k * 1.4 * (rand(id.length, 1) - 0.5), k * 2 * (rand(id.length, 2) - 0.5), k * 1.2 * (rand(id.length, 3) - 0.5)] };
  };
  const recv = rg("recv", () => prof([[-0.15, -0.045], [0.0, -0.05], [0.02, -0.03], [0.11, -0.03], [0.13, -0.05], [0.22, -0.045], [0.23, -0.01], [0.23, 0.045], [-0.11, 0.05], [-0.16, 0.025]], 0.05));
  const rail = rg("rail", () => prof([[-0.11, 0], [0.5, 0], [0.5, 0.016], [-0.11, 0.016]], 0.03, 0.004));
  const stock = rg("stock", () => prof([[-0.14, 0.035], [-0.14, -0.035], [-0.3, -0.06], [-0.43, -0.085], [-0.47, -0.085], [-0.48, 0.0], [-0.47, 0.045], [-0.3, 0.045]], 0.045, 0.01));
  const grip = rg("grip", () => prof([[-0.075, -0.035], [-0.02, -0.035], [-0.045, -0.17], [-0.065, -0.185], [-0.105, -0.175], [-0.095, -0.06]], 0.036, 0.01));
  const mag = rg("mag", () => prof([[0.005, -0.03], [0.085, -0.03], [0.095, -0.09], [0.12, -0.17], [0.135, -0.215], [0.07, -0.23], [0.055, -0.18], [0.035, -0.1], [0.012, -0.05]], 0.034, 0.006));
  const guard = rg("guard", () => { const g = new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8, 1); g.rotateZ(Math.PI / 2); return g; });
  return (
    <group {...rest} rotation={[0, spin, 0]}>
      <group {...at("receiver")}>
        <mesh geometry={recv} castShadow>{m}</mesh>
        <mesh geometry={rail} position={[0, 0.05, 0]} castShadow>{m}</mesh>
        <mesh position={[-0.02, -0.01, 0.027]}><circleGeometry args={[0.012, 16]} />{tan}</mesh>
        <mesh position={[0.06, -0.05, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow><torusGeometry args={[0.03, 0.006, 8, 20, Math.PI]} />{m}</mesh>
      </group>
      <group {...at("handguard")}>
        <mesh geometry={guard} position={[0.37, 0.005, 0]} castShadow>{tan}</mesh>
        {[0.29, 0.35, 0.41, 0.47].map((x) => <mesh key={x} position={[x, 0.005, 0.039]} rotation={[0, 0, 0]}><capsuleGeometry args={[0.006, 0.03, 4, 8]} />{m}</mesh>)}
      </group>
      <group {...at("barrel")}>
        <mesh position={[0.62, 0.005, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.012, 0.014, 0.32, 14]} />{m}</mesh>
        <mesh position={[0.79, 0.005, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.02, 0.018, 0.075, 14]} />{m}</mesh>
        <mesh position={[0.53, 0.04, 0]} castShadow><capsuleGeometry args={[0.008, 0.03, 4, 8]} />{m}</mesh>
      </group>
      <group {...at("stock")}><mesh geometry={stock} castShadow>{tan}</mesh><mesh position={[-0.478, -0.02, 0]} castShadow><capsuleGeometry args={[0.025, 0.08, 4, 10]} />{m}</mesh></group>
      <group {...at("grip")}><mesh geometry={grip} castShadow>{tan}</mesh></group>
      <group {...at("mag")}><mesh geometry={mag} castShadow>{m}</mesh></group>
      <group {...at("optic")}>
        <mesh position={[0.06, 0.1, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.024, 0.024, 0.13, 20]} />{m}</mesh>
        {[-0.005, 0.125].map((x) => <mesh key={x} position={[x, 0.1, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.03, 0.026, 0.03, 20]} />{m}</mesh>)}
        <mesh position={[0.142, 0.1, 0]} rotation={[0, Math.PI / 2, 0]}><circleGeometry args={[0.024, 20]} /><meshStandardMaterial color="#3A6A8A" emissive="#5FC8FF" emissiveIntensity={0.6} metalness={0.9} roughness={0.1} /></mesh>
        <mesh position={[0.06, 0.07, 0]} castShadow><capsuleGeometry args={[0.012, 0.05, 4, 8]} />{m}</mesh>
      </group>
    </group>
  );
}

// ── monitor on a desk inside a dim office; screen shows a canvas texture ──
export function screenTex(key, lines, { bg = "#0A0D10", color = P.bone, accent = P.amber, size = 150 } = {}) {
  return canvasTex(key, 1024, 640, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, w * 0.7); gr.addColorStop(0, "rgba(255,179,59,0.10)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.textAlign = "center"; g.textBaseline = "middle";
    lines.forEach((l, i) => { g.font = `${size}px Anton`; g.fillStyle = i === lines.length - 1 ? accent : color; g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.05); });
    for (let y = 0; y < h; y += 4) { g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(0, y, w, 1); }
  });
}
export function MonitorRoom({ screen, screenGlow = 1 }) {
  // monitor screen centre at (0, 1.25, 0) facing +z; 0.62 m wide
  return (
    <group>
      <mesh position={[0, 1.25, -0.035]} castShadow><boxGeometry args={[0.7, 0.44, 0.05]} /><meshStandardMaterial color="#121416" roughness={0.4} metalness={0.4} /></mesh>
      <mesh position={[0, 1.25, -0.008]}><planeGeometry args={[0.64, 0.4]} /><meshBasicMaterial map={screen} toneMapped={false} color={new THREE.Color(screenGlow, screenGlow, screenGlow)} /></mesh>
      <mesh position={[0, 0.98, -0.07]} castShadow><boxGeometry args={[0.06, 0.12, 0.04]} /><meshStandardMaterial color="#121416" /></mesh>
      <mesh position={[0, 0.93, -0.06]} castShadow receiveShadow><boxGeometry args={[0.26, 0.015, 0.16]} /><meshStandardMaterial color="#121416" /></mesh>
      <mesh position={[0, 0.9, 0.05]} receiveShadow castShadow><boxGeometry args={[1.6, 0.05, 0.75]} /><meshStandardMaterial color="#3B3027" roughness={0.7} /></mesh>
      <mesh position={[0.25, 0.94, 0.2]} castShadow><boxGeometry args={[0.42, 0.02, 0.14]} /><meshStandardMaterial color="#1A1C1E" /></mesh>
      <mesh position={[-0.55, 0.96, 0.15]} castShadow><cylinderGeometry args={[0.04, 0.035, 0.1, 12]} /><meshStandardMaterial color="#7A3E1E" roughness={0.6} /></mesh>
      {/* back wall + side wall with a map */}
      <mesh position={[0, 1.5, -0.6]} receiveShadow><planeGeometry args={[6, 4]} /><meshStandardMaterial color="#2A2C2B" roughness={0.95} /></mesh>
      <mesh position={[-1.4, 1.6, -0.55]}><planeGeometry args={[0.9, 0.6]} /><meshStandardMaterial color="#5E6A55" roughness={0.9} /></mesh>
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[6, 6]} /><meshStandardMaterial color="#1D1E1F" /></mesh>
      <Glow position={[0, 1.25, 0.05]} size={1.6} color={P.amber} opacity={0.35 * screenGlow} />
      <pointLight position={[0, 1.25, 0.35]} color="#FFC070" intensity={2.5 * screenGlow} distance={3} />
    </group>
  );
}

// ── disclosure sheet (real Steam text) ──
const DISC = [
  ["AI GENERATED CONTENT DISCLOSURE", "head"],
  ["The developers describe how their game uses AI Generated Content like this:", "dim"],
  ["In-game text, buildings and some fx, art and animations", "ai"],
  ["were made or translated with the help of AI tools.", "ai"],
  ["The soldier models are all human made including the", "human"],
  ["vehicles, all sounds and weapons and the voices are real", "human"],
  ["people and the music is composed and performed by me.", "human"],
  ["Also about 99% of all animations was made from real", "human"],
  ["mocap human performances.", "human"],
  ["Nothing is generated by AI while you play.", "dim"],
];
export const DISC_LINES = DISC;
export function sheetTex(variant = "steam") {
  return canvasTex(`sheet-${variant}`, 1024, 1400, (g, w, h) => {
    g.fillStyle = variant === "paper" ? "#ECE7DA" : "#1B2838"; g.fillRect(0, 0, w, h);
    if (variant === "paper") for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,0,0,${0.03 * rand(i, 3)})`; g.fillRect(rand(i, 1) * w, rand(i, 2) * h, 3, 3); }
    g.textBaseline = "top";
    let y = 90;
    for (const [t, k] of DISC) {
      if (k === "head") { g.font = "700 46px Inter"; g.fillStyle = variant === "paper" ? "#14181C" : "#C6D4DF"; g.fillText(t, 70, y); y += 110; continue; }
      g.font = "500 37px Inter";
      g.fillStyle = variant === "paper" ? (k === "dim" ? "#6B675F" : "#1B1E21") : k === "dim" ? "#8F98A0" : "#DCE3E8";
      g.fillText(t, 70, y); y += k === "dim" ? 90 : 62;
      if (t.endsWith("tools.") || t.endsWith("performances.")) y += 40;
    }
    g.font = "500 26px Inter"; g.fillStyle = variant === "paper" ? "#6B675F" : "#67707A"; g.fillText("Steam store page · Defilade · captured Dec 21, 2026", 70, h - 90);
  });
}
// y (0..1 from top) of each disclosure line inside the sheet texture, for scan bars.
export const SHEET_LINE_Y = (() => { const out = []; let y = 90; for (const [t, k] of DISC) { if (k === "head") { out.push(y / 1400); y += 110; continue; } out.push(y / 1400); y += k === "dim" ? 90 : 62; if (t.endsWith("tools.") || t.endsWith("performances.")) y += 40; } return out; })();
export function Sheet({ variant = "steam", w = 1.0, scans = [], ...rest }) {
  const h = w * 1.367;
  return (
    <group {...rest}>
      <mesh position={[0, 0, -0.003]} castShadow receiveShadow><boxGeometry args={[w, h, 0.004]} /><meshStandardMaterial color={variant === "paper" ? "#D9D3C4" : "#16202C"} roughness={0.9} /></mesh>
      <mesh receiveShadow><planeGeometry args={[w, h]} /><meshStandardMaterial map={sheetTex(variant)} roughness={0.85} /></mesh>
      {scans.map((s, i) => (
        <mesh key={i} position={[-w / 2 + (w * s.width) / 2 + 0.06 * w, h / 2 - SHEET_LINE_Y[s.line] * h - 0.022 * w, 0.002]}>
          <planeGeometry args={[w * s.width, 0.05 * w]} />
          <meshBasicMaterial color={s.color || P.amber} transparent opacity={s.opacity ?? 0.45} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

// ── workbench with tools and a hanging mechanical spotlight ──
export function Workbench({ lamp = 0, tools = 0 }) {
  const wood = useMemo(() => canvasTex("wood", 512, 512, (g, w, h) => {
    g.fillStyle = "#5A4130"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${30 + rand(i, 1) * 30},${20 + rand(i, 2) * 15},10,0.35)`; g.lineWidth = 1 + rand(i, 3) * 3; g.beginPath(); const y = rand(i, 4) * h; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 10 * rand(i, 5), w * 0.7, y - 10, w, y + 4); g.stroke(); }
  }), []);
  return (
    <group>
      <mesh position={[0, 0.9, 0]} castShadow receiveShadow><boxGeometry args={[3.2, 0.09, 1.6]} /><meshStandardMaterial map={wood} roughness={0.75} /></mesh>
      {[[-1.45, -0.7], [1.45, -0.7], [-1.45, 0.7], [1.45, 0.7]].map(([x, z]) => <mesh key={`${x}${z}`} position={[x, 0.43, z]} castShadow><boxGeometry args={[0.09, 0.86, 0.09]} /><meshStandardMaterial color="#2B2B2A" metalness={0.5} roughness={0.5} /></mesh>)}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[14, 14]} /><meshStandardMaterial color="#2A2826" roughness={0.95} /></mesh>
      {/* tools jump on the slam */}
      <group position={[0, tools, 0]}>
        <mesh position={[-1.15, 0.97, 0.35]} rotation={[0, 0.4, 0]} castShadow><boxGeometry args={[0.32, 0.05, 0.06]} /><meshStandardMaterial color="#8C2E1E" roughness={0.5} /></mesh>
        <mesh position={[1.1, 0.99, -0.4]} castShadow><cylinderGeometry args={[0.12, 0.12, 0.09, 20]} /><meshStandardMaterial color="#556052" metalness={0.3} roughness={0.6} /></mesh>
        <mesh position={[1.15, 0.97, 0.45]} rotation={[0, -0.3, 0]} castShadow><boxGeometry args={[0.4, 0.04, 0.25]} /><meshStandardMaterial color="#4F5A3A" roughness={0.8} /></mesh>
        {[0, 1, 2, 3].map((i) => <mesh key={i} position={[-0.9 + i * 0.07, 0.975, -0.55]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.012, 0.012, 0.07, 8]} /><meshStandardMaterial color="#B08A3A" metalness={0.8} roughness={0.3} /></mesh>)}
      </group>
      {/* lamp: arm + shade + bulb + volumetric cone */}
      <group position={[0, 3.4, 0]}>
        <mesh position={[0, 0.6, 0]}><cylinderGeometry args={[0.03, 0.03, 1.2, 8]} /><meshStandardMaterial color="#222" metalness={0.6} /></mesh>
        <mesh rotation={[Math.PI, 0, 0]} castShadow><coneGeometry args={[0.45, 0.4, 24, 1, true]} /><meshStandardMaterial color="#3B4038" metalness={0.5} roughness={0.4} side={THREE.DoubleSide} /></mesh>
        <mesh position={[0, -0.12, 0]}><sphereGeometry args={[0.12, 16, 12]} /><meshBasicMaterial color={lamp > 0.5 ? "#FFF1D0" : "#332F28"} toneMapped={false} /></mesh>
        {lamp > 0 ? <Beam length={3.4} radius={1.7} intensity={0.22 * lamp} position={[0, -0.12, 0]} /> : null}
        {lamp > 0 ? <spotLight position={[0, -0.1, 0]} angle={0.55} penumbra={0.5} intensity={60 * lamp} distance={9} color="#FFE7BF" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} target-position={[0, -3.4, 0]} /> : null}
      </group>
    </group>
  );
}

// ── scanner gate: a steel frame with a moving light blade ──
export function Scanner({ fire = 0, blade = 0, ...rest }) {
  return (
    <group {...rest}>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 1.1, 0.7, 0]} castShadow><boxGeometry args={[0.16, 1.4, 0.3]} /><meshStandardMaterial color={P.steel} metalness={0.7} roughness={0.35} /></mesh>)}
      <mesh position={[0, 1.45, 0]} castShadow><boxGeometry args={[2.38, 0.16, 0.3]} /><meshStandardMaterial color={P.steel} metalness={0.7} roughness={0.35} /></mesh>
      <mesh position={[0, 0.7, 0]}><planeGeometry args={[2.04, 1.4]} /><meshBasicMaterial color={P.amber} transparent opacity={0.08 + 0.35 * fire} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, 0.05 + blade * 1.3, 0]}><boxGeometry args={[2.04, 0.025, 0.02]} /><meshBasicMaterial color="#FFE0A0" toneMapped={false} /></mesh>
      <Glow position={[0, 0.05 + blade * 1.3, 0]} size={2.4} opacity={0.6} />
    </group>
  );
}

// ── explosion: deterministic soft puffs (sprites) + hot core + light. t in frames since detonation ──
export function Explosion({ t, scale = 1, ...rest }) {
  if (t < 0) return null;
  const core = Math.exp(-t / 9);
  return (
    <group {...rest} scale={scale}>
      {Array.from({ length: 46 }, (_, i) => {
        const a = rand(i, 1) * Math.PI * 2, el = rand(i, 2) * 1.3 - 0.1, sp = 0.5 + rand(i, 3) * 1.5;
        const d = sp * (1 - Math.exp(-t / 11)) * 1.8;
        const r = (0.6 + rand(i, 4) * 0.9) * (0.35 + Math.min(1, t / 12)) * (1 + t / 45);
        const hot = Math.max(0, 1 - t / (6 + rand(i, 5) * 12));
        const col = hot > 0.05 ? `rgb(255,${Math.round(110 + 90 * hot)},${Math.round(40 + 60 * hot)})` : `rgb(${88 - (i % 5) * 6},${80 - (i % 5) * 6},${72 - (i % 5) * 5})`;
        return <Puff key={i} position={[Math.cos(a) * Math.cos(el) * d, Math.sin(el) * d + t * 0.01, Math.sin(a) * Math.cos(el) * d]} size={r} color={col} opacity={Math.max(0, Math.min(1, 1.1 - t / 120))} additive={hot > 0.3} rot={rand(i, 9) * 6} />;
      })}
      <Glow size={7 * core + 0.4} color="#FFB060" opacity={core} />
      <pointLight color="#FF8A30" intensity={160 * core} distance={20} />
    </group>
  );
}
export function ShockRing({ t, speed = 0.35, max = 12, color = "#FFE2B0", ...rest }) {
  if (t < 0) return null;
  const r = t * speed;
  if (r > max) return null;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} {...rest}>
      <ringGeometry args={[Math.max(0.01, r - 0.18 - r * 0.04), r, 64]} />
      <meshBasicMaterial color={color} transparent opacity={0.8 * (1 - r / max)} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}
// ground dust burst: soft puffs pushed outward along the ground
export function DustRing({ t, r0 = 0.3, spread = 1.6, n = 22, color = "#A99A85", size = 1, ...rest }) {
  if (t < 0 || t > 70) return null;
  return (
    <group {...rest}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + rand(i, 7) * 0.3;
        const d = r0 + spread * (1 - Math.exp(-t / 7)) * (0.7 + 0.5 * rand(i, 8));
        const s = size * (0.25 + 0.3 * rand(i, 9)) * (1 + t / 10);
        return <Puff key={i} position={[Math.cos(a) * d, s * 0.3 + t * 0.004, Math.sin(a) * d]} size={s} color={color} opacity={Math.max(0, 0.7 - t / 70)} rot={rand(i, 3) * 6} />;
      })}
    </group>
  );
}
// glass shards flying past the lens (camera-local positions supplied by caller)
export function Shards({ t, n = 40, ...rest }) {
  if (t < 0 || t > 30) return null;
  return (
    <group {...rest}>
      {Array.from({ length: n }, (_, i) => {
        const dir = [rand(i, 1) * 2 - 1, rand(i, 2) * 2 - 1, 1 + rand(i, 3)];
        const d = t * (0.05 + rand(i, 4) * 0.09);
        return (
          <mesh key={i} position={[dir[0] * d * 1.4, dir[1] * d, dir[2] * d]} rotation={[t * 0.3 * rand(i, 5), t * 0.2, rand(i, 6) * 6]}>
            <planeGeometry args={[0.05 + rand(i, 7) * 0.12, 0.03 + rand(i, 8) * 0.1]} />
            <meshStandardMaterial color="#CFE6F5" metalness={0.9} roughness={0.05} transparent opacity={0.7} side={THREE.DoubleSide} emissive="#FFB060" emissiveIntensity={0.3} />
          </mesh>
        );
      })}
    </group>
  );
}

// ── leaderboard platforms, the DEFILADE tile, the sealed hatch ──
export function tileTex() {
  return canvasTex("tile", 1024, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "#1B1F22"); gr.addColorStop(1, "#2A2F33"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = P.amber; g.fillRect(0, 0, 18, h);
    g.font = "150px Anton"; g.fillStyle = P.bone; g.textBaseline = "middle"; g.fillText("DEFILADE", 60, h / 2 + 6);
  });
}
// An unnamed rival game tile: no title, no art, just redaction bars. It stands for "another top
// seller" without claiming which one (we have no verified launch-week chart to name them from).
export function rivalTex(i) {
  return canvasTex(`rival${i}`, 1024, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "#3A4048"); gr.addColorStop(1, "#4C535C"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = ["#7FA6C8", "#B98A6A", "#8CB08A", "#A88FBF"][i % 4]; g.fillRect(0, 0, 18, h);
    g.fillStyle = "rgba(220,226,232,0.55)"; g.fillRect(60, 70, 420 + (i * 97) % 260, 58);
    g.fillStyle = "rgba(220,226,232,0.28)"; g.fillRect(60, 152, 260 + (i * 53) % 180, 34);
  });
}
export function Platform({ w = 6, d = 3, lit = 1, ...rest }) {
  return (
    <group {...rest}>
      <mesh castShadow receiveShadow><boxGeometry args={[w, 0.35, d]} /><meshStandardMaterial color="#2E3236" metalness={0.6} roughness={0.35} /></mesh>
      <mesh position={[0, 0.18, d / 2 + 0.01]}><planeGeometry args={[w * 0.96, 0.06]} /><meshBasicMaterial color={lit > 0.5 ? P.amber : "#2B2B2B"} toneMapped={false} /></mesh>
      <mesh position={[0, -0.18, d / 2 + 0.01]}><planeGeometry args={[w * 0.96, 0.03]} /><meshBasicMaterial color={lit > 0.5 ? "#FFE3B3" : "#202020"} toneMapped={false} /></mesh>
    </group>
  );
}
export function Hatch({ open = 0, ...rest }) {
  return (
    <group {...rest}>
      <mesh castShadow receiveShadow><boxGeometry args={[7.2, 0.5, 4.2]} /><meshStandardMaterial color="#25292D" metalness={0.7} roughness={0.3} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 3.0, 0.27, 0]} rotation={[0, 0, s * open * 2.2]}>
          <mesh position={[-s * 1.5, 0, 0]} castShadow><boxGeometry args={[3.0, 0.12, 3.6]} /><meshStandardMaterial color="#3A4046" metalness={0.75} roughness={0.28} /></mesh>
          <mesh position={[-s * 2.95, 0.07, 0]}><boxGeometry args={[0.06, 0.04, 3.4]} /><meshBasicMaterial color={P.amber} toneMapped={false} /></mesh>
        </group>
      ))}
    </group>
  );
}

// ── capture studio (dark grey cyc, trusses with tracking cameras, light strips) ──
export function Studio({ scroll = 0, warm = 0 }) {
  const floor = useMemo(() => {
    const t = canvasTex("studiofloor", 512, 512, (g, w, h) => {
      g.fillStyle = "#3A3D41"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(255,255,255,0.14)"; g.lineWidth = 3;
      for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * w / 8, 0); g.lineTo(i * w / 8, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 8); g.lineTo(w, i * h / 8); g.stroke(); }
    }).clone();
    t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 30);
    return t;
  }, []);
  floor.offset.set(0, scroll / 4);
  const c = warm ? new THREE.Color("#FFD9A0") : new THREE.Color("#DDEBFF");
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, 0, -40]}><planeGeometry args={[32, 120]} /><meshStandardMaterial map={floor} roughness={0.8} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 7, 4, -40]} receiveShadow><boxGeometry args={[0.2, 8, 120]} /><meshStandardMaterial color="#2A2C2F" roughness={0.9} /></mesh>
          {Array.from({ length: 14 }, (_, i) => {
            const z = ((i * 8 + scroll) % 112) - 100;
            return (
              <group key={i} position={[s * 6.6, 5.5, z]}>
                <mesh><boxGeometry args={[0.3, 0.2, 0.25]} /><meshStandardMaterial color="#111" /></mesh>
                <mesh position={[-s * 0.16, 0, 0]}><sphereGeometry args={[0.05, 8, 6]} /><meshBasicMaterial color="#FF3B3B" toneMapped={false} /></mesh>
                <mesh position={[-s * 0.05, -0.9, 0]}><boxGeometry args={[0.05, 1.6, 0.05]} /><meshBasicMaterial color={c} toneMapped={false} /></mesh>
              </group>
            );
          })}
        </group>
      ))}
      <mesh position={[0, 7.5, -40]}><boxGeometry args={[14, 0.2, 120]} /><meshStandardMaterial color="#1E2023" /></mesh>
    </group>
  );
}

// ── doorway of light ──
export function Doorway({ open = 1, ...rest }) {
  return (
    <group {...rest}>
      <mesh position={[0, 1.5, -0.02]}><planeGeometry args={[1.6, 3]} /><meshBasicMaterial color="#FFF4DE" toneMapped={false} transparent opacity={open} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.95, 1.6, 0]} castShadow><boxGeometry args={[0.3, 3.2, 0.5]} /><meshStandardMaterial color="#3A3C3F" roughness={0.7} /></mesh>)}
      <mesh position={[0, 3.3, 0]} castShadow><boxGeometry args={[2.2, 0.3, 0.5]} /><meshStandardMaterial color="#3A3C3F" roughness={0.7} /></mesh>
      <mesh position={[0, 1.6, 0.3]}><boxGeometry args={[12, 3.2, 0.1]} /><meshStandardMaterial color="#2B2D30" roughness={0.9} /></mesh>
      <Glow position={[0, 1.5, 0.4]} size={5} color="#FFE8C0" opacity={0.6 * open} />
    </group>
  );
}

// ── battlefield terrain (warm hazy daylight), deterministic dunes ──
export function Terrain({ size = 220, seg = 120 }) {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const flat = Math.exp(-((x * x) / 900 + ((z + 10) * (z + 10)) / 2500)); // keep the arena floor flat
      const h = (Math.sin(x * 0.07) * Math.cos(z * 0.05) * 2.5 + Math.sin(x * 0.19 + z * 0.13) * 0.8) * (1 - flat);
      p.setY(i, h);
    }
    g.computeVertexNormals();
    return g;
  }, [size, seg]);
  const tex = useMemo(() => { const t = canvasTex("sand", 512, 512, (g, w, h) => { g.fillStyle = "#A98A62"; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { const l = rand(i, 3); g.fillStyle = `rgba(${l > 0.5 ? 255 : 60},${l > 0.5 ? 230 : 40},${l > 0.5 ? 190 : 20},${0.05 + 0.08 * rand(i, 4)})`; g.fillRect(rand(i, 1) * w, rand(i, 2) * h, 3, 3); } }).clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 30); return t; }, []);
  return <mesh geometry={geo} receiveShadow><meshStandardMaterial map={tex} roughness={0.95} /></mesh>;
}

// Flat 3D-in-the-world title lying on the ground (perspective type).
export function GroundType({ text, size = 3, y = 0.02, color = P.bone, ...rest }) {
  return <Type3D text={text} size={size} depth={0.15} color={color} rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} {...rest} />;
}
