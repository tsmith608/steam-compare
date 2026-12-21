// Defilade v2 — episode script for the director (src/shotplan.mjs).
// MACRO: hook → what was AI → but keep reading → what was human → launch → climb → #1 → loop.
// MESO: each sequence below is one visual idea. MICRO: each moment is a physical event that
// must land on a measured transient; `layers` lists everything that moment drives at once.
// Song: Bomber. Excerpt chosen from its analysis: 79.94 s (section change on a hard kick) to
// 115.45 s; the only true breakdown (bass and hats out, 104.5–107.6 s) carries the climb, and
// the main bass return at 107.694 s carries the #1.
const any = ["kick", "snare", "bass_accent"];
export default {
  episode: "defiladeV2",
  title: "Defilade | Would you care?",
  excerpt: { start: 79.938, end: 115.45 },
  sources: [
    "https://store.steampowered.com/app/5246700/Defilade/",
    "https://www.windowscentral.com/gaming/pc-gaming/defilade-steam-top-seller-ai-disclosure",
  ],
  copy: {
    A1: "THIS GAME", A2: "USED AI.",
    B1: "HERE’S WHAT THEY USED IT FOR.",
    C0: "AI-ASSISTED", C1: "IN-GAME TEXT", C2: "BUILDINGS", C3: "SOME EFFECTS",
    D1: "BUT KEEP READING.",
    E1: "SOLDIERS", E2: "VEHICLES", E3: "WEAPONS", E4: "HUMAN-MADE",
    F1: "ABOUT 99%", F2: "OF THE ANIMATIONS", F3: "CAME FROM HUMAN", F4: "MOTION CAPTURE.",
    G1: "DEFILADE", G2: "EARLY ACCESS", G3: "DECEMBER 15, 2026",
    H1: "STEAM", H2: "GLOBAL TOP SELLERS",
    I1: "#1", I2: "DEFILADE",
    J1: "WOULD YOU CARE?",
  },
  credits: [
    { from: "B.flip", to: "C.clear", text: "SOURCE  /  DEVELOPER’S AI DISCLOSURE ON STEAM" },
    { from: "D.slam", to: "G.door", text: "PER THE DEVELOPER  /  STEAM PAGE, CAPTURED DEC 21, 2026" },
    { from: "G.field", to: "H.start", text: "STEAM  /  EARLY ACCESS RELEASE DATE" },
    { from: "I.drop", to: "J.back", text: "REPORTED BY WINDOWS CENTRAL  /  DEC 16, 2026  /  LAUNCH WEEK" },
  ],
  sequences: [
    {
      id: "A", name: "Immediate hook", from: 79.938, to: 82.62,
      idea: "Ground-level race through a night military city; a tank crosses the foreground; whip up to a concrete tower with THIS GAME standing between buildings; crash through a lit window into a monitor that reads USED AI.; the letters AI grow into the foreground and graphics assemble round them on small hits.",
      moments: {
        open: { exact: 79.938, layers: ["camera racing at street level", "tank already crossing"] },
        tank: { at: 80.0, on: ["kick"], window: 0.12, layers: ["tank tracks hit a kerb: hull pitch + suspension", "dust kick"] },
        whip: { at: 80.5, on: any, window: 0.22, layers: ["camera whip-tilts up the tower", "THIS GAME slams into place between buildings", "window lights row by row"] },
        crash: { at: 81.45, on: any, window: 0.25, layers: ["camera through the window", "glass bursts toward lens", "monitor fills frame, USED AI. on screen"] },
        grow: { at: 82.05, on: any, window: 0.2, layers: ["AI letters extrude off the screen into foreground", "rim light flips amber"] },
        bits1: { at: 82.25, on: ["hat", "snare", "kick"], window: 0.12, min: 0.2, layers: ["bracket graphic snaps on"] },
        bits2: { at: 82.33, on: ["hat", "snare"], window: 0.08, min: 0.2, layers: ["scan ring snaps on"] },
      },
    },
    {
      id: "B", name: "The disclosure", from: 82.62, to: 85.3,
      idea: "The AI type rotates edge-on and becomes the Steam disclosure page, which flies at the camera while the camera rolls with it; rhythmic scan bars highlight the AI lines; the page becomes the floor for the next sequence.",
      moments: {
        flip: { at: 82.62, on: any, window: 0.14, layers: ["AI type rotates 90° into a sheet", "camera roll follows"] },
        fly: { at: 83.0, on: any, window: 0.2, layers: ["sheet rushes at camera", "HERE’S WHAT… word 1-2"] },
        w2: { at: 83.4, on: ["snare", "kick"], window: 0.2, layers: ["words 3-5"] },
        w3: { at: 83.75, on: ["snare", "kick"], window: 0.2, layers: ["words 6-7", "scan bar hits line 1"] },
        scan2: { at: 84.15, on: ["snare", "kick"], window: 0.2, layers: ["scan bar line 2"] },
        scan3: { at: 84.55, on: ["snare", "kick"], window: 0.2, layers: ["scan bar line 3", "camera tilts down onto the page plane"] },
      },
    },
    {
      id: "C", name: "AI-assisted assets", from: 85.3, to: 92.25,
      idea: "Letters fly through a mechanical scanner and assemble IN-GAME TEXT (hats bring words); the sentence folds up into a miniature city whose buildings rise on kicks while the camera flies between them; an explosion blooms between the towers, the shockwave hits the camera and the type, and the camera drives through the smoke into a workshop.",
      moments: {
        text: { at: 85.3, on: any, window: 0.2, layers: ["scanner gate fires", "IN-GAME TEXT label locks"] },
        fold: { at: 87.6, on: any, window: 0.22, layers: ["sentence folds upright into blocks", "BUILDINGS label"] },
        rise1: { at: 88.0, on: ["kick", "snare"], window: 0.15, layers: ["tower 1 rises"] },
        rise2: { at: 88.4, on: ["kick", "snare"], window: 0.15, layers: ["tower 2 rises"] },
        rise3: { at: 88.8, on: ["kick", "snare"], window: 0.15, layers: ["tower 3 rises"] },
        rise4: { at: 89.2, on: ["kick", "snare"], window: 0.15, layers: ["tower 4 rises"] },
        boom: { at: 89.95, on: any, window: 0.22, layers: ["explosion between towers", "SOME EFFECTS label", "shock front toward lens", "type pushed by the shock"] },
        smoke: { at: 90.9, on: any, window: 0.25, layers: ["camera enters the smoke"] },
        clear: { at: 91.9, on: any, window: 0.25, layers: ["smoke clears into the workshop"] },
      },
    },
    {
      id: "D", name: "The interruption", from: 92.25, to: 94.45,
      idea: "On the heavier bass entrance a printed disclosure slams onto a military workbench; the camera snaps overhead; a light line races across the human-made paragraph; BUT KEEP READING.; a mechanical spotlight clanks on and the camera starts to descend.",
      moments: {
        slam: { at: 92.279, on: any, window: 0.12, layers: ["page slams on bench", "dust ring", "tools jump", "camera snaps overhead"] },
        line: { at: 92.62, on: any, window: 0.18, layers: ["light line races across the paragraph"] },
        keep: { at: 93.0, on: any, window: 0.2, layers: ["BUT KEEP READING. stamps in"] },
        lamp: { at: 93.78, on: any, window: 0.22, layers: ["spotlight clanks on", "volumetric cone", "camera begins descent"] },
      },
    },
    {
      id: "E", name: "Three hero shots", from: 94.45, to: 97.26,
      idea: "Three full-screen hero shots on three consecutive hits: a soldier's boot plants (low angle, SOLDIERS behind him), a whip pan to a tank whose turret locks onto the lens (VEHICLES), a rifle assembling in mid-air that completes on the hit (WEAPONS); then a pull-back to all three in formation: HUMAN-MADE.",
      moments: {
        boot: { at: 94.55, on: any, window: 0.15, layers: ["boot plants", "dust ring", "SOLDIERS behind him", "low-angle hero"] },
        turret: { at: 95.32, on: any, window: 0.15, layers: ["whip pan arrives", "turret locks on lens", "suspension dips", "VEHICLES"] },
        weapon: { at: 96.09, on: any, window: 0.15, layers: ["last part snaps in", "rim flash", "WEAPONS"] },
        formation: { at: 96.48, on: any, window: 0.15, layers: ["pull back to formation", "HUMAN-MADE"] },
      },
    },
    {
      id: "F", name: "Motion capture", from: 97.26, to: 102.24,
      idea: "On the vocal entrance: one continuous backward tracking shot of a performer running at the camera; on each accent the same stride becomes tracking points, a skeletal rig, an untextured mesh and the finished soldier; a monumental 99% stands in the studio and he runs in front of it while the statement builds around him.",
      moments: {
        vocal: { at: 97.26, on: ["vocal_entry", "kick", "snare"], window: 0.15, layers: ["tracking shot begins", "performer in suit"] },
        points: { at: 98.03, on: any, window: 0.2, layers: ["suit dissolves to tracking points", "OF THE ANIMATIONS"] },
        rig: { at: 98.8, on: any, window: 0.2, layers: ["skeleton rig", "CAME FROM HUMAN"] },
        mesh: { at: 99.58, on: any, window: 0.2, layers: ["untextured mesh", "MOTION CAPTURE."] },
        final: { at: 100.35, on: any, window: 0.2, layers: ["finished soldier", "studio lights flip warm"] },
        pass: { at: 101.1, on: any, window: 0.2, layers: ["runner passes in front of the 99%"] },
      },
    },
    {
      id: "G", name: "Launch", from: 102.24, to: 104.5,
      idea: "He runs through a lit doorway; on the next strong beat the world becomes a bright, hazy battlefield; vehicles roll in from both sides and buildings assemble on the horizon while the camera climbs; DEFILADE / EARLY ACCESS / DECEMBER 15, 2026 land in perspective on the ground on successive beats.",
      moments: {
        door: { at: 102.24, on: any, window: 0.2, layers: ["runner through doorway", "light wipe"] },
        field: { at: 102.65, on: any, window: 0.2, layers: ["battlefield", "DEFILADE on the ground", "vehicles enter"] },
        early: { at: 103.03, on: any, window: 0.2, layers: ["EARLY ACCESS", "skyline rises"] },
        date: { at: 103.42, on: any, window: 0.2, layers: ["DECEMBER 15, 2026", "camera climbs"] },
      },
    },
    {
      id: "H", name: "Ranking climb", from: 104.5, to: 107.694,
      idea: "In the breakdown the city rows become leaderboard platforms; a DEFILADE tile climbs one level per accent while the camera accelerates beside it; the platform lights shut off in sequence; STEAM GLOBAL TOP SELLERS; everything narrows toward a sealed final platform. Symbolic: no positions, no competitors.",
      moments: {
        start: { at: 104.5, on: any, window: 0.25, min: 0.2, layers: ["platforms rise out of the rows", "STEAM GLOBAL TOP SELLERS"] },
        up1: { at: 105.0, on: ["bass_accent", "kick"], window: 0.2, layers: ["tile pushed up", "lights row 1 off"] },
        up2: { at: 105.55, on: ["bass_accent", "kick"], window: 0.2, layers: ["tile pushed up", "lights row 2 off"] },
        up3: { at: 106.05, on: ["bass_accent", "kick"], window: 0.2, layers: ["tile pushed up", "lights row 3 off"] },
        up4: { at: 106.55, on: ["bass_accent", "kick"], window: 0.2, layers: ["tile at the sealed hatch", "camera accelerates"] },
      },
    },
    {
      id: "I", name: "Main drop", from: 107.694, to: 112.3,
      idea: "On the bass return the hatch blows open, a monumental 3D #1 is already up and readable, the camera snaps to a low angle, gold light floods the city, DEFILADE lands, towers light up and a shock ring crosses the scene; secondary accents keep re-framing the monument.",
      moments: {
        drop: { at: 107.694, on: ["drop", "kick", "bass_accent"], window: 0.08, layers: ["hatch open", "#1 up and sharp", "low angle", "gold flood", "towers lit", "shock ring", "DEFILADE"] },
        acc1: { at: 108.47, on: any, window: 0.2, layers: ["camera step-orbit", "light pulse"] },
        acc2: { at: 109.24, on: any, window: 0.2, layers: ["camera step-orbit", "window rows ignite"] },
        acc3: { at: 110.01, on: any, window: 0.2, layers: ["camera rises over the monument"] },
        acc4: { at: 110.78, on: any, window: 0.2, layers: ["reported-ranking note emphasised"] },
      },
    },
    {
      id: "J", name: "Ending and loop", from: 112.3, to: 115.45,
      idea: "The camera flies back over the city to the opening tower's lit window and in to the monitor: WOULD YOU CARE?; it pushes through the screen and lands on the opening street composition for a clean loop.",
      moments: {
        back: { at: 112.32, on: any, window: 0.22, layers: ["fly back toward the city"] },
        window: { at: 113.48, on: any, window: 0.22, layers: ["through the window", "monitor"] },
        ask: { at: 113.87, on: any, window: 0.2, layers: ["WOULD YOU CARE?"] },
        through: { at: 115.0, on: any, window: 0.25, layers: ["through the screen into the opening street"] },
      },
    },
  ],
};
