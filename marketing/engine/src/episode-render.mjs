#!/usr/bin/env node
// Renders an episode plan (src/episode.mjs output) with its own composition.
//   node src/episode-render.mjs --project projects/defilade --out renders/Defilade-01.mp4 [--fps 30] [--stills 0,770,1387] [--debug]
// --fps 30 renders a draft from the same plan (frames rescaled); the final uses the plan's own fps.
import fs from "node:fs";
import path from "node:path";
import { renderPlan, renderStills } from "./render.mjs";

const args = {};
const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith("--")) args[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith("--") ? av[++i] : true;
const project = path.resolve(args.project || "projects/defilade");
const planFile = fs.existsSync(path.join(project, "shotplan.json")) ? "shotplan.json" : "episode-plan.json";
let plan = JSON.parse(fs.readFileSync(path.join(project, planFile), "utf8"));
const gl = plan.kind === "shotplan" ? "angle" : null; // real 3D needs WebGL
const id = plan.episode ? plan.episode[0].toUpperCase() + plan.episode.slice(1) : "Edit";

if (args.fps && Number(args.fps) !== plan.fps && plan.kind !== "shotplan") {
  // Re-time every frame from its own source second at the new rate (never by accumulating).
  const fps = Number(args.fps), s0 = plan.excerpt.startSeconds;
  const fr = (sec) => Math.round((sec - s0) * fps);
  const k = fps / plan.fps;
  plan = { ...plan, fps, excerpt: { ...plan.excerpt, frames: fr(plan.excerpt.endSeconds) },
    events: plan.events.map((e) => ({ ...e, frame: fr(e.sourceSeconds) })),
    beatFrames: Object.fromEntries(Object.entries(plan.beatFrames).map(([b, v]) => [b, Math.round(v * k)])),
    pulses: plan.pulses.map((p) => ({ ...p, frame: Math.round(p.frame * k) })), hits: plan.hits.map((h) => ({ ...h, frame: Math.round(h.frame * k) })) };
}
if (args.debug) plan.debug = true;
const t0 = Date.now();
if (args.stills) {
  const frames = String(args.stills).split(",").map(Number);
  const files = await renderStills({ plan, projectDir: project, frames, outDir: path.resolve(args.out || path.join(project, "stills")), compositionId: id, scale: Number(args.scale || 0.5), gl });
  console.log(`✓ ${files.length} stills in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
} else {
  const out = path.resolve(args.out || `renders/${path.basename(project)}.mp4`);
  let last = -1;
  await renderPlan({ plan, projectDir: project, out, compositionId: id, gl, concurrency: args.concurrency ? Number(args.concurrency) : null, frameRange: args.range ? args.range.split("-").map(Number) : null, onProgress: ({ progress }) => { const p = Math.floor(progress * 10); if (p !== last) { last = p; process.stdout.write(`${p * 10}% `); } } });
  console.log(`\n✓ ${path.relative(process.cwd(), out)} (${plan.excerpt.frames} frames at ${plan.fps} fps) rendered in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
