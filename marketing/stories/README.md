# Stories: data-driven TikToks

Short vertical videos (1080×1920, 30 fps) that tell a real gaming story, such as what Steam is selling right now, with WeBothPlay as the useful tool at the end. They're built with [Remotion](https://www.remotion.dev): each video is React code that draws every frame from a data file.

## The rules

- **Every number comes from a captured data file.** Each file records its sources and capture time.
- **Every data scene names its source and date on screen.**
- **Estimates are labelled as estimates.** That includes SteamSpy's ownership figures.
- **WeBothPlay's own numbers only ever come from the fictional example group**, labelled on screen, or from opted-in groups.
- **Sample data never ships.** `data/*.sample.json` exists only to preview layouts. Videos rendered from it say **SAMPLE DATA · NOT REAL**, and the render script refuses to write a normal output from it.
- **Sale names and dates go in by hand**, only after checking them on Steam's own sale page.

## Making the "top sellers" story

```bash
cd marketing/stories
npm install
npm run fetch:sale -- --sale-name "Steam Winter Sale" --sale-url "<Steam's sale page>"   # leave both out if no sale is on
npm run render:sale        # → out/winter-sale.mp4 and out/winter-sale.sources.json
npm run studio             # optional: preview and tweak in the browser
```

`fetch:sale` needs network access to `store.steampowered.com`, and to `steamspy.com` for the optional ownership estimates (`--no-steamspy` skips them). On a machine without a normal Chrome, point Remotion at one with `REMOTION_BROWSER=/path/to/chrome-headless-shell`.

## The story (22.5 s)

| Time | Scene | Data |
|---|---|---|
| 0–2.5 s | Hook: "What people are actually buying" | Sale name (if confirmed), capture date |
| 2.5–12.5 s | Top 5 sellers, with price and discount | Steam top sellers |
| 12.5–16.5 s | Biggest discount in the top 10 | Steam; SteamSpy ownership estimate |
| 16.5–20 s | "Check what your group already owns" | The example group, from `src/lib/steam-fixtures.js` |
| 20–22.5 s | End card: webothplay.com | — |

Game art isn't used. Names, prices and type carry it, in the site's own style.
