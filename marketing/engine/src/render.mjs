// Renders a validated plan to MP4 (H.264, yuv420p, AAC stereo, constant frame rate).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function browser() {
  if (process.env.REMOTION_BROWSER) return process.env.REMOTION_BROWSER;
  const local = "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell";
  return fs.existsSync(local) ? local : null; // null: Remotion downloads its own
}

// The project's public folder: fonts plus the decoded master audio (never the original file).
function preparePublic(projectDir) {
  const pub = path.join(projectDir, "public");
  fs.mkdirSync(path.join(pub, "fonts"), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, "assets/fonts"))) fs.copyFileSync(path.join(ROOT, "assets/fonts", f), path.join(pub, "fonts", f));
  const master = path.join(projectDir, "master.wav");
  if (!fs.existsSync(master)) throw new Error(`No master.wav in ${projectDir}; run analyze first.`);
  const dst = path.join(pub, "master.wav");
  if (!fs.existsSync(dst) || fs.statSync(dst).size !== fs.statSync(master).size) {
    try { fs.rmSync(dst, { force: true }); fs.linkSync(master, dst); } catch { fs.copyFileSync(master, dst); }
  }
  return pub;
}

export async function renderPlan({ plan, projectDir, out, onProgress, debug = false, frameRange = null, compositionId = "Edit", gl = null, concurrency = null }) {
  const pub = preparePublic(projectDir);
  const serveUrl = await bundle({ entryPoint: path.join(ROOT, "remotion/index.jsx"), publicDir: pub });
  const inputProps = { plan: { ...plan, debug: debug || !!plan.debug } };
  const composition = await selectComposition({ serveUrl, id: compositionId, inputProps, browserExecutable: browser(), chromiumOptions: gl ? { gl } : {} });
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  await renderMedia({
    composition, serveUrl, inputProps, codec: "h264", pixelFormat: "yuv420p", audioCodec: "aac", audioBitrate: "320k",
    outputLocation: out, browserExecutable: browser(), imageFormat: "jpeg", jpegQuality: 92, crf: 18, colorSpace: "bt709",
    concurrency: concurrency || Math.max(1, Math.min(8, (await import("node:os")).cpus().length)),
    chromiumOptions: gl ? { gl } : {}, timeoutInMilliseconds: 120000,
    frameRange,
    onProgress: ({ progress, renderedFrames, encodedFrames, stitchStage }) => onProgress?.({ progress, renderedFrames, encodedFrames, stage: stitchStage }),
  });
  return out;
}

// Still frames for inspection (PNG), from the same bundle and props as the video.
export async function renderStills({ plan, projectDir, frames, outDir, compositionId = "Edit", scale = 0.5, gl = null }) {
  const { renderStill } = await import("@remotion/renderer");
  const pub = preparePublic(projectDir);
  const serveUrl = await bundle({ entryPoint: path.join(ROOT, "remotion/index.jsx"), publicDir: pub });
  const inputProps = { plan };
  const composition = await selectComposition({ serveUrl, id: compositionId, inputProps, browserExecutable: browser(), chromiumOptions: gl ? { gl } : {} });
  fs.mkdirSync(outDir, { recursive: true });
  const out = [];
  for (const frame of frames) {
    const file = path.join(outDir, `f${String(frame).padStart(4, "0")}.png`);
    await renderStill({ composition, serveUrl, inputProps, frame, output: file, scale, browserExecutable: browser(), chromiumOptions: gl ? { gl } : {}, timeoutInMilliseconds: 120000 });
    out.push(file);
  }
  return out;
}
