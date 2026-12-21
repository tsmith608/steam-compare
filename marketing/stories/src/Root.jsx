import { Composition } from "remotion";
import { WinterSale, SALE_FRAMES } from "./WinterSale.jsx";
import sample from "../data/winter-sale.sample.json";

// 1080×1920 at 30 fps: TikTok / Reels / Shorts. Data comes in as props (scripts/render.mjs),
// so the studio preview uses the clearly labelled sample file.
export const Root = () => (
  <Composition id="WinterSale" component={WinterSale} durationInFrames={SALE_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ data: sample }} />
);
