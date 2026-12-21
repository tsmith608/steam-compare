// Steam sale alert: a game box under one light, a price tag hanging off its corner, a
// heavy stamp that lands ON the payoff hit, a tag flip on the next hit. The current price
// stays in one place through the end. Only facts from the plan are shown.
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Stage } from "../Edit.jsx";
import { ease, impulse, pulseLevel, rand, ramp, settle } from "../lib.jsx";

const PAPER = "#efe8d8";
const INK = "#121315";
// Where things sit (1080 × 1920): the box left of centre, the tag hanging to its right.
const BOX = { x: 150, y: 640, w: 470, h: 640 };
const ANCHOR = { x: 610, y: 700 };        // the box's top-right corner
const TAG = { w: 430, h: 250, string: 330 };
const TAG_CENTER = { x: ANCHOR.x + 140, y: ANCHOR.y + TAG.string + TAG.h / 2 };

export function SaleTag({ plan, cues, scene, offset, accent }) {
  const f = useCurrentFrame() + offset;
  const P = scene.props;
  const c = (n) => cues[n]?.frame ?? null;
  const fps = plan.fps;
  const sec = (s) => Math.round(s * fps);
  const tension = c("tension"), stamp = c("stamp"), stampLead = cues.stamp?.startFrame ?? stamp, flip = c("flip");
  const end = c("proof") ?? plan.excerpt.frames;

  // Beat thump: every beat bumps the camera a little, bar starts more.
  const beat = pulseLevel(f, plan.pulses, sec(0.13));
  // Camera: drift in through the setup, lean in harder into the stamp, punch toward the
  // tag on contact, then settle back wider while the new price holds.
  const drift = ramp(f, 0, tension ?? stamp, ease.inOut) * 0.06;
  const lean = tension != null ? ramp(f, tension, stamp, ease.in) * 0.1 : 0;
  const punch = stamp != null ? impulse(f, stamp, sec(0.35)) : 0;
  const release = stamp != null ? ramp(f, stamp + sec(0.3), end, ease.inOut) * -0.1 : 0;
  const scale = 1 + drift + lean + release + punch * 0.15 + beat * 0.018;
  const shake = stamp != null ? impulse(f, stamp, sec(0.12)) : 0;
  const sx = shake * 16 * Math.sin((f - (stamp ?? 0)) * 2.7), sy = shake * 22 * Math.cos((f - (stamp ?? 0)) * 3.1);
  // Focus moves from the whole box to the tag as the stamp approaches.
  const focus = Math.min(1, ramp(f, tension ?? stamp - sec(1), stamp ?? 0, ease.inOut) + punch);
  const ox = 540 + (TAG_CENTER.x - 540) * focus, oy = 1000 + (TAG_CENTER.y - 1000) * focus;

  // Light: dims into the stamp, flashes on contact, breathes with the beat.
  const dim = tension != null ? ramp(f, tension, stamp, ease.in) * 0.35 : 0;
  const light = 1 - dim + impulse(f, stamp ?? 1e9, sec(0.18)) * 1.3 + beat * 0.12;
  const rotY = -26 + ramp(f, 0, end, ease.inOut) * 14 + beat * 1.2;

  return (
    <Stage plan={plan} light={light} coneX={470}>
      <AbsoluteFill style={{ transform: `translate(${sx}px, ${sy}px) scale(${scale})`, transformOrigin: `${ox}px ${oy}px` }}>
        <div style={{ position: "absolute", left: BOX.x - 40, top: BOX.y + BOX.h - 10, width: BOX.w + 160, height: 80, borderRadius: "50%", background: "radial-gradient(closest-side, rgba(0,0,0,0.9), rgba(0,0,0,0))" }} />
        <Box title={P.title} rotY={rotY} light={light} accent={accent} beat={beat} />
        <Tag f={f} plan={plan} P={P} accent={accent} tension={tension} stamp={stamp} stampLead={stampLead} flip={flip} fps={fps} />
        {stamp != null ? <Burst f={f} at={stamp} seed={plan.seed} accent={accent} fps={fps} /> : null}
      </AbsoluteFill>
      {/* a white bloom for two frames on contact (not a strobe) */}
      {stamp != null && f >= stamp && f < stamp + 3 ? <AbsoluteFill style={{ background: "radial-gradient(800px 700px at 60% 62%, rgba(255,255,255,0.35), rgba(255,255,255,0))" }} /> : null}
    </Stage>
  );
}

function Box({ title, rotY, light, accent, beat }) {
  const { w: W, h: H } = BOX, D = 80;
  const words = String(title || "").toUpperCase();
  const size = words.length > 16 ? 76 : words.length > 10 ? 96 : 118;
  return (
    <div style={{ position: "absolute", left: BOX.x, top: BOX.y, width: W, height: H, perspective: 1500 }}>
      <div style={{ position: "relative", width: W, height: H, transformStyle: "preserve-3d", transform: `rotateX(5deg) rotateY(${rotY}deg)` }}>
        <div style={{ position: "absolute", inset: 0, transform: `translateZ(${D / 2}px)`, borderRadius: 12, overflow: "hidden", background: "linear-gradient(165deg, #20242c 0%, #0d0f13 55%, #060708 100%)", boxShadow: `0 50px 110px rgba(0,0,0,0.85), inset 0 0 0 2px rgba(255,255,255,0.07)` }}>
          <div style={{ position: "absolute", inset: 0, background: `linear-gradient(190deg, rgba(255,240,220,${0.32 * light}) 0%, rgba(255,240,220,0) 40%)` }} />
          {/* rim light in the accent, breathing with the beat */}
          <div style={{ position: "absolute", inset: 0, boxShadow: `inset 0 0 ${40 + beat * 40}px rgba(61,255,140,${0.08 + beat * 0.12})` }} />
          <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <line key={i} x1={-40 + i * 120} y1={H} x2={260 + i * 120} y2={0} stroke={`rgba(255,255,255,${0.05 + (i % 2) * 0.03})`} strokeWidth={i % 2 ? 18 : 3} />
            ))}
          </svg>
          <div style={{ position: "absolute", left: 32, top: 30, fontFamily: "Inter", fontWeight: 700, fontSize: 22, letterSpacing: 7, color: "rgba(255,255,255,0.6)" }}>PC GAME</div>
          <div style={{ position: "absolute", left: 32, right: 32, top: 90, fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color: "#f4f1ea", textShadow: "0 6px 24px rgba(0,0,0,0.7)" }}>{words}</div>
        </div>
        <div style={{ position: "absolute", top: 0, left: W - D / 2, width: D, height: H, transform: "rotateY(90deg)", background: "linear-gradient(90deg, #08090b, #171a20)", borderRadius: 4 }} />
      </div>
    </div>
  );
}

function Tag({ f, plan, P, accent, tension, stamp, stampLead, flip, fps }) {
  // Pendulum swing kicked on bar starts; pulled taut (and trembling) on the tension hit.
  let swing = 0;
  for (const p of plan.pulses) {
    if (p.frame > f) break;
    if (f - p.frame < fps * 1.5) swing += Math.exp(-(f - p.frame) / (fps * 0.45)) * Math.sin(((f - p.frame) / fps) * 9) * (p.bar ? 3 : 1.2);
  }
  const taut = tension != null ? ramp(f, tension, tension + Math.round(fps * 0.12), ease.out) * (stamp != null ? 1 - ramp(f, stamp + 4, stamp + Math.round(fps * 0.5)) : 1) : 0;
  const angle = (-8 + swing) * (1 - taut) + Math.sin(f * 2.1) * 0.8 * taut;
  const lift = -46 * taut;
  const squash = stamp != null ? settle(f, stamp, 0.5, fps * 0.1) : 0;
  const flipP = flip != null ? ramp(f, flip - Math.round(fps * 0.22), flip, ease.inOut) : 0;
  const rotY = flipP * 180 + (flip != null ? settle(f, flip, 0.55, fps * 0.09) * 7 : 0);
  return (
    <>
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <line x1={ANCHOR.x} y1={ANCHOR.y} x2={ANCHOR.x + 140 - Math.sin((angle * Math.PI) / 180) * TAG.string} y2={ANCHOR.y + TAG.string + lift} stroke="rgba(235,230,215,0.8)" strokeWidth={3} />
      </svg>
      <div style={{ position: "absolute", left: ANCHOR.x + 140 - TAG.w / 2, top: ANCHOR.y, width: TAG.w, height: TAG.string + TAG.h, transformOrigin: `50% 0`, transform: `rotate(${angle}deg) translateY(${lift}px)` }}>
        <div style={{ position: "absolute", left: 0, top: TAG.string, width: TAG.w, height: TAG.h, perspective: 1400 }}>
          <div style={{ position: "relative", width: TAG.w, height: TAG.h, transformStyle: "preserve-3d", transform: `rotateY(${rotY}deg) scale(${1 + 0.08 * squash}, ${1 - 0.12 * squash})`, transformOrigin: "50% 0" }}>
            <Face front P={P} />
            <Face P={P} accent={accent} />
          </div>
        </div>
        {/* the stamp: falls from above, contact exactly on the stamp frame, stays as ink */}
        {stamp != null && f >= stampLead ? <Stamp f={f} lead={stampLead} at={stamp} P={P} accent={accent} flipP={flipP} /> : null}
      </div>
    </>
  );
}

function Face({ front, P, accent }) {
  const base = { position: "absolute", inset: 0, backfaceVisibility: "hidden", borderRadius: 16, boxShadow: "0 30px 60px rgba(0,0,0,0.65)", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", overflow: "hidden" };
  const hole = <div style={{ position: "absolute", left: TAG.w / 2 - 14, top: 14, width: 28, height: 28, borderRadius: 14, background: "#08080a", boxShadow: "inset 0 2px 5px rgba(0,0,0,0.9)" }} />;
  if (front) {
    return (
      <div style={{ ...base, background: `linear-gradient(172deg, ${PAPER}, #d6cdb9)` }}>
        {hole}
        <div style={{ fontFamily: "Anton", fontSize: 126, color: INK, marginTop: 26 }}>{P.was || ""}</div>
      </div>
    );
  }
  return (
    <div style={{ ...base, transform: "rotateY(180deg)", background: "linear-gradient(172deg, #fbf8f0, #e4dccb)" }}>
      {hole}
      <div style={{ fontFamily: "Inter", fontWeight: 700, fontSize: 32, color: "#625e55", textDecoration: "line-through", marginTop: 30 }}>{P.was || ""}</div>
      <div style={{ fontFamily: "Anton", fontSize: 138, color: INK, lineHeight: 1 }}>{P.now || ""}</div>
      {P.discount != null ? <div style={{ position: "absolute", right: -6, top: 18, transform: "rotate(8deg)", fontFamily: "Anton", fontSize: 40, color: "#071009", background: accent, padding: "2px 14px", borderRadius: 8 }}>−{P.discount}%</div> : null}
    </div>
  );
}

function Stamp({ f, lead, at, P, accent, flipP }) {
  if (P.discount == null) return null;
  const p = ramp(f, lead, at, ease.in);           // travel: from above the frame to contact
  const s = 3.2 - 2.2 * p + settle(f, at, 0.7, 4) * 0.06;
  const y = -900 * (1 - p);
  // During the flip the slab lifts off; the back face carries its own badge.
  const shrink = 0;
  const off = flipP;
  return (
    <div style={{ position: "absolute", left: TAG.w / 2 - 260, top: TAG.string + TAG.h / 2 - 120 + y, width: 520, height: 240, transform: `rotate(${-9 - 10 * off}deg) scale(${s * (1 + 0.15 * off)}) translate(${off * 140}px, ${-off * 420}px)`, opacity: 1 - off, transformOrigin: "50% 50%", display: "flex", alignItems: "center", justifyContent: "center", background: accent, borderRadius: 22, boxShadow: `0 ${30 * (1 - p) + 8}px ${60 * (1 - p) + 20}px rgba(0,0,0,0.55), 0 0 ${60 * impulse(f, at, 10)}px ${accent}`, fontFamily: "Anton", fontSize: 170, color: "#071009", letterSpacing: 2 }}>
      −{P.discount}%
    </div>
  );
}

// Contact burst: a shock ring and dust, deterministic.
function Burst({ f, at, seed, accent, fps }) {
  const life = Math.round(fps * 0.7);
  if (f < at || f > at + life) return null;
  const t = (f - at) / life;
  const cx = TAG_CENTER.x, cy = TAG_CENTER.y;
  const parts = [];
  for (let i = 0; i < 34; i++) {
    const a = rand(seed, i + 100) * Math.PI * 2;
    const sp = 200 + rand(seed, i + 200) * 520;
    const d = sp * (1 - Math.pow(1 - t, 3));
    parts.push(<circle key={i} cx={cx + Math.cos(a) * d} cy={cy + Math.sin(a) * d * 0.55 + t * t * 160} r={2 + rand(seed, i) * 5} fill={`rgba(255,248,235,${(1 - t) * 0.85})`} />);
  }
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <ellipse cx={cx} cy={cy} rx={80 + t * 640} ry={40 + t * 280} fill="none" stroke={accent} strokeOpacity={(1 - t) * 0.8} strokeWidth={14 * (1 - t) + 1} />
      {parts}
    </svg>
  );
}
