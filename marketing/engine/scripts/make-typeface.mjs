#!/usr/bin/env node
// Converts a WOFF/TTF font into the JSON typeface format three.js TextGeometry reads
// (the same conversion three's TTFLoader does, with the opentype.js package).
//   node scripts/make-typeface.mjs <font.woff> <out.json>
import fs from "node:fs";
import opentype from "opentype.js";
const [src, out] = process.argv.slice(2);
const font = opentype.loadSync(src);
const round = Math.round, scale = (100000) / ((font.unitsPerEm || 2048) * 72);
const glyphs = {};
for (let i = 0; i < font.glyphs.length; i++) {
  const g = font.glyphs.glyphs[i];
  const codes = g.unicodes?.length ? g.unicodes : g.unicode !== undefined ? [g.unicode] : [];
  if (!codes.length) continue;
  const token = { ha: round(g.advanceWidth * scale), x_min: round(g.xMin * scale), x_max: round(g.xMax * scale), o: "" };
  for (const c of g.path.commands) {
    if (c.type.toLowerCase() === "c") c.type = "b";
    token.o += c.type.toLowerCase() + " ";
    if (c.x !== undefined && c.y !== undefined) token.o += round(c.x * scale) + " " + round(c.y * scale) + " ";
    if (c.x1 !== undefined && c.y1 !== undefined) token.o += round(c.x1 * scale) + " " + round(c.y1 * scale) + " ";
    if (c.x2 !== undefined && c.y2 !== undefined) token.o += round(c.x2 * scale) + " " + round(c.y2 * scale) + " ";
  }
  for (const code of codes) glyphs[String.fromCodePoint(code)] = token;
}
const json = {
  glyphs, familyName: font.getEnglishName("fullName"), ascender: round(font.ascender * scale), descender: round(font.descender * scale),
  underlinePosition: font.tables.post.underlinePosition, underlineThickness: font.tables.post.underlineThickness,
  boundingBox: { xMin: font.tables.head.xMin, xMax: font.tables.head.xMax, yMin: font.tables.head.yMin, yMax: font.tables.head.yMax },
  resolution: 1000, original_font_information: font.tables.name,
};
fs.writeFileSync(out, JSON.stringify(json));
console.log(`✓ ${out}: ${Object.keys(glyphs).length} glyphs`);
