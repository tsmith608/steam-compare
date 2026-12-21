// The factual end frame: only values from the plan's story, with source and capture date.
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ease, ramp } from "../lib.jsx";

const money = (v, c = "USD") => (v == null ? "" : new Intl.NumberFormat("en-US", { style: "currency", currency: c }).format(v));

export function Proof({ plan, offset, accent }) {
  const f = useCurrentFrame();
  const s = plan.story;
  const rows = [];
  if (s.sale) {
    rows.push(["Price", `${money(s.sale.now, s.sale.currency)}`, `was ${money(s.sale.was, s.sale.currency)}`]);
    rows.push(["Discount", `−${s.sale.discountPercent}%`, ""]);
  }
  if (s.trend) {
    rows.push(["Before", s.trend.from.toLocaleString("en-US"), s.observations?.[0] || ""]);
    rows.push(["After", s.trend.to.toLocaleString("en-US"), s.observations?.[1] || ""]);
  }
  if (s.eras) for (const e of s.eras) rows.push([String(e.year), "", e.text.length > 60 ? e.text.slice(0, 58) + "…" : e.text]);
  const meta = [s.edition, s.region ? `${s.region} store` : null, s.saleName, s.ends ? `ends ${s.ends}` : null].filter(Boolean).join(" · ");
  const src = [s.source ? `Source: ${s.source}` : null, s.capturedAt ? `captured ${s.capturedAt}` : null].filter(Boolean).join(", ");
  const brand = plan.excerpt.frames - (f + offset) < 100;
  return (
    <AbsoluteFill style={{ background: "radial-gradient(900px 700px at 50% 40%, #12151a, #050607)", padding: "330px 80px", opacity: ramp(f, 0, 6) }}>
      <div style={{ fontFamily: "Anton", fontSize: 92, color: "#f4f4f2", lineHeight: 1.02, textTransform: "uppercase" }}>{s.title}</div>
      {meta ? <div style={{ fontFamily: "Inter", fontWeight: 700, fontSize: 30, letterSpacing: 3, color: "#9aa0a8", marginTop: 14, textTransform: "uppercase" }}>{meta}</div> : null}
      <div style={{ marginTop: 50, display: "flex", flexDirection: "column", gap: 18 }}>
        {rows.map((r, i) => (
          <div key={i} style={{ display: "flex", alignItems: "baseline", gap: 24, borderTop: "2px solid rgba(255,255,255,0.1)", paddingTop: 18, opacity: ramp(f, 4 + i * 5, 12 + i * 5), transform: `translateY(${(1 - ramp(f, 4 + i * 5, 14 + i * 5, ease.out)) * 16}px)` }}>
            <div style={{ fontFamily: "Inter", fontWeight: 700, fontSize: 30, color: "#8a919d", width: 200, letterSpacing: 2, textTransform: "uppercase" }}>{r[0]}</div>
            <div style={{ fontFamily: "Anton", fontSize: 84, color: i === 0 ? accent : "#f4f4f2" }}>{r[1]}</div>
            <div style={{ fontFamily: "Inter", fontWeight: 500, fontSize: 30, color: "#b7bdc7" }}>{r[2]}</div>
          </div>
        ))}
      </div>
      {src ? <div style={{ position: "absolute", left: 80, right: 80, top: 1300, fontFamily: "Inter", fontWeight: 500, fontSize: 28, color: "#8a919d" }}>{src}</div> : null}
      <div style={{ position: "absolute", left: 80, right: 80, top: 1390, display: "flex", alignItems: "center", gap: 18, opacity: brand ? ramp(f + offset, plan.excerpt.frames - 100, plan.excerpt.frames - 88) : 0 }}>
        <div style={{ fontFamily: "Anton", fontSize: 44, color: "#f4f4f2" }}>WE<span style={{ color: "#60a5fa" }}>BOTH</span>PLAY</div>
        <div style={{ fontFamily: "Inter", fontWeight: 500, fontSize: 28, color: "#b7bdc7" }}>see what your group already owns · webothplay.com</div>
      </div>
    </AbsoluteFill>
  );
}
