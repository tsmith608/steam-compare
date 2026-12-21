// "What Steam is actually selling right now": a data story built from a captured
// snapshot of Steam's top sellers (scripts/fetch-sale.mjs). Every number on screen
// comes from data.json and every data scene names its source and capture date.
import { AbsoluteFill, Easing, Sequence, continueRender, delayRender, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useEffect, useState } from "react";
import { C, SAFE, SAFE_W, fontsReady, money, shortDate } from "./brand.jsx";

const S = { hook: [0, 75], rank: [75, 375], deal: [375, 495], group: [495, 600], end: [600, 675] };
export const SALE_FRAMES = S.end[1];

const ease = Easing.bezier(0.2, 0.8, 0.2, 1);
const rise = (frame, start, dur = 14, dist = 40) => ({
  opacity: interpolate(frame, [start, start + dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
  transform: `translateY(${interpolate(frame, [start, start + dur], [dist, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease })}px)`,
});
// Each scene fades out over its last 8 frames so cuts dissolve instead of snapping.
const sceneOut = (frame, len) => ({ opacity: interpolate(frame, [len - 8, len], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) });

const T = ({ style, children }) => <div style={{ fontFamily: "Inter", fontWeight: 500, color: C.ink1, ...style }}>{children}</div>;
const Kicker = ({ children, style }) => <T style={{ fontFamily: "Archivo", fontWeight: 600, fontSize: 30, letterSpacing: 4, color: C.ink3, textTransform: "uppercase", ...style }}>{children}</T>;

function Source({ data, label }) {
  return (
    <T style={{ position: "absolute", left: SAFE.left, top: SAFE.bottom - 70, width: SAFE_W, fontSize: 26, color: C.ink3, lineHeight: 1.35 }}>
      Source: {label}, {shortDate(data.capturedAt)}
    </T>
  );
}

function Hook({ data }) {
  const f = useCurrentFrame();
  const len = S.hook[1] - S.hook[0];
  return (
    <AbsoluteFill style={{ padding: `${SAFE.top + 260}px ${SAFE.left}px`, ...sceneOut(f, len) }}>
      <Kicker style={rise(f, 0)}>{data.saleName ? data.saleName : "Steam, right now"}</Kicker>
      <T style={{ fontFamily: "ArchivoWide", fontWeight: 800, fontSize: 112, lineHeight: 1.0, marginTop: 28, width: SAFE_W, ...rise(f, 6) }}>
        What people are actually buying
      </T>
      <T style={{ fontSize: 44, color: C.ink2, marginTop: 36, ...rise(f, 18) }}>Steam's top sellers, {shortDate(data.capturedAt)}</T>
    </AbsoluteFill>
  );
}

function Ranking({ data }) {
  const f = useCurrentFrame();
  const len = S.rank[1] - S.rank[0];
  const rows = data.topSellers.slice(0, 5);
  return (
    <AbsoluteFill style={{ padding: `${SAFE.top + 40}px ${SAFE.left}px`, ...sceneOut(f, len) }}>
      <Kicker style={rise(f, 0)}>Top sellers</Kicker>
      <div style={{ display: "flex", flexDirection: "column", gap: 22, marginTop: 34, width: SAFE_W }}>
        {rows.map((g, i) => (
          <div key={g.appid} style={{ display: "flex", alignItems: "center", gap: 26, background: C.surface, border: `2px solid ${C.line}`, borderRadius: 22, padding: "26px 28px", ...rise(f, 12 + i * 30, 16, 60) }}>
            <T style={{ fontFamily: "ArchivoWide", fontWeight: 800, fontSize: 64, color: i === 0 ? C.amber : C.ink3, width: 66 }}>{i + 1}</T>
            <div style={{ flex: 1, minWidth: 0 }}>
              <T style={{ fontWeight: 700, fontSize: g.name.length > 24 ? 38 : 46, lineHeight: 1.15 }}>{g.name}</T>
              <T style={{ fontSize: 32, color: C.ink2, marginTop: 6 }}>
                {g.isFree ? "Free to play" : money(g.finalPrice, data.currency)}
                {g.discountPercent > 0 && g.originalPrice ? <span style={{ color: C.ink3, textDecoration: "line-through", marginLeft: 14 }}>{money(g.originalPrice, data.currency)}</span> : null}
              </T>
            </div>
            {g.discountPercent > 0 ? (
              <T style={{ fontFamily: "ArchivoWide", fontWeight: 800, fontSize: 40, color: C.bg, background: C.amber, borderRadius: 14, padding: "10px 16px" }}>−{g.discountPercent}%</T>
            ) : null}
          </div>
        ))}
      </div>
      <Source data={data} label={`Steam top sellers (${data.region} store)`} />
    </AbsoluteFill>
  );
}

function Deal({ data }) {
  const f = useCurrentFrame();
  const len = S.deal[1] - S.deal[0];
  const best = [...data.topSellers].filter((g) => g.discountPercent > 0).sort((a, b) => b.discountPercent - a.discountPercent)[0];
  if (!best) return null;
  const est = data.estimates?.[best.appid];
  const pct = Math.round(interpolate(f, [8, 38], [0, best.discountPercent], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease }));
  return (
    <AbsoluteFill style={{ padding: `${SAFE.top + 220}px ${SAFE.left}px`, ...sceneOut(f, len) }}>
      <Kicker style={rise(f, 0)}>Biggest cut in the top {data.topSellers.length}</Kicker>
      <T style={{ fontFamily: "ArchivoWide", fontWeight: 800, fontSize: 260, lineHeight: 1, color: C.amber, marginTop: 20 }}>−{pct}%</T>
      <T style={{ fontWeight: 700, fontSize: 60, lineHeight: 1.1, marginTop: 10, width: SAFE_W, ...rise(f, 14) }}>{best.name}</T>
      <T style={{ fontSize: 40, color: C.ink2, marginTop: 18, ...rise(f, 22) }}>
        {money(best.finalPrice, data.currency)} instead of {money(best.originalPrice, data.currency)}
      </T>
      {est ? <T style={{ fontSize: 34, color: C.ink2, marginTop: 30, width: SAFE_W, ...rise(f, 34) }}>Already owned by an estimated {est.owners} players</T> : null}
      <Source data={data} label={est ? "Steam; ownership estimate from SteamSpy" : "Steam"} />
    </AbsoluteFill>
  );
}

function Group({ data }) {
  const f = useCurrentFrame();
  const len = S.group[1] - S.group[0];
  const g = data.demoGroup;
  if (!g) return null;
  return (
    <AbsoluteFill style={{ padding: `${SAFE.top + 200}px ${SAFE.left}px`, ...sceneOut(f, len) }}>
      <Kicker style={rise(f, 0)}>Before you buy</Kicker>
      <T style={{ fontFamily: "ArchivoWide", fontWeight: 800, fontSize: 84, lineHeight: 1.05, marginTop: 24, width: SAFE_W, ...rise(f, 6) }}>
        Check what your group already owns
      </T>
      <T style={{ fontSize: 40, color: C.ink2, marginTop: 34, width: SAFE_W, lineHeight: 1.3, ...rise(f, 20) }}>
        Our example group of {g.players} already owns {g.ownedBySomeone} of these {data.topSellers.length}
        {g.ownedByAll.length ? `, and all ${g.players} own ${new Intl.ListFormat("en", { type: "conjunction" }).format(g.ownedByAll)}` : ""}.
      </T>
      <T style={{ position: "absolute", left: SAFE.left, top: SAFE.bottom - 70, fontFamily: "Archivo", fontWeight: 600, fontSize: 24, letterSpacing: 3, color: C.ink3 }}>
        EXAMPLE GROUP · FICTIONAL PLAYERS, REAL GAMES
      </T>
    </AbsoluteFill>
  );
}

function End() {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", ...rise(f, 0, 12, 28) }}>
      <T style={{ fontFamily: "ArchivoWide", fontWeight: 800, fontSize: 104 }}>
        We<span style={{ color: C.accentHi }}>Both</span>Play
      </T>
      <T style={{ fontSize: 44, color: C.ink2, marginTop: 26 }}>See every game your group owns</T>
      <T style={{ fontWeight: 700, fontSize: 52, color: C.accentHi, marginTop: 40 }}>webothplay.com</T>
      <T style={{ fontSize: 30, color: C.ink3, marginTop: 18 }}>Free for groups of up to 8</T>
    </AbsoluteFill>
  );
}

export function WinterSale({ data }) {
  const [handle] = useState(() => delayRender("fonts"));
  useEffect(() => { fontsReady.then(() => continueRender(handle)); }, [handle]);
  useVideoConfig();
  const scene = (key, El) => (
    <Sequence from={S[key][0]} durationInFrames={S[key][1] - S[key][0]}>
      <El data={data} />
    </Sequence>
  );
  return (
    <AbsoluteFill style={{ background: `radial-gradient(1200px 900px at 50% 0%, #0d1a2e 0%, ${C.bg} 60%)` }}>
      {scene("hook", Hook)}
      {scene("rank", Ranking)}
      {scene("deal", Deal)}
      {scene("group", Group)}
      {scene("end", End)}
      {data.sample ? (
        <T style={{ position: "absolute", left: 0, right: 0, top: 70, textAlign: "center", fontFamily: "ArchivoWide", fontWeight: 800, fontSize: 40, color: "#ff4d4d", letterSpacing: 4 }}>
          SAMPLE DATA · NOT REAL
        </T>
      ) : null}
    </AbsoluteFill>
  );
}
