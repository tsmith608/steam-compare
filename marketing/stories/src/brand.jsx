import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

// Same tokens and type as the site and marketing/renderer/lib.mjs.
export const C = {
  bg: "#060708", surface: "#101317", surface2: "#161a1f", line: "rgba(232,238,247,0.14)",
  ink1: "#f3f5f8", ink2: "#b7bdc7", ink3: "#8a919d", accent: "#3b82f6", accentHi: "#60a5fa", amber: "#f5a524",
};
// TikTok-safe box (marketing/TIKTOK_RESEARCH_2026.md §3.4).
export const SAFE = { left: 64, right: 940, top: 150, bottom: 1436 };
export const SAFE_W = SAFE.right - SAFE.left;

export const fontsReady = Promise.all([
  loadFont({ family: "Inter", url: staticFile("Inter-Medium.ttf"), weight: "500" }),
  loadFont({ family: "Inter", url: staticFile("Inter-Bold.ttf"), weight: "700" }),
  loadFont({ family: "Archivo", url: staticFile("Archivo-SemiBold.ttf"), weight: "600" }),
  loadFont({ family: "ArchivoWide", url: staticFile("Archivo-ExpandedExtraBold.ttf"), weight: "800" }),
]);

export const money = (cents, currency = "USD") =>
  cents == null ? "" : new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);

export const shortDate = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
