// Procedural military city: varied concrete blocks with lit window grids, rooftop clutter,
// streets with lane marks, kerbs, barriers and lamps. One hero tower with the window we crash into.
import { useMemo } from "react";
import * as THREE from "three";
import { canvasTex, Glow, P } from "./core.jsx";
import { rand } from "../motion.js";

// Window-grid textures (emissive map + colour map), a few variants shared by every building.
function windowTex(v, kind) {
  return canvasTex(`win${v}${kind}`, 256, 512, (g, w, h) => {
    const cols = 4, rows = 8, cw = w / cols, rh = h / rows;
    if (kind === "color") {
      g.fillStyle = "#77746C"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rand(i, v) > 0.5 ? 255 : 0},${rand(i, v) > 0.5 ? 255 : 0},${rand(i, v) > 0.5 ? 255 : 0},${0.04 * rand(i + 3, v)})`; g.fillRect(rand(i, 1 + v) * w, rand(i, 2 + v) * h, 6, 6); }
      g.fillStyle = "rgba(0,0,0,0.18)"; for (let r = 0; r < rows; r++) g.fillRect(0, r * rh + rh - 6, w, 6);
    } else { g.fillStyle = "#000"; g.fillRect(0, 0, w, h); }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = c * cw + cw * 0.22, y = r * rh + rh * 0.2, ww = cw * 0.56, hh = rh * 0.55;
      const lit = rand(r * 7 + c, v * 13) > (kind === "color" ? 2 : 0.62);
      if (kind === "color") { g.fillStyle = "#1B2026"; g.fillRect(x, y, ww, hh); g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(x, y, ww, 4); }
      else if (lit) { const warm = rand(c, r + v) > 0.25; g.fillStyle = warm ? "#FFB760" : "#BFD8FF"; g.globalAlpha = 0.55 + 0.45 * rand(c + 9, r); g.fillRect(x, y, ww, hh); g.globalAlpha = 1; }
    }
  });
}
function roofTex() {
  return canvasTex("roof", 256, 256, (g, w, h) => {
    g.fillStyle = "#5E5B55"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(0,0,0,${0.08 * rand(i, 4)})`; g.fillRect(rand(i, 5) * w, rand(i, 6) * h, 8, 8); }
    g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
  });
}
function asphaltTex() {
  const t = canvasTex("asphalt", 512, 512, (g, w, h) => {
    g.fillStyle = "#22252A"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) { const l = 20 + rand(i, 8) * 40; g.fillStyle = `rgb(${l},${l + 2},${l + 5})`; g.fillRect(rand(i, 9) * w, rand(i, 10) * h, 2, 2); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Layout: a main street along z (x=0), cross streets every 34 m, blocks on both sides.
export const HERO = { x: -10.5, z: -64, w: 9, d: 9, h: 44, win: [-6.0, 15.2, -64] }; // win faces +x
export function cityLayout(seed = 1) {
  const out = [];
  for (let side = -1; side <= 1; side += 2) {
    for (let z = 24; z > -260; z -= 34) {
      // each block: 2–3 buildings along z, varied setbacks and heights
      let zz = z - 2;
      while (zz > z - 30) {
        const d = 7 + Math.floor(rand(zz, side + seed) * 6);
        const w = 7 + Math.floor(rand(zz + 3, side + seed) * 8);
        const xNear = 6 + rand(zz, 9 + seed) * 1.5;
        const x = side * (xNear + w / 2);
        const h = 6 + Math.floor(rand(zz, 11 + side + seed) ** 1.6 * 34);
        const cz = zz - d / 2;
        const isHero = side === -1 && Math.abs(cz - HERO.z) < 8;
        if (!isHero) out.push({ x, z: cz, w, d, h, v: Math.floor(rand(zz, side * 3 + seed) * 5), id: `${side}:${zz}` });
        zz -= d + 1 + rand(zz, 13) * 2;
      }
      // second row behind (skyline depth)
      for (let k = 0; k < 2; k++) {
        const w = 10 + rand(z, k + 20) * 10, d = 10 + rand(z, k + 22) * 8;
        out.push({ x: side * (26 + w / 2 + k * 18), z: z - 8 - k * 9, w, d, h: 14 + rand(z, k + side + 30) ** 1.4 * 55, v: (k + 2) % 5, id: `b${side}:${z}:${k}` });
      }
    }
  }
  out.push({ ...HERO, v: 0, id: "hero", hero: true });
  return out;
}

function Building({ b, windowLevel = 1, colorMats, emissiveMaps, roofMat }) {
  const mats = useMemo(() => {
    const side = (fw) => {
      const m = colorMats[b.v].clone();
      m.map = colorMats[b.v].map.clone(); m.map.needsUpdate = true;
      m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping;
      m.map.repeat.set(Math.max(1, Math.round(fw / 3.2)) / 4, Math.max(1, Math.round(b.h / 3)) / 8);
      m.emissiveMap = emissiveMaps[b.v].clone(); m.emissiveMap.needsUpdate = true;
      m.emissiveMap.wrapS = m.emissiveMap.wrapT = THREE.RepeatWrapping;
      m.emissiveMap.repeat.copy(m.map.repeat);
      m.emissive = new THREE.Color("#ffffff");
      return m;
    };
    const sx = side(b.d), sz = side(b.w);
    return [sx, sx, roofMat, roofMat, sz, sz];
  }, [b, colorMats, emissiveMaps, roofMat]);
  for (const m of [mats[0], mats[4]]) m.emissiveIntensity = windowLevel;
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow material={mats}>
        <boxGeometry args={[b.w, b.h, b.d]} />
      </mesh>
      {/* parapet + rooftop clutter */}
      <mesh position={[0, b.h + 0.3, 0]} receiveShadow castShadow>
        <boxGeometry args={[b.w + 0.3, 0.6, b.d + 0.3]} />
        <meshStandardMaterial color="#6E6A62" roughness={0.9} />
      </mesh>
      {rand(b.x, b.z) > 0.4 ? (
        <mesh position={[b.w * 0.18, b.h + 1.1, -b.d * 0.2]} castShadow>
          <boxGeometry args={[b.w * 0.3, 1.6, b.d * 0.25]} />
          <meshStandardMaterial color="#55534E" roughness={0.8} />
        </mesh>
      ) : null}
      {rand(b.z, b.x) > 0.6 ? (
        <mesh position={[-b.w * 0.25, b.h + 1.6, b.d * 0.2]} castShadow>
          <cylinderGeometry args={[0.9, 0.9, 2.2, 14]} />
          <meshStandardMaterial color="#4A4843" roughness={0.7} metalness={0.3} />
        </mesh>
      ) : null}
      {rand(b.x + 5, b.z) > 0.7 ? (
        <mesh position={[b.w * 0.3, b.h + 3.5, b.d * 0.3]}>
          <cylinderGeometry args={[0.05, 0.05, 6, 6]} />
          <meshStandardMaterial color="#222" />
        </mesh>
      ) : null}
    </group>
  );
}

// windowLevel(b) → emissive intensity per building (lets a scene light rows in sequence).
export function City({ seed = 1, windowLevel = () => 1, heroWindow = 1, lamps = true, streetLength = 300, clear = null }) {
  const layout = useMemo(() => cityLayout(seed), [seed]);
  const colorMats = useMemo(() => [0, 1, 2, 3, 4].map((v) => new THREE.MeshStandardMaterial({ map: windowTex(v, "color"), roughness: 0.85, metalness: 0.05 })), []);
  const emissiveMaps = useMemo(() => [0, 1, 2, 3, 4].map((v) => windowTex(v, "emit")), []);
  const roofMat = useMemo(() => new THREE.MeshStandardMaterial({ map: roofTex(), roughness: 0.95 }), []);
  const asphalt = useMemo(() => { const t = asphaltTex().clone(); t.needsUpdate = true; t.repeat.set(20, 60); return t; }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -streetLength / 2 + 30]} receiveShadow>
        <planeGeometry args={[220, streetLength]} />
        <meshStandardMaterial map={asphalt} roughness={0.92} color="#9AA0A8" />
      </mesh>
      {/* kerbs / sidewalks along the main street */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 5.2, 0.09, -streetLength / 2 + 30]} receiveShadow castShadow>
          <boxGeometry args={[1.6, 0.18, streetLength]} />
          <meshStandardMaterial color="#56585A" roughness={0.9} />
        </mesh>
      ))}
      {/* lane dashes */}
      {Array.from({ length: 60 }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 20 - i * 5]}>
          <planeGeometry args={[0.18, 2.2]} />
          <meshStandardMaterial color="#C9A14A" emissive="#3A2A0A" roughness={0.6} />
        </mesh>
      ))}
      {/* jersey barriers and sandbag walls give it a military read */}
      {Array.from({ length: 14 }, (_, i) => (
        <mesh key={`j${i}`} position={[(i % 2 ? 1 : -1) * 3.6, 0.45, -8 - i * 17 - rand(i, 2) * 4]} castShadow receiveShadow>
          <boxGeometry args={[0.6, 0.9, 3.2]} />
          <meshStandardMaterial color="#8A867C" roughness={0.95} />
        </mesh>
      ))}
      {lamps ? Array.from({ length: 10 }, (_, i) => {
        const z = 10 - i * 30, x = (i % 2 ? 1 : -1) * 4.8;
        return (
          <group key={`l${i}`} position={[x, 0, z]}>
            <mesh position={[0, 3.2, 0]} castShadow><cylinderGeometry args={[0.07, 0.1, 6.4, 8]} /><meshStandardMaterial color="#2B2E31" metalness={0.5} roughness={0.5} /></mesh>
            <mesh position={[-Math.sign(x) * 0.7, 6.3, 0]}><boxGeometry args={[1.4, 0.15, 0.35]} /><meshStandardMaterial color="#2B2E31" /></mesh>
            <mesh position={[-Math.sign(x) * 1.2, 6.18, 0]}><boxGeometry args={[0.5, 0.08, 0.25]} /><meshStandardMaterial color="#FFD08A" emissive="#FFB060" emissiveIntensity={3} /></mesh>
            <Glow position={[-Math.sign(x) * 1.2, 6.1, 0]} size={3} color="#FFB060" opacity={0.5} />
            {i < 4 ? <pointLight position={[-Math.sign(x) * 1.2, 5.8, 0]} color="#FFB060" intensity={14} distance={16} decay={1.6} /> : null}
          </group>
        );
      }) : null}
      {layout.filter((b) => !clear || Math.hypot(b.x - clear[0], b.z - clear[1]) > clear[2]).map((b) => <Building key={b.id} b={b} windowLevel={windowLevel(b)} colorMats={colorMats} emissiveMaps={emissiveMaps} roofMat={roofMat} />)}
      {/* the hero window: big, warm, on the tower's street face */}
      <group position={HERO.win}>
        <mesh rotation={[0, Math.PI / 2, 0]} position={[0.02, 0, 0]}>
          <planeGeometry args={[2.6, 2.0]} />
          <meshStandardMaterial color="#2A1A08" emissive={P.amber} emissiveIntensity={2.2 * heroWindow} />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]} position={[0.08, 0, 0]}>
          <boxGeometry args={[2.9, 2.3, 0.12]} />
          <meshStandardMaterial color="#3A3833" roughness={0.6} transparent opacity={0.0} />
        </mesh>
        <Glow position={[0.6, 0, 0]} size={7} color={P.amber} opacity={0.55 * heroWindow} />
      </group>
    </group>
  );
}

// Miniature city that builds itself (sequence C): blocks rise on given frames.
export function MiniCity({ f, riseFrames = [], fold = 1, glow = 1 }) {
  const blocks = useMemo(() => {
    const out = [];
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 2; j++) {
      if (i === 0) continue; // the avenue the camera flies down
      out.push({ x: i * 1.25, z: j * 1.3, h: 0.6 + rand(i, j) ** 1.5 * 2.6, w: 0.95, d: 1.0, group: Math.floor(rand(i + 7, j) * Math.max(1, riseFrames.length)) });
    }
    return out;
  }, [riseFrames.length]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, -0.01, 0]}>
        <planeGeometry args={[14, 12]} />
        <meshStandardMaterial color="#D8D2C2" roughness={0.95} />
      </mesh>
      {blocks.map((b, k) => {
        const rf = riseFrames[b.group] ?? 0;
        // rise: anticipation dip, accelerate, land on the hit with a small overshoot
        const lead = 7;
        let s;
        if (f < rf - lead) s = 0.02;
        else if (f < rf) { const t = (f - (rf - lead)) / lead; s = 0.02 + 0.98 * t * t * t; }
        else s = 1 + 0.08 * Math.exp(-(f - rf) / 4) * Math.sin((f - rf) * 0.7);
        s *= fold;
        return (
          <mesh key={k} position={[b.x, (b.h * s) / 2, b.z]} castShadow receiveShadow>
            <boxGeometry args={[b.w, Math.max(0.001, b.h * s), b.d]} />
            <meshStandardMaterial color="#EDE7D8" roughness={0.7} emissive={P.amber} emissiveIntensity={0.25 * glow * (f >= rf && f < rf + 6 ? 1 : 0)} />
          </mesh>
        );
      })}
    </group>
  );
}
