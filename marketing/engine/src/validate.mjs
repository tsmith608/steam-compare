// Validates an edit plan (generated or hand-edited) and returns specific fixes.
import { SCENE_TYPES } from "./planner.mjs";

export function validatePlan(plan, { songDuration } = {}) {
  const errors = [];
  const warn = [];
  const need = (cond, msg) => { if (!cond) errors.push(msg); };
  need(plan && plan.version === 1, "plan.version must be 1.");
  if (!plan) return { ok: false, errors, warnings: warn };
  need([24, 25, 30, 50, 60].includes(plan.fps), `fps ${plan.fps} isn't supported; use 30 or 60.`);
  need(plan.width > 0 && plan.height > 0, "width/height missing.");
  const ex = plan.excerpt || {};
  need(ex.endSeconds > ex.startSeconds, "excerpt.endSeconds must be after startSeconds.");
  if (songDuration != null) need(ex.endSeconds <= songDuration + 0.01, `The excerpt ends at ${ex.endSeconds}s but the song is only ${songDuration}s; use ${songDuration.toFixed(2)} or earlier.`);
  const frames = Math.round((ex.endSeconds - ex.startSeconds) * plan.fps);
  need(Math.abs(frames - ex.frames) <= 1, `excerpt.frames is ${ex.frames}; it should be ${frames} for ${plan.fps} fps.`);
  const names = new Set();
  for (const c of plan.cues || []) {
    names.add(c.name);
    const local = c.sourceSeconds - ex.startSeconds;
    const f = Math.round(local * plan.fps);
    need(Math.abs(f - c.frame) <= 1, `Cue "${c.name}" frame ${c.frame} doesn't match its time (${c.sourceSeconds}s → frame ${f}). Recompute frames from sourceSeconds.`);
    need(c.frame >= 0 && c.frame <= ex.frames, `Cue "${c.name}" (frame ${c.frame}) is outside the edit (0–${ex.frames}).`);
    need(c.startFrame <= c.frame && c.startFrame >= 0, `Cue "${c.name}" starts after its contact frame.`);
  }
  for (const s of plan.scenes || []) {
    need(SCENE_TYPES.includes(s.type), `Scene "${s.id}" has unknown type "${s.type}". Use one of: ${SCENE_TYPES.join(", ")}.`);
    need(names.has(s.from) && (names.has(s.to) || s.to === "end"), `Scene "${s.id}" refers to a cue that doesn't exist (${s.from} → ${s.to}).`);
  }
  for (const c of plan.captions || []) {
    need(Array.isArray(c.lines) && c.lines.length && c.lines.every((l) => typeof l === "string" && l.trim()), `Caption "${c.id}" needs at least one non-empty line.`);
    need(names.has(c.from) && (names.has(c.to) || c.to === "end"), `Caption "${c.id}" refers to a missing cue (${c.from} → ${c.to}).`);
    const a = plan.cues.find((x) => x.name === c.from)?.frame, b = c.to === "end" ? ex.frames : plan.cues.find((x) => x.name === c.to)?.frame;
    if (a != null && b != null) {
      const words = c.lines.join(" ").split(/\s+/).length;
      const secs = (b - a) / plan.fps;
      if (secs < words / 3.5) warn.push(`Caption "${c.id}" is up ${secs.toFixed(2)}s for ${words} words; it may flash by.`);
    }
    if (c.lines.some((l) => l.length > 22) && c.size !== "s") warn.push(`Caption "${c.id}" has a long line; it may wrap at phone size.`);
  }
  for (const iss of plan.story?.issues || []) if (iss.severity === "error") errors.push(`Story: ${iss.message}`);
  return { ok: errors.length === 0, errors, warnings: warn };
}
