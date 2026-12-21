// Defilade v2 — cinematic rebuild. Real perspective 3D (three.js via @remotion/three), every
// physical event built around a measured transient from shotplan.json (src/shotplan.mjs).
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { AbsoluteFill, Audio, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { loadFont } from "@remotion/fonts";
import { useEffect, useLayoutEffect, useState } from "react";
import * as THREE from "three";
import { Cam, Glow, Lights, P, Type3D, FitType, Contact, Beam, Sky, Puff } from "./kit/core.jsx";
import { City, HERO, MiniCity } from "./kit/city.jsx";
import { Tank } from "./kit/tank.jsx";
import { Soldier, gaitPose } from "./kit/soldier.jsx";
import { Rifle, RIFLE_PARTS, MonitorRoom, screenTex, Sheet, Workbench, Scanner, Explosion, ShockRing, DustRing, Shards, Platform, Hatch, tileTex, rivalTex, Studio, Doorway, Terrain, GroundType } from "./kit/props.jsx";
import { E, arrive, build, clamp01, countBy, decay, keys, lerp, mix3, noise1, pulses, ramp, rand, spring, strike } from "./motion.js";
import { canvasTex } from "./kit/core.jsx";

const fonts = Promise.all([
  loadFont({ family: "Anton", url: staticFile("fonts/Anton.woff2"), weight: "400" }),
  loadFont({ family: "Inter", url: staticFile("fonts/Inter-500.woff2"), weight: "500" }),
  loadFont({ family: "Inter", url: staticFile("fonts/Inter-700.woff2"), weight: "700" }),
]);

export function DefiladeV2({ plan }) {
  const [h] = useState(() => delayRender("fonts"));
  const [ready, setReady] = useState(false);
  useEffect(() => { fonts.then(() => { setReady(true); continueRender(h); }); }, [h]);
  const f = useCurrentFrame();
  if (!plan || !ready) return <AbsoluteFill style={{ background: P.ink }} />;
  const M = (k) => { const m = plan.moments[k]; if (!m) throw new Error(`missing moment ${k}`); return m.frame; };
  const S = sceneAt(f, M, plan);
  const startTrim = Math.round(plan.excerpt.startSeconds * plan.fps);
  return (
    <AbsoluteFill style={{ background: "#05070A" }}>
      <Audio src={staticFile("master.wav")} trimBefore={startTrim} trimAfter={startTrim + plan.excerpt.frames} />
      <AbsoluteFill style={{ filter: S.blur ? `url(#mb${S.blur.dir})` : undefined }}>
        <ThreeCanvas width={plan.width} height={plan.height} shadows gl={{ antialias: true }} onCreated={({ gl }) => { gl.localClippingEnabled = true; }}>
          <World f={f} M={M} plan={plan} S={S} />
        </ThreeCanvas>
      </AbsoluteFill>
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <filter id="mbx"><feGaussianBlur stdDeviation={`${S.blur?.amt || 0} 0`} /></filter>
        <filter id="mby"><feGaussianBlur stdDeviation={`0 ${S.blur?.amt || 0}`} /></filter>
      </svg>
      <Grade f={f} M={M} S={S} />
      <Overlay f={f} M={M} plan={plan} />
      <Credits f={f} M={M} plan={plan} />
      {plan.debug ? <Diagnostics f={f} plan={plan} /> : null}
    </AbsoluteFill>
  );
}

// Which shot is live, plus shot-level effects (directional motion blur, flashes).
function sceneAt(f, M, plan) {
  const list = [
    ["A_city", 0], ["A_room", M("A.crash")], ["B", M("B.flip")], ["C_scan", M("C.text") - 12], ["C_city", M("C.fold")],
    ["D", M("C.smoke")], ["E_soldier", M("E.boot") - 16], ["E_tank", M("E.turret") - 9], ["E_rifle", M("E.weapon") - 16], ["E_form", M("E.formation")],
    ["F", M("F.vocal")], ["G", M("G.field")], ["H", M("H.start")], ["I", M("I.drop")], ["J_fly", M("J.back")], ["J_room", M("J.window")], ["J_loop", M("J.through")],
  ];
  let id = list[0][0], from = 0;
  for (const [n, fr] of list) if (f >= fr) { id = n; from = fr; }
  let blur = null;
  // motion blur only where the camera whips (never on readable type holds)
  const w1 = M("A.whip");
  if (f > w1 - 6 && f < w1 + 1) blur = { dir: "y", amt: 26 * Math.sin(((f - (w1 - 6)) / 7) * Math.PI) };
  const t1 = M("E.turret");
  if (f >= t1 - 9 && f < t1 - 1) blur = { dir: "x", amt: 34 * Math.sin(((f - (t1 - 9)) / 8) * Math.PI) };
  const b1 = M("J.back");
  if (f >= b1 && f < b1 + 8) blur = { dir: "y", amt: 18 * (1 - (f - b1) / 8) };
  return { id, from, blur };
}

function Exposure({ v }) {
  const gl = useThree((s) => s.gl);
  useLayoutEffect(() => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = v; });
  return null;
}
const Bg = ({ c }) => <color attach="background" args={[c]} />;
const Fog = ({ c, near, far }) => <fog attach="fog" args={[c, near, far]} />;

// Running gait phase locked to the beat grid: one step per beat, a foot strikes on every beat.
function stepPhase(f, beats) {
  let k = 0;
  while (k < beats.length - 2 && beats[k + 1].frame <= f) k++;
  const a = beats[k].frame, b = beats[k + 1].frame;
  return Math.PI * (k + (f - a) / Math.max(1, b - a)) + Math.PI * 0.5;
}

function World({ f, M, plan, S }) {
  switch (S.id) {
    case "A_city": return <ShotCityOpen f={f} M={M} />;
    case "A_room": return <ShotRoom f={f} M={M} from={M("A.crash")} />;
    case "B": return <ShotSheet f={f} M={M} />;
    case "C_scan": return <ShotScanner f={f} M={M} plan={plan} />;
    case "C_city": return <ShotMiniCity f={f} M={M} />;
    case "D": return <ShotWorkbench f={f} M={M} />;
    case "E_soldier": return <ShotHeroSoldier f={f} M={M} />;
    case "E_tank": return <ShotHeroTank f={f} M={M} />;
    case "E_rifle": return <ShotHeroRifle f={f} M={M} plan={plan} />;
    case "E_form": return <ShotFormation f={f} M={M} />;
    case "F": return <ShotMocap f={f} M={M} plan={plan} />;
    case "G": return <ShotBattlefield f={f} M={M} plan={plan} />;
    case "H": return <ShotClimb f={f} M={M} />;
    case "I": return <ShotMonument f={f} M={M} />;
    case "J_fly": return <ShotFlyBack f={f} M={M} />;
    case "J_room": return <ShotRoom f={f} M={M} from={M("J.window")} ending />;
    case "J_loop": return <ShotCityOpen f={f - M("J.through")} M={M} loop />;
    default: return null;
  }
}

// ── A: ground-level race, tank crossing, whip up to the tower, crash toward the window ──
function ShotCityOpen({ f, M, loop = false }) {
  const tankHit = loop ? -999 : M("A.tank"), whip = loop ? 999 : M("A.whip"), crash = loop ? 999 : M("A.crash");
  // tank crosses the cross street at z = -8, nose leading +x
  const tx = -7 + f * 0.42;
  const tk = strike(f, tankHit, { lead: 1, antic: 0, over: 1, freq: 0.55, settle: 6 });
  // camera: racing down the street, then whip-tilt up to the tower, then accelerate into the window
  const run = [1.3, 1.25 + 0.05 * Math.sin(f * 0.9), 12 - f * 0.6];
  const look0 = [1.0, 1.3, run[2] - 20];
  const after = [3.5, 4.2, -26];
  const win = [HERO.win[0], HERO.win[1], HERO.win[2]];
  let pos, tgt, fov = 52, roll = 0.02 * noise1(f / 9, 3);
  if (f < whip - 6) { pos = run; tgt = look0; }
  else if (f < whip) { const t = E.whip((f - (whip - 6)) / 6); pos = mix3(run, after, t); tgt = mix3(look0, [-6, 18, -62], t); fov = lerp(52, 46, t); roll = lerp(0, -0.12, t); }
  else {
    const t = clamp01((f - whip) / (crash - whip));
    const mid = [1.5, 14, -50];
    const e = E.inHard(t);
    const p1 = mix3(after, mid, E.out(Math.min(1, t * 1.6)));
    pos = mix3(p1, [win[0] + 0.4, win[1], win[2]], e);
    tgt = mix3([-6, 18, -62], win, E.out(t));
    fov = lerp(46, 70, e); roll = lerp(-0.12, 0, E.out(t));
  }
  // windows light row by row after the whip (by building height order)
  const lightT = f - whip;
  const titleArrive = arrive(f, whip, 7, E.inHard);
  const tY = 19.5 + (1 - titleArrive) * 14 + spring(f, whip, { amp: 0.6, freq: 0.55, decay: 5 });
  return (
    <>
      <Exposure v={1.35} />
      <Bg c="#24344A" /><Fog c="#3A4C66" near={30} far={210} />
      <Sky stops={[[0, "#14203A"], [0.42, "#3E5578"], [0.5, "#E39A5C"], [0.56, "#6A5A60"], [1, "#1A1E26"]]} />
      <Cam pos={pos} target={tgt} fov={fov} roll={roll} />
      <Lights dir={[18, 30, 10]} keyColor="#C4D4EE" keyI={1.7} fill="#7090C0" fillI={0.6} rim={[-12, 10, -60]} rimColor="#FFB060" rimI={1.3} amb={0.18} shadowSize={40} target={[0, 0, f < whip ? run[2] - 10 : -50]} />
      <City windowLevel={(b) => (lightT < 0 ? 0.55 : Math.min(1.3, 0.55 + clamp01((lightT - (b.h / 60) * 30) / 6) * 0.75))} heroWindow={1 + 0.8 * decay(f, crash - 10, 8)} />
      <Tank position={[tx, 0, -8]} rotation={[0, 0, 0]} turretYaw={-0.25} suspension={0.08 * tk.shock} pitch={-0.04 * spring(f, tankHit, { freq: 0.6, decay: 6 })} wheelSpin={f * 0.25} />
      <DustRing t={f - tankHit} position={[tx + 3.3, 0, -8]} spread={1.2} n={14} />
      {/* searchlight sweeping the street */}
      <group position={[-34, 0, -130]} rotation={[0, 0, -0.35 + 0.25 * Math.sin(f / 40)]}><Beam length={70} radius={6} intensity={0.07} /></group>
    </>
  );
}

// ── A (inside) and J: monitor room; AI grows out of the screen / WOULD YOU CARE? ──
function usedAiTex() {
  return canvasTex("usedai", 1024, 640, (g, w, h) => {
    g.fillStyle = "#07090B"; g.fillRect(0, 0, w, h);
    g.textBaseline = "middle"; g.font = "180px Anton"; g.textAlign = "left";
    const a = g.measureText("USED "), b = g.measureText("AI.");
    const x0 = (w - a.width - b.width) / 2;
    g.fillStyle = P.bone; g.fillText("USED ", x0, h / 2 + 10);
    g.fillStyle = P.amber; g.fillText("AI.", x0 + a.width, h / 2 + 10);
    for (let y = 0; y < h; y += 4) { g.fillStyle = "rgba(0,0,0,0.14)"; g.fillRect(0, y, w, 1); }
  });
}
function ShotRoom({ f, M, from, ending = false }) {
  const t = f - from;
  const crashT = t;
  const grow = ending ? -1 : M("A.grow"), b1 = ending ? -1 : M("A.bits1"), b2 = ending ? -1 : M("A.bits2"), flip = ending ? -1 : M("B.flip");
  const ask = ending ? M("J.ask") : -1, through = ending ? M("J.through") : -1;
  const screen = ending ? (f >= ask ? screenTex("care", ["WOULD YOU", "CARE?"], { size: 150 }) : screenTex("blank", [""])) : usedAiTex();
  // camera: lands inside the window, pushes to the screen; ending pushes through it
  let pos, tgt = [0, 1.25, 0], fov = 40;
  if (!ending) {
    const p = E.out(clamp01(t / 26));
    pos = [lerp(0.25, 0, p), lerp(1.45, 1.27, p), lerp(2.6, 1.35, p) - 0.1 * ramp(f, grow - 8, grow + 20)];
    fov = lerp(55, 40, p);
  } else {
    const p = E.out(clamp01(t / 20));
    const push = E.inHard(clamp01((f - (through - 26)) / 26));
    pos = [lerp(0.35, 0, p), lerp(1.5, 1.26, p), lerp(2.8, 1.35, p) - push * 1.3];
    fov = lerp(55, 40, p) - push * 6;
  }
  // AI letters extrude off the screen toward the lens, land on the hit with overshoot
  const g = ending ? 0 : arrive(f, grow, 8);
  const gs = 0.12 + 0.95 * g + (f >= grow ? 0.06 * spring(f, grow, { freq: 0.6, decay: 5 }) : 0);
  const flipRot = ending ? 0 : E.inHard(clamp01((f - (flip - 7)) / 7)) * (Math.PI / 2);
  return (
    <>
      <Exposure v={1.15} />
      <Bg c="#101418" /><Fog c="#101418" near={4} far={12} />
      <Cam pos={pos} target={tgt} fov={fov} />
      <ambientLight intensity={0.14} />
      <pointLight position={[-1.6, 2.2, -0.8]} color="#FFB060" intensity={6} distance={5} />
      <spotLight position={[1.5, 3, 2]} angle={0.5} penumbra={0.8} intensity={14} color="#B8C8E0" castShadow target-position={[0, 1, 0]} />
      <MonitorRoom screen={screen} screenGlow={1} />
      {!ending && crashT < 30 ? <Shards t={crashT} position={[0, 1.4, 2.4]} rotation={[0, Math.PI, 0]} /> : null}
      {!ending && f >= grow - 8 ? (
        <group position={[0.02, 1.255, lerp(0.0, 0.42, g)]} rotation={[0, flipRot, 0]} scale={[gs, gs, gs]}>
          <Type3D text="AI" size={0.16} depth={0.06} color={P.amber} emissive={P.amber} emissiveIntensity={0.55} metalness={0.3} roughness={0.35} />
          {/* graphics assemble around the letters on the small hits */}
          {f >= b1 ? <Bracket s={0.22} t={f - b1} /> : null}
          {f >= b2 ? <mesh rotation={[0, 0, 0]}><ringGeometry args={[0.2 + 0.02 * decay(f, b2, 6), 0.205 + 0.02 * decay(f, b2, 6), 64]} /><meshBasicMaterial color={P.bone} transparent opacity={0.9} toneMapped={false} /></mesh> : null}
        </group>
      ) : null}
      {ending && f >= ask ? <pointLight position={[0, 1.25, 0.6]} color={P.amber} intensity={3 * decay(f, ask, 12)} distance={3} /> : null}
    </>
  );
}
function Bracket({ s, t }) {
  const k = 1 + 0.4 * Math.exp(-t / 4);
  const m = <meshBasicMaterial color={P.bone} toneMapped={false} />;
  return (
    <group scale={[k, k, k]}>
      {[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, y], i) => (
        <group key={i} position={[x * s, y * s * 0.62, 0]}>
          <mesh position={[-x * 0.025, 0, 0]}>{<boxGeometry args={[0.05, 0.007, 0.005]} />}{m}</mesh>
          <mesh position={[0, -y * 0.025, 0]}>{<boxGeometry args={[0.007, 0.05, 0.005]} />}{m}</mesh>
        </group>
      ))}
    </group>
  );
}

// ── B: the AI type becomes the disclosure sheet; it flies at the lens while the camera rolls ──
function ShotSheet({ f, M }) {
  const flip = M("B.flip"), fly = M("B.fly"), w3 = M("B.w3"), s2 = M("B.scan2"), s3 = M("B.scan3");
  const t = f - flip;
  // sheet: edge-on at flip → faces camera; rushes at the lens, arriving on "fly" with overshoot
  const face = E.out(clamp01(t / 14));
  const come = arrive(f, fly, 16, E.inHard);
  const z = lerp(-9, -2.05, come) + 0.12 * spring(f, fly, { freq: 0.5, decay: 6 });
  // after it arrives the camera tilts down so the page becomes the floor (scan3 → next sequence)
  const tilt = ramp(f, s3 - 10, s3 + 30, E.inOut);
  const rollCam = lerp(0.55, 0, E.out(clamp01(t / 26))) + 0.04 * spring(f, fly, { freq: 0.4, decay: 7 });
  const scanAt = (impact, line, width) => {
    const p = arrive(f, impact, 6, E.out);
    return p > 0 ? { line, width: width * p, opacity: 0.5 + 0.4 * decay(f, impact, 6) } : null;
  };
  const scans = [scanAt(w3, 2, 0.84), scanAt(s2, 3, 0.74), scanAt(s3, 2, 0.84) && { line: 2, width: 0.84, opacity: 0.25 }].filter(Boolean);
  const sheetRot = [-tilt * (Math.PI / 2) * 0.92, (1 - face) * (Math.PI / 2), lerp(0.3, 0, face)];
  return (
    <>
      <Exposure v={1.1} />
      <Bg c="#0B1014" /><Fog c="#0B1014" near={2} far={22} />
      <Cam pos={[0, lerp(0, 0.8, tilt), lerp(0.4, 0.6, tilt)]} target={[0, lerp(0, -0.3, tilt), z]} fov={lerp(50, 58, tilt)} roll={rollCam} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[2, 3, 4]} intensity={2.2} color="#E8F0FF" />
      <pointLight position={[-2, -1, 1]} color={P.amber} intensity={4} distance={8} />
      <group position={[0, -0.05, z]} rotation={sheetRot}>
        <Sheet variant="steam" w={1.1} scans={scans} />
      </group>
      {/* dust motes in the beam */}
      {Array.from({ length: 30 }, (_, i) => <mesh key={i} position={[(rand(i, 1) - 0.5) * 4, (rand(i, 2) - 0.5) * 5, -1 - rand(i, 3) * 8 + ((f * 0.02 + rand(i, 4) * 8) % 8)]}><sphereGeometry args={[0.006, 4, 4]} /><meshBasicMaterial color="#FFE6C0" transparent opacity={0.5} /></mesh>)}
    </>
  );
}

// ── C1: letters fly through a scanner gate and assemble IN-GAME TEXT; hats bring the words ──
const IGT = "IN-GAME TEXT";
function ShotScanner({ f, M, plan }) {
  const fire = M("C.text"), fold = M("C.fold");
  // word arrivals on the next hats/snares after the gate fires
  const lane = plan.lanes.hat.concat(plan.lanes.snare).filter((x) => x > fire && x < fold - 20).sort((a, b) => a - b);
  const wordAt = [fire, lane.find((x) => x > fire + 14) ?? fire + 20];
  const letters = IGT.split("").map((ch, i) => ({ ch, i, word: i < 7 ? 0 : 1 }));
  const spacing = 0.22, x0 = -((IGT.length - 1) * spacing) / 2;
  const orbit = (f - (fire - 12)) / (fold - fire + 12);
  const camA = lerp(-0.5, 0.45, E.inOut(clamp01(orbit)));
  const fold0 = ramp(f, fold - 10, fold, E.inHard);
  return (
    <>
      <Exposure v={1.3} />
      <Bg c="#1C2A38" /><Fog c="#1C2A38" near={8} far={32} />
      <Sky stops={[[0, "#0E1622"], [0.45, "#2C4A66"], [0.55, "#5FA8C8"], [1, "#0E1418"]]} radius={40} />
      <Cam pos={[Math.sin(camA) * 7.6, 1.9 + 0.3 * Math.sin(orbit * 3), Math.cos(camA) * 7.6 - 1]} target={[0, 0.55 + fold0 * 0.4, -1.4]} fov={46} roll={0.05 * Math.sin(orbit * 2)} />
      <Lights dir={[4, 8, 6]} keyI={2.4} rimI={2.2} rimColor="#5FD0FF" fill="#4C6A8C" fillI={0.8} amb={0.15} shadowSize={8} target={[0, 0, -1.5]} />
      {/* the disclosure page is now the floor */}
      <group position={[0, 0.001, 0.5]} rotation={[-Math.PI / 2, 0, 0]}><Sheet variant="steam" w={8} /></group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow><planeGeometry args={[60, 60]} /><meshStandardMaterial color="#14191E" roughness={0.9} /></mesh>
      <Scanner fire={decay(f, fire, 8) + 0.2 * pulses(f, lane, 4)} blade={((f - fire) / 18) % 1} position={[0, 0, 0]} />
      {letters.map((L) => {
        const land = wordAt[L.word] + L.i % 7 * 2;
        const p = arrive(f, land, 14, E.in);
        if (p <= 0) return null;
        const start = [L.i * 0.3 - 1.5 + (rand(L.i, 2) - 0.5) * 2, 2.2 + rand(L.i, 3) * 1.6, 7 + rand(L.i, 4) * 3];
        const gate = [x0 * 0.6 + L.i * spacing * 0.6, 0.75, 0];
        const end = [x0 + L.i * spacing, 0.42, -2.0];
        // path: start → through the gate → seat
        const a = p < 0.6 ? mix3(start, gate, p / 0.6) : mix3(gate, end, (p - 0.6) / 0.4);
        const sp = f >= land ? spring(f, land, { amp: 0.05, freq: 0.7, decay: 4 }) : 0;
        const foldRot = fold0 * (Math.PI / 2);
        const hot = p > 0.55 && p < 0.7 ? 1 : decay(f, land, 6);
        return (
          <group key={L.i} position={[a[0], a[1] + sp, a[2]]} rotation={[-(1 - p) * 2.5 * rand(L.i, 6) - foldRot, (1 - p) * 3 * (rand(L.i, 7) - 0.5), 0]}>
            <Type3D text={L.ch} size={0.29} depth={0.12} color={P.bone} emissive={P.amber} emissiveIntensity={0.9 * hot} />
          </group>
        );
      })}
    </>
  );
}

// ── C2: the sentence folds into a miniature city; towers rise on kicks; explosion; into smoke ──
function ShotMiniCity({ f, M }) {
  const fold = M("C.fold"), rises = [M("C.rise1"), M("C.rise2"), M("C.rise3"), M("C.rise4")], boom = M("C.boom"), smoke = M("C.smoke");
  const t = f - fold;
  // camera flies down the avenue between the rising towers, low
  const p = clamp01((f - fold) / (smoke - fold));
  const z = lerp(5.5, -1.8, E.inOut(p));
  const shake = 0.06 * decay(f, boom, 5);
  const pos = [0.15 * Math.sin(t / 18) + shake * noise1(f, 1), lerp(2.4, 0.55, E.out(Math.min(1, p * 1.5))) + shake * noise1(f, 2), z];
  const tgt = [0.2 * Math.sin(t / 25), lerp(0.2, 0.7, p), z - 4];
  return (
    <>
      <Exposure v={1.2} />
      <Bg c="#E8B07A" /><Fog c="#D99A68" near={5} far={18} />
      <Sky stops={[[0, "#5A6A8A"], [0.4, "#E6A770"], [0.52, "#FFD9A0"], [1, "#4A3A30"]]} radius={30} />
      <Cam pos={pos} target={tgt} fov={lerp(48, 62, p)} roll={lerp(0.15, -0.05, p) + 0.04 * decay(f, boom, 6)} />
      <Lights dir={[-8, 3.5, -4]} keyColor="#FFC98A" keyI={3.4} fill="#7C8EB0" fillI={0.55} rim={[6, 3, 4]} rimColor="#9FC4FF" rimI={0.8} amb={0.12} shadowSize={8} />
      <MiniCity f={f} riseFrames={rises} fold={1} />
      <Explosion t={f - boom} position={[0.2, 0.3, -5.5]} scale={0.7} />
      <ShockRing t={f - boom} speed={0.22} max={7} position={[0.2, 0.03, -5.5]} />
    </>
  );
}

// ── C3 + D: smoke clears into the workshop; the printout slams down; overhead; lamp clanks on ──
function ShotWorkbench({ f, M }) {
  const smoke = M("C.smoke"), clear = M("C.clear"), slam = M("D.slam"), line = M("D.line"), keep = M("D.keep"), lamp = M("D.lamp");
  const fogFar = f < clear ? lerp(4.2, 3.6, ramp(f, smoke, smoke + 14)) + 4 * ramp(f, clear - 40, clear) : lerp(7.6, 24, ramp(f, clear - 6, clear + 16));
  // page falls and lands exactly on the slam
  const fall = arrive(f, slam, 9, E.inHard);
  const pageY = lerp(2.6, 0.952, fall);
  const tools = 0.05 * Math.max(0, spring(f, slam, { freq: 0.9, decay: 4 }));
  // camera: drifting through smoke → snaps overhead on the slam → descends after the lamp
  let pos, tgt, fov = 50, roll = 0;
  if (f < slam) { const q = (f - smoke) / (slam - smoke); pos = [lerp(-2.6, -0.9, q), lerp(3.0, 2.3, q), lerp(4.4, 2.4, q)]; tgt = [0, 0.95, 0]; roll = 0.2 * (1 - q); }
  else {
    const d = ramp(f, lamp, lamp + 50, E.inOut);
    pos = [lerp(0.001, 0.0, d), lerp(2.35, 1.55, d) - 0.03 * decay(f, slam, 4), lerp(0.001, 1.35, d)];
    tgt = [0, 0.95, lerp(0, -0.05, d)];
    fov = lerp(42, 48, d); roll = lerp(-0.25, 0, E.out(ramp(f, slam, slam + 20)));
  }
  const lampOn = f < lamp - 3 ? 0 : f < lamp ? (f % 2 ? 0.3 : 0) : 1;
  const sweep = clamp01((f - line) / 18);
  const scans = f >= line ? [4, 5, 6, 7, 8].map((ln, i) => ({ line: ln, width: clamp01(sweep * 1.6 - i * 0.12) * 0.86, opacity: 0.55, color: "#FFE9C2" })) : [];
  return (
    <>
      <Exposure v={1.0} />
      <Bg c="#121110" /><Fog c={f < clear ? "#5A5248" : "#121110"} near={0.1} far={fogFar} />
      <Cam pos={pos} target={tgt} fov={fov} roll={roll} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[-3, 6, 2]} intensity={1.4} color="#9FB4D0" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
      <Workbench lamp={lampOn} tools={tools} />
      {f >= slam - 9 ? (
        <group position={[0.05, pageY, 0.0]} rotation={[-Math.PI / 2 + (1 - fall) * 0.5, 0, 0.08 + (1 - fall) * 0.4]}>
          <Sheet variant="paper" w={0.95} scans={scans} />
        </group>
      ) : null}
      <DustRing t={f - slam} position={[0, 0.95, 0]} r0={0.5} spread={0.7} n={18} color="#8E8376" />
      {f < clear + 10 ? Array.from({ length: 26 }, (_, i) => {
        const fade = 1 - ramp(f, clear - 34, clear + 6);
        const drift = (f - smoke) * 0.01;
        return <Puff key={i} position={[(rand(i, 1) - 0.5) * 5 + drift * (rand(i, 5) - 0.5), 0.6 + rand(i, 2) * 2.5 + drift, (rand(i, 3) - 0.5) * 5]} size={1.6 + rand(i, 4) * 2} color={i % 3 ? "#9A8C7A" : "#C8A070"} opacity={0.42 * fade} rot={rand(i, 6) * 6 + drift} />;
      }) : null}
    </>
  );
}

// ── E1: boot plants, low angle, SOLDIERS behind him ──
function Ground({ color = "#3A3632" }) {
  return <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[80, 80]} /><meshStandardMaterial color={color} roughness={0.95} /></mesh>;
}
function ShotHeroSoldier({ f, M }) {
  const boot = M("E.boot");
  const plant = arrive(f, boot, 6, E.inHard);
  const pose = gaitPose(0, "plant", plant);
  const push = (f - (boot - 16)) / 40;
  return (
    <>
      <Exposure v={1.25} />
      <Bg c="#3A3028" /><Fog c="#5A4634" near={6} far={30} />
      <Sky stops={[[0, "#1A2234"], [0.38, "#6A5A58"], [0.5, "#F0A060"], [1, "#2A2018"]]} radius={40} />
      <Cam pos={[0.9 - push * 0.3, 0.28 - 0.02 * decay(f, boot, 4), 2.6 - push * 0.5]} target={[0.05, 1.15, 0]} fov={40} roll={0.06} />
      <Lights dir={[3, 4, 3]} keyColor="#FFD7A0" keyI={2.8} fill="#6E7F9A" fillI={0.4} rim={[-2, 3, -4]} rimColor="#FFB33B" rimI={3.0} shadowSize={4} />
      <Ground />
      <Soldier pose={pose} look="final" rotation={[0, -0.35, 0]} />
      <Contact r={0.6} opacity={0.6} position={[0, 0.005, 0]} />
      <DustRing t={f - boot} position={[-0.12, 0, 0.12]} r0={0.15} spread={0.9} n={20} color="#8C7A64" />
      <group position={[-0.2, 1.75, -3.4]} rotation={[0, 0.1, 0]}>
        <FitType text="SOLDIERS" size={1.25} depth={0.4} color={P.bone} emissive="#FFE2B0" emissiveIntensity={0.15 + 0.5 * decay(f, boot, 8)} />
      </group>
      <pointLight position={[0, 1.8, -2.5]} color={P.amber} intensity={10 + 40 * decay(f, boot, 8)} distance={7} />
    </>
  );
}

// ── E2: whip pan into the tank; turret locks onto the lens on the hit ──
function ShotHeroTank({ f, M }) {
  const hit = M("E.turret");
  const whip = E.whip(clamp01((f - (hit - 9)) / 9));
  const yaw = lerp(1.1, 0, E.inHard(clamp01((f - (hit - 9)) / 9))) + 0.12 * spring(f, hit, { freq: 0.5, decay: 5 }) * (f >= hit ? 1 : 0);
  const susp = 0.12 * Math.max(0, spring(f, hit, { freq: 0.55, decay: 6 }));
  const camYaw = lerp(-1.2, 0, whip);
  const look = [Math.sin(camYaw) * 6, 1.6, -Math.cos(camYaw) * 6];
  return (
    <>
      <Exposure v={1.1} />
      <Bg c="#1C1914" /><Fog c="#2B241C" near={8} far={40} />
      <Cam pos={[3.4, 0.8 + 0.04 * decay(f, hit, 3), 12.5 - (f - hit) * 0.012]} target={[look[0] * 0.3, 2.3, look[2] * 0.3]} fov={46} roll={-0.04} />
      <Lights dir={[6, 6, 4]} keyColor="#FFD8A0" keyI={2.6} fill="#64799A" fillI={0.4} rim={[-5, 4, -6]} rimColor="#FFB33B" rimI={2.6} shadowSize={8} />
      <Ground color="#3B3630" />
      {/* the tank faces the camera; the turret swings round to lock on */}
      <Tank position={[0, 0, 0]} rotation={[0, -Math.PI / 2 + 0.35, 0]} turretYaw={yaw} gunPitch={0.03} suspension={susp} />
      <Contact r={4.2} opacity={0.5} position={[0, 0.005, 0]} />
      <group position={[0, 3.6, -7.5]}><FitType text="VEHICLES" size={1.7} depth={0.5} color={P.bone} emissive="#FFE2B0" emissiveIntensity={0.15 + 0.5 * decay(f, hit, 8)} /></group>
      <pointLight position={[0, 2.6, -5]} color={P.amber} intensity={20 + 60 * decay(f, hit, 8)} distance={10} />
      <DustRing t={f - hit} position={[0, 0, 0]} r0={2.6} spread={1.5} n={26} color="#8C7A64" />
    </>
  );
}

// ── E3: the rifle assembles in mid-air; every part lands on a hit, the last on the impact ──
function ShotHeroRifle({ f, M, plan }) {
  const hit = M("E.weapon");
  const lane = plan.lanes.hat.concat(plan.lanes.kick, plan.lanes.snare).filter((x) => x >= hit - 16 && x < hit).sort((a, b) => a - b);
  const order = ["receiver", "stock", "grip", "handguard", "barrel", "optic", "mag"];
  const at = {};
  order.forEach((id, i) => {
    const fr = i === order.length - 1 ? hit : lane[Math.min(lane.length - 1, Math.floor((i / (order.length - 1)) * lane.length))] ?? hit - (order.length - i) * 2;
    at[id] = id === "receiver" ? 1 : arrive(f, Math.min(fr, hit), 7, E.inHard);
  });
  const spin = lerp(0.7, -0.15, E.out(clamp01((f - (hit - 16)) / 30)));
  return (
    <>
      <Exposure v={1.15} />
      <Bg c="#15171A" /><Fog c="#15171A" near={3} far={14} />
      <Cam pos={[0.25, 0.15, 1.6 - 0.002 * (f - hit)]} target={[0.05, 0.02, 0]} fov={38} roll={0.08} />
      <Lights dir={[2, 3, 3]} keyColor="#FFE2B8" keyI={2.6} fill="#5D7290" fillI={0.5} rim={[-2, 1, -3]} rimColor="#FFB33B" rimI={3.2} shadowSize={2} />
      <Rifle parts={at} spin={spin} glow={0.6 * decay(f, hit, 6)} position={[0, 0, 0]} scale={1.15} />
      <group position={[0, 0.25, -3.2]}><FitType text="WEAPONS" size={0.55} depth={0.18} color={P.bone} emissive="#FFE2B0" emissiveIntensity={0.15 + 0.5 * decay(f, hit, 8)} /></group>
      <Glow position={[0.1, 0, 0]} size={1.4 * decay(f, hit, 5)} opacity={0.8} />
    </>
  );
}

// ── E4: pull back to the three in formation: HUMAN-MADE ──
function ShotFormation({ f, M }) {
  const hit = M("E.formation"), end = M("F.vocal");
  const p = E.out(clamp01((f - hit) / (end - hit)));
  return (
    <>
      <Exposure v={1.15} />
      <Bg c="#3A3028" /><Fog c="#4E3C2E" near={12} far={50} />
      <Sky stops={[[0, "#1A2234"], [0.4, "#7A6460"], [0.5, "#F2A866"], [1, "#2A2018"]]} radius={60} />
      <Cam pos={[lerp(1.2, 3.5, p), lerp(1.0, 3.2, p), lerp(4.5, 13, p)]} target={[0, 1.3, 0]} fov={lerp(36, 44, p)} roll={lerp(0.05, -0.02, p)} />
      <Lights dir={[6, 9, 6]} keyColor="#FFD8A0" keyI={2.6} fill="#6E7F9A" fillI={0.45} rim={[-6, 5, -8]} rimColor="#FFB33B" rimI={2.4} shadowSize={10} />
      <Ground />
      <Tank position={[0.5, 0, -3.5]} rotation={[0, -Math.PI / 2 + 0.5, 0]} turretYaw={0.2} />
      <Soldier pose={gaitPose(0, "plant", 1)} look="final" position={[-1.6, 0, 1.0]} rotation={[0, 0.3, 0]} />
      <Rifle position={[1.7, 1.3, 1.3]} spin={-0.5 + f * 0.01} scale={1.3} />
      <Contact r={0.6} position={[-1.6, 0.005, 1]} />
      <group position={[-2.1, 3.4, -9]} rotation={[0, 0.12, 0]}><FitType text="HUMAN-MADE" size={0.62} depth={0.45} color={P.amber} emissive={P.amber} emissiveIntensity={0.25 + 0.5 * decay(f, hit, 8)} /></group>
      <pointLight position={[0, 4.4, -5]} color={P.amber} intensity={30} distance={12} />
    </>
  );
}

// ── F: one continuous backward tracking shot; the same stride through five representations ──
function ShotMocap({ f, M, plan }) {
  const v = M("F.vocal"), pts = M("F.points"), rig = M("F.rig"), mesh = M("F.mesh"), fin = M("F.final"), pass = M("F.pass"), door = M("G.door"), field = M("G.field");
  const phase = stepPhase(f, plan.beats);
  const pose = gaitPose(phase, "run");
  const looks = [["suit", v], ["points", pts], ["rig", rig], ["clay", mesh], ["final", fin]];
  let look = "suit", next = null, wipe = 0;
  for (let i = 0; i < looks.length; i++) {
    const [name, at] = looks[i];
    if (f >= at) look = name;
    else { if (f >= at - 8) { next = name; wipe = E.inOut((f - (at - 8)) / 8); } break; }
  }
  const speed = 0.072; // m per frame, matched to stride
  const scroll = (f - v) * speed;
  // camera: in front of the runner, tracking backward; after "pass" it swings round behind him
  const swing = E.inOut(clamp01((f - pass) / (door - pass - 6)));
  const ang = lerp(0.25, Math.PI - 0.15, swing);
  const r = lerp(3.4, 3.0, swing);
  const camPos = [Math.sin(ang) * r, lerp(1.25, 1.5, swing) + 0.04 * Math.sin(phase * 2), Math.cos(ang) * r];
  const warm = f >= fin ? 1 : 0;
  // the 99% monument stands in the studio behind him; door approaches after the swing
  const ninetyZ = -7 - scroll * 0.35;
  const doorZ = 2 + (door - f) * speed * 1.0; // reaches the runner at "door"
  const wipeLight = decay(f, door, 6);
  return (
    <>
      <Exposure v={1.05 + 0.6 * wipeLight} />
      <Bg c={warm ? "#2A2520" : "#23272C"} /><Fog c={warm ? "#2A2520" : "#23272C"} near={9} far={60} />
      <Cam pos={camPos} target={[0, 1.15, 0]} fov={46} roll={0.03 * Math.sin(phase)} />
      <Lights dir={[4, 9, 6]} keyColor={warm ? "#FFDDB0" : "#E6EEFF"} keyI={2.4} fill="#5E708A" fillI={0.5} rim={[-4, 4, -6]} rimColor={warm ? "#FFB33B" : "#9FD8FF"} rimI={2.2} shadowSize={5} />
      <Studio scroll={scroll} warm={warm} />
      <Soldier pose={pose} look={look} next={next} wipe={wipe} />
      {wipe > 0 && wipe < 1 ? <mesh position={[0, wipe * 2.05, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.42, 0.47, 48]} /><meshBasicMaterial color="#BFF3FF" transparent opacity={0.9} toneMapped={false} side={THREE.DoubleSide} /></mesh> : null}
      <Contact r={0.45} opacity={0.55} position={[0, 0.004, 0]} />
      <group position={[-0.4, 1.55, ninetyZ]}>
        <FitType text="99%" safeY={0.42} size={4.2} depth={1.1} color={P.amber} emissive={P.amber} emissiveIntensity={0.35 + 0.4 * pulses(f, [pts, rig, mesh, fin], 8)} metalness={0.4} roughness={0.35} />
      </group>
      <pointLight position={[0, 3, ninetyZ + 3]} color={P.amber} intensity={40} distance={14} />
      {f >= pass ? <group position={[0, 0, doorZ]} rotation={[0, Math.PI, 0]}><Doorway open={1} /></group> : null}
    </>
  );
}

// ── G: battlefield (bright, warm, hazy); vehicles roll in; skyline assembles; type on the ground ──
function ShotBattlefield({ f, M, plan }) {
  const field = M("G.field"), early = M("G.early"), date = M("G.date"), end = M("H.start");
  const p = clamp01((f - field) / (end - field));
  const rise = E.inOut(clamp01((f - date) / (end - date)));
  const phase = stepPhase(f, plan.beats);
  const land = (at) => arrive(f, at, 7, E.inHard);
  const drop = (at, h) => (1 - land(at)) * h + (f >= at ? 0.15 * Math.max(0, spring(f, at, { freq: 0.7, decay: 4 })) : 0);
  return (
    <>
      <Exposure v={1.0} />
      <Bg c="#CDB894" /><Fog c="#CDB894" near={25} far={150} />
      <Cam pos={[lerp(1.5, 0.5, p), lerp(6.5, 30, rise) + lerp(0, 2, p), lerp(19, 17, rise) - p * 3]} target={[0, lerp(0.5, 0, rise), lerp(-4, -8, rise)]} fov={lerp(52, 46, rise)} roll={lerp(-0.08, 0, p)} />
      <Lights dir={[-30, 40, 10]} keyColor="#FFE6C2" keyI={3.0} fill="#B7C7D8" fillI={0.8} rim={[20, 15, -30]} rimColor="#FFD8A0" rimI={1.2} amb={0.25} shadowSize={40} target={[0, 0, -10]} />
      <Terrain />
      {/* runner keeps going into the field */}
      <Soldier pose={gaitPose(phase, "run")} look="final" position={[0, 0, 6 - (f - field) * 0.075]} rotation={[0, Math.PI, 0]} />
      {/* vehicles from both sides */}
      {[[-1, 0], [1, 1], [-1, 2], [1, 3]].map(([s, i]) => {
        const enter = E.out(clamp01((f - field - i * 6) / 50));
        const x = s * lerp(60, 13 + i * 4, enter);
        return <Tank key={i} position={[x, 0, -4 - i * 7]} rotation={[0, s > 0 ? Math.PI : 0, 0]} turretYaw={s * 0.3} wheelSpin={f * 0.2} />;
      })}
      {/* skyline assembles on the horizon on the beats */}
      {Array.from({ length: 16 }, (_, i) => {
        const at = [field, early, date][i % 3] + Math.floor(i / 3) * 3;
        const g = arrive(f, at, 8, E.out);
        const h = (6 + rand(i, 4) * 18) * g;
        return <mesh key={i} position={[-60 + i * 8 + rand(i, 1) * 3, h / 2, -70 - rand(i, 2) * 20]} castShadow><boxGeometry args={[6 + rand(i, 3) * 4, Math.max(0.01, h), 6]} /><meshStandardMaterial color="#9A8668" roughness={0.9} /></mesh>;
      })}
      <group position={[0, drop(field, 12), -7.5]}><GroundType text="DEFILADE" size={2.3} color={P.bone} /></group>
      {f >= early - 7 ? <group position={[0, drop(early, 10), -2.2]}><GroundType text="EARLY ACCESS" size={1.0} color={P.amber} /></group> : null}
      {f >= date - 7 ? <group position={[0, drop(date, 10), 0.6]}><GroundType text="DECEMBER 15, 2026" size={0.75} color={P.bone} /></group> : null}
      <DustRing t={f - field} position={[0, 0, -6]} r0={6} spread={4} n={30} color="#B59D78" />
    </>
  );
}

// ── H: platforms; the tile climbs one level per accent; lights shut off; sealed hatch above ──
const LEVELS = 5, LEVEL_H = 2.6;
function ShotClimb({ f, M }) {
  const st = M("H.start"), ups = [M("H.up1"), M("H.up2"), M("H.up3"), M("H.up4")], drop = M("I.drop");
  // tile level: each up = strike to the next level (anticipation down, accelerate, overshoot)
  let lvl = 0;
  ups.forEach((u) => { lvl += Math.max(0, Math.min(1.08, strike(f, u, { antic: 0.06, anticFrames: 4, lead: 6, over: 0.1, freq: 0.6, settle: 4 }).pos)); });
  const tileY = 0.55 + lvl * LEVEL_H;
  const offAfter = (i) => (i < ups.length ? ups[i] : drop);
  const appear = E.out(clamp01((f - st) / 16));
  // camera: rides beside the tile, accelerating at the end toward the hatch
  const accel = E.inHard(clamp01((f - ups[3]) / (drop - ups[3])));
  const camY = lerp(tileY + 1.2, LEVELS * LEVEL_H + 1.2, accel);
  const camZ = lerp(9, 4.5, accel);
  const narrow = clamp01((f - ups[3]) / (drop - ups[3]));
  return (
    <>
      <Exposure v={lerp(1.1, 0.75, narrow)} />
      <Bg c="#07090C" /><Fog c="#07090C" near={6} far={lerp(40, 18, narrow)} />
      <Cam pos={[lerp(5.5, 1.8, accel), camY, camZ]} target={[0, lerp(tileY + 0.6, LEVELS * LEVEL_H + 0.8, accel), 0]} fov={lerp(50, 64, accel)} roll={lerp(0.1, -0.04, accel)} />
      <ambientLight intensity={0.12 * (1 - narrow) + 0.03} />
      <directionalLight position={[6, 20, 10]} intensity={1.6 * (1 - narrow)} color="#9DB6DA" />
      {Array.from({ length: LEVELS }, (_, i) => {
        const lit = f < offAfter(i) ? 1 : 0;
        const y = i * LEVEL_H;
        return (
          <group key={i} position={[0, y * appear, 0]}>
            <Platform w={7 - i * 0.3} d={3.4} lit={lit} />
            {lit ? <pointLight position={[0, 0.6, 2.2]} color={P.amber} intensity={6} distance={5} /> : null}
            {/* the rows of the city below read as platform rows: towers beside each level */}
            {[-1, 1].map((s) => <mesh key={s} position={[s * (5 + rand(i, s) * 2), -LEVEL_H / 2, -2 - rand(i, s + 3) * 3]}><boxGeometry args={[2.2, LEVEL_H * 0.9, 2.2]} /><meshStandardMaterial color="#1E2329" emissive="#FFB060" emissiveIntensity={0.15 * lit} /></mesh>)}
          </group>
        );
      })}
      <Hatch open={0} position={[0, LEVELS * LEVEL_H, 0]} />
      <mesh position={[0, LEVELS * LEVEL_H + 0.28, 0]}><boxGeometry args={[0.06, 0.02, 3.4]} /><meshBasicMaterial color={P.amber} toneMapped={false} /></mesh>
      {/* rivals: one per level; the climbing tile hits each from below on its accent and knocks it off */}
      {[1, 2, 3, 4].map((lv) => {
        const u = ups[lv - 1], t = f - u + 2; // contact a couple of frames before the tile seats
        const side = lv % 2 ? 1 : -1;
        let pos = [0, 0.55 + lv * LEVEL_H, 0.6], rot = [0, 0, 0];
        if (t > 0) {
          pos = [side * (0.085 * t + 0.0025 * t * t), pos[1] + 0.11 * t - 0.0045 * t * t, 0.6 + 0.035 * t];
          rot = [0.025 * t, side * 0.012 * t, -side * 0.05 * t];
        }
        if (t > 70) return null;
        return (
          <group key={lv} position={pos} rotation={rot}>
            <mesh castShadow><boxGeometry args={[3.0, 0.75, 0.7]} /><meshStandardMaterial attach="material-0" color="#33383E" /><meshStandardMaterial attach="material-1" color="#33383E" /><meshStandardMaterial attach="material-2" color="#3A4046" /><meshStandardMaterial attach="material-3" color="#3A4046" /><meshStandardMaterial attach="material-4" map={rivalTex(lv)} emissive="#ffffff" emissiveMap={rivalTex(lv)} emissiveIntensity={0.22} /><meshStandardMaterial attach="material-5" color="#33383E" /></mesh>
            {t > 0 && t < 10 ? <Glow position={[-side * 1.4, -0.3, 0.4]} size={2.4 * (1 - t / 10)} color="#FFD08A" opacity={0.9} /> : null}
          </group>
        );
      })}
      {[1, 2, 3, 4].map((lv) => <Shards key={`s${lv}`} t={f - ups[lv - 1] + 2} position={[0, 0.2 + lv * LEVEL_H, 0.9]} />)}
      <group position={[0, tileY, 0.6]}>
        <mesh castShadow><boxGeometry args={[3.0, 0.75, 0.7]} /><meshStandardMaterial attach="material-0" color="#24292D" /><meshStandardMaterial attach="material-1" color="#24292D" /><meshStandardMaterial attach="material-2" color="#2E3338" /><meshStandardMaterial attach="material-3" color="#2E3338" /><meshStandardMaterial attach="material-4" map={tileTex()} emissive="#ffffff" emissiveMap={tileTex()} emissiveIntensity={0.35} /><meshStandardMaterial attach="material-5" color="#24292D" /></mesh>
        <pointLight position={[0, 0.5, 1.5]} color="#FFE2B0" intensity={8} distance={5} />
      </group>
    </>
  );
}

// ── I: the drop. Hatch open, monumental #1 already up, low angle, gold flood, shock ring ──
function ShotMonument({ f, M }) {
  const drop = M("I.drop"), a1 = M("I.acc1"), a2 = M("I.acc2"), a3 = M("I.acc3"), a4 = M("I.acc4"), back = M("J.back");
  const t = f - drop;
  const riseY = 2.2 + 0.35 * E.out(clamp01(t / 30)); // already up and readable at t = 0
  // camera: low angle; each accent steps the orbit (fast ease, then drift)
  const step = (at, amt) => (f < at - 5 ? 0 : E.whip(clamp01((f - (at - 5)) / 10)) * amt);
  const ang = -0.35 + step(a1, 0.35) + step(a2, 0.3) + 0.002 * t;
  const up = step(a3, 1);
  const r = lerp(17, 21, up) - 0.012 * t;
  const pos = [Math.sin(ang) * r, lerp(0.5, 9, up) + 0.15 * decay(f, drop, 4), Math.cos(ang) * r - 100];
  const tgt = [0, lerp(4.6, 3.6, up), -100];
  const flood = 1 + 2.5 * decay(f, drop, 20) + 0.6 * decay(f, a2, 10);
  return (
    <>
      <Exposure v={1.05 + 0.25 * decay(f, drop, 10)} />
      <Bg c="#0E0B08" /><Fog c="#1C140A" near={20} far={160} />
      <Cam pos={pos} target={tgt} fov={lerp(54, 46, up)} roll={lerp(-0.07, 0, up)} />
      <Lights dir={[8, 18, 12]} keyColor="#FFD58A" keyI={1.6 * flood} fill="#5A6E8C" fillI={0.35} rim={[-10, 6, -12]} rimColor="#FFB33B" rimI={2.5} amb={0.08} shadowSize={20} target={[0, 0, -100]} />
      <City clear={[0, -100, 24]} windowLevel={(b) => Math.min(3, 0.6 + 2.2 * clamp01((t - Math.abs(b.z + 100) * 0.25) / 6) + 0.8 * decay(f, a2, 12))} heroWindow={1} lamps={false} />
      <group position={[0, 0, -100]}>
        <Hatch open={1 + 0.06 * spring(f, drop, { freq: 0.5, decay: 6 })} />
        <group position={[0, riseY, 0]}>
          <FitType text="#1" safeY={0.7} size={4.6} depth={1.4} color="#F6E7C4" emissive="#FFC85A" emissiveIntensity={0.25 + 0.6 * decay(f, drop, 14)} metalness={0.55} roughness={0.25} />
        </group>
        <pointLight position={[0, 4.5, 4]} color="#FFD27A" intensity={120 * flood} distance={30} />
        <pointLight position={[0, 3, -4]} color="#FFB33B" intensity={200 * flood} distance={30} />
        <Glow position={[0, 4, -2]} size={22} color="#FFC060" opacity={0.55 * Math.min(1, flood / 2)} />
        <group position={[0, 9, -6]}><Beam length={14} radius={6} intensity={0.12 * flood} rotation={[Math.PI, 0, 0]} /></group>
        <ShockRing t={t} speed={0.9} max={60} position={[0, 0.05, 0]} />
        <ShockRing t={f - a2} speed={0.7} max={40} position={[0, 0.05, 0]} color="#FFC060" />
      </group>
    </>
  );
}

// ── J: fly back over the city to the opening tower's window ──
function ShotFlyBack({ f, M }) {
  const back = M("J.back"), win = M("J.window");
  const p = clamp01((f - back) / (win - back));
  const w = HERO.win;
  const pos = mix3([6, 12, -88], [w[0] + 0.5, w[1], w[2]], E.inHard(p));
  const mid = mix3([0, 16, -80], [10, 15, -64], E.out(Math.min(1, p * 1.3)));
  const pp = p < 0.5 ? mix3([6, 12, -88], mid, E.out(p * 2)) : mix3(mid, [w[0] + 0.5, w[1], w[2]], E.inHard((p - 0.5) * 2));
  return (
    <>
      <Exposure v={1.35} />
      <Bg c="#24344A" /><Fog c="#3A4C66" near={30} far={210} />
      <Sky stops={[[0, "#14203A"], [0.42, "#3E5578"], [0.5, "#E39A5C"], [0.56, "#6A5A60"], [1, "#1A1E26"]]} />
      <Cam pos={pp} target={mix3([0, 6, -100], w, E.out(p))} fov={lerp(50, 70, E.inHard(p))} roll={lerp(0.1, 0, p)} />
      <Lights dir={[18, 30, 10]} keyColor="#C4D4EE" keyI={1.7} fill="#7090C0" fillI={0.6} rim={[-12, 10, -60]} rimColor="#FFB060" rimI={1.3} amb={0.18} shadowSize={40} target={[0, 0, -70]} />
      <City clear={[0, -100, 24]} windowLevel={() => 1.2} heroWindow={1.6} />
      <group position={[0, 0, -100]}><Hatch open={1} /><group position={[0, 2.55, 0]}><Type3D text="#1" size={4.6} depth={1.4} color="#F6E7C4" emissive="#FFC85A" emissiveIntensity={0.25} metalness={0.55} roughness={0.25} /></group><pointLight position={[0, 4.5, 4]} color="#FFD27A" intensity={60} distance={30} /></group>
    </>
  );
}

// ───────────── 2D layers: grade, typography, credits, diagnostics ─────────────
function Grade({ f, M, S }) {
  const flashes = [M("A.crash"), M("C.boom"), M("D.slam"), M("I.drop"), M("J.through")];
  const fl = Math.max(...flashes.map((x) => decay(f, x, 3.5)));
  const closing = S.id === "H" ? clamp01((f - M("H.up4")) / (M("I.drop") - M("H.up4"))) : 0;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse ${lerp(80, 38, closing)}% ${lerp(62, 30, closing)}% at 50% 46%, rgba(0,0,0,0) 55%, rgba(0,0,0,${0.55 + 0.4 * closing}) 100%)` }} />
      {fl > 0.02 ? <AbsoluteFill style={{ background: S.id === "I" ? "#FFD58A" : "#FFF3E0", opacity: fl * 0.75, mixBlendMode: "screen" }} /> : null}
      <AbsoluteFill style={{ mixBlendMode: "overlay", opacity: 0.1 }}>
        <svg width="1080" height="1920"><filter id="gr"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={f % 7} /></filter><rect width="1080" height="1920" filter="url(#gr)" /></svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

const shadowTxt = "0 0 3px rgba(5,7,9,.95), 0 8px 30px rgba(5,7,9,.75)";
function Word({ text, at, f, x, y, size, color = P.bone, align = "left", font = "Anton", weight, push = 0, track = "0.01em" }) {
  if (f < at) return null;
  const t = f - at;
  // impact-driven reveal: arrives oversized and settles in 5 frames (no fade: sharp on the hit)
  const s = 1 + 0.22 * Math.exp(-t / 2.2);
  return (
    <div style={{ position: "absolute", left: align === "center" ? 0 : x, width: align === "center" ? 1080 : undefined, top: y, textAlign: align, transform: `translateX(${push}px) scale(${s})`, transformOrigin: align === "center" ? "50% 50%" : "0% 50%", fontFamily: font, fontWeight: weight, fontSize: size, lineHeight: 1.0, letterSpacing: track, color, textShadow: shadowTxt, whiteSpace: "nowrap" }}>{text}</div>
  );
}
function Letters({ text, from, step, f, y, size, color = P.bone }) {
  // staggered letter slams, centred
  return (
    <div style={{ position: "absolute", left: 0, width: 1080, top: y, textAlign: "center", fontFamily: "Anton", fontSize: size, lineHeight: 1, color, textShadow: shadowTxt, whiteSpace: "nowrap" }}>
      {text.split("").map((ch, i) => {
        const at = from + i * step, t = f - at;
        return <span key={i} style={{ display: "inline-block", visibility: t >= 0 ? "visible" : "hidden", transform: `translateY(${t >= 0 ? -30 * Math.exp(-t / 2) : 0}px)` }}>{ch === " " ? "\u00A0" : ch}</span>;
      })}
    </div>
  );
}
function Tag({ text, f, from, to, x = 90, y = 210, color = P.amber }) {
  if (f < from || f >= to) return null;
  return <div style={{ position: "absolute", left: x, top: y, padding: "8px 16px 6px", background: "rgba(11,16,20,0.78)", borderLeft: `6px solid ${color}`, fontFamily: "Anton", fontSize: 54, letterSpacing: "0.06em", color }}>{text}</div>;
}
function Overlay({ f, M, plan }) {
  const c = plan.copy;
  const out = [];
  // A: the game is named on the first hit, before anything else, and stays named in the corner
  if (f < M("A.crash")) {
    out.push(<Word key="a0" text="DEFILADE" at={M("A.tank")} f={f} align="center" y={250} size={176} color={P.amber} track="0.04em" />);
    out.push(<Word key="a1" text="THIS GAME" at={M("A.whip")} f={f} align="center" y={860} size={190} />);
    out.push(<Word key="a0b" text="EARLY ACCESS ON STEAM" at={M("A.tank") + 8} f={f} align="center" y={448} size={46} font="Inter" weight={700} track="0.12em" />);
  }
  out.push(<Tag key="name" text="DEFILADE" f={f} from={M("A.crash")} to={M("G.field")} y={110} color={P.bone} />);
  // B: the question builds word by word in the lower third
  if (f >= M("B.fly") && f < M("C.text") + 18) {
    out.push(<Word key="b1" text="HERE’S WHAT" at={M("B.fly")} f={f} x={90} y={1020} size={108} />);
    out.push(<Word key="b2" text="THEY USED" at={M("B.w2")} f={f} x={90} y={1132} size={108} />);
    out.push(<Word key="b3" text="IT FOR." at={M("B.w3")} f={f} x={90} y={1244} size={108} color={P.amber} />);
  }
  // C: attribution tag throughout; BUILDINGS letters slam in; SOME EFFECTS gets shoved by the shock
  out.push(<Tag key="tag" text={c.C0} f={f} from={M("C.text") - 12} to={M("C.smoke")} />);
  if (f >= M("C.fold") && f < M("C.boom")) out.push(<Letters key="bld" text={c.C2} from={M("C.fold")} step={2} f={f} y={1290} size={150} />);
  if (f >= M("C.boom") && f < M("C.smoke") + 20) {
    const t = f - M("C.boom");
    const shove = 90 * Math.exp(-t / 6) * Math.sin(t * 0.5 + 0.6);
    out.push(<div key="fx" style={{ position: "absolute", left: 0, width: 1080, top: 1280, textAlign: "center", transform: `translate(${shove}px, ${-0.5 * shove}px) skewX(${-shove * 0.08}deg) scale(${1 + 0.25 * Math.exp(-t / 3)})`, fontFamily: "Anton", fontSize: 150, color: P.bone, textShadow: shadowTxt }}>{c.C3}</div>);
  }
  // D
  if (f >= M("D.keep") && f < M("E.boot") - 16) {
    out.push(<Word key="d1" text="BUT KEEP" at={M("D.keep")} f={f} align="center" y={300} size={140} />);
    out.push(<Word key="d2" text="READING." at={M("D.keep") + 4} f={f} align="center" y={440} size={140} color={P.amber} />);
  }
  // E4
  if (f >= M("E.formation") && f < M("F.vocal")) out.push(<Word key="hm" text="PER THE DEVELOPER" at={M("E.formation") + 6} f={f} align="center" y={300} size={56} font="Anton" color={P.bone} track="0.08em" />);
  if (f >= M("E.formation") && f < M("F.vocal")) out.push(<Word key="svw" text="SOLDIERS  ·  VEHICLES  ·  WEAPONS" at={M("E.formation")} f={f} align="center" y={372} size={44} font="Inter" weight={700} color={P.amber} track="0.08em" />);
  // F: the statement builds around the runner
  if (f >= M("F.vocal") && f < M("F.pass") + 30) {
    out.push(<Word key="f1" text="ABOUT 99%" at={M("F.vocal")} f={f} align="center" y={250} size={132} color={P.amber} />);
    out.push(<Word key="f2" text="OF THE ANIMATIONS" at={M("F.points")} f={f} x={90} y={400} size={84} />);
    out.push(<Word key="f3" text="CAME FROM HUMAN" at={M("F.rig")} f={f} x={90} y={1260} size={96} />);
    out.push(<Word key="f4" text="MOTION CAPTURE." at={M("F.mesh")} f={f} x={90} y={1366} size={96} color={P.amber} />);
  }
  // H + I: chart heading stays; DEFILADE under the monument
  if (f >= M("H.start") + 6 && f < M("J.back")) {
    out.push(<Word key="h1" text="STEAM" at={M("H.start") + 6} f={f} align="center" y={232} size={62} color={P.amber} track="0.08em" />);
    out.push(<Word key="h2" text="GLOBAL TOP SELLERS" at={M("H.start") + 10} f={f} align="center" y={306} size={104} />);
  }
  if (f >= M("I.drop") && f < M("J.back")) out.push(<Word key="i2" text="DEFILADE" at={M("I.drop")} f={f} align="center" y={1250} size={150} color={P.amber} />);
  return <AbsoluteFill style={{ pointerEvents: "none" }}>{out}</AbsoluteFill>;
}

function Credits({ f, M, plan }) {
  const c = plan.credits.find((x) => f >= M(x.from) && f < M(x.to));
  if (!c) return null;
  const emph = c.from === "I.drop" ? decay(f, M("I.acc4"), 12) : 0;
  // wrap at the " / " separators so no credit ever runs past the frame edge (max ~36 chars a line)
  const lines = [];
  for (const part of c.text.split(/\s+\/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && (last + "  /  " + part).length <= 36) lines[lines.length - 1] = last + "  /  " + part;
    else lines.push(part);
  }
  return (
    <div style={{ position: "absolute", left: 0, width: 1080, top: 1478, textAlign: "center" }}>
      <span style={{ display: "inline-block", padding: "10px 20px", background: `rgba(8,10,12,${0.75 + 0.2 * emph})`, borderRadius: 6, fontFamily: "Inter", fontWeight: 700, fontSize: 36, letterSpacing: "0.05em", lineHeight: 1.3, maxWidth: 1000, color: P.bone, whiteSpace: "pre", transform: `scale(${1 + 0.06 * emph})`, outline: emph > 0.05 ? `3px solid rgba(255,179,59,${emph})` : "none" }}>{lines.join("\n")}</span>
    </div>
  );
}

// Diagnostic overlay: moments, percussion lanes and the frame counter, for timing review.
function Diagnostics({ f, plan }) {
  const near = Object.entries(plan.moments).filter(([, m]) => Math.abs(m.frame - f) <= 2);
  const lane = (frames, color, y) => {
    const hit = frames.find((x) => f >= x && f < x + 3);
    return <div style={{ position: "absolute", right: 30, top: y, width: 40, height: 40, borderRadius: 20, background: hit != null ? color : "#222" }} />;
  };
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {lane(plan.lanes.kick, "#FF5A3C", 40)}{lane(plan.lanes.snare, "#FFE14D", 90)}{lane(plan.lanes.hat, "#6CE0FF", 140)}{lane(plan.lanes.bass, "#B07CFF", 190)}
      <div style={{ position: "absolute", right: 80, top: 44, color: "#ccc", fontFamily: "monospace", fontSize: 24, lineHeight: "50px", textAlign: "right" }}>kick<br />snare<br />hat<br />bass</div>
      {near.map(([k, m]) => <div key={k} style={{ position: "absolute", left: 30, top: 30, padding: 12, background: m.frame === f ? "#FF00AA" : "#552244", color: "#fff", fontFamily: "monospace", fontSize: 30 }}>{k} @{m.frame} {m.type} {m.frame === f ? "◀ IMPACT" : ""}</div>)}
      <div style={{ position: "absolute", left: 30, bottom: 30, color: "#0f0", fontFamily: "monospace", fontSize: 30, background: "rgba(0,0,0,.6)", padding: 8 }}>f{f} · {(plan.excerpt.startSeconds + f / plan.fps).toFixed(3)}s · low {"█".repeat(Math.round(plan.bands.low[f] * 12))}</div>
    </AbsoluteFill>
  );
}
