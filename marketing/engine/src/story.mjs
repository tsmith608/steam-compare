// Reads an ordinary-language gaming story: classifies it, pulls out every fact with the
// exact words it came from, and checks the arithmetic. Pasted text is only ever data.
//
// Facts keep their qualifiers ("about", "reported", "estimated"), units (concurrent
// players vs sales vs revenue), dates, region and platform. Nothing here is "verified";
// facts are tagged with where they came from (the story text, or a data file).

const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";
const QUALIFIER = /\b(about|around|roughly|nearly|almost|over|more than|under|less than|up to|reported(?:ly)?|estimated|an estimated|approximately|~)\s*$/i;

const UNIT_PATTERNS = [
  ["concurrent players", /\b(concurrent|playing|online|players? online|at the same (?:hour|time))\b/i],
  ["players", /\b(players?|people|gamers)\b/i],
  ["sales", /\b(sold|sales|copies)\b/i],
  ["downloads", /\b(downloads?|installs?)\b/i],
  ["revenue", /\b(revenue|grossed|earned|made \$)/i],
  ["owners", /\b(own(?:ers|ed)?)\b/i],
];

export function sentences(text) {
  const out = [];
  const re = /[^.!?\n]+[.!?]?/g;
  let m;
  while ((m = re.exec(text))) {
    const s = m[0].trim();
    if (s.replace(/^[-*•\s]+/, "").length > 1) out.push({ text: s.replace(/^[-*•\s]+/, ""), start: m.index + m[0].indexOf(s), end: m.index + m[0].indexOf(s) + s.length });
  }
  return out;
}

function qualifierBefore(text, idx) {
  const before = text.slice(Math.max(0, idx - 24), idx);
  const q = before.match(QUALIFIER);
  return q ? q[1].toLowerCase() : null;
}

function unitAround(text, start, end) {
  const win = text.slice(start, Math.min(text.length, end + 40));
  for (const [unit, re] of UNIT_PATTERNS) if (re.test(win)) return unit;
  return null;
}

export function extractFacts(text) {
  const facts = [];
  const push = (f) => facts.push({ id: `F${facts.length + 1}`, source: "story text", ...f });
  let m;
  const money = /(?:US)?\$\s?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)|(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)\s?(USD|EUR|GBP|€|£)/g;
  while ((m = money.exec(text))) {
    const raw = m[1] || m[2];
    push({ kind: "price", value: Number(raw.replace(/,/g, "")), currency: m[3] && m[3] !== "USD" ? ({ "€": "EUR", "£": "GBP" }[m[3]] || m[3]) : "USD", span: [m.index, m.index + m[0].length], text: m[0], qualifier: qualifierBefore(text, m.index) });
  }
  const pct = /(−|-|minus\s)?(\d{1,3}(?:\.\d+)?)\s?(%|percent|per cent)(\s?(?:points?|pp))?/gi;
  while ((m = pct.exec(text))) {
    push({ kind: m[4] ? "percentage_points" : "percent", value: Number(m[2]), span: [m.index, m.index + m[0].length], text: m[0], qualifier: qualifierBefore(text, m.index) });
  }
  const count = /\b(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?\s?(?:million|thousand|k|m|billion)|\d{2,})\b(?!\s?(?:%|percent))/gi;
  while ((m = count.exec(text))) {
    const raw = m[1];
    if (facts.some((f) => m.index >= f.span[0] && m.index < f.span[1])) continue; // part of a price/percent
    if (/^(19|20)\d{2}$/.test(raw)) continue; // years are dates, handled below
    const mult = /million|m$/i.test(raw) ? 1e6 : /thousand|k$/i.test(raw) ? 1e3 : /billion/i.test(raw) ? 1e9 : 1;
    const value = Number(raw.replace(/[^\d.]/g, "")) * mult;
    push({ kind: "count", value, unit: unitAround(text, m.index, m.index + raw.length), span: [m.index, m.index + raw.length], text: raw, qualifier: qualifierBefore(text, m.index) });
  }
  const words = { twelve: 12, eleven: 11, ten: 10, nine: 9, eight: 8, seven: 7, six: 6, five: 5, four: 4, three: 3, two: 2 };
  const wre = new RegExp(`\\b(${Object.keys(words).join("|")})\\s+(people|players|friends|games|copies)\\b`, "gi");
  while ((m = wre.exec(text))) push({ kind: "count", value: words[m[1].toLowerCase()], unit: m[2].toLowerCase(), span: [m.index, m.index + m[0].length], text: m[0], qualifier: qualifierBefore(text, m.index) });
  const date = new RegExp(`\\b((?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{4}-\\d{2}-\\d{2}|(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)(?:\\s+at\\s+\\d{1,2}(?::\\d{2})?\\s?(?:AM|PM)(?:\\s+(?:UTC|Pacific|PT|ET|GMT))?)?|(?:in|since|by)\\s+((?:19|20)\\d{2}))\\b`, "g");
  while ((m = date.exec(text))) push({ kind: "date", value: m[2] || m[1], span: [m.index, m.index + m[0].length], text: m[0] });
  const time = /\b(\d{1,2}(?::\d{2})?\s?(?:AM|PM))\s?(UTC|GMT|Pacific|PT|ET|Eastern)?/gi;
  while ((m = time.exec(text))) if (!facts.some((f) => f.kind === "date" && m.index >= f.span[0] && m.index < f.span[1])) push({ kind: "time", value: m[0].trim(), span: [m.index, m.index + m[0].length], text: m[0] });
  const region = /\b(US|U\.S\.|UK|EU|Europe|North America|worldwide|global(?:ly)?)\b/g;
  while ((m = region.exec(text))) push({ kind: "region", value: m[1].replace(/\./g, ""), span: [m.index, m.index + m[0].length], text: m[0] });
  const platform = /\b(Steam|PlayStation|PS5|Xbox|Switch|Epic Games Store|PC)\b/g;
  while ((m = platform.exec(text))) push({ kind: "platform", value: m[1], span: [m.index, m.index + m[0].length], text: m[0] });
  const edition = /\b(standard|deluxe|ultimate|gold|complete|game of the year|GOTY|definitive)\s+edition\b/gi;
  while ((m = edition.exec(text))) push({ kind: "edition", value: m[0], span: [m.index, m.index + m[0].length], text: m[0] });
  return facts.sort((a, b) => a.span[0] - b.span[0]);
}

// Game titles: capitalized phrases, preferring ones that recur or sit before "on Steam".
export function guessTitle(text, explicit) {
  if (explicit) return explicit;
  const stop = new Set(["On", "In", "The", "One", "After", "During", "It", "This", "That", "Steam", "Friday", "Monday", "Tuesday", "Wednesday", "Thursday", "Saturday", "Sunday", "US", "UK", "PM", "AM", "UTC", "Pacific", "Winter", "Summer", "Sale", "Captured"]);
  const cands = {};
  const re = /\b([A-Z][\w'’:-]*(?:\s+(?:of|the|and|&|[A-Z0-9][\w'’:-]*))*(?:\s+\d+)?)\b/g;
  let m;
  while ((m = re.exec(text))) {
    const t = m[1].replace(/\s+(of|the|and)$/i, "");
    if (stop.has(t) || t.length < 3 || /^(I|We|He|She|They)$/.test(t)) continue;
    const words = t.split(/\s+/).filter((w) => !stop.has(w));
    if (!words.length) continue;
    cands[t] = (cands[t] || 0) + 1 + (t.split(" ").length > 1 ? 0.5 : 0) + (/^\s*(dropped|is|was|became|had|on Steam)/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 12)) ? 0.5 : 0);
  }
  const best = Object.entries(cands).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : null;
}

export function classify(text, facts) {
  const t = text.toLowerCase();
  const has = (k) => facts.some((f) => f.kind === k);
  const scores = {
    sale: (has("price") ? 2 : 0) + (has("percent") ? 1 : 0) + (/\b(sale|discount|off|dropped from|deal|price)\b/.test(t) ? 2 : 0),
    trend: (facts.some((f) => f.kind === "count" && /players/.test(f.unit || "")) ? 2 : 0) + (/\b(playing|online|concurrent|players|comeback|peak|later)\b/.test(t) ? 2 : 0) + (facts.filter((f) => f.kind === "count").length >= 2 ? 1 : 0),
    history: (facts.filter((f) => f.kind === "date" && /^(19|20)\d{2}$/.test(String(f.value))).length >= 2 ? 3 : 0) + (/\b(became|returned|originally|years? later|era|was once|history)\b/.test(t) ? 1 : 0),
  };
  const [best, sc] = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  const second = Object.values(scores).sort((a, b) => b - a)[1];
  return { family: sc >= 2 ? best : "general", confidence: sc >= 2 ? Math.min(1, (sc - second + 1) / 4) : 0.2, scores };
}

function money(v, currency = "USD") {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: v % 1 ? 2 : 0 }).format(v);
}

// Builds the structured story plan the director works from.
export function readStory(text, opts = {}) {
  const facts = extractFacts(text);
  const cls = opts.family ? { family: opts.family, confidence: 1, scores: {} } : classify(text, facts);
  const title = guessTitle(text, opts.title);
  const sents = sentences(text);
  const issues = [];
  const plan = { family: cls.family, confidence: cls.confidence, title, facts, sentences: sents, issues };

  if (cls.family === "sale") {
    const prices = facts.filter((f) => f.kind === "price");
    const pct = facts.find((f) => f.kind === "percent");
    if (prices.length >= 2) {
      const [was, now] = prices[0].value >= prices[1].value ? [prices[0], prices[1]] : [prices[1], prices[0]];
      const actual = (1 - now.value / was.value) * 100;
      plan.sale = { was, now, currency: now.currency, discountPercent: pct ? pct.value : Math.round(actual), computedPercent: Math.round(actual * 10) / 10 };
      if (pct && Math.abs(pct.value - actual) > 1.01) issues.push({ severity: "error", message: `${pct.text} doesn't match ${was.text} → ${now.text} (that's ${actual.toFixed(1)}% off).`, span: pct.span });
      else if (!pct) issues.push({ severity: "info", message: `Discount not stated; computed ${Math.round(actual)}% from the two prices.` });
    } else issues.push({ severity: "warn", message: "A sale story needs a before and after price; the edit will show only what's given." });
    plan.edition = facts.find((f) => f.kind === "edition")?.value || null;
    plan.region = facts.find((f) => f.kind === "region")?.value || null;
    plan.ends = facts.find((f) => f.kind === "date" || f.kind === "time")?.text || null;
    plan.hook = { lines: [title ? title.toUpperCase() : "THIS GAME", "JUST GOT CUT"], accentIndex: 1 };
    plan.payoff = plan.sale ? `−${plan.sale.discountPercent}%` : null;
    plan.object = "price tag on a game box";
  } else if (cls.family === "trend") {
    const counts = facts.filter((f) => f.kind === "count").slice(0, 2);
    if (counts.length === 2) {
      const [a, b] = counts;
      const rel = ((b.value - a.value) / a.value) * 100;
      plan.trend = { from: a, to: b, unit: b.unit || a.unit || "players", relativeChangePercent: Math.round(rel) };
      if (a.unit && b.unit && a.unit !== b.unit) issues.push({ severity: "warn", message: `The two numbers may measure different things (${a.unit} vs ${b.unit}).` });
    } else issues.push({ severity: "warn", message: "A comeback needs two observations; the edit will show only what's given." });
    plan.observations = facts.filter((f) => f.kind === "date" || f.kind === "time").map((f) => f.text);
    plan.hook = { lines: ["THIS WAS EVERYONE", `PLAYING ${title ? title.toUpperCase() : "IT"}.`], accentIndex: 1 };
    plan.object = "a ring of lights in an empty arena";
  } else if (cls.family === "history") {
    const years = facts.filter((f) => f.kind === "date" && /^(19|20)\d{2}$/.test(String(f.value)));
    plan.eras = years.map((y) => {
      const s = sents.find((x) => x.start <= y.span[0] && y.span[0] < x.end);
      return { year: y.value, text: s ? s.text : y.text };
    });
    plan.hook = { lines: ["YOU'VE WALKED", "THROUGH THIS DOOR"], accentIndex: 1 };
    plan.object = "a doorway that stays in place across eras";
  } else {
    plan.hook = { lines: sents[0] ? shorten(sents[0].text, 6) : ["A GAMING STORY"], accentIndex: 1 };
    plan.object = "a single lit object";
  }
  plan.money = money;
  return plan;
}

// Short caption chunks: 2–6 words, keeping the sentence's own words.
export function shorten(text, maxWords = 6) {
  const words = text.replace(/[.!?]$/, "").split(/\s+/);
  const out = [];
  for (let i = 0; i < words.length && out.length < 2; i += maxWords) out.push(words.slice(i, i + maxWords).join(" ").toUpperCase());
  return out;
}
