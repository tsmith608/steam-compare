#!/usr/bin/env node
// Captures today's Steam top sellers into data/winter-sale.json, with every source
// and the capture time, for the WinterSale story.
//   npm run fetch:sale
//   npm run fetch:sale -- --sale-name "Steam Winter Sale" --sale-url https://store.steampowered.com/sale/...
// Only pass --sale-name after checking the sale is live on Steam's own page.
// Needs network access to store.steampowered.com (and steamspy.com for the optional estimates).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : null; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const region = (arg("cc") || "us").toLowerCase();
const now = new Date().toISOString();
const sources = [];

async function getJson(url) {
  const res = await fetch(url, { headers: { "User-Agent": "WeBothPlay stories (+https://webothplay.com)" }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}

// 1. Steam's top-selling games (games only, so no hardware), in Steam's own order,
//    then each one's current price and discount from the store's app details.
const listUrl = `https://store.steampowered.com/search/results/?filter=topsellers&category1=998&json=1&cc=${region}&l=english&count=15`;
const list = await getJson(listUrl);
sources.push({ label: "Steam top sellers (games)", url: listUrl, capturedAt: now });
const ranked = (list.items || [])
  .map((it) => ({ appid: Number(it.logo?.match(/\/apps\/(\d+)\//)?.[1]), name: it.name }))
  .filter((g) => g.appid)
  .slice(0, 10);
const priceUrl = `https://store.steampowered.com/api/appdetails?appids=${ranked.map((g) => g.appid).join(",")}&filters=price_overview&cc=${region}`;
const prices = await getJson(priceUrl);
sources.push({ label: "Steam prices", url: priceUrl, capturedAt: now });
let currency = "USD";
const topSellers = ranked.map((g) => {
  const po = prices[g.appid]?.data?.price_overview;
  if (po?.currency) currency = po.currency;
  return { ...g, priced: !!po, discountPercent: po?.discount_percent || 0, originalPrice: po ? po.initial : 0, finalPrice: po ? po.final : 0 };
});
// No price usually means free to play, but check Steam's own flag rather than assume.
for (const g of topSellers.filter((x) => !x.priced)) {
  const url = `https://store.steampowered.com/api/appdetails?appids=${g.appid}&filters=basic&cc=${region}`;
  if ((await getJson(url))[g.appid]?.data?.is_free !== true) throw new Error(`${g.name} has no price and isn't marked free; check it by hand.`);
  g.isFree = true;
}
for (const g of topSellers) delete g.priced;
if (topSellers.length < 5) throw new Error(`Only ${topSellers.length} top sellers came back; not enough for the story.`);

// 2. Optional ownership estimates from SteamSpy (one request a second, as it asks).
const estimates = {};
if (!process.argv.includes("--no-steamspy")) {
  try {
    for (const g of topSellers) {
      const url = `https://steamspy.com/api.php?request=appdetails&appid=${g.appid}`;
      const d = await getJson(url);
      if (d?.owners && !/^0\b/.test(d.owners)) estimates[g.appid] = { owners: d.owners.replace(/ \.\. /, "–"), source: url };
      await sleep(1100);
    }
    sources.push({ label: "SteamSpy ownership estimates", url: "https://steamspy.com/api.php", capturedAt: now });
  } catch (err) {
    console.warn(`SteamSpy skipped: ${err.message}`);
  }
}

// 3. How many of them the site's fictional example group owns (src/lib/steam-fixtures.js).
const fixtures = fs.readFileSync(path.join(here, "../../../src/lib/steam-fixtures.js"), "utf8");
const block = fixtures.slice(fixtures.indexOf("const OWNERSHIP = {"));
const ownership = {};
for (const m of block.slice(0, block.indexOf("\n};")).matchAll(/^\s*(\d+):\s*\[([^\]]*)\]/gm)) {
  ownership[m[1]] = m[2].split(",").map((v) => v.trim() !== "null");
}
const owned = topSellers.filter((g) => ownership[g.appid]?.some(Boolean));
const demoGroup = {
  players: 4,
  ownedBySomeone: owned.length,
  ownedByAll: topSellers.filter((g) => ownership[g.appid]?.every(Boolean)).map((g) => g.name),
};

const data = {
  sample: false,
  capturedAt: now,
  region: region.toUpperCase(),
  currency,
  saleName: arg("sale-name"),
  saleUrl: arg("sale-url"),
  topSellers,
  estimates,
  demoGroup,
  sources: arg("sale-url") ? [{ label: "Steam sale page", url: arg("sale-url"), capturedAt: now }, ...sources] : sources,
};
const out = path.join(here, "../data/winter-sale.json");
fs.writeFileSync(out, JSON.stringify(data, null, 2) + "\n");
console.log(`Saved ${topSellers.length} top sellers (${Object.keys(estimates).length} with SteamSpy estimates) to ${path.relative(process.cwd(), out)}`);
console.log(topSellers.map((g, i) => `  ${i + 1}. ${g.name}${g.discountPercent ? ` (−${g.discountPercent}%)` : ""}`).join("\n"));
