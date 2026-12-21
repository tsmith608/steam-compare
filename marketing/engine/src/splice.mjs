#!/usr/bin/env node
// Re-render only frames a..b of an episode and splice them into an existing full render.
//   node src/splice.mjs --project projects/defilade-v2 --video renders/Defilade-03.mp4 --range 1300-1420 [--debug]
// The original audio track is kept untouched (stream copy); only the picture is re-encoded, so the
// sync measured on the full render still holds. The old file is kept as <name>.prev.mp4.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : true]] : acc), []));
const video = path.resolve(args.video);
const [a, b] = String(args.range).split("-").map(Number);
if (!fs.existsSync(video) || !(b >= a)) { console.error("need --video <existing mp4> and --range a-b"); process.exit(1); }
const part = video.replace(/\.mp4$/, `.part-${a}-${b}.mp4`);
execFileSync("node", ["src/episode-render.mjs", "--project", args.project, "--out", part, "--range", `${a}-${b}`, ...(args.debug ? ["--debug"] : [])], { stdio: "inherit" });
const fps = Number(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v", "-show_entries", "stream=r_frame_rate", "-of", "csv=p=0", video]).toString().trim().split("/")[0]);
const prev = video.replace(/\.mp4$/, ".prev.mp4");
fs.copyFileSync(video, prev);
const fc = `[0:v]trim=end_frame=${a},setpts=PTS-STARTPTS[v0];[1:v]setpts=PTS-STARTPTS[v1];[0:v]trim=start_frame=${b + 1},setpts=PTS-STARTPTS[v2];[v0][v1][v2]concat=n=3:v=1:a=0[v]`;
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", prev, "-i", part, "-filter_complex", fc, "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-r", String(fps), "-c:a", "copy", video], { stdio: "inherit" });
fs.unlinkSync(part);
console.log(`✓ spliced frames ${a}-${b} into ${path.relative(process.cwd(), video)} (previous version: ${path.basename(prev)})`);
