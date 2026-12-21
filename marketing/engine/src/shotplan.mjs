#!/usr/bin/env node
// Director v2: turns an episode script (macro sequences → meso shots → micro moments) plus the
// song's transient map (analyzer/events.py) into a frame-exact shot plan.
//
//   node src/shotplan.mjs --script episodes/defilade/v2-script.mjs --song-project projects/bomber \
//        --project projects/defilade-v2 [--fps 60]
//
// Each micro moment names WHAT should land (e.g. "turret locks") and WHERE in the song to look
// (a target second and a search window) and WHICH sounds qualify (kick, snare, bass_accent, drop…).
// The planner snaps it to the strongest qualifying transient, never to the bare grid, and records
// the measured time, the type, intensity and the offset from the target. Layer tracks in the
// renderer then build anticipation/overshoot around those impact frames.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const args = {};
const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith("--")) args[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith("--") ? av[++i] : true;
const die = (m) => { console.error(`✗ ${m}`); process.exit(1); };

const script = (await import(pathToFileURL(path.resolve(args.script || die("--script"))).href)).default;
const songProject = path.resolve(args["song-project"] || die("--song-project"));
const project = path.resolve(args.project || die("--project"));
const fps = Number(args.fps || 60);
const ev = JSON.parse(fs.readFileSync(path.join(songProject, "events.json"), "utf8"));
const analysis = JSON.parse(fs.readFileSync(path.join(songProject, "analysis.json"), "utf8"));
fs.mkdirSync(project, { recursive: true });

const start = script.excerpt.start, end = script.excerpt.end;
const frameOf = (t) => Math.round((t - start) * fps);
const events = ev.events.filter((e) => e.t >= start - 0.5 && e.t <= end + 0.5);

// Snap a moment to the strongest qualifying transient in its window (closer to target wins ties).
function snap(m) {
  if (m.exact != null) return { t: m.exact, type: "fixed", intensity: 1, confidence: 1 };
  const types = m.on || ["kick", "snare", "bass_accent"];
  const w = m.window ?? 0.18;
  const c = events.filter((e) => types.includes(e.type) && Math.abs(e.t - m.at) <= w && e.intensity >= (m.min ?? 0.3));
  if (!c.length) return { t: m.at, type: "grid", intensity: 0, confidence: 0, fallback: true };
  const best = c.reduce((p, e) => (e.intensity * e.confidence - Math.abs(e.t - m.at) * 0.8 > p.intensity * p.confidence - Math.abs(p.t - m.at) * 0.8 ? e : p));
  return best;
}

const moments = {};
const diag = [];
for (const seq of script.sequences) {
  for (const [name, m] of Object.entries(seq.moments)) {
    const s = snap(m);
    const key = `${seq.id}.${name}`;
    moments[key] = { t: +s.t.toFixed(4), frame: frameOf(s.t), type: s.type, intensity: s.intensity, offset_ms: Math.round((s.t - m.at) * 1000), fallback: !!s.fallback, layers: m.layers || [] };
    diag.push({ key, ...moments[key], target: m.at });
  }
}
// Moments must stay in order inside each sequence.
for (const seq of script.sequences) {
  const ks = Object.keys(seq.moments).map((n) => `${seq.id}.${n}`);
  for (let i = 1; i < ks.length; i++) if (moments[ks[i]].frame < moments[ks[i - 1]].frame) die(`${ks[i]} lands before ${ks[i - 1]}`);
}

// Percussion lanes in frames (the micro layer: hats drive small developments, kicks the world).
const lane = (types, min) => events.filter((e) => types.includes(e.type) && e.intensity >= min && e.t >= start && e.t < end).map((e) => frameOf(e.t));
const frames = frameOf(end);
const band = (name) => Array.from({ length: frames }, (_, i) => ev.bands[name][Math.min(ev.bands[name].length - 1, Math.round((start + i / fps) * ev.bands.rate))]);
const beats = analysis.beats.filter((b) => b.t >= start && b.t < end).map((b) => ({ frame: frameOf(b.t), bar: !!b.bar_start }));

const plan = {
  version: 2, kind: "shotplan", episode: script.episode, title: script.title, fps, width: 1080, height: 1920,
  excerpt: { startSeconds: start, endSeconds: end, durationSeconds: +(end - start).toFixed(3), frames },
  sequences: script.sequences.map((s) => ({ id: s.id, name: s.name, from: frameOf(s.from), to: frameOf(s.to), idea: s.idea })),
  moments,
  lanes: { kick: lane(["kick"], 0.55), snare: lane(["snare"], 0.5), hat: lane(["hat"], 0.35), bass: lane(["bass_accent"], 0.5), sync: lane(["syncopation"], 0.5) },
  bands: { low: band("low"), mid: band("mid"), high: band("high") },
  beats,
  copy: script.copy, credits: script.credits, sources: script.sources,
};
fs.writeFileSync(path.join(project, "shotplan.json"), JSON.stringify(plan));
const master = path.join(project, "master.wav");
if (!fs.existsSync(master)) { try { fs.linkSync(path.join(songProject, "master.wav"), master); } catch { fs.copyFileSync(path.join(songProject, "master.wav"), master); } }

// Human-readable shot sheet + diagnostics.
const L = [`# Shot plan: ${script.title}`, "", `Excerpt ${start}–${end} s (${plan.excerpt.durationSeconds} s, ${frames} frames at ${fps} fps).`, ""];
for (const s of script.sequences) {
  L.push(`## ${s.id} — ${s.name} (${s.from}–${s.to} s, frames ${frameOf(s.from)}–${frameOf(s.to)})`, "", s.idea, "", "| Moment | Target | Landed | Frame | Sound | Intensity | Layers |", "|---|---:|---:|---:|---|---:|---|");
  for (const n of Object.keys(s.moments)) {
    const m = moments[`${s.id}.${n}`];
    L.push(`| ${n} | ${s.moments[n].at ?? s.moments[n].exact} | ${m.t} | ${m.frame} | ${m.fallback ? "grid (no transient)" : m.type} | ${m.intensity} | ${m.layers.join(", ")} |`);
  }
  L.push("");
}
fs.writeFileSync(path.join(project, "shot-sheet.md"), L.join("\n"));
fs.writeFileSync(path.join(project, "diagnostics.csv"), "key,target_s,landed_s,frame,type,intensity,offset_ms,fallback\n" + diag.map((d) => [d.key, d.target, d.t, d.frame, d.type, d.intensity, d.offset_ms, d.fallback].join(",")).join("\n") + "\n");
const fb = diag.filter((d) => d.fallback);
console.log(`✓ ${path.relative(process.cwd(), project)}: ${frames} frames, ${diag.length} moments (${fb.length} on the grid without a transient${fb.length ? ": " + fb.map((d) => d.key).join(", ") : ""})`);
console.log(`  lanes: ${Object.entries(plan.lanes).map(([k, v]) => `${k} ${v.length}`).join(", ")}`);
