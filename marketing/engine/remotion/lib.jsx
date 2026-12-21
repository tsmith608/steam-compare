// Frame-driven motion helpers. Everything is a pure function of the frame, the plan and
// the seed: scrubbing, out-of-order rendering and preview all produce the same image.
import { interpolate, Easing } from "remotion";

export const ease = {
  out: Easing.bezier(0.16, 1, 0.3, 1),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  in: Easing.bezier(0.55, 0, 1, 0.45),
  snap: Easing.bezier(0.7, 0, 0.84, 0),
};

export const clamp01 = (x) => Math.max(0, Math.min(1, x));

// 0→1 between two frames.
export const ramp = (f, a, b, e = ease.out) => (b <= a ? (f >= a ? 1 : 0) : interpolate(f, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: e }));

// A one-shot impulse at frame `at` that decays over `decay` frames (0 before `at`).
export const impulse = (f, at, decay = 10) => (f < at ? 0 : Math.exp(-(f - at) / decay));

// Damped spring settle after contact: overshoot then rest, starting at `at`.
export const settle = (f, at, freq = 0.45, damp = 7) => (f < at ? 0 : Math.exp(-(f - at) / damp) * Math.cos((f - at) * freq));

// Deterministic random from integers.
export function rand(seed, i) {
  let x = Math.sin(seed * 9301 + i * 49297 + 233280) * 43758.5453;
  return x - Math.floor(x);
}

// Cue lookup: plan.cues by name; missing cues return null so scenes can degrade.
export function cueMap(plan) {
  const m = {};
  for (const c of plan.cues) m[c.name] = c;
  return m;
}

// Sum of recent pulse impulses (beat-synced breathing), bars weighted higher.
export function pulseLevel(f, pulses, decay = 9) {
  let v = 0;
  for (const p of pulses) {
    if (p.frame > f) break;
    if (f - p.frame < decay * 5) v = Math.max(v, (p.bar ? 1 : 0.55) * Math.exp(-(f - p.frame) / decay));
  }
  return v;
}

export const ACCENT = { sale: "#3dff8c", trend: "#ffb020", history: "#ff3b3b", general: "#ff3b3b" };
