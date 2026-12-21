// Chooses the song excerpt and choreographs the story onto real musical markers.
//
// The timeline is built BACKWARD from the payoff: pick the strongest hit for the one
// change that matters, then place the setup before it and the reveals after it on
// measured hits, with reading time for every caption. Every (excerpt start, payoff)
// pair is scored; the best few are kept with their score breakdown.
//
// Time fields: sourceSeconds (in the song) → localSeconds (in the edit) → frame.
// Each frame is computed independently from the source time; nothing accumulates.

export const SCENE_TYPES = ["sale_tag", "arena", "doorway", "title_card", "proof", "brand_end"];

export function frameAt(localSeconds, fps) {
  return Math.round(localSeconds * fps);
}

function wordsIn(lines) {
  return lines.join(" ").split(/\s+/).filter(Boolean).length;
}

// Reading time for a caption, at ~3 words per second plus a beat to notice it.
export function readSeconds(lines) {
  return Math.max(0.9, wordsIn(lines) / 3 + 0.35);
}

function markersIn(a, start, end) {
  const inR = (t) => t >= start - 1e-6 && t < end;
  const beatDur = 60 / a.tempo.bpm;
  return {
    beatDur,
    // Very fast songs: main changes ride every other beat (the half-time feel).
    pulse: a.tempo.bpm > 135 ? 2 * beatDur : beatDur,
    beats: a.beats.filter((b) => inR(b.t)),
    bars: a.beats.filter((b) => b.bar_start && inR(b.t)),
    hits: a.events.filter((e) => inR(e.t) && e.strength >= 0.35 && !e.type.includes("bright_tick")),
    ticks: a.events.filter((e) => inR(e.t) && e.type.includes("bright_tick")),
    exposed: a.events.filter((e) => inR(e.t) && e.type.startsWith("exposed")),
    sweeps: a.sweeps.filter((s) => inR(s.t)),
    gaps: a.gaps.filter((g) => inR(g.start)),
    payoffs: a.payoffs.filter((p) => inR(p.t)),
  };
}

// The nearest strong hit after `t` (at least `minGap` s later), preferring ones on a beat.
function hitAfter(m, t, minGap, maxGap = 4) {
  const c = m.hits.filter((h) => h.t >= t + minGap && h.t <= t + maxGap);
  if (!c.length) {
    const b = m.beats.find((x) => x.t >= t + minGap);
    return b ? { id: b.id, t: b.t, kind: b.bar_start ? "bar_start" : "beat", strength: 0.3 } : null;
  }
  const best = c.reduce((p, h) => {
    const s = h.strength + (h.on_beat ? 0.25 : 0) - (h.t - t - minGap) * 0.15;
    return !p || s > p.s ? { h, s } : p;
  }, null).h;
  return { id: best.id, t: best.t, kind: best.type, strength: best.strength };
}

function hitBefore(m, t, minGap, maxGap = 4, prefer = "hit") {
  if (prefer === "sweep") {
    const s = m.sweeps.filter((x) => x.t <= t - minGap && x.t >= t - maxGap).pop();
    if (s) return { id: `sweep@${s.t}`, t: s.t, kind: "descending_sweep", strength: 0.5 };
  }
  const c = m.hits.filter((h) => h.t <= t - minGap && h.t >= t - maxGap);
  if (!c.length) {
    const b = [...m.beats].reverse().find((x) => x.t <= t - minGap);
    return b ? { id: b.id, t: b.t, kind: "beat", strength: 0.3 } : null;
  }
  const best = c.reduce((p, h) => (!p || h.strength + (h.on_beat ? 0.2 : 0) > p.strength + (p.on_beat ? 0.2 : 0) ? h : p), null);
  return { id: best.id, t: best.t, kind: best.type, strength: best.strength };
}

function barAtOrAfter(m, t) {
  const b = m.bars.find((x) => x.t >= t - 1e-6) || m.beats.find((x) => x.t >= t - 1e-6);
  return b ? { id: b.id, t: b.t, kind: b.bar_start ? "bar_start" : "beat", strength: 0.4 } : null;
}

// Three distinct hits in a row before `t` (for three related objects).
function threeHits(m, before, minSpacing) {
  const pool = (m.exposed.length >= 3 ? m.exposed : m.hits).filter((h) => h.t < before - minSpacing * 0.8);
  for (let i = pool.length - 1; i >= 2; i--) {
    const trio = [pool[i - 2], pool[i - 1], pool[i]];
    const gaps = [trio[1].t - trio[0].t, trio[2].t - trio[1].t];
    if (gaps.every((g) => g >= minSpacing * 0.8 && g <= minSpacing * 2.6) && Math.abs(gaps[0] - gaps[1]) < minSpacing * 0.5) {
      return trio.map((h) => ({ id: h.id, t: h.t, kind: h.type, strength: h.strength }));
    }
  }
  return null;
}

// ---- Families: where each story moment goes, relative to the payoff. ----

function placeSale(story, m, start, P) {
  const s = story.sale;
  const title = (story.title || "THIS GAME").toUpperCase();
  const was = s ? story.money(s.was.value, s.currency) : null;
  const now = s ? story.money(s.now.value, s.currency) : null;
  const cues = {};
  const captions = [];
  cues.hook = { id: "start", t: start, kind: "excerpt_start", strength: 1 };
  const hookLines = [title, was ? `WAS ${was}` : "ON STEAM"];
  // Tension: the tag pulls tight one pulse before the stamp.
  cues.tension = hitBefore(m, P.t, m.pulse * 0.9, m.pulse * 2.2, "sweep") || { id: "pre", t: P.t - m.pulse, kind: "grid", strength: 0.2 };
  cues.stamp = { id: P.id, t: P.t, kind: "payoff", strength: P.score };
  cues.flip = hitAfter(m, P.t, m.pulse * 0.9, m.pulse * 3);
  cues.detail = cues.flip ? hitAfter(m, cues.flip.t, m.pulse * 1.4, m.pulse * 4) : null;
  const proofAt = cues.detail ? cues.detail.t + Math.max(1.6, readSeconds(["STEAM WINTER SALE", "US STORE"])) : P.t + 3;
  cues.proof = barAtOrAfter(m, proofAt);
  // Premise in white, completed on the next hit; the answer lands in the accent one hit later.
  captions.push({ id: "c_hook", lines: hookLines, lineAt: [null, "tension"], accent: [], from: "hook", to: "stamp", role: "premise" });
  if (s) captions.push({ id: "c_cut", lines: [story.saleName ? `${story.saleName.replace(/^steam\s+/i, "").toUpperCase()}:` : "NOW:", `${s.discountPercent}% OFF.`], lineAt: [null, "flip"], accent: [1], from: "stamp", to: "proof", role: "answer" });
  // The new price lives on the flipped tag itself (the object carries the answer).
  const context = [story.ends ? `UNTIL ${story.ends.toUpperCase()}` : null, story.region ? `${story.region} STORE` : null].filter(Boolean);
  if (context.length) captions.push({ id: "c_detail", lines: [context.join(" · ")], accent: [], from: "detail", to: "proof", role: "context", size: "s" });
  const scenes = [
    { id: "s1", type: "sale_tag", from: "hook", to: "proof", props: { title: story.title, was, now, discount: s ? s.discountPercent : null, edition: story.edition } },
    { id: "s2", type: "proof", from: "proof", to: "end", props: {} },
  ];
  const needs = { "hook→stamp": [cues.stamp.t - start, readSeconds(hookLines) + m.pulse] };
  return { cues, captions, scenes, needs };
}

function placeTrend(story, m, start, P) {
  const tr = story.trend;
  const title = (story.title || "THIS GAME").toUpperCase();
  const cues = { hook: { id: "start", t: start, kind: "excerpt_start", strength: 1 } };
  const captions = [];
  const fromN = tr ? tr.from.value.toLocaleString("en-US") : null;
  const toN = tr ? tr.to.value.toLocaleString("en-US") : null;
  // Three light banks on three hits before the payoff, then "NOW" on the gap/pickup.
  const trio = threeHits(m, P.t - m.pulse, m.pulse);
  if (trio) [cues.bank1, cues.bank2, cues.bank3] = trio;
  cues.turn = hitBefore(m, (trio ? trio[0].t : P.t), m.pulse * 0.9, m.pulse * 3, "sweep") || { id: "turn", t: (trio ? trio[0].t : P.t) - m.pulse * 2, kind: "grid", strength: 0.2 };
  cues.count = hitAfter(m, start, Math.max(1.2, readSeconds(["THIS WAS EVERYONE", `PLAYING ${title}.`])), 3) || cues.turn;
  cues.now = hitBefore(m, P.t, m.pulse * 0.6, m.pulse * 1.6) || { id: "now", t: P.t - m.pulse, kind: "grid", strength: 0.2 };
  cues.reveal = { id: P.id, t: P.t, kind: "payoff", strength: P.score };
  cues.proof = barAtOrAfter(m, P.t + Math.max(2.2, readSeconds([`${toN} PLAYERS.`]) + 1));
  captions.push({ id: "c_hook", lines: ["THIS WAS EVERYONE", `PLAYING ${title}.`], accent: [], from: "hook", to: "turn", role: "premise" });
  if (fromN) captions.push({ id: "c_count", lines: [`${fromN} ${tr.unit === "concurrent players" ? "PLAYERS" : (tr.unit || "PLAYERS").toUpperCase()}.`], accent: [0], from: "count", to: "turn", role: "answer", slot: "low" });
  captions.push({ id: "c_turn", lines: [story.turnLabel || "ONE WEEK LATER"], accent: [], from: "turn", to: "now", role: "premise" });
  captions.push({ id: "c_now", lines: ["NOW"], accent: [], from: "now", to: "reveal", role: "premise" });
  if (toN) captions.push({ id: "c_reveal", lines: [`${toN} PLAYERS.`], accent: [0], from: "reveal", to: "proof", role: "answer", size: "xl" });
  const scenes = [
    { id: "s1", type: "arena", from: "hook", to: "proof", props: { from: tr?.from.value, to: tr?.to.value } },
    { id: "s2", type: "proof", from: "proof", to: "end", props: { chart: true } },
  ];
  const needs = { "hook→turn": [cues.turn.t - start, readSeconds(["THIS WAS EVERYONE", "PLAYING " + title]) + 0.6] };
  return { cues, captions, scenes, needs };
}

function placeHistory(story, m, start, P) {
  const eras = (story.eras || []).slice(-4);
  const cues = { hook: { id: "start", t: start, kind: "excerpt_start", strength: 1 } };
  const captions = [];
  const trio = threeHits(m, P.t - m.pulse * 2, m.pulse) || null;
  const older = eras.slice(0, -1).reverse(); // newest first, walking back in time
  if (trio) trio.slice(0, Math.max(1, older.length)).forEach((h, i) => (cues[`era${i + 1}`] = h));
  const last = trio ? trio[Math.min(trio.length, Math.max(1, older.length)) - 1] : null;
  cues.latch = hitBefore(m, P.t, m.pulse * 0.6, m.pulse * 2) || { id: "latch", t: P.t - m.pulse, kind: "grid", strength: 0.2 };
  cues.open = { id: P.id, t: P.t, kind: "payoff", strength: P.score };
  cues.proof = barAtOrAfter(m, P.t + 2.4);
  captions.push({ id: "c_hook", lines: story.hook.lines, accent: [1], from: "hook", to: last ? "era1" : "latch", role: "premise" });
  if (eras.length) captions.push({ id: "c_open", lines: [String(eras[eras.length - 1].year)], accent: [0], from: "open", to: "proof", role: "answer", size: "xl" });
  const scenes = [
    { id: "s1", type: "doorway", from: "hook", to: "proof", props: { eras } },
    { id: "s2", type: "proof", from: "proof", to: "end", props: {} },
  ];
  return { cues, captions, scenes, needs: { "hook→first change": [(last ? cues.era1.t : cues.latch.t) - start, readSeconds(story.hook.lines) + 0.4] } };
}

function placeGeneral(story, m, start, P) {
  const cues = { hook: { id: "start", t: start, kind: "excerpt_start", strength: 1 }, reveal: { id: P.id, t: P.t, kind: "payoff", strength: P.score } };
  cues.proof = barAtOrAfter(m, P.t + 2.4);
  const lines = story.hook.lines;
  return {
    cues,
    captions: [{ id: "c_hook", lines, accent: [lines.length - 1], from: "hook", to: "proof", role: "premise" }],
    scenes: [{ id: "s1", type: "title_card", from: "hook", to: "proof", props: {} }, { id: "s2", type: "proof", from: "proof", to: "end", props: {} }],
    needs: {},
  };
}

const PLACERS = { sale: placeSale, trend: placeTrend, history: placeHistory, general: placeGeneral };

// ---- Scoring ----

function scoreLayout(L, m, start, end, P, a) {
  const br = {};
  const D = end - start;
  br.payoff_strength = P.score;
  br.payoff_position = 1 - Math.min(1, Math.abs((P.t - start) / D - 0.55) * 2.2);
  // Reading time before the first change.
  let readable = 1;
  for (const [, [have, need]] of Object.entries(L.needs)) readable = Math.min(readable, have >= need ? 1 : Math.max(0, have / need));
  br.setup_readable = readable;
  // Every caption stays up long enough.
  const t = (name) => (name === "end" ? end : L.cues[name]?.t);
  let holds = 1;
  for (const c of L.captions) {
    const a0 = t(c.from), b0 = t(c.to);
    if (a0 == null || b0 == null) continue;
    const need = readSeconds(c.lines) * (c.role === "answer" ? 0.8 : 1);
    if (b0 - a0 < need) holds = Math.min(holds, Math.max(0, (b0 - a0) / need));
  }
  br.caption_holds = holds;
  // Room to absorb the result.
  const proofT = L.cues.proof?.t ?? end;
  br.ending_room = Math.min(1, (end - proofT) / 3.2);
  // Matched actions: how many cues landed on real hits rather than grid guesses.
  const cs = Object.values(L.cues).filter(Boolean);
  br.on_real_hits = cs.filter((c) => !["grid"].includes(c.kind)).length / Math.max(1, cs.length);
  // Crowding: changes closer than half a pulse.
  const times = cs.map((c) => c.t).sort((x, y) => x - y);
  let crowded = 0;
  for (let i = 1; i < times.length; i++) if (times[i] - times[i - 1] < m.pulse * 0.45 && times[i] - times[i - 1] > 1e-3) crowded++;
  br.crowding_penalty = -0.15 * crowded;
  // Clean entry: starting on a bar start / right after a gap.
  br.clean_entry = a.beats.some((b) => b.bar_start && Math.abs(b.t - start) < 0.03) ? 1 : 0.5;
  // Premature reveal: nothing should stamp/reveal before the payoff.
  const total = 0.3 * br.payoff_strength + 0.12 * br.payoff_position + 0.18 * br.setup_readable + 0.14 * br.caption_holds + 0.1 * br.ending_room + 0.1 * br.on_real_hits + 0.06 * br.clean_entry + br.crowding_penalty;
  return { total: Math.round(total * 1000) / 1000, breakdown: Object.fromEntries(Object.entries(br).map(([k, v]) => [k, Math.round(v * 1000) / 1000])) };
}

// Duration the story needs: hook, setup, payoff, reveals and a closing hold.
export function estimateDuration(story) {
  const base = { sale: 13, trend: 15, history: 15, general: 10 }[story.family] || 12;
  return base;
}

export function plan({ analysis: a, story, duration = "auto", fps = 60, width = 1080, height = 1920, lockStart = null, payoffId = null, seed = 7 }) {
  const D = duration === "auto" ? estimateDuration(story) : Number(duration);
  const songEnd = a.source.duration;
  if (D > songEnd - a.source.lead_silence) throw new Error(`The song is only ${(songEnd - a.source.lead_silence).toFixed(1)} s of audio; ask for ${Math.floor(songEnd - a.source.lead_silence)} s or less.`);
  const place = PLACERS[story.family] || placeGeneral;
  const starts = lockStart != null ? [{ t: Number(lockStart) }] : a.beats.filter((b) => b.bar_start).map((b) => ({ t: b.t }));
  const candidates = [];
  for (const st of starts) {
    const start = st.t, end = start + D;
    if (end > songEnd - 0.05) break;
    const m = markersIn(a, start, end);
    const pays = m.payoffs.filter((p) => (!payoffId || p.id === payoffId) && p.t - start >= D * 0.3 && end - p.t >= Math.min(4.5, D * 0.35));
    for (const P of pays) {
      const L = place(story, m, start, P);
      if (!L.cues.proof || L.cues.proof.t > end - 1.2) continue;
      const sc = scoreLayout(L, m, start, end, P, a);
      candidates.push({ start, end, payoff: P, layout: L, score: sc, m });
    }
  }
  if (!candidates.length) throw new Error("No window in this song leaves room for the story. Try a longer --duration, another song, or --payoff to choose a hit.");
  candidates.sort((x, y) => y.score.total - x.score.total);
  const best = candidates[0];
  const alternatives = candidates.filter((c, i) => i > 0 && Math.abs(c.start - best.start) > 2).slice(0, 3).map((c) => ({ start: c.start, payoff: c.payoff.id, payoff_t: c.payoff.t, score: c.score }));

  // Materialize cues with all three time fields and lead-in frames.
  const { start, end } = best;
  const LEAD_MS = { stamp: 110, reveal: 0, open: 90, flip: 70, tension: 0, bank1: 0, bank2: 0, bank3: 0 };
  const cues = Object.entries(best.layout.cues).filter(([, c]) => c).map(([name, c]) => {
    const local = Math.max(0, c.t - start);
    const impactFrame = frameAt(local, fps);
    const lead = Math.round(((LEAD_MS[name] ?? 0) * fps) / 1000);
    return { name, marker: c.id, kind: c.kind, strength: c.strength, sourceSeconds: Math.round(c.t * 1000) / 1000, localSeconds: Math.round(local * 1000) / 1000, frame: impactFrame, startFrame: Math.max(0, impactFrame - lead) };
  });
  const totalFrames = frameAt(end - start, fps);
  cues.push({ name: "end", marker: "excerpt_end", kind: "end", strength: 0, sourceSeconds: Math.round(end * 1000) / 1000, localSeconds: Math.round((end - start) * 1000) / 1000, frame: totalFrames, startFrame: totalFrames });
  // Every beat and offbeat tick in range, for restrained secondary motion.
  const pulses = best.m.beats.map((b) => ({ frame: frameAt(b.t - start, fps), bar: b.bar_start })).filter((p) => p.frame < totalFrames);
  const ticks = best.m.ticks.map((e) => ({ frame: frameAt(e.t - start, fps), strength: e.strength })).filter((p) => p.frame < totalFrames);
  const hits = best.m.hits.map((e) => ({ frame: frameAt(e.t - start, fps), strength: e.strength, type: e.type })).filter((p) => p.frame < totalFrames);

  const facts = story.facts.map(({ id, kind, value, unit, text, span, qualifier, source, currency }) => ({ id, kind, value, unit, text, span, qualifier, source, currency }));
  return {
    version: 1,
    family: story.family,
    title: story.title,
    fps, width, height,
    seed,
    song: { file: a.source.file, master: a.source.master, bpm: a.tempo.bpm, analyzer_version: a.analyzer_version },
    excerpt: { startSeconds: Math.round(start * 1000) / 1000, endSeconds: Math.round(end * 1000) / 1000, durationSeconds: Math.round((end - start) * 1000) / 1000, frames: totalFrames },
    payoff: { marker: best.payoff.id, sourceSeconds: best.payoff.t, why: `low end +${best.payoff.bass_arrival_db} dB, overall +${best.payoff.contrast_db} dB${best.payoff.after_gap ? ", right after a gap" : ""}` },
    cues,
    captions: best.layout.captions,
    scenes: best.layout.scenes,
    pulses, ticks, hits,
    story: { family: story.family, title: story.title, sale: story.sale ? { was: story.sale.was.value, now: story.sale.now.value, currency: story.sale.currency, discountPercent: story.sale.discountPercent } : null, trend: story.trend ? { from: story.trend.from.value, to: story.trend.to.value, unit: story.trend.unit } : null, eras: story.eras || null, observations: story.observations || null, region: story.region || null, edition: story.edition || null, saleName: story.saleName || null, ends: story.ends || null, source: story.source || null, capturedAt: story.capturedAt || null, issues: story.issues },
    facts,
    score: best.score,
    alternatives,
  };
}
