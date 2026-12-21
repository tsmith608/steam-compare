// Player trends: a ring of small lit figures in a dark arena. Three light banks switch on
// with three hits; the payoff reveals the full, packed stadium while the original ring
// stays at the centre. Crowd size is illustrative; the numbers live in the captions/proof.
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Stage } from "../Edit.jsx";
import { ease, impulse, pulseLevel, rand, ramp } from "../lib.jsx";

function Figure({ x, y, s = 1, light = 1, color = "#0a0b0d" }) {
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      <ellipse cx="0" cy="2" rx="9" ry="3" fill={`rgba(0,0,0,${0.5 * light})`} />
      <rect x="-5" y="-26" width="10" height="24" rx="4" fill={color} />
      <circle cx="0" cy="-32" r="5.5" fill={color} />
      <rect x="-5" y="-26" width="10" height="24" rx="4" fill={`rgba(255,240,220,${0.18 * light})`} />
    </g>
  );
}

export function Arena({ plan, cues, offset, accent }) {
  const f = useCurrentFrame() + offset;
  const c = (n) => cues[n]?.frame ?? null;
  const reveal = c("reveal"), turn = c("turn");
  const banks = ["bank1", "bank2", "bank3"].map(c);
  const revealed = reveal != null && f >= reveal;
  // Camera: slow push toward the ring, a dive on the turn, then a hard cut wide on the reveal.
  const push = ramp(f, 0, turn ?? reveal ?? 300, ease.inOut) * 0.12 + (turn != null ? ramp(f, turn, (banks[0] ?? reveal) ?? turn + 30, ease.in) * 0.15 : 0);
  const scale = revealed ? 1 - 0.06 * ramp(f, reveal, reveal + 240, ease.out) : 1.05 + push;
  const kick = reveal != null ? impulse(f, reveal, 9) : 0;
  const n0 = 12;
  const ring = [];
  for (let i = 0; i < n0; i++) {
    const a = (i / n0) * Math.PI * 2;
    ring.push(<Figure key={i} x={540 + Math.cos(a) * 95} y={1150 + Math.sin(a) * 34} s={1.6} light={1} />);
  }
  const crowd = [];
  if (revealed) {
    for (let row = 0; row < 16; row++) {
      const y = 1040 - row * 34;
      const n = 28 + row * 3;
      for (let i = 0; i < n; i++) {
        const x = 540 + (i - n / 2) * (34 - row * 0.6) + (rand(plan.seed, row * 100 + i) - 0.5) * 10;
        const bob = Math.sin((f + i * 13 + row * 7) / 9) * 2 * pulseLevel(f, plan.pulses, 6);
        crowd.push(<Figure key={`${row}-${i}`} x={x} y={y + bob} s={1 - row * 0.035} light={0.6} color="#121418" />);
      }
    }
  }
  const towers = [180, 540, 900];
  return (
    <Stage plan={plan} light={revealed ? 1.6 + kick : 0.85} coneWidth={revealed ? 2.2 : 0.55} tint={revealed ? "255,245,230" : "255,236,205"}>
      <AbsoluteFill style={{ transform: `scale(${scale}) translateY(${kick * 10}px)`, transformOrigin: "540px 1150px" }}>
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
          {/* stands */}
          <path d="M 0 560 Q 540 380 1080 560 L 1080 1060 Q 540 960 0 1060 Z" fill={revealed ? "#16181d" : "#090a0c"} />
          {/* light banks */}
          {towers.map((x, i) => {
            const on = banks[i] != null && f >= banks[i];
            const k = on ? impulse(f, banks[i], 10) : 0;
            const lit = on || revealed;
            return (
              <g key={i}>
                <rect x={x - 60} y={420} width={120} height={36} rx={6} fill={lit ? `rgba(255,248,230,${0.9 + 0.1 * k})` : "#141519"} />
                {lit ? <polygon points={`${x - 60},456 ${x + 60},456 ${x + 260},1180 ${x - 260},1180`} fill={`rgba(255,244,225,${0.07 + 0.08 * k})`} /> : null}
              </g>
            );
          })}
          {crowd}
          {/* the ring of light around the original group */}
          <ellipse cx="540" cy="1150" rx={150} ry={52} fill="none" stroke={accent} strokeOpacity={0.55 + 0.35 * pulseLevel(f, plan.pulses, 8)} strokeWidth="4" />
          {ring}
        </svg>
      </AbsoluteFill>
    </Stage>
  );
}
