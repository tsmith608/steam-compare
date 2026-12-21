#!/usr/bin/env node
// node scripts/render.mjs <CompositionId> <data.json> <out.mp4> [--sample]
// Refuses to render a sample file to a normal output, so made-up data can't ship by accident.
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const [id, dataPath, out] = process.argv.slice(2);
const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
if (data.sample && !process.argv.includes("--sample")) throw new Error(`${dataPath} is sample data. Run the fetch script for real data, or pass --sample for a labelled preview.`);
if (!data.sample) for (const key of ["capturedAt", "sources", "topSellers"]) if (!data[key]?.length && !data[key]) throw new Error(`${dataPath} is missing ${key}.`);

const serveUrl = await bundle({ entryPoint: path.resolve("src/index.jsx"), publicDir: path.resolve("public") });
const inputProps = { data };
const composition = await selectComposition({ serveUrl, id, inputProps, browserExecutable: process.env.REMOTION_BROWSER || null });
fs.mkdirSync(path.dirname(out), { recursive: true });
await renderMedia({ composition, serveUrl, codec: "h264", outputLocation: out, inputProps, browserExecutable: process.env.REMOTION_BROWSER || null, imageFormat: "jpeg", jpegQuality: 92 });
// Keep the sources next to the video.
fs.writeFileSync(out.replace(/\.mp4$/, ".sources.json"), JSON.stringify({ capturedAt: data.capturedAt, sources: data.sources || [], sample: !!data.sample }, null, 2) + "\n");
console.log(`Rendered ${out}`);
