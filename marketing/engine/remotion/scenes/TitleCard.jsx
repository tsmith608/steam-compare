// General story fallback: one lit object (a monitor) under the light while captions carry the words.
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Stage } from "../Edit.jsx";
import { impulse, pulseLevel } from "../lib.jsx";

export function TitleCard({ plan, cues, offset }) {
  const f = useCurrentFrame() + offset;
  const k = cues.reveal ? impulse(f, cues.reveal.frame, 8) : 0;
  const glow = 0.35 + 0.25 * pulseLevel(f, plan.pulses, 8) + k;
  return (
    <Stage plan={plan} light={1 + k * 0.8}>
      <div style={{ position: "absolute", left: 270, top: 860, width: 540, height: 360, borderRadius: 18, background: "#0b0d10", boxShadow: `0 0 ${80 + k * 120}px rgba(255,240,220,${glow}), inset 0 0 0 10px #15181c` }} />
    </Stage>
  );
}
