import { AbsoluteFill, Audio, Sequence, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { loadFont } from "@remotion/fonts";
import { useEffect, useState } from "react";
import { ACCENT, cueMap, impulse, pulseLevel, rand, ramp } from "./lib.jsx";
import { SaleTag } from "./scenes/SaleTag.jsx";
import { Arena } from "./scenes/Arena.jsx";
import { Doorway } from "./scenes/Doorway.jsx";
import { TitleCard } from "./scenes/TitleCard.jsx";
import { Proof } from "./scenes/Proof.jsx";

const fonts = Promise.all([
  loadFont({ family: "Anton", url: staticFile("fonts/Anton.woff2"), weight: "400" }),
  loadFont({ family: "Inter", url: staticFile("fonts/Inter-500.woff2"), weight: "500" }),
  loadFont({ family: "Inter", url: staticFile("fonts/Inter-700.woff2"), weight: "700" }),
]);

const SCENES = { sale_tag: SaleTag, arena: Arena, doorway: Doorway, title_card: TitleCard, proof: Proof };

// Safe margins for vertical platforms: keep the story inside, use the edges for atmosphere.
export const SAFE = { top: 220, bottom: 1500, left: 70, right: 1010 };

export function Edit({ plan }) {
  const [h] = useState(() => delayRender("fonts"));
  useEffect(() => { fonts.then(() => continueRender(h)); }, [h]);
  if (!plan) return <AbsoluteFill style={{ background: "#000" }} />;
  const cues = cueMap(plan);
  const accent = plan.accent || ACCENT[plan.family] || ACCENT.general;
  const at = (name) => (name === "end" ? plan.excerpt.frames : cues[name]?.frame ?? null);
  const startTrim = Math.round(plan.excerpt.startSeconds * plan.fps);
  return (
    <AbsoluteFill style={{ background: "#050607", overflow: "hidden" }}>
      <Audio src={staticFile("master.wav")} trimBefore={startTrim} trimAfter={startTrim + plan.excerpt.frames} />
      {plan.scenes.map((s) => {
        const from = at(s.from) ?? 0;
        const to = at(s.to) ?? plan.excerpt.frames;
        const Comp = SCENES[s.type] || TitleCard;
        return (
          <Sequence key={s.id} from={from} durationInFrames={Math.max(1, to - from)}>
            <Comp plan={plan} cues={cues} scene={s} offset={from} accent={accent} />
          </Sequence>
        );
      })}
      <Captions plan={plan} at={at} accent={accent} />
      <Grain seed={plan.seed} />
      {plan.debug ? <Debug plan={plan} /> : null}
    </AbsoluteFill>
  );
}

// Captions: premise in white, the answer in the accent. A line appears on its cue and
// never moves when the next line arrives (space is reserved).
function Captions({ plan, at, accent }) {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {plan.captions.map((c) => {
        const a = at(c.from), b = at(c.to);
        if (a == null || b == null || f < a || f >= b) return null;
        const out = 1 - ramp(f, b - 8, b, (x) => x);
        const size = c.size === "xl" ? 170 : c.size === "s" ? 52 : 118;
        const top = c.slot === "object" ? 1180 : c.slot === "low" ? 1250 : c.size === "s" ? 1380 : 300;
        return (
          <div key={c.id} style={{ position: "absolute", left: SAFE.left, right: 1080 - SAFE.right, top, display: "flex", flexDirection: "column", alignItems: "center", opacity: out }}>
            {c.lines.map((line, i) => {
              // Answer lines (and a single-line premise) land on the cue; stacked premise lines appear together.
              const appear = c.lineAt?.[i] ? at(c.lineAt[i]) ?? a : a;
              if (f < appear) return <div key={i} style={{ fontFamily: c.size === "s" ? "Inter" : "Anton", fontSize: size, lineHeight: c.size === "s" ? 1.25 : 1.02, visibility: "hidden" }}>{line}</div>;
              const p = ramp(f, appear, appear + 4);
              const isAccent = (c.accent || []).includes(i);
              return (
                <div key={i} style={{ fontFamily: c.size === "s" ? "Inter" : "Anton", fontWeight: c.size === "s" ? 700 : 400, fontSize: size, lineHeight: c.size === "s" ? 1.25 : 1.02, letterSpacing: c.size === "s" ? 4 : 1, color: isAccent ? accent : "#f4f4f2", textTransform: "uppercase", textAlign: "center", textShadow: "0 6px 30px rgba(0,0,0,0.85), 0 2px 4px rgba(0,0,0,0.9)", opacity: p, transform: `translateY(${(1 - p) * 10}px) scale(${1 + 0.06 * impulse(f, appear, 5)})` }}>
                  {line}
                </div>
              );
            })}
          </div>
        );
      })}
    </AbsoluteFill>
  );
}

// Deterministic film grain: a noise tile shifted per frame.
function Grain({ seed }) {
  const f = useCurrentFrame();
  const x = Math.floor(rand(seed, f) * 200), y = Math.floor(rand(seed + 1, f) * 200);
  return (
    <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "overlay", opacity: 0.16 }}>
      <svg width="1080" height="1920">
        <filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed} /></filter>
        <rect x={-x} y={-y} width="1400" height="2200" filter="url(#g)" />
      </svg>
    </AbsoluteFill>
  );
}

// Inspection only: flashes on every cue and beat. Never on by default.
function Debug({ plan }) {
  const f = useCurrentFrame();
  const cue = plan.cues.find((c) => f >= c.frame && f < c.frame + 3);
  const beat = plan.pulses.find((p) => f >= p.frame && f < p.frame + 2);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {beat ? <div style={{ position: "absolute", right: 30, top: 30, width: 40, height: 40, borderRadius: 20, background: beat.bar ? "#ff0" : "#888" }} /> : null}
      {cue ? <AbsoluteFill style={{ border: "18px solid #ff00ff", color: "#ff00ff", fontSize: 50, fontFamily: "Inter", padding: 40 }}>{cue.name}</AbsoluteFill> : null}
      <div style={{ position: "absolute", left: 30, bottom: 30, color: "#0f0", fontFamily: "monospace", fontSize: 34 }}>{f}</div>
    </AbsoluteFill>
  );
}

// Shared stage: dark room, one cone of light, dust in the beam, a floor with a pool of light.
export function Stage({ plan, offset = 0, light = 1, coneX = 540, coneWidth = 1, children, floorY = 1420, tint = "255,240,220" }) {
  const f = useCurrentFrame() + offset;
  const breathe = pulseLevel(f, plan.pulses, 10);
  const L = light * (0.9 + 0.1 * breathe);
  const dust = [];
  for (let i = 0; i < 70; i++) {
    const r1 = rand(plan.seed, i), r2 = rand(plan.seed + 3, i), r3 = rand(plan.seed + 9, i);
    const y = ((r1 * 1920 - f * (0.25 + r3 * 0.6)) % 1920 + 1920) % 1920;
    const spread = (y / 1920) * 420 * coneWidth;
    const x = coneX + (r2 - 0.5) * 2 * spread + Math.sin((f + i * 30) / 70) * 12;
    dust.push(<circle key={i} cx={x} cy={y} r={0.8 + r3 * 2.2} fill={`rgba(${tint},${(0.12 + r3 * 0.35) * L})`} />);
  }
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(1300px 900px at ${coneX}px ${floorY}px, rgba(${tint},${0.07 * L}) 0%, rgba(0,0,0,0) 60%), linear-gradient(#030405, #0a0b0d 70%, #050506)` }} />
      {/* floor */}
      <AbsoluteFill style={{ top: floorY, background: `radial-gradient(520px 120px at ${coneX}px 40px, rgba(${tint},${0.22 * L}), rgba(0,0,0,0) 70%), linear-gradient(#0c0d0f, #040405)` }} />
      {/* the cone */}
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, mixBlendMode: "screen" }}>
        <defs>
          <linearGradient id="cone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={`rgba(${tint},${0.55 * L})`} />
            <stop offset="0.75" stopColor={`rgba(${tint},${0.10 * L})`} />
            <stop offset="1" stopColor={`rgba(${tint},0)`} />
          </linearGradient>
          <filter id="blur"><feGaussianBlur stdDeviation="24" /></filter>
        </defs>
        <polygon points={`${coneX - 40 * coneWidth},-20 ${coneX + 40 * coneWidth},-20 ${coneX + 430 * coneWidth},${floorY + 60} ${coneX - 430 * coneWidth},${floorY + 60}`} fill="url(#cone)" filter="url(#blur)" />
        {dust}
      </svg>
      {children}
      {/* vignette */}
      <AbsoluteFill style={{ background: "radial-gradient(130% 80% at 50% 45%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.85) 100%)", pointerEvents: "none" }} />
    </AbsoluteFill>
  );
}
