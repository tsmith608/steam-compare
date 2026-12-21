// Gaming history: one doorway held in the same place while the era changes around it on
// three hits; a hand reaches the latch in the gap; the door opens on the payoff.
// Stylized reconstruction, labelled by year; never presented as archival footage.
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Stage } from "../Edit.jsx";
import { ease, impulse, ramp } from "../lib.jsx";

const STYLES = [
  { wall: "#2a2622", door: "#5a3d28", light: "255,225,180" },
  { wall: "#1d2430", door: "#3a4556", light: "200,220,255" },
  { wall: "#2b1f2a", door: "#5b2f45", light: "255,200,230" },
  { wall: "#20261f", door: "#3d4a34", light: "220,255,210" },
];

export function Doorway({ plan, cues, offset, accent, scene }) {
  const f = useCurrentFrame() + offset;
  const c = (n) => cues[n]?.frame ?? null;
  const eras = scene.props.eras || [];
  const changes = ["era1", "era2", "era3"].map(c).filter((x) => x != null);
  let idx = 0;
  for (const ch of changes) if (f >= ch) idx++;
  const st = STYLES[idx % STYLES.length];
  const shownEra = eras.length ? eras[Math.max(0, eras.length - 1 - idx)] : null;
  const latch = c("latch"), open = c("open");
  const openP = open != null ? ramp(f, open - 4, open + 22, ease.out) : 0;
  const kick = open != null ? impulse(f, open, 10) : 0;
  const push = ramp(f, 0, open ?? 600, ease.inOut) * 0.12;
  const hand = latch != null ? ramp(f, latch - 18, latch, ease.out) * (1 - ramp(f, (open ?? latch) + 6, (open ?? latch) + 20)) : 0;
  return (
    <Stage plan={plan} light={0.8 + kick * 1.2 + openP * 0.6} tint={st.light}>
      <AbsoluteFill style={{ transform: `scale(${1 + push})`, transformOrigin: "540px 1000px" }}>
        <div style={{ position: "absolute", left: 140, top: 520, width: 800, height: 900, background: st.wall, boxShadow: "inset 0 0 200px rgba(0,0,0,0.9)" }} />
        {/* the opening */}
        <div style={{ position: "absolute", left: 360, top: 700, width: 360, height: 700, background: `radial-gradient(400px 600px at 50% 60%, rgba(${st.light},${0.15 + openP * 0.85}), rgba(0,0,0,0.95))` }} />
        {/* the door leaf, hinged left */}
        <div style={{ position: "absolute", left: 360, top: 700, width: 360, height: 700, perspective: 1400 }}>
          <div style={{ width: "100%", height: "100%", transformOrigin: "0 50%", transform: `rotateY(${-100 * openP}deg)`, background: `linear-gradient(90deg, ${st.door}, #1a120c)`, boxShadow: "inset 0 0 0 10px rgba(0,0,0,0.35)" }}>
            <div style={{ position: "absolute", right: 34, top: 360, width: 22, height: 22, borderRadius: 11, background: "#c9b48a" }} />
          </div>
        </div>
        {/* hand on the latch */}
        <div style={{ position: "absolute", left: 640 + (1 - hand) * 260, top: 360 + 700 - 26, width: 120, height: 60, borderRadius: 30, background: "#0b0b0c", opacity: hand, boxShadow: "0 0 0 2px rgba(255,255,255,0.08)" }} />
        {shownEra ? <div style={{ position: "absolute", left: 0, right: 0, top: 1450, textAlign: "center", fontFamily: "Anton", fontSize: 86, color: idx === 0 ? "#f4f4f2" : accent }}>{shownEra.year}</div> : null}
      </AbsoluteFill>
    </Stage>
  );
}
