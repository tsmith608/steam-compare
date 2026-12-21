#!/usr/bin/env node
// Maps an editorial cue sheet (beats → words and picture) onto a NEW song.
//
//   node src/episode.mjs --cues "inbox/Defilade-Cues.json" --song-project projects/bomber \
//        --project projects/defilade --fps 60 [--return P04]
//
// The editorial beat numbers stay; their times come from the song's own measured hits:
//   beat 40 = the chosen bass return (a payoff candidate after a calmer section)
//   beat 24 = the texture change before it (the section boundary)
//   beats 21–23 = three consecutive clear pulses just before the texture change
//   beat 32 = a strong hit ~5 s before the return; beat 39 = the hit just before it
//   beat 48 = a strong hit ~5–6 s after the return; beat 0 = a bar start ~14.5 s before beat 24
// Other beats are interpolated between anchors and snapped to the nearest real hit/beat.
// Writes episode-plan.json (the adjusted cue data, a new file) and cue-sheet.md.
import fs from "node:fs";
import path from "node:path";

const args = {};
const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith("--")) args[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith("--") ? av[++i] : true;
const die = (m) => { console.error(`✗ ${m}`); process.exit(1); };

const cues = JSON.parse(fs.readFileSync(args.cues || die("--cues"), "utf8"));
const songProject = path.resolve(args["song-project"] || die("--song-project"));
const a = JSON.parse(fs.readFileSync(path.join(songProject, "analysis.json"), "utf8"));
const project = path.resolve(args.project || die("--project"));
const fps = Number(args.fps || 60);
fs.mkdirSync(project, { recursive: true });

const beat = 60 / a.tempo.bpm;
const half = a.tempo.bpm > 135 ? beat * 2 : beat; // very fast songs: half-time pulse
const hits = a.events.filter((e) => e.strength >= 0.35 && !e.type.includes("bright_tick"));
const beats = a.beats.map((b) => b.t);
const nearestBeat = (t) => beats.reduce((p, b) => (Math.abs(b - t) < Math.abs(p - t) ? b : p), beats[0]);
// Snap to the strongest real hit within ±tol, else to the nearest beat.
function snap(t, tol = 0.12) {
  const c = hits.filter((h) => Math.abs(h.t - t) <= tol);
  if (c.length) return c.reduce((p, h) => (h.strength - Math.abs(h.t - t) > p.strength - Math.abs(p.t - t) ? h : p)).t;
  return nearestBeat(t);
}
const strongNear = (t, tol) => {
  const c = hits.filter((h) => Math.abs(h.t - t) <= tol).sort((x, y) => y.strength - x.strength);
  return c.length ? c[0].t : nearestBeat(t);
};

// 1. The return.
const ret = args.return ? a.payoffs.find((p) => p.id === args.return) : a.payoffs.filter((p) => {
  const i = a.sections.findIndex((s) => Math.abs(s.start - p.t) < 0.1);
  return i > 0 && a.sections[i].energy === "high" && a.sections[i - 1].energy !== "high" && a.source.duration - p.t > 7;
}).sort((x, y) => y.score - x.score)[0];
if (!ret) die("No bass return with a calmer section before it; pass --return Pxx.");
const secIdx = a.sections.findIndex((s) => Math.abs(s.start - ret.t) < 0.1);
// The calmer section starts here. The edit needs ~9.8 s (16 editorial beats) from the texture
// change to the return; if the calm section is much longer, use the bar start inside it nearest that.
const barStarts = a.beats.filter((b) => b.bar_start).map((b) => b.t);
const nearestBar = (t) => barStarts.reduce((p, b) => (Math.abs(b - t) < Math.abs(p - t) ? b : p));
const calmStart = a.sections[secIdx - 1].start;
const texture = ret.t - calmStart > 11.5 ? nearestBar(ret.t - 9.8) : calmStart;
const A = { 40: ret.t, 24: snap(texture, 0.08) };
// Three clear pulses before the texture change, one half-time pulse apart.
A[23] = snap(A[24] - half);
A[22] = snap(A[23] - half);
A[21] = snap(A[22] - half);
A[39] = snap(A[40] - beat * 2, 0.08);
A[32] = strongNear(A[40] - 5.0, 0.4);
A[48] = strongNear(A[40] + 5.4, 0.4);
const bar0 = nearestBar(A[24] - 14.5);
A[0] = bar0;
const end = A[48] + 1.6; // a short tail after the last accent
const anchors = Object.keys(A).map(Number).sort((x, y) => x - y);
function timeOf(b) {
  if (A[b] != null) return A[b];
  const lo = anchors.filter((x) => x < b).pop(), hi = anchors.find((x) => x > b);
  const t = A[lo] + ((b - lo) / (hi - lo)) * (A[hi] - A[lo]);
  return snap(t, 0.1);
}

const start = A[0];
const frameOf = (t) => Math.round((t - start) * fps); // each frame from its own audio time
const events = cues.events.map((e) => {
  const t = timeOf(e.beat);
  return { ...e, sourceSeconds: +t.toFixed(3), localSeconds: +(t - start).toFixed(3), frame: frameOf(t), anchor: A[e.beat] != null, reference_frame_60fps: e.reference_frame_60fps };
});
// Every beat 0..48 gets a time too (credits and holds refer to beat numbers).
const beatFrames = {};
for (let b = 0; b <= 48; b++) beatFrames[b] = frameOf(timeOf(b));
const plan = {
  version: 1,
  kind: "episode",
  episode: "defilade",
  title: cues.title,
  fps, width: 1080, height: 1920,
  song: { analysis: path.relative(project, path.join(songProject, "analysis.json")), master: "master.wav", bpm: a.tempo.bpm, pulse_seconds: +half.toFixed(4) },
  excerpt: { startSeconds: +start.toFixed(3), endSeconds: +end.toFixed(3), durationSeconds: +(end - start).toFixed(3), frames: frameOf(end) },
  anchors: Object.fromEntries(Object.entries(A).map(([k, v]) => [k, { sourceSeconds: +v.toFixed(3), frame: frameOf(v) }])),
  return: { marker: ret.id, sourceSeconds: ret.t, why: `low end +${ret.bass_arrival_db} dB after the calmer section from ${calmStart.toFixed(2)} s; texture change on beat 24 at ${texture.toFixed(2)} s` },
  beatFrames,
  events,
  credits: cues.persistent_credits,
  sources: cues.sources,
  pulses: a.beats.filter((b) => b.t >= start && b.t < end).map((b) => ({ frame: frameOf(b.t), bar: b.bar_start })),
  hits: hits.filter((h) => h.t >= start && h.t < end).map((h) => ({ frame: frameOf(h.t), strength: h.strength })),
  seed: 11,
};
fs.writeFileSync(path.join(project, "episode-plan.json"), JSON.stringify(plan, null, 1));
fs.copyFileSync(args.cues, path.join(project, "editorial-cues.original.json"));
// The master audio for the renderer.
const master = path.join(project, "master.wav");
if (!fs.existsSync(master)) { try { fs.linkSync(path.join(songProject, "master.wav"), master); } catch { fs.copyFileSync(path.join(songProject, "master.wav"), master); } }

const L = [`# Cue sheet: ${cues.title}`, "", `Song excerpt ${plan.excerpt.startSeconds}–${plan.excerpt.endSeconds} s (${plan.excerpt.durationSeconds} s, ${plan.excerpt.frames} frames at ${fps} fps). Return ${ret.id} at ${ret.t} s on beat 40: ${plan.return.why}. Pulse ${half.toFixed(3)} s (half-time of ${a.tempo.bpm} BPM).`, "", "| Beat | Song time | Edit time | Frame | Anchor | Operation | Copy |", "|---:|---:|---:|---:|---|---|---|"];
for (const e of events) L.push(`| ${e.beat} | ${e.sourceSeconds} | ${e.localSeconds} | ${e.frame} | ${e.anchor ? "yes" : ""} | ${e.operation} | ${e.lines.join(" / ") || "—"} |`);
L.push("", "Anchors: " + Object.entries(plan.anchors).map(([b, v]) => `beat ${b} = ${v.sourceSeconds} s (frame ${v.frame})`).join("; ") + ".");
fs.writeFileSync(path.join(project, "cue-sheet.md"), L.join("\n") + "\n");
console.log(`✓ ${path.relative(process.cwd(), project)}: ${plan.excerpt.startSeconds}–${plan.excerpt.endSeconds} s (${plan.excerpt.durationSeconds} s), return ${ret.id} @ ${ret.t} on beat 40`);
