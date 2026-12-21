// Choreography primitives. Pure functions of the frame: deterministic at any fps, any order.
//
// A "strike" is one physical event built around a measured transient (the impact frame):
//   anticipation (small counter-move) → acceleration (ease-in) → IMPACT (exact frame)
//   → overshoot (damped spring) → secondary reaction → recovery.
// Everything that should finish ON a hit uses strike/arrive; nothing important starts on it.

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const smooth = (t) => t * t * (3 - 2 * t);

// Easing family (cubic-bezier equivalents, evaluated exactly).
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) { const d = dx(t); if (Math.abs(d) < 1e-6) break; t -= (sx(t) - x) / d; }
    return sy(clamp01(t));
  };
}
export const E = {
  linear: (t) => t,
  out: bezier(0.16, 1, 0.3, 1), // expo-ish settle
  outBack: (t) => { const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
  in: bezier(0.55, 0, 1, 0.45),
  inHard: (t) => t * t * t * t, // accelerate into a hit
  inOut: bezier(0.65, 0, 0.35, 1),
  whip: bezier(0.7, 0, 0.2, 1), // slow-fast-slow camera whip
  snap: bezier(0.9, 0, 0.1, 1),
};

// 0→1 between frames a and b.
export const ramp = (f, a, b, e = E.out) => (b <= a ? (f >= a ? 1 : 0) : e(clamp01((f - a) / (b - a))));

// Arrive EXACTLY at `impact`: 0 until impact-lead, accelerates, 1 at impact.
export const arrive = (f, impact, lead = 8, e = E.inHard) => (f >= impact ? 1 : f <= impact - lead ? 0 : e((f - (impact - lead)) / lead));

// Damped oscillation after an impact (for overshoot / suspension / recoil). 0 before impact.
export const spring = (f, impact, { freq = 0.42, decay = 7, amp = 1 } = {}) => (f < impact ? 0 : amp * Math.exp(-(f - impact) / decay) * Math.sin((f - impact) * freq + Math.PI / 2) );
// One-sided decay (flash, shock).
export const decay = (f, impact, d = 10) => (f < impact ? 0 : Math.exp(-(f - impact) / d));
// Pre-impact build (tension rises toward the hit, 0 after).
export const build = (f, impact, lead = 20) => (f >= impact || f < impact - lead ? 0 : ((f - (impact - lead)) / lead) ** 2);

// The full strike envelope: returns {pos, vel-ish, flash}.
//  pos: -antic (counter-move) → 1 at impact → overshoot → 1
export function strike(f, impact, { antic = 0.08, anticFrames = 6, lead = 8, over = 0.12, freq = 0.5, settle = 6 } = {}) {
  let pos;
  if (f < impact - lead - anticFrames) pos = 0;
  else if (f < impact - lead) pos = -antic * Math.sin(((f - (impact - lead - anticFrames)) / anticFrames) * (Math.PI / 2));
  else if (f < impact) pos = lerp(-antic, 1, E.inHard((f - (impact - lead)) / lead));
  else pos = 1 + over * Math.exp(-(f - impact) / settle) * Math.sin((f - impact) * freq);
  return { pos, flash: decay(f, impact, 5), shock: decay(f, impact, 14) };
}

// Piecewise keyframes: [[frame, value, easeIntoThisKey?], ...] with numbers or [x,y,z] arrays.
export function keys(f, ks) {
  if (f <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    const [f1, v1, e = E.inOut] = ks[i];
    const [f0, v0] = ks[i - 1];
    if (f <= f1) {
      const t = f1 === f0 ? 1 : e(clamp01((f - f0) / (f1 - f0)));
      return Array.isArray(v0) ? v0.map((x, j) => lerp(x, v1[j], t)) : lerp(v0, v1, t);
    }
  }
  return ks[ks.length - 1][1];
}

// Deterministic hash noise.
export function rand(a, b = 0) {
  const x = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453;
  return x - Math.floor(x);
}
export function noise1(t, seed = 0) {
  const i = Math.floor(t), fr = t - i;
  return lerp(rand(i, seed), rand(i + 1, seed), smooth(fr)) * 2 - 1;
}

// Sum of decaying impulses from a list of frames (e.g. every kick in a window) → a 0..1 driver.
export function pulses(f, frames, d = 6, weights = null) {
  let v = 0;
  for (let i = 0; i < frames.length; i++) {
    const p = frames[i];
    if (p > f) break;
    if (f - p < d * 6) v = Math.max(v, (weights ? weights[i] : 1) * Math.exp(-(f - p) / d));
  }
  return v;
}
// How many of `frames` have happened by f (for staggered reveals driven by percussion).
export const countBy = (f, frames) => { let n = 0; for (const p of frames) if (p <= f) n++; return n; };
