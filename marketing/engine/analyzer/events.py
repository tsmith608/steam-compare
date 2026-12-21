#!/usr/bin/env python3
"""Transient-level musical event map (v2), built on top of analysis.json.

    python3 analyzer/events.py --project projects/bomber

Reads <project>/master.wav and analysis.json (for the beat grid and sections) and writes
<project>/events.json:
  bands      per-video-frame (100 Hz) low / mid / high energy, 0..1 (for continuous light and motion)
  events     [{t, type, intensity, confidence, context:{beat, sub, offgrid_ms, section, energy}}]
             types: kick, snare, hat, bass_accent, syncopation, vocal_entry, sustain,
                    riser, breakdown, drop, instrument_change
  grid       beat times and their subdivisions (half / quarter) with the measured onset strength
Nothing is assumed to sit on the grid: each event keeps its measured time and reports its offset.
"""
import argparse
import json
import os

import librosa
import numpy as np
import scipy.ndimage as ndi
import scipy.signal as sig

VERSION = "2.0.0"
SR = 22050
HOP = 128  # 5.8 ms


def band_env(S, freqs, lo, hi):
    m = (freqs >= lo) & (freqs < hi)
    return S[m].sum(0)


def onset_from(env):
    d = np.maximum(0, np.diff(np.log1p(env * 50), prepend=np.log1p(env[0] * 50)))
    return d / (np.percentile(d, 99.5) + 1e-9)


def peaks(od, times, thr, min_gap_s, local_win=1.2):
    # adaptive threshold against a moving median, plus an absolute floor
    w = max(3, int(local_win / (times[1] - times[0])))
    med = ndi.median_filter(od, size=w)
    dist = max(1, int(min_gap_s / (times[1] - times[0])))
    idx, _ = sig.find_peaks(od, height=np.maximum(thr, med * 2.2), distance=dist)
    return idx


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project", required=True)
    args = ap.parse_args()
    proj = args.project
    a = json.load(open(os.path.join(proj, "analysis.json")))
    y, _ = librosa.load(os.path.join(proj, "master.wav"), sr=SR, mono=True)
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=HOP)) ** 2
    freqs = librosa.fft_frequencies(sr=SR, n_fft=2048)
    times = librosa.frames_to_time(np.arange(S.shape[1]), sr=SR, hop_length=HOP)
    harm, perc = librosa.decompose.hpss(S, margin=2.0)

    low = band_env(perc, freqs, 30, 150)
    sub = band_env(S, freqs, 30, 120)
    mid_noise = band_env(perc, freqs, 1200, 5000)
    snare_body = band_env(perc, freqs, 150, 400)
    high = band_env(perc, freqs, 7000, 11000)
    vox = band_env(harm, freqs, 300, 3400)
    full = S.sum(0)

    events = []
    beats = np.array([b["t"] for b in a["beats"]])
    beat_len = 60 / a["tempo"]["bpm"]
    sections = a["sections"]

    def ctx(t):
        i = int(np.searchsorted(beats, t) - 1)
        i = max(0, min(i, len(beats) - 2))
        frac = (t - beats[i]) / max(1e-6, beats[i + 1] - beats[i])
        quarter = round(frac * 4) / 4
        nearest_sub = beats[i] + quarter * (beats[i + 1] - beats[i])
        sec = next((s for s in sections if s["start"] <= t < s["end"]), sections[-1])
        return {"beat": i, "sub": quarter % 1, "offgrid_ms": round((t - nearest_sub) * 1000, 1), "section": sec["id"], "energy": sec["energy"]}

    def add(t, typ, inten, conf):
        events.append({"t": round(float(t), 4), "type": typ, "intensity": round(float(np.clip(inten, 0, 1)), 3), "confidence": round(float(np.clip(conf, 0, 1)), 3), "context": ctx(t)})

    # Kicks: percussive low-band onsets.
    od = onset_from(low)
    for i in peaks(od, times, 0.18, 0.11):
        add(times[i], "kick", od[i], min(1, od[i] / 0.5))
    # Snares / claps: noisy mid onsets with some body, not coinciding exactly with a pure kick.
    od_s = onset_from(mid_noise) * 0.7 + onset_from(snare_body) * 0.3
    for i in peaks(od_s, times, 0.2, 0.12):
        add(times[i], "snare", od_s[i], min(1, od_s[i] / 0.55))
    # Hats: high-band ticks (dense).
    od_h = onset_from(high)
    for i in peaks(od_h, times, 0.12, 0.06, local_win=0.6):
        add(times[i], "hat", od_h[i], min(1, od_h[i] / 0.4))

    # Bass accents: steps in sustained sub energy (808 notes), measured over 120 ms after vs before.
    sub_db = librosa.power_to_db(sub + 1e-10)
    k = int(0.12 / (times[1] - times[0]))
    step = np.zeros_like(sub_db)
    step[k:-k] = sub_db[k * 2:] [: len(sub_db) - 2 * k] - sub_db[: len(sub_db) - 2 * k]
    for i in peaks(np.maximum(step, 0) / 20, times, 0.25, 0.2):
        add(times[i], "bass_accent", step[i] / 20, min(1, step[i] / 12))

    # Syncopation: strong kicks/snares well off the eighth-note grid.
    for e in [e for e in events if e["type"] in ("kick", "snare") and e["intensity"] > 0.45]:
        if e["context"]["sub"] in (0.25, 0.75) and abs(e["context"]["offgrid_ms"]) < 40:
            add(e["t"], "syncopation", e["intensity"], 0.7)

    # Vocal-ish entrances: harmonic mid energy rising out of a quieter second.
    vdb = librosa.power_to_db(ndi.uniform_filter1d(vox, int(0.25 / (times[1] - times[0]))) + 1e-10)
    w = int(1.0 / (times[1] - times[0]))
    rise = np.zeros_like(vdb)
    rise[w:-w] = vdb[2 * w:][: len(vdb) - 2 * w] - vdb[: len(vdb) - 2 * w]
    for i in peaks(np.maximum(rise, 0) / 12, times, 0.45, 2.5, local_win=6):
        add(times[i], "vocal_entry", rise[i] / 12, min(1, rise[i] / 10) * 0.8)

    # Sustains: long stretches where harmonic energy stays high and percussion stays low.
    hr = ndi.uniform_filter1d(vox / (vox + band_env(perc, freqs, 30, 11000) + 1e-9), int(0.5 / (times[1] - times[0])))
    on = hr > np.percentile(hr, 80)
    lab, n = ndi.label(on)
    for j in range(1, n + 1):
        idx = np.where(lab == j)[0]
        if times[idx[-1]] - times[idx[0]] > 1.2:
            add(times[idx[0]], "sustain", float(hr[idx].mean()), 0.6)
            events[-1]["end"] = round(float(times[idx[-1]]), 3)

    # Risers: centroid climbing steadily for 1–4 s while energy holds or grows.
    cent = librosa.feature.spectral_centroid(S=np.sqrt(S), sr=SR)[0]
    cs = ndi.uniform_filter1d(cent, int(0.2 / (times[1] - times[0])))
    win = int(1.5 / (times[1] - times[0]))
    slope = np.zeros_like(cs)
    slope[win:] = cs[win:] - cs[:-win]
    for i in peaks(np.maximum(slope, 0) / (np.percentile(slope, 99) + 1e-9), times, 0.8, 4):
        add(times[i], "riser", min(1, slope[i] / (np.percentile(slope, 99.5) + 1e-9)), 0.5)

    # Breakdowns / drops / instrument changes from the section analysis and payoffs.
    for i, s in enumerate(sections[1:], 1):
        prev = sections[i - 1]
        order = {"low": 0, "mid": 1, "high": 2}
        if order[s["energy"]] < order[prev["energy"]]:
            add(s["start"], "breakdown", 0.6 + 0.2 * (order[prev["energy"]] - order[s["energy"]]), 0.7)
        else:
            add(s["start"], "instrument_change", 0.5, 0.6)
    # Band-level breakdowns: the low end (kick + sub) falls to under a quarter of its loud level
    # for at least 1.5 s after it had been playing. Independent of the section labels, which can
    # merge a short break into a neighbouring section.
    dt = times[1] - times[0]
    lowe = ndi.uniform_filter1d(low + sub, int(0.4 / dt))
    loud = np.percentile(lowe, 75)
    quiet = lowe < 0.25 * loud
    lab, n = ndi.label(quiet)
    have = [e["t"] for e in events if e["type"] == "breakdown"]
    for j in range(1, n + 1):
        idx = np.where(lab == j)[0]
        t0, t1 = times[idx[0]], times[idx[-1]]
        before = lowe[max(0, idx[0] - int(2 / dt)): idx[0]]
        if t1 - t0 >= 1.5 and len(before) and before.mean() > 0.6 * loud and not any(abs(t0 - h) < 1.0 for h in have):
            add(t0, "breakdown", min(1, before.mean() / (lowe[idx].mean() + 1e-9) / 8), 0.75)
            events[-1]["end"] = round(float(t1), 3)
    for p in a["payoffs"]:
        add(p["t"], "drop", p["score"], 0.8)

    # Refine every transient on a fine, zero-phase band envelope: the STFT above uses a 93 ms window,
    # which flags onsets early. The true onset is the steepest rise of a 2 ms-smoothed band envelope
    # within -70 ms / +40 ms of the coarse estimate.
    def fine_env(lo, hi):
        if lo <= 0:
            sos = sig.butter(4, hi, btype="lowpass", fs=SR, output="sos")
        elif hi >= SR / 2:
            sos = sig.butter(4, lo, btype="highpass", fs=SR, output="sos")
        else:
            sos = sig.butter(4, [lo, hi], btype="bandpass", fs=SR, output="sos")
        x = np.abs(sig.sosfiltfilt(sos, y))
        x = ndi.uniform_filter1d(x, int(0.002 * SR))
        # linear (not log) slope: in near-silence a log envelope rises steeply on noise
        d = np.diff(ndi.uniform_filter1d(x, int(0.004 * SR)), prepend=x[0])
        return d
    fine = {"kick": fine_env(0, 160), "bass_accent": fine_env(0, 160), "snare": fine_env(1200, 5000), "hat": fine_env(7000, SR / 2 - 1), "syncopation": fine_env(0, 5000)}
    for e in events:
        d = fine.get(e["type"])
        if d is None:
            continue
        a0, a1 = int((e["t"] - 0.07) * SR), int((e["t"] + 0.04) * SR)
        a0, a1 = max(0, a0), min(len(d) - 1, a1)
        if a1 > a0:
            e["coarse_t"] = e["t"]
            e["t"] = round((a0 + int(np.argmax(d[a0:a1]))) / SR, 4)
    events.sort(key=lambda e: (e["t"], e["type"]))
    # Per-frame band energies at 100 Hz (renderers sample them at their own fps).
    t100 = np.arange(0, times[-1], 0.01)
    def curve(x):
        x = ndi.uniform_filter1d(x, 4)
        x = np.interp(t100, times, x)
        x = np.log1p(x / (np.percentile(x, 50) + 1e-9))
        return np.round(np.clip(x / (np.percentile(x, 99.5) + 1e-9), 0, 1), 3).tolist()
    out = {
        "version": VERSION,
        "source": os.path.join(proj, "master.wav"),
        "bpm": a["tempo"]["bpm"],
        "beat_seconds": beat_len,
        "bands": {"rate": 100, "low": curve(band_env(S, freqs, 30, 160)), "mid": curve(band_env(S, freqs, 300, 3000)), "high": curve(band_env(S, freqs, 5000, 11000))},
        "grid": [{"t": round(float(b), 4), "q": q} for b0, b1 in zip(beats[:-1], beats[1:]) for q, b in ((0, b0), (0.25, b0 + (b1 - b0) * 0.25), (0.5, b0 + (b1 - b0) * 0.5), (0.75, b0 + (b1 - b0) * 0.75))],
        "events": events,
    }
    json.dump(out, open(os.path.join(proj, "events.json"), "w"))
    counts = {}
    for e in events:
        counts[e["type"]] = counts.get(e["type"], 0) + 1
    print("events:", counts)


if __name__ == "__main__":
    main()
