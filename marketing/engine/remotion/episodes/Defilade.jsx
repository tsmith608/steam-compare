// Episode 1: "Defilade | Dealbreaker?"
// Every time comes from episode-plan.json (src/episode.mjs): plan.beatFrames[b] is the frame of
// editorial beat b on the chosen song. Copy and credits are fixed screen layers; only the world moves.
// One amber square stays at SQ through marker → window → cursor → scanner → highlight → aperture.
import { AbsoluteFill, Audio, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { loadFont } from "@remotion/fonts";
import { useEffect, useState } from "react";
import { clamp01, ease, impulse, pulseLevel, rand, ramp } from "../lib.jsx";

const fonts = Promise.all([
  loadFont({ family: "Anton", url: staticFile("fonts/Anton.woff2"), weight: "400" }),
  loadFont({ family: "Inter", url: staticFile("fonts/Inter-500.woff2"), weight: "500" }),
  loadFont({ family: "Inter", url: staticFile("fonts/Inter-700.woff2"), weight: "700" }),
]);

const C = { ink: "#0B1014", bone: "#F2EFE5", amber: "#FFB33B", dust: "#D9772B" };
const SQ = { x: 540, y: 820, s: 132 };
const SAFE = { l: 90, r: 950, t: 180, b: 1540 };
const LEAD = 6; // physical moves arrive this many frames early so contact lands on the beat

// The real disclosure text from the game's Steam page (captured Dec 21, 2026), set as the document.
const DISCLOSURE_AI = ["In-game text, buildings and some fx, art and", "animations were made or translated with the", "help of AI tools."];
const DISCLOSURE_HUMAN = ["The soldier models are all human made", "including the vehicles, all sounds and weapons", "and the voices are real people and the music", "is composed and performed by me. Also about", "99% of all animations was made from real", "mocap human performances."];

const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

export function Defilade({ plan }) {
  const [h] = useState(() => delayRender("fonts"));
  useEffect(() => { fonts.then(() => continueRender(h)); }, [h]);
  const f = useCurrentFrame();
  if (!plan) return <AbsoluteFill style={{ background: C.ink }} />;
  const B = plan.beatFrames;
  const startTrim = Math.round(plan.excerpt.startSeconds * plan.fps);
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      <Audio src={staticFile("master.wav")} trimBefore={startTrim} trimAfter={startTrim + plan.excerpt.frames} />
      <World f={f} B={B} plan={plan} />
      <Vignette />
      <Scrim f={f} B={B} />
      <Copy f={f} plan={plan} />
      <Credits f={f} plan={plan} />
      <Grain f={f} />
      {plan.debug ? <Debug f={f} B={B} /> : null}
    </AbsoluteFill>
  );
}

// ───────────────────────────── world ─────────────────────────────
function World({ f, B, plan }) {
  const breathe = pulseLevel(f, plan.pulses, 10);
  let scene;
  if (f < B[4]) scene = <CityOpen f={f} B={B} />;
  else if (f < B[8]) scene = <DocumentShot f={f} B={B} />;
  else if (f < B[10]) scene = <Scanner f={f} B={B} />;
  else if (f < B[14]) scene = <CityFold f={f} B={B} />;
  else if (f < B[18]) scene = <PaperPool f={f} B={B} />;
  else if (f < B[25]) scene = <Workbench f={f} B={B} />;
  else if (f < B[32]) scene = <Mocap f={f} B={B} />;
  else if (f < B[48]) scene = <MapToChart f={f} B={B} />;
  else scene = <WindowEnd f={f} B={B} plan={plan} />;
  // Beat breathing is light, never position: the type stays still and the world glows with the bass.
  return <AbsoluteFill style={{ filter: `brightness(${1 + 0.07 * breathe})` }}>{scene}</AbsoluteFill>;
}

// ── miniature city (projected boxes in SVG) ──
const CELL = 100, STREET = 26;
function cityBlocks() {
  const out = [];
  for (let gx = -6; gx <= 6; gx++) for (let gy = -7; gy <= 6; gy++) {
    if (gy === 2) continue; // the canal row
    const x0 = gx * CELL + STREET / 2, y0 = gy * CELL + STREET / 2, w = CELL - STREET;
    const target = gx === 0 && gy === 0;
    const split = !target && rand(gx * 31 + 7, gy * 17 + 3) > 0.55;
    const hh = (k) => (target ? 46 : 18 + Math.floor(rand(gx * 13 + k, gy * 29 + 5) * 42));
    if (split) {
      out.push({ x: x0, y: y0, w, d: w * 0.48, h: hh(1), id: `${gx},${gy},a` });
      out.push({ x: x0, y: y0 + w * 0.52, w, d: w * 0.48, h: hh(2), id: `${gx},${gy},b` });
    } else out.push({ x: x0, y: y0, w, d: w, h: hh(0), id: `${gx},${gy}`, target });
  }
  return out;
}
const BLOCKS = cityBlocks();
const TARGET = BLOCKS.find((b) => b.target);
const TARGET_ROOF = [TARGET.x + TARGET.w / 2, TARGET.y + TARGET.d / 2, TARGET.h];
// The lit window sits on the target's south face (the face toward the viewer at the default yaw).
const TARGET_WINDOW = [TARGET.x + TARGET.w * 0.5, TARGET.y + TARGET.d, TARGET.h * 0.55];

function makeProj(cam) {
  const yaw = (cam.yaw * Math.PI) / 180, pitch = (cam.pitch * Math.PI) / 180;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const raw = (x, y, z) => {
    const X = x * cy - y * sy, Y = x * sy + y * cy;
    return [X * cam.zoom, (Y * sp - z * cp) * cam.zoom, Y];
  };
  const a = raw(...cam.look);
  const p = (x, y, z) => { const r = raw(x, y, z); return [r[0] - a[0] + cam.at[0], r[1] - a[1] + cam.at[1], r[2]]; };
  return { p, yaw, pitch };
}
const pts = (arr) => arr.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" ");

function City({ cam, light = 1, flood = 0, dustAt = null, f = 0, glowTarget = 0, windowLit = 1 }) {
  const { p } = makeProj(cam);
  const faces = [];
  const shadows = [];
  const sun = [0.55, 0.32]; // shadow direction on the ground per unit height
  for (const b of BLOCKS) {
    const { x, y, w, d, h } = b;
    shadows.push(pts([p(x, y, 0), p(x + w, y, 0), p(x + w + h * sun[0], y + h * sun[1], 0), p(x + w + h * sun[0], y + d + h * sun[1], 0), p(x + h * sun[0], y + d + h * sun[1], 0), p(x, y + d, 0)]));
    const c = [p(x, y, 0), p(x + w, y, 0), p(x + w, y + d, 0), p(x, y + d, 0)];
    const t = [p(x, y, h), p(x + w, y, h), p(x + w, y + d, h), p(x, y + d, h)];
    const sides = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([i, j]) => {
      const nx = [0, 1, 0, -1][i], ny = [-1, 0, 1, 0][i];
      const facing = makeFacing(cam, nx, ny);
      return { poly: [c[i], c[j], t[j], t[i]], facing, shade: [0.5, 0.34, 0.42, 0.28][i] };
    });
    const depth = (c[0][2] + c[2][2]) / 2;
    faces.push({ b, depth, sides: sides.filter((s) => s.facing > 0.02), top: t });
  }
  faces.sort((m, n) => m.depth - n.depth);
  const roof = (b) => (b.target ? lerp(0.78, 1, glowTarget) : 0.62 + rand(b.x, b.y) * 0.18);
  const sand = (k) => `rgb(${Math.round(201 * k * light)},${Math.round(180 * k * light)},${Math.round(138 * k * light)})`;
  // Canal and bridge.
  const canal = pts([p(-700, 2 * CELL + 6, -2), p(700, 2 * CELL + 6, -2), p(700, 3 * CELL - 6, -2), p(-700, 3 * CELL - 6, -2)]);
  const bridge = [p(-24, 2 * CELL - 4, 8), p(24, 2 * CELL - 4, 8), p(24, 3 * CELL + 4, 8), p(-24, 3 * CELL + 4, 8)];
  const win = p(...TARGET_WINDOW);
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      <defs>
        <radialGradient id="flood" cx="50%" cy="42%" r="60%"><stop offset="0" stopColor="#FFE2A8" stopOpacity={0.85 * flood} /><stop offset="0.5" stopColor={C.amber} stopOpacity={0.35 * flood} /><stop offset="1" stopColor={C.amber} stopOpacity="0" /></radialGradient>
        <filter id="soft"><feGaussianBlur stdDeviation="6" /></filter>
      </defs>
      <rect width="1080" height="1920" fill={`rgb(${Math.round(16 * light)},${Math.round(18 * light)},${Math.round(21 * light)})`} />
      <polygon points={canal} fill="#0A1A24" />
      {[0, 1, 2, 3, 4, 5].map((i) => { const q = p(-600 + i * 230 + ((f * 0.6) % 230), 2.5 * CELL, -1); return <ellipse key={i} cx={q[0]} cy={q[1]} rx={22 * cam.zoom} ry={3} fill="#5F7C8C" opacity={0.25 * light} />; })}
      <g opacity={0.55} filter="url(#soft)">{shadows.map((s, i) => <polygon key={i} points={s} fill="#000" />)}</g>
      <polygon points={pts(bridge)} fill={sand(0.5)} />
      <polygon points={pts([bridge[3], bridge[2], p(24, 3 * CELL + 4, 0), p(-24, 3 * CELL + 4, 0)])} fill={sand(0.3)} />
      {faces.map(({ b, sides, top }) => (
        <g key={b.id}>
          {sides.map((s, i) => <polygon key={i} points={pts(s.poly)} fill={sand(s.shade)} />)}
          {/* contact line: occlusion where the wall meets the ground */}
          {sides.map((s, i) => <polyline key={`o${i}`} points={pts([s.poly[0], s.poly[1]])} stroke="#000" strokeOpacity="0.55" strokeWidth={3} fill="none" />)}
          <polygon points={pts(top)} fill={sand(roof(b))} />
          <polygon points={pts(top)} fill="none" stroke={sand(0.95)} strokeOpacity="0.45" strokeWidth="1.6" />
          <polygon points={pts(top.map((q) => mix(q, mix(top[0], top[2], 0.5), 0.14)))} fill={sand(roof(b) * 0.9)} />
          {rand(b.x + 9, b.y + 2) > 0.5 && !b.target ? <polygon points={pts([0, 1, 2, 3].map((k) => { const ux = [0.3, 0.45, 0.45, 0.3][k], uy = [0.3, 0.3, 0.45, 0.45][k]; return p(b.x + b.w * ux, b.y + b.d * uy, b.h + 6); }))} fill={sand(0.95)} /> : null}
          {!b.target && rand(b.x + 3, b.y) > 0.72 && sides[0] ? <Window poly={sides[0].poly} u={0.3 + rand(b.x, 9) * 0.4} v={0.5} size={0.12} on={0.55 * light} /> : null}
        </g>
      ))}
      <circle cx={win[0]} cy={win[1]} r={10 * cam.zoom} fill={C.amber} opacity={0.25 * windowLit} filter="url(#soft)" />
      <rect x={win[0] - 6 * cam.zoom} y={win[1] - 6 * cam.zoom} width={12 * cam.zoom} height={12 * cam.zoom} fill={C.amber} opacity={windowLit} />
      {dustAt}
      <rect width="1080" height="1920" fill="url(#flood)" style={{ mixBlendMode: "screen" }} />
    </svg>
  );
}
function makeFacing(cam, nx, ny) {
  const yaw = (cam.yaw * Math.PI) / 180;
  return nx * Math.sin(yaw) + ny * Math.cos(yaw); // rotated Y of the normal: >0 faces the viewer
}
function Window({ poly, u, v, size, on }) {
  const at = (uu, vv) => { const b0 = mix(poly[0], poly[1], uu), t0 = mix(poly[3], poly[2], uu); return mix(b0, t0, vv); };
  const q = [at(u - size / 2, v - size), at(u + size / 2, v - size), at(u + size / 2, v + size), at(u - size / 2, v + size)];
  return <polygon points={pts(q)} fill={C.amber} opacity={on} />;
}

function Searchlight({ f, from, to, a, b, y = 760 }) {
  const t = ramp(f, a, b, ease.inOut);
  const x = lerp(from, to, t);
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, mixBlendMode: "screen" }}>
      <defs><radialGradient id="sl"><stop offset="0" stopColor="#CFE3FF" stopOpacity="0.55" /><stop offset="1" stopColor="#CFE3FF" stopOpacity="0" /></radialGradient>
        <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#CFE3FF" stopOpacity="0" /><stop offset="1" stopColor="#CFE3FF" stopOpacity="0.16" /></linearGradient></defs>
      <polygon points={`${x - 30},${-40} ${x + 30},${-40} ${x + 190},${y} ${x - 190},${y}`} fill="url(#beam)" />
      <ellipse cx={x} cy={y} rx="210" ry="120" fill="url(#sl)" />
    </svg>
  );
}

function Dust({ f, n = 40, seed = 3, color = C.bone, opacity = 0.5, area = [0, 0, 1080, 1920] }) {
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      {Array.from({ length: n }, (_, i) => {
        const x = area[0] + ((rand(seed, i) * area[2] + f * (0.3 + rand(seed + 1, i) * 0.9)) % area[2]);
        const y = area[1] + ((rand(seed + 2, i) * area[3] - f * (0.2 + rand(seed + 3, i) * 0.5) + area[3] * 10) % area[3]);
        return <circle key={i} cx={x} cy={y} r={1 + rand(seed + 4, i) * 2.2} fill={color} opacity={opacity * (0.3 + 0.7 * rand(seed + 5, i))} />;
      })}
    </svg>
  );
}

// The square in its marker form: thin outline with corner ticks.
function Marker({ size = SQ.s, x = SQ.x, y = SQ.y, opacity = 1, fill = 0, glow = 0.6 }) {
  const s = size, l = Math.max(10, s * 0.22);
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      <rect x={x - s / 2 - 14} y={y - s / 2 - 14} width={s + 28} height={s + 28} fill="none" stroke={C.amber} strokeWidth="10" opacity={0.18 * glow * opacity} style={{ filter: "blur(8px)" }} />
      <rect x={x - s / 2} y={y - s / 2} width={s} height={s} fill={C.amber} fillOpacity={fill * opacity} stroke={C.amber} strokeWidth="5" opacity={opacity} />
      {[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy], i) => (
        <path key={i} d={`M ${x + sx * (s / 2 + 12)} ${y + sy * (s / 2 + 12 - l)} L ${x + sx * (s / 2 + 12)} ${y + sy * (s / 2 + 12)} L ${x + sx * (s / 2 + 12 - l)} ${y + sy * (s / 2 + 12)}`} stroke={C.amber} strokeWidth="4" fill="none" opacity={opacity * 0.9} />
      ))}
    </svg>
  );
}

// B0–B4: above the city at night, searchlight, the square snaps round the target, glide to its window.
function CityOpen({ f, B }) {
  const glide = ramp(f, B[2], B[4], ease.inOut);
  const look = mix(TARGET_ROOF, TARGET_WINDOW, glide);
  const cam = { yaw: 38 + f * 0.035, pitch: lerp(48, 30, glide), zoom: lerp(2.2, 11, ease.in(glide)), look, at: [SQ.x, SQ.y] };
  const snap = ramp(f, 0, 7, ease.out);
  const stop = ramp(f, B[1] - 4, B[1] + 6, ease.out);
  const markerOpacity = 1 - ramp(f, B[4] - 14, B[4] - 4);
  return (
    <AbsoluteFill>
      <City cam={cam} f={f} light={0.62} glowTarget={stop} />
      <Searchlight f={f} from={150} to={SQ.x} a={-20} b={B[1]} y={SQ.y + 30} />
      <Dust f={f} n={46} seed={5} opacity={0.35} />
      <Marker size={SQ.s * lerp(1.7, 1, snap)} opacity={markerOpacity} />
      {/* the window arrives filling the square exactly at the cut */}
      <Marker size={SQ.s} opacity={ramp(f, B[4] - 10, B[4] - 2)} fill={1} glow={1} />
    </AbsoluteFill>
  );
}

function Paper({ children, tone = 0.09, scale = 1, dy = 0 }) {
  const v = Math.round(255 * tone);
  return (
    <AbsoluteFill style={{ background: `rgb(${v},${v + 3},${v + 6})`, transform: `translateY(${dy}px) scale(${scale})`, transformOrigin: `${SQ.x}px ${SQ.y}px` }}>
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="3" seed="4" /><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.06 0" /></filter>
        <rect width="1080" height="1920" filter="url(#paper)" />
      </svg>
      {children}
    </AbsoluteFill>
  );
}
const docText = (lines, { x = 150, y, size = 34, color = C.bone, opacity = 0.42 }) => lines.map((l, i) => (
  <div key={i} style={{ position: "absolute", left: x, top: y + i * size * 1.5, fontFamily: "Inter", fontWeight: 500, fontSize: size, color, opacity, whiteSpace: "nowrap" }}>{l}</div>
));

// B4–B8: the window is now the document cursor. Same direction of travel: slow push in.
function DocumentShot({ f, B }) {
  const push = ramp(f, B[4], B[8], ease.inOut);
  const cursorW = lerp(SQ.s, 30, ramp(f, B[4], B[4] + 9, ease.out));
  const under = ramp(f, B[5], B[8] - 2, ease.inOut);
  return (
    <Paper scale={lerp(1, 1.08, push)}>
      {docText(DISCLOSURE_AI, { y: SQ.y + 120, opacity: 0.32 })}
      <div style={{ position: "absolute", left: 150, top: SQ.y - 240, fontFamily: "Inter", fontWeight: 700, fontSize: 30, letterSpacing: "0.14em", color: C.bone, opacity: 0.45 }}>AI GENERATED CONTENT DISCLOSURE</div>
      <div style={{ position: "absolute", left: SQ.x - cursorW / 2, top: SQ.y - SQ.s / 2, width: cursorW, height: SQ.s, background: C.amber, boxShadow: `0 0 40px ${C.amber}88` }} />
      <div style={{ position: "absolute", left: SQ.x + 30, top: SQ.y + SQ.s / 2 + 18, height: 6, width: under * (1080 - SQ.x - 30), background: C.amber }} />
    </Paper>
  );
}

// B8–B10: the underline becomes printed type sliding through a scanner at the square.
function Scanner({ f, B }) {
  const line = "IN-GAME TEXT, BUILDINGS AND SOME FX, ART AND ANIMATIONS WERE MADE OR TRANSLATED WITH THE HELP OF AI TOOLS.";
  const x = 1080 - (f - B[8]) * 34;
  return (
    <Paper tone={0.06}>
      {docText(DISCLOSURE_AI, { y: SQ.y + 160, opacity: 0.18 })}
      <div style={{ position: "absolute", left: x, top: SQ.y - 22, fontFamily: "Inter", fontWeight: 700, fontSize: 40, color: C.bone, opacity: 0.55, whiteSpace: "nowrap", letterSpacing: "0.04em" }}>{line}</div>
      <div style={{ position: "absolute", left: SQ.x - SQ.s / 2, top: SQ.y - SQ.s / 2, width: SQ.s, height: SQ.s, overflow: "hidden", border: `5px solid ${C.amber}`, boxSizing: "border-box", background: "#1a1408" }}>
        <div style={{ position: "absolute", left: x - (SQ.x - SQ.s / 2), top: SQ.s / 2 - 27, fontFamily: "Inter", fontWeight: 700, fontSize: 40, color: C.amber, whiteSpace: "nowrap", letterSpacing: "0.04em" }}>{line}</div>
        <div style={{ position: "absolute", left: SQ.s / 2 - 3, top: 0, width: 6, height: SQ.s, background: "#FFE7B8", boxShadow: `0 0 24px ${C.amber}` }} />
      </div>
      <div style={{ position: "absolute", left: SQ.x - 3, top: SQ.y - 300, width: 6, height: 600, background: `linear-gradient(transparent, ${C.amber}55, transparent)` }} />
    </Paper>
  );
}

// B10–B14: printed letterforms fold up into the block; B12 an orange dust impact behind the roof.
function CityFold({ f, B }) {
  const t = f - B[10];
  const cam = { yaw: 40 + f * 0.02, pitch: 46, zoom: 3.1 + t * 0.004, look: TARGET_ROOF, at: [SQ.x, SQ.y] };
  const fold = ramp(f, B[10], B[10] + 14, ease.out);
  const hitAt = B[12];
  const bloom = f >= hitAt - LEAD ? 1 - Math.exp(-(f - (hitAt - LEAD)) / 5) : 0;
  const fade = f >= hitAt ? Math.exp(-(f - hitAt) / 28) : 1;
  // the shock front reaches the square's edge exactly on the hit
  const ringR = f < hitAt - LEAD ? 0 : (SQ.s * 0.72) * ((f - (hitAt - LEAD)) / LEAD) ** 0.9;
  const dust = f >= hitAt - LEAD ? (
    <g>
      <circle cx={SQ.x + 40} cy={SQ.y - 90} r={60 + 240 * bloom} fill={C.dust} opacity={0.42 * fade} style={{ filter: "blur(30px)" }} />
      <circle cx={SQ.x - 60} cy={SQ.y - 40} r={40 + 160 * bloom} fill="#B8551E" opacity={0.35 * fade} style={{ filter: "blur(22px)" }} />
      <circle cx={SQ.x} cy={SQ.y} r={ringR} fill="none" stroke="#FFD08A" strokeWidth={6} opacity={0.8 * fade} />
      {Array.from({ length: 26 }, (_, i) => {
        const a = rand(12, i) * Math.PI * 2, d = (40 + rand(13, i) * 380) * bloom;
        return <circle key={i} cx={SQ.x + Math.cos(a) * d} cy={SQ.y - 60 + Math.sin(a) * d * 0.6 - d * 0.2} r={2 + rand(14, i) * 5} fill={C.dust} opacity={0.8 * fade} />;
      })}
    </g>
  ) : null;
  return (
    <AbsoluteFill>
      <City cam={cam} f={f} light={0.66} glowTarget={1} dustAt={dust} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        {Array.from({ length: 18 }, (_, i) => {
          const sx = 120 + i * 48, sy = SQ.y;
          const ex = SQ.x - 50 + (i % 6) * 20, ey = SQ.y - 30 + Math.floor(i / 6) * 22;
          return <rect key={i} x={lerp(sx, ex, fold)} y={lerp(sy, ey, fold)} width={lerp(30, 14, fold)} height={lerp(36, 8, fold) * (1 - fold * 0.5)} fill={C.bone} opacity={(1 - fold) * 0.8} />;
        })}
      </svg>
      <Dust f={f} n={30} seed={8} opacity={0.3} />
      <Marker />
    </AbsoluteFill>
  );
}

// B14–B18: the dust ring becomes a pool of light on paper; B16 near black, a second paragraph slides in.
function PaperPool({ f, B }) {
  const open = ramp(f, B[14], B[14] + 10, ease.out);
  const dark = ramp(f, B[16] - 4, B[16] + 6, ease.out);
  const slide = ramp(f, B[16] - LEAD, B[16] + 10, ease.out);
  const r = lerp(SQ.s * 0.72, 360, open) - dark * 40;
  const rise = ramp(f, B[18] - 12, B[18], ease.in); // camera starts rising toward the bench
  // "human made" sits exactly in the square once the paragraph lands
  return (
    <AbsoluteFill style={{ background: "#020304", transform: `translateY(${-rise * 520}px)` }}>
      <Paper tone={lerp(0.12, 0.02, dark)}>
        <div style={{ position: "absolute", inset: 0, background: `radial-gradient(circle ${r}px at ${SQ.x}px ${SQ.y}px, rgba(255,226,170,0.34), rgba(255,200,120,0.12) 70%, rgba(0,0,0,${0.55 + 0.4 * dark}) 100%)` }} />
        {docText(DISCLOSURE_AI, { y: SQ.y + 230, opacity: 0.22 * (1 - dark) })}
        <div style={{ position: "absolute", left: 0, top: 0, transform: `translateX(${(1 - slide) * 700}px)`, opacity: slide }}>
          {DISCLOSURE_HUMAN.map((l, i) => (
            <div key={i} style={{ position: "absolute", left: 0, width: 1080, textAlign: "center", top: SQ.y - 26 + (i - 0) * 52, fontFamily: "Inter", fontWeight: 500, fontSize: 34, color: C.bone, opacity: 0.8, whiteSpace: "nowrap" }}>
              {i === 0 ? <>The soldier models are all <span style={{ outline: slide > 0.98 ? `5px solid ${C.amber}` : "none", outlineOffset: 8, color: slide > 0.98 ? C.amber : C.bone }}>human made</span></> : l}
            </div>
          ))}
        </div>
      </Paper>
      {slide <= 0.98 ? <Marker opacity={1 - slide} /> : null}
    </AbsoluteFill>
  );
}

// ── B18–B25: overhead workbench, three recesses; the models seat on the three hits ──
const SLOTS = [{ x: 250, name: "soldier", beat: 21 }, { x: 540, name: "vehicle", beat: 22 }, { x: 830, name: "gear", beat: 23 }];
const SLOT_Y = 960, SLOT_W = 262, SLOT_H = 250;
function Workbench({ f, B }) {
  const rise = 1 - ramp(f, B[18], B[18] + 14, ease.out);
  const orbit = ramp(f, B[24], B[25] + 2, ease.inOut);
  const zoom = lerp(1, 2.5, orbit * orbit);
  const tx = lerp(0, (540 - SLOTS[0].x), orbit);
  return (
    <AbsoluteFill style={{ background: "#070809" }}>
      <AbsoluteFill style={{ transform: `translateY(${rise * 700}px) translateX(${tx * zoom}px) scale(${zoom}) rotate(${-orbit * 6}deg)`, transformOrigin: `${SLOTS[0].x + tx}px ${SLOT_Y}px` }}>
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
          <defs>
            <radialGradient id="lamp" cx="50%" cy="47%" r="55%"><stop offset="0" stopColor="#3A3127" /><stop offset="0.6" stopColor="#1C1915" /><stop offset="1" stopColor="#070809" /></radialGradient>
            <linearGradient id="inset" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#050505" /><stop offset="1" stopColor="#1E1A15" /></linearGradient>
          </defs>
          <rect width="1080" height="1920" fill="url(#lamp)" />
          {Array.from({ length: 40 }, (_, i) => <line key={i} x1={0} x2={1080} y1={600 + i * 22 + rand(2, i) * 6} y2={604 + i * 22} stroke="#000" strokeOpacity={0.08 + rand(3, i) * 0.08} strokeWidth={2} />)}
          <rect x={86} y={SLOT_Y - 185} width={908} height={390} rx={26} fill="#262019" stroke="#3E342A" strokeWidth={3} />
          {SLOTS.map((s) => (
            <g key={s.name}>
              <rect x={s.x - SLOT_W / 2} y={SLOT_Y - SLOT_H / 2} width={SLOT_W} height={SLOT_H} rx={18} fill="url(#inset)" />
              <rect x={s.x - SLOT_W / 2} y={SLOT_Y - SLOT_H / 2} width={SLOT_W} height={10} rx={5} fill="#000" opacity={0.6} />
              <rect x={s.x - SLOT_W / 2} y={SLOT_Y + SLOT_H / 2 - 3} width={SLOT_W} height={3} fill="#4C4034" />
            </g>
          ))}
        </svg>
        {SLOTS.map((s) => <Seated key={s.name} f={f} at={B[s.beat]} slot={s} />)}
      </AbsoluteFill>
      <Dust f={f} n={24} seed={21} color="#FFD9A0" opacity={0.28} />
      <SlotLabels f={f} B={B} fade={orbit} />
    </AbsoluteFill>
  );
}
// A model drops in during the LEAD frames and touches down exactly on its beat. Dry, no bounce.
function Seated({ f, at, slot }) {
  if (f < at - LEAD) return null;
  const t = clamp01((f - (at - LEAD)) / LEAD);
  const drop = (1 - ease.in(t)) * -420;
  const shadow = lerp(0.15, 0.75, t);
  const Model = { soldier: Soldier, vehicle: Truck, gear: Gear }[slot.name];
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      <ellipse cx={slot.x} cy={SLOT_Y + 80} rx={lerp(50, 120, t)} ry={lerp(10, 20, t)} fill="#000" opacity={shadow} style={{ filter: "blur(3px)" }} />
      <g transform={`translate(${slot.x}, ${SLOT_Y + 82 + drop}) scale(1.55)`}><Model /></g>
      {f >= at && f < at + 3 ? <ellipse cx={slot.x} cy={SLOT_Y + 82} rx={130} ry={24} fill="none" stroke="#FFE2B0" strokeOpacity={0.35} strokeWidth={3} /> : null}
    </svg>
  );
}
function SlotLabels({ f, B, fade }) {
  const names = ["SOLDIERS", "VEHICLES", "WEAPONS"];
  return SLOTS.map((s, i) => (f >= B[s.beat] ? (
    <div key={i} style={{ position: "absolute", left: s.x - 150, width: 300, top: SLOT_Y + SLOT_H / 2 + 34, textAlign: "center", fontFamily: "Anton", fontSize: 56, letterSpacing: "0.03em", color: C.bone, opacity: 1 - fade, textShadow: "0 3px 12px rgba(0,0,0,.8)" }}>{names[i]}</div>
  ) : null));
}
// Original, unbranded miniatures. Origin = base contact point.
const OLIVE = "#5E6648", OLIVE_D = "#3E4430", SANDM = "#A8936B", RIM = "#E9C98C";
function Soldier() {
  return (
    <g>
      <rect x={-34} y={-8} width={68} height={10} rx={4} fill="#2A2620" />
      <path d="M -14 -8 L -12 -62 L -2 -62 L -4 -8 Z" fill={OLIVE_D} /><path d="M 4 -8 L 2 -62 L 12 -62 L 14 -8 Z" fill={OLIVE_D} />
      <rect x={-18} y={-14} width={14} height={8} rx={2} fill="#1E1B17" /><rect x={4} y={-14} width={14} height={8} rx={2} fill="#1E1B17" />
      <path d="M -20 -60 L 20 -60 L 17 -118 L -17 -118 Z" fill={OLIVE} />
      <rect x={-19} y={-106} width={38} height={30} rx={4} fill={SANDM} opacity={0.6} />
      <path d="M -17 -114 L -30 -70 L -22 -68 L -12 -104 Z" fill={OLIVE_D} /><path d="M 17 -114 L 30 -70 L 22 -68 L 12 -104 Z" fill={OLIVE_D} />
      <circle cx={0} cy={-128} r={11} fill="#B58E6A" />
      <path d="M -17 -128 Q 0 -152 17 -128 L 19 -124 L -19 -124 Z" fill={OLIVE} />
      <path d="M 17 -118 L 20 -60" stroke={RIM} strokeWidth={2} opacity={0.6} /><path d="M 14 -136 Q 18 -130 18 -126" stroke={RIM} strokeWidth={2} fill="none" opacity={0.6} />
    </g>
  );
}
function Truck() {
  return (
    <g transform="scale(1.05)">
      <rect x={-96} y={-10} width={192} height={10} rx={4} fill="#2A2620" />
      <path d="M -92 -22 L -92 -70 L -30 -78 L 40 -78 L 56 -56 L 92 -50 L 92 -22 Z" fill={OLIVE} />
      <path d="M -30 -78 L 40 -78 L 52 -60 L -24 -60 Z" fill={OLIVE_D} />
      <rect x={58} y={-52} width={22} height={12} fill="#1B1F22" />
      <path d="M -92 -70 L -30 -78 L 40 -78" stroke={RIM} strokeWidth={2} fill="none" opacity={0.55} />
      {[-62, -6, 58].map((x) => <g key={x}><circle cx={x} cy={-18} r={17} fill="#15130F" /><circle cx={x} cy={-18} r={7} fill="#3A3A34" /></g>)}
    </g>
  );
}
function Gear() {
  return (
    <g>
      <rect x={-44} y={-8} width={88} height={10} rx={4} fill="#2A2620" />
      <path d="M 0 -64 L -34 -8 M 0 -64 L 34 -8 M 0 -64 L 0 -8" stroke="#3B3A33" strokeWidth={6} />
      <rect x={-70} y={-86} width={140} height={24} rx={6} fill={OLIVE} />
      <rect x={-70} y={-86} width={140} height={6} rx={3} fill={RIM} opacity={0.45} />
      <rect x={40} y={-82} width={36} height={16} rx={3} fill="#1E2224" />
      <rect x={-18} y={-104} width={36} height={18} rx={4} fill={OLIVE_D} />
    </g>
  );
}

// ── B25–B32: capture studio, one continuous walk: rig with dots → line skeleton → field model ──
function Mocap({ f, B }) {
  const P = (B[23] - B[21]) / 2; // one step per half-time pulse
  const phase = (2 * Math.PI * (f - B[28])) / (2 * P); // a foot contact lands exactly on beat 28
  const skel = ramp(f, B[27], B[27] + 8, ease.out);
  const model = ramp(f, B[28], B[28] + 5, ease.out);
  const L = 330, speed = (2 * L * Math.sin((24 * Math.PI) / 180)) / P; // floor matches the planted foot
  const scroll = (f - B[25]) * speed;
  const cam = ramp(f, B[25], B[26], ease.out); // camera settles side-on
  return (
    <AbsoluteFill style={{ background: "linear-gradient(#2B2F33, #1A1D20 58%, #121416)" }}>
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        {Array.from({ length: 14 }, (_, i) => { const x = ((i * 160 - scroll) % 2240 + 2240) % 2240 - 580; return <line key={i} x1={x} y1={1395} x2={x - 260} y2={1920} stroke="#FFFFFF" strokeOpacity="0.07" strokeWidth={3} />; })}
        <rect x={0} y={1395} width={1080} height={4} fill="#FFFFFF" opacity={0.09} />
        {Array.from({ length: 7 }, (_, i) => <circle key={i} cx={90 + i * 150} cy={250} r={8} fill="#E8F0FF" opacity={0.35} />)}
        <ellipse cx={540} cy={1398} rx={150} ry={18} fill="#000" opacity={0.5} style={{ filter: "blur(6px)" }} />
        <g transform={`translate(${lerp(560, 540, cam)}, 0)`}>
          <Walker phase={phase} skel={skel} model={model} />
        </g>
      </svg>
    </AbsoluteFill>
  );
}
// Side-view gait. phase 0: leg A contact (heel strike, leg forward).
function Walker({ phase, skel, model }) {
  const hipY = 1060 - 9 * Math.cos(2 * phase);
  const thigh = 175, shin = 165, upper = 120, fore = 112, torso = 250;
  const leg = (ph) => {
    const th = (24 * Math.PI / 180) * Math.cos(ph);
    const s = ((ph % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const knee = (s < Math.PI ? 4 + 10 * Math.sin(s) : 4 + 58 * Math.sin(s - Math.PI)) * Math.PI / 180;
    const kx = Math.sin(th) * thigh, ky = hipY + Math.cos(th) * thigh;
    const a = th - knee;
    return { k: [kx, ky], a: [kx + Math.sin(a) * shin, ky + Math.cos(a) * shin], toe: [kx + Math.sin(a) * shin + 44, ky + Math.cos(a) * shin + 4] };
  };
  const arm = (ph, sy) => {
    const th = -(18 * Math.PI / 180) * Math.cos(ph);
    const ex = Math.sin(th) * upper, ey = sy + Math.cos(th) * upper;
    const b = th + (20 * Math.PI) / 180;
    return { e: [ex, ey], w: [ex + Math.sin(b) * fore, ey + Math.cos(b) * fore] };
  };
  const neck = hipY - torso, head = neck - 58;
  const A = leg(phase), Bl = leg(phase + Math.PI);
  const shoulder = neck + 12;
  const R = arm(phase + Math.PI, shoulder), Lf = arm(phase, shoulder);
  const limb = (p0, p1, p2, w, color) => <polyline points={`${p0[0]},${p0[1]} ${p1[0]},${p1[1]} ${p2[0]},${p2[1]}`} stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
  const joints = [[0, hipY], [0, neck], A.k, A.a, Bl.k, Bl.a, R.e, R.w, Lf.e, Lf.w, [0, head]];
  const suit = 1 - model;
  const far = "#3A3E43", near = "#565B61";
  return (
    <g>
      {/* capture suit (grey) */}
      <g opacity={suit}>
        {limb([0, shoulder], Lf.e, Lf.w, 30, far)}{limb([0, hipY], Bl.k, Bl.a, 40, far)}{limb(Bl.a, Bl.a, Bl.toe, 26, far)}
        <line x1={0} y1={hipY} x2={0} y2={neck} stroke={near} strokeWidth={72} strokeLinecap="round" />
        <circle cx={6} cy={head} r={40} fill={near} />
        {limb([0, hipY], A.k, A.a, 42, near)}{limb(A.a, A.a, A.toe, 28, near)}{limb([0, shoulder], R.e, R.w, 32, near)}
      </g>
      {/* field model: same pose, uniform and helmet */}
      <g opacity={model}>
        {limb([0, shoulder], Lf.e, Lf.w, 32, OLIVE_D)}{limb([0, hipY], Bl.k, Bl.a, 42, OLIVE_D)}{limb(Bl.a, Bl.a, Bl.toe, 28, "#1E1B17")}
        <line x1={0} y1={hipY} x2={0} y2={neck} stroke={OLIVE} strokeWidth={78} strokeLinecap="round" />
        <rect x={-34} y={neck + 30} width={68} height={120} rx={10} fill={SANDM} opacity={0.55} />
        <circle cx={6} cy={head} r={36} fill="#B58E6A" />
        <path d={`M -36 ${head + 2} Q 6 ${head - 72} 48 ${head + 2} L 52 ${head + 10} L -40 ${head + 10} Z`} fill={OLIVE} />
        {limb([0, hipY], A.k, A.a, 44, OLIVE)}{limb(A.a, A.a, A.toe, 30, "#1E1B17")}{limb([0, shoulder], R.e, R.w, 34, OLIVE)}
        <line x1={38} y1={neck} x2={38} y2={hipY} stroke={RIM} strokeWidth={3} opacity={0.5} />
      </g>
      {/* line skeleton wraps the same body */}
      <g opacity={skel * (1 - model * 0.85)}>
        {limb([0, hipY], A.k, A.a, 5, "#9FE3FF")}{limb([0, hipY], Bl.k, Bl.a, 5, "#9FE3FF")}{limb([0, shoulder], R.e, R.w, 5, "#9FE3FF")}{limb([0, shoulder], Lf.e, Lf.w, 5, "#9FE3FF")}
        <line x1={0} y1={hipY} x2={0} y2={head} stroke="#9FE3FF" strokeWidth={5} />
        <circle cx={6} cy={head} r={40} fill="none" stroke="#9FE3FF" strokeWidth={4} />
      </g>
      {/* tracking dots ride every joint through all three looks */}
      {joints.map((j, i) => <circle key={i} cx={j[0]} cy={j[1]} r={9} fill="#FFFFFF" opacity={0.95 * (1 - model * 0.7)} />)}
    </g>
  );
}

// ── B32–B48: the boot becomes a map pin; rise to rows; shutter, latch, slit; the reveal ──
function MapToChart({ f, B }) {
  const wide = ramp(f, B[32], B[32] + 30, ease.out);
  const rise = ramp(f, B[34], B[36], ease.inOut);
  const back = ramp(f, B[37] - LEAD, B[37] + 20, ease.out);
  const reveal = f >= B[40];
  const drift = reveal ? ramp(f, B[42], B[46], ease.inOut) : 0;
  const punch = impulse(f, B[32], 9) * 0.05 + (reveal ? impulse(f, B[40], 12) * 0.06 : 0);
  const zoom = lerp(lerp(3.2, 1.15, wide), 0.95, rise) * (1 - 0.06 * back * (reveal ? 0 : 1)) * (1 + punch) * lerp(1, 0.62, drift);
  const look = TARGET_ROOF;
  const at = [SQ.x, lerp(SQ.y, 1300, drift)];
  const cam = { yaw: lerp(38, 0, rise), pitch: lerp(48, 90, rise), zoom, look, at };
  const flood = reveal ? Math.max(impulse(f, B[40], 30), 0.35) : 0;
  const cityLight = reveal ? 0.62 : lerp(0.7, 0.5, rise);
  // The pin: the planted boot drops onto the rooftop and lands on the hit.
  const pinT = clamp01((f - (B[32] - LEAD)) / LEAD);
  const pinY = SQ.y - 40 - (1 - ease.in(pinT)) * 300;
  return (
    <AbsoluteFill>
      <City cam={cam} f={f} light={cityLight} flood={flood} glowTarget={1} windowLit={1 - rise} />
      {f >= B[36] && !reveal ? <AbsoluteFill style={{ background: "rgba(6,8,10,0.55)" }} /> : null}
      {f >= B[36] && !reveal ? <ChartRows f={f} B={B} /> : null}
      {!reveal ? <Dust f={f} n={30} seed={33} opacity={0.3} /> : null}
      {f < B[36] ? (
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
          <path d={`M ${SQ.x} ${pinY + 40} C ${SQ.x - 50} ${pinY - 30}, ${SQ.x - 46} ${pinY - 96}, ${SQ.x} ${pinY - 96} C ${SQ.x + 46} ${pinY - 96}, ${SQ.x + 50} ${pinY - 30}, ${SQ.x} ${pinY + 40} Z`} fill={C.amber} opacity={pinT > 0 ? 1 : 0} />
          <circle cx={SQ.x} cy={pinY - 52} r={16} fill={C.ink} opacity={pinT > 0 ? 1 : 0} />
        </svg>
      ) : null}
      {f >= B[32] && !reveal ? <Marker size={SQ.s * 0.62} opacity={0.9} /> : null}
      {f >= B[37] - LEAD && !reveal ? <Shutter f={f} B={B} /> : null}
      {reveal ? <AbsoluteFill style={{ background: `radial-gradient(ellipse 46% 26% at 50% ${SQ.y / 19.2}%, rgba(255,214,140,${0.5 * Math.max(impulse(f, B[40], 24), 0.4)}), rgba(6,8,10,0.25) 60%, rgba(6,8,10,0.55) 100%)` }} /> : null}
      {reveal ? <Reveal f={f} B={B} drift={drift} /> : null}
    </AbsoluteFill>
  );
}
// Map rows as a typographic chart shape: bars without positions, numbers or competitors.
function ChartRows({ f, B }) {
  const t = ramp(f, B[36], B[36] + 12, ease.out);
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      {Array.from({ length: 9 }, (_, i) => {
        const y = SQ.y - 4 * 86 + i * 86;
        const self = i === 4;
        return <rect key={i} x={self ? SQ.x - SQ.s / 2 : 130} y={y - 28} width={self ? SQ.s : 820 * t} height={56} rx={6} fill={self ? C.amber : C.bone} opacity={self ? 0.95 : 0.2 + 0.06 * (i % 2)} />;
      })}
    </svg>
  );
}
// Horizontal metal shutter closes (seats on beat 37), a latch seats on 38, the square collapses to a slit on 39.
function Shutter({ f, B }) {
  const close = ramp(f, B[37] - LEAD, B[37], ease.in);
  const latch = ramp(f, B[38] - LEAD, B[38], ease.in);
  const slit = ramp(f, B[39] - 3, B[39] + 5, ease.inOut);
  const sqH = lerp(SQ.s, 10, slit);
  const n = 16, H = 1920 / n;
  const dip = slit;
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="slat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3A4046" /><stop offset="0.45" stopColor="#23282D" /><stop offset="1" stopColor="#111417" /></linearGradient>
        <mask id="hole"><rect width="1080" height="1920" fill="#fff" /><rect x={SQ.x - SQ.s / 2} y={SQ.y - sqH / 2} width={SQ.s} height={sqH} fill="#000" /></mask>
      </defs>
      <g mask="url(#hole)" opacity={1}>
        {Array.from({ length: n }, (_, i) => {
          const y = lerp(-1920, 0, close) + i * H;
          return <g key={i}><rect x={0} y={y} width={1080} height={H} fill="url(#slat)" /><rect x={0} y={y} width={1080} height={2} fill="#6B737B" opacity={0.6} /></g>;
        })}
        <rect width="1080" height="1920" fill="#000" opacity={0.45 * dip} />
      </g>
      <rect x={SQ.x - SQ.s / 2} y={SQ.y - sqH / 2} width={SQ.s} height={sqH} fill={C.amber} opacity={close >= 1 ? 1 : 0.2} />
      {close >= 1 ? <rect x={SQ.x - SQ.s / 2 - 20} y={SQ.y - sqH / 2 - 20} width={SQ.s + 40} height={sqH + 40} fill={C.amber} opacity={0.18} style={{ filter: "blur(14px)" }} /> : null}
      {/* the latch: a steel bar sliding in from the right and seating against the frame */}
      {f >= B[38] - LEAD ? (
        <g transform={`translate(${lerp(700, 0, latch)}, 0)`}>
          <rect x={SQ.x + SQ.s / 2 + 26} y={SQ.y + SQ.s / 2 + 40} width={260} height={34} rx={6} fill="#59616A" />
          <rect x={SQ.x + SQ.s / 2 + 26} y={SQ.y + SQ.s / 2 + 40} width={260} height={6} rx={3} fill="#A7AFB8" />
          <circle cx={SQ.x + SQ.s / 2 + 50} cy={SQ.y + SQ.s / 2 + 57} r={9} fill="#2A2F34" />
        </g>
      ) : null}
      {f >= B[38] && f < B[38] + 3 ? <circle cx={SQ.x + SQ.s / 2 + 30} cy={SQ.y + SQ.s / 2 + 57} r={26} fill="#FFF3D6" opacity={0.6} /> : null}
    </svg>
  );
}
// Beat 40: the slit is fully open on this exact frame. Slats are already clear of the type.
function Reveal({ f, B, drift }) {
  const t = f - B[40];
  const fly = 1 - Math.exp(-t / 5);
  const ring = f >= B[41] ? (f - B[41]) * 16 : -1;
  const n = 16, H = 1920 / n;
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      <defs><linearGradient id="slat2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3A4046" /><stop offset="1" stopColor="#111417" /></linearGradient></defs>
      {t < 16 ? Array.from({ length: n }, (_, i) => {
        const up = i < n / 2;
        const y = i * H + (up ? -1 : 1) * (980 + fly * 1200) + (up ? -1 : 1) * Math.abs(i - n / 2) * 4;
        return <rect key={i} x={0} y={y} width={1080} height={H} fill="url(#slat2)" opacity={1 - fly} />;
      }) : null}
      {ring > 0 && ring < 1200 ? <circle cx={SQ.x} cy={SQ.y} r={ring} fill="none" stroke="#FFE2A8" strokeWidth={10} opacity={0.4 * (1 - ring / 1200)} style={{ filter: "blur(4px)" }} /> : null}
      {/* the same little rooftop square, revealed below the numeral as the camera drifts back */}
      <rect x={SQ.x - 30} y={lerp(SQ.y, 1300, drift) - 30} width={60} height={60} fill="none" stroke={C.amber} strokeWidth={4} opacity={drift} />
    </svg>
  );
}

// B48: the single lit window from the opening, growing back toward the opening composition.
function WindowEnd({ f, B, plan }) {
  const t = (f - B[48]) / Math.max(1, plan.excerpt.frames - B[48]);
  const s = lerp(1, 1.5, ease.inOut(clamp01(t)));
  const fade = 1 - ramp(f, plan.excerpt.frames - 30, plan.excerpt.frames - 1, ease.in) * 0.6;
  return (
    <AbsoluteFill style={{ background: "#0C0F12" }}>
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <defs><linearGradient id="wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2A2720" /><stop offset="1" stopColor="#141310" /></linearGradient></defs>
        <rect x={0} y={0} width={1080} height={1920} fill="url(#wall)" />
        {Array.from({ length: 18 }, (_, i) => <line key={i} x1={0} x2={1080} y1={40 + i * 110} y2={40 + i * 110} stroke="#000" strokeOpacity={0.2} strokeWidth={3} />)}
        <rect x={SQ.x - (SQ.s * s) / 2 - 30} y={SQ.y - (SQ.s * s) / 2 - 30} width={SQ.s * s + 60} height={SQ.s * s + 60} fill={C.amber} opacity={0.22 * fade} style={{ filter: "blur(24px)" }} />
        <rect x={SQ.x - (SQ.s * s) / 2} y={SQ.y - (SQ.s * s) / 2} width={SQ.s * s} height={SQ.s * s} fill={C.amber} opacity={fade} />
        <line x1={SQ.x} x2={SQ.x} y1={SQ.y - (SQ.s * s) / 2} y2={SQ.y + (SQ.s * s) / 2} stroke="#3B2A10" strokeWidth={5} opacity={fade} />
        <line y1={SQ.y} y2={SQ.y} x1={SQ.x - (SQ.s * s) / 2} x2={SQ.x + (SQ.s * s) / 2} stroke="#3B2A10" strokeWidth={5} opacity={fade} />
      </svg>
      <Dust f={f} n={20} seed={48} opacity={0.25} />
    </AbsoluteFill>
  );
}

// ───────────────────────────── type ─────────────────────────────
// Line roles: H headline (bone), A accent headline (amber), L label (amber, smaller), R the rank.
const STYLE = {
  H: { font: "Anton", size: 106, color: C.bone, lh: 1.04, track: "0.01em" },
  A: { font: "Anton", size: 106, color: C.amber, lh: 1.04, track: "0.01em" },
  L: { font: "Anton", size: 58, color: C.amber, lh: 1.3, track: "0.06em" },
  M: { font: "Anton", size: 96, color: C.bone, lh: 1.04, track: "0.01em" },
};
const ROLES = {
  0: ["H"], 1: ["A"], 4: ["H"], 5: ["A"], 8: ["L", "H"], 10: ["H"], 12: ["H"], 16: ["H"], 20: ["H"],
  25: ["A"], 26: ["M"], 27: ["M"], 28: ["M"], 32: ["H", "L"], 36: ["L", "H"], 48: ["H"],
};
// Anton caps average ~0.47 em per character; shrink any line that would leave x 90–950.
const fit = (text, st) => Math.min(st.size, (SAFE.r - SAFE.l) / (text.length * 0.47 + 0.4) / (1 + parseFloat(st.track) * 0.6));

function blockAt(f, plan) {
  const evs = plan.events.filter((e) => ["replace", "append", "replace_detail"].includes(e.operation));
  const cur = evs.filter((e) => e.frame <= f).pop();
  if (!cur) return null;
  let i = evs.indexOf(cur);
  while (i > 0 && evs[i].operation !== "replace") i--;
  const startEv = evs[i];
  const nextReplace = evs.slice(i + 1).find((e) => e.operation === "replace");
  const members = evs.slice(i, nextReplace ? evs.indexOf(nextReplace) : evs.length);
  // Full layout of the block (reserved), then which lines are visible now.
  const lines = [];
  for (const e of members) {
    const roles = ROLES[e.beat] || e.lines.map(() => "H");
    if (e.operation === "replace_detail") { lines.push({ detail: true, text: e.lines[0], role: roles[0], from: e.frame, ev: e }); continue; }
    e.lines.forEach((text, k) => lines.push({ text, role: roles[k] || "H", from: e.frame, ev: e }));
  }
  return { start: startEv, lines };
}

function Copy({ f, plan }) {
  const blk = blockAt(f, plan);
  if (!blk) return null;
  // Rank lines (#1 / DEFILADE at beat 40) live at the aperture, not in the top block.
  const top = blk.lines.filter((l) => l.ev.beat !== 40);
  const rank = blk.lines.filter((l) => l.ev.beat === 40);
  // Detail lines share one slot: the latest one that has arrived replaces the previous item.
  const slots = [];
  for (const l of top) {
    if (l.detail) { const s = slots[slots.length - 1]; s.versions.push(l); } else slots.push({ ...l, versions: [l] });
  }
  let y = 232;
  const out = slots.map((s, i) => {
    const v = s.versions.filter((x) => x.from <= f).pop();
    const st = STYLE[s.role];
    const size = Math.min(...s.versions.map((x) => fit(x.text, st))); // one size for every item in a slot
    const h = st.size * st.lh;
    const node = v ? (
      <div key={i} style={{ position: "absolute", left: 0, width: 1080, top: y + (h - size * st.lh) / 2, textAlign: "center", fontFamily: st.font, fontSize: size, lineHeight: st.lh, letterSpacing: st.track, color: st.color, textShadow: "0 0 3px rgba(5,7,9,.95), 0 6px 26px rgba(5,7,9,.75)", whiteSpace: "nowrap" }}>{v.text}</div>
    ) : null;
    y += h + (s.role === "L" ? 2 : 6);
    return node;
  });
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {out}
      {rank.length && f >= rank[0].from ? <Rank lines={rank.map((l) => l.text)} /> : null}
    </AbsoluteFill>
  );
}
function Rank({ lines }) {
  return (
    <>
      <div style={{ position: "absolute", left: 0, width: 1080, top: SQ.y - 250, textAlign: "center", fontFamily: "Anton", fontSize: 430, lineHeight: 1.1, color: C.bone, textShadow: "0 0 4px rgba(5,7,9,.9), 0 14px 60px rgba(5,7,9,.8)" }}>{lines[0]}</div>
      <div style={{ position: "absolute", left: 0, width: 1080, top: SQ.y + 240, textAlign: "center", fontFamily: "Anton", fontSize: 118, lineHeight: 1.04, letterSpacing: "0.02em", color: C.amber, textShadow: "0 0 3px rgba(5,7,9,.95), 0 8px 30px rgba(5,7,9,.85)" }}>{lines[1]}</div>
    </>
  );
}

function Credits({ f, plan }) {
  const B = plan.beatFrames;
  const c = plan.credits.find((x) => f >= B[x.start_beat] && f < (B[x.end_beat_exclusive] ?? plan.excerpt.frames));
  if (!c) return null;
  return (
    <div style={{ position: "absolute", left: 0, width: 1080, top: 1448, textAlign: "center" }}>
      <span style={{ display: "inline-block", padding: "10px 22px", background: "rgba(8,10,12,0.72)", borderRadius: 6, fontFamily: "Inter", fontWeight: 700, fontSize: 38, letterSpacing: "0.06em", color: C.bone, whiteSpace: "pre" }}>{c.text}</span>
    </div>
  );
}

// A soft dark band behind the top copy block so type never sits on busy roofs.
function Scrim({ f, B }) {
  const strong = f < B[4] || (f >= B[10] && f < B[14]) || (f >= B[32] && f < B[48]);
  return <AbsoluteFill style={{ pointerEvents: "none", background: `linear-gradient(rgba(6,8,10,${strong ? 0.78 : 0.35}) 0px, rgba(6,8,10,${strong ? 0.6 : 0.2}) 520px, rgba(6,8,10,0) 760px)` }} />;
}
function Vignette() {
  return <AbsoluteFill style={{ pointerEvents: "none", background: "radial-gradient(ellipse 75% 60% at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)" }} />;
}
function Grain({ f }) {
  const x = Math.floor(rand(7, f) * 200), y = Math.floor(rand(8, f) * 200);
  return (
    <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "overlay", opacity: 0.12 }}>
      <svg width="1080" height="1920"><filter id="gr"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="11" /></filter><rect x={-x} y={-y} width="1400" height="2200" filter="url(#gr)" /></svg>
    </AbsoluteFill>
  );
}
function Debug({ f, B }) {
  const b = Object.entries(B).filter(([, fr]) => fr <= f).pop();
  return <div style={{ position: "absolute", left: 20, bottom: 20, color: "#0f0", fontFamily: "monospace", fontSize: 32 }}>{f} · beat {b?.[0]}</div>;
}
