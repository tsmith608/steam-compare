#!/usr/bin/env python3
"""Turns a song into a rhythm map a text-only director can read.

    python3 analyzer/analyze.py --song "inbox/my song.mp3" --project projects/my-edit

Writes into the project folder:
  master.wav      the song decoded once: 44.1 kHz stereo, the time origin for everything
  analysis.json   versioned: tempo candidates, beats, bar starts, sharp hits, gaps,
                  sweeps, sections, payoff candidates and excerpt candidates
  music-map.md    a short human-readable report
  markers.csv     every marker, for an NLE or a spreadsheet

All times are seconds from the start of master.wav (= the start of the source file).
Results are cached by file content + settings + analyzer version.
"""
import argparse
import csv
import hashlib
import json
import os
import subprocess
import sys

import librosa
import numpy as np
import scipy.ndimage as ndi
import scipy.signal as sig

VERSION = "1.0.0"
SR = 22050
HOP = 256            # 11.6 ms analysis frames
FINE_HOP = 64        # 2.9 ms for refining sharp peaks


def sha(path, settings):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    h.update(json.dumps(settings, sort_keys=True).encode())
    h.update(VERSION.encode())
    return h.hexdigest()[:16]


def decode_master(song, out_wav):
    """One decode of the source (any format ffmpeg reads, incl. MP4 audio) into 44.1 kHz stereo PCM."""
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", song, "-vn", "-ac", "2", "-ar", "44100", "-c:a", "pcm_s16le", out_wav]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0 or not os.path.exists(out_wav):
        raise SystemExit(f"Couldn't decode {song}: {r.stderr.strip() or 'ffmpeg failed'}. Try exporting it as WAV or MP3.")


def norm_local(x, win):
    """Normalize against a rolling maximum so quiet passages keep meaningful hits."""
    m = ndi.maximum_filter1d(x, size=max(3, win))
    return x / (m + 1e-9)


def frames_to_s(fr, hop=HOP):
    return librosa.frames_to_time(fr, sr=SR, hop_length=hop)


def analyze(master_wav, settings):
    y, _ = librosa.load(master_wav, sr=SR, mono=True)
    dur = len(y) / SR
    rms_all = librosa.feature.rms(y=y, hop_length=HOP)[0]
    if dur < 2 or np.max(np.abs(y)) < 1e-4:
        raise SystemExit("The audio is silent or too short to analyze. Replace it with another file.")

    # Leading silence (the analyzer never assumes the first sound is beat one).
    thresh = max(1e-4, 0.02 * np.max(rms_all))
    first = int(np.argmax(rms_all > thresh))
    lead_silence = float(frames_to_s(first))

    # Components.
    y_h, y_p = librosa.effects.hpss(y)
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=HOP))
    freqs = librosa.fft_frequencies(sr=SR, n_fft=2048)
    low = S[(freqs >= 20) & (freqs < 160)].sum(axis=0)
    mid = S[(freqs >= 160) & (freqs < 2500)].sum(axis=0)
    high = S[freqs >= 2500].sum(axis=0)
    low_db = librosa.amplitude_to_db(low + 1e-9)
    loud = librosa.amplitude_to_db(rms_all + 1e-9)
    n = min(len(low), len(rms_all))
    low, mid, high, low_db, loud = low[:n], mid[:n], high[:n], low_db[:n], loud[:n]
    t = frames_to_s(np.arange(n))

    flux = librosa.onset.onset_strength(y=y, sr=SR, hop_length=HOP)[:n]
    flux_p = librosa.onset.onset_strength(y=y_p, sr=SR, hop_length=HOP)[:n]
    low_flux = np.maximum(0, np.diff(low, prepend=low[0]))
    win2s = int(2.0 * SR / HOP)
    flux_n = norm_local(flux, win2s * 2)

    # Tempo candidates (incl. half/double) and beat tracking.
    tg = librosa.feature.tempogram(onset_envelope=flux, sr=SR, hop_length=HOP)
    tempi = librosa.tempo_frequencies(tg.shape[0], sr=SR, hop_length=HOP)
    prof = tg.mean(axis=1)
    cand = []
    for i in sig.argrelmax(prof, order=3)[0]:
        if 50 <= tempi[i] <= 220:
            cand.append((float(tempi[i]), float(prof[i])))
    cand.sort(key=lambda c: -c[1])
    cand = cand[:5]
    total = sum(c[1] for c in cand) or 1
    tempo_candidates = [{"bpm": round(b, 2), "weight": round(w / total, 3)} for b, w in cand]
    prior = settings.get("bpm")
    bt_tempo, beats_fr = librosa.beat.beat_track(onset_envelope=flux, sr=SR, hop_length=HOP, start_bpm=prior or (cand[0][0] if cand else 120), tightness=60 if settings.get("tempo_change") else 100, units="frames")
    bpm = float(np.atleast_1d(bt_tempo)[0])
    if settings.get("half_double") == "half":
        beats_fr = beats_fr[::2]
        bpm /= 2
    elif settings.get("half_double") == "double":
        mids = ((beats_fr[:-1] + beats_fr[1:]) // 2)
        beats_fr = np.sort(np.concatenate([beats_fr, mids]))
        bpm *= 2

    # Refine each beat to the nearest sharp onset within ±35 ms (keeps the measured hit).
    fine_env = librosa.onset.onset_strength(y=y, sr=SR, hop_length=FINE_HOP)
    def refine(sec, radius=0.035):
        c = int(sec * SR / FINE_HOP)
        r = int(radius * SR / FINE_HOP)
        lo, hi = max(0, c - r), min(len(fine_env), c + r + 1)
        if hi <= lo:
            return sec
        k = lo + int(np.argmax(fine_env[lo:hi]))
        # onset_strength peaks trail the true attack by ~ one fine hop; compensate.
        return max(0.0, float(k * FINE_HOP / SR) - FINE_HOP / SR)

    beat_times = [refine(float(x)) for x in frames_to_s(beats_fr)]
    beat_times = [b for b in beat_times if b >= lead_silence - 0.05]
    ibi = np.diff(beat_times) if len(beat_times) > 2 else np.array([60 / max(bpm, 1)])
    local_bpm = 60 / np.median(ibi)
    # Tempo stability: does the beat interval drift across the song?
    halves = np.array_split(ibi, 4) if len(ibi) >= 8 else [ibi]
    seg_bpm = [round(60 / np.median(h), 1) for h in halves if len(h)]
    tempo_change = (max(seg_bpm) - min(seg_bpm)) > 4 if seg_bpm else False
    tracking_conf = float(np.clip(1 - np.std(ibi) / (np.median(ibi) + 1e-9) * 4, 0, 1)) if not tempo_change else 0.6

    # Steady tempo: fit one regular grid (period and phase together) to the onset + low-end
    # hits. Use it only if it explains the hits better than the tracker's beats did; each grid
    # beat then snaps to a measured hit within 35 ms. The tracker's raw beats are kept too.
    tracker_beats = list(beat_times)
    grid_used = False
    if not tempo_change and len(beat_times) > 8:
        w = flux / (flux.max() + 1e-9) + low_flux / (low_flux.max() + 1e-9)
        def score(times):
            idx = np.minimum(len(w) - 1, (np.asarray(times) * SR / HOP).astype(int))
            return float(w[idx].mean())
        p0 = float(np.median(ibi))
        best = None
        for per in np.arange(p0 * 0.985, p0 * 1.015, 0.0004):
            for ph in np.arange(0, per, 0.004):
                g = np.arange(ph, dur, per)
                sc = score(g)
                if best is None or sc > best[0]:
                    best = (sc, per, ph)
        if best and best[0] > score(beat_times) * 1.05:
            grid = np.arange(best[2], dur, best[1])
            grid = grid[grid >= lead_silence - 0.05]
            beat_times = [refine(float(x)) for x in grid]
            local_bpm = 60 / best[1]
            grid_used = True
            tracking_conf = max(tracking_conf, 0.8)

    # Bar starts: which beat phase (of 4) carries the most low-end + onset weight.
    def at(arr, sec):
        i = min(len(arr) - 1, max(0, int(sec * SR / HOP)))
        return arr[i]
    beats_per_bar = settings.get("beats_per_bar", 4)
    phase_scores = []
    for p in range(beats_per_bar):
        idx = range(p, len(beat_times), beats_per_bar)
        phase_scores.append(sum(at(norm_local(low_flux, win2s * 4), beat_times[i]) + 0.5 * at(flux_n, beat_times[i]) for i in idx))
    best_phase = int(np.argmax(phase_scores))
    ps = sorted(phase_scores, reverse=True)
    bar_conf = float(np.clip((ps[0] - ps[1]) / (ps[0] + 1e-9) * 3, 0, 1)) if len(ps) > 1 else 0.0
    downbeats = [beat_times[i] for i in range(best_phase, len(beat_times), beats_per_bar)]

    # Sharp hits (measured transients, including offbeats).
    peaks = list(librosa.util.peak_pick(flux_n, pre_max=4, post_max=4, pre_avg=10, post_avg=10, delta=0.1, wait=6))
    # A second detector on the low band only: kicks and bass arrivals stay separate even
    # when a brighter hit lands just before them.
    low_n = norm_local(low_flux, win2s * 2)
    for pk in librosa.util.peak_pick(low_n, pre_max=4, post_max=4, pre_avg=10, post_avg=10, delta=0.25, wait=6):
        if all(abs(pk - q) > int(0.04 * SR / HOP) for q in peaks):
            peaks.append(pk)
    peaks = sorted(peaks)
    events = []
    beat_arr = np.array(beat_times) if beat_times else np.array([0.0])
    for pk in peaks:
        sec = refine(float(frames_to_s(pk)), 0.02)
        lo_rise = low_flux[pk] / (np.percentile(low_flux, 99) + 1e-9)
        hi_share = high[pk] / (low[pk] + mid[pk] + high[pk] + 1e-9)
        strength = float(np.clip(max(flux_n[pk], 0.8 * low_n[pk]), 0, 1))
        # isolation: quiet just before and just after?
        a = max(0, pk - int(0.4 * SR / HOP))
        before = np.mean(rms_all[a:pk]) if pk > a else 0
        isolated = before < 0.35 * rms_all[pk]
        if lo_rise > 0.45 and strength > 0.5:
            kind = "low_hit"
        elif hi_share > 0.45 and strength < 0.55:
            kind = "bright_tick"
        else:
            kind = "strike"
        if isolated and strength > 0.6:
            kind = "exposed_" + kind
        d = float(np.min(np.abs(beat_arr - sec)))
        ibeat = 60 / local_bpm
        events.append({"t": round(sec, 3), "type": kind, "strength": round(strength, 3), "on_beat": d < 0.06, "offbeat": abs(d - ibeat / 2) < 0.06})

    # Gaps (sudden energy dips) and sustained passages.
    smooth = ndi.uniform_filter1d(loud, size=int(0.15 * SR / HOP))
    ref = ndi.median_filter(smooth, size=int(4 * SR / HOP))
    dip = smooth < ref - 12
    gaps = []
    for lab in range(1, ndi.label(dip)[1] + 1):
        idx = np.where(ndi.label(dip)[0] == lab)[0]
        s0, s1 = t[idx[0]], t[idx[-1]]
        if s1 - s0 >= 0.2 and s0 > lead_silence + 0.2:
            gaps.append({"start": round(float(s0), 3), "end": round(float(s1), 3), "depth_db": round(float(np.max(ref[idx] - smooth[idx])), 1)})

    # Descending sweeps: falling spectral centroid with energy, over ~0.3-1.5 s.
    cent = librosa.feature.spectral_centroid(y=y, sr=SR, hop_length=HOP)[0][:n]
    cs = ndi.uniform_filter1d(cent, size=5)
    slope = np.gradient(cs)
    falling = (slope < -np.percentile(np.abs(slope), 85)) & (loud > np.percentile(loud, 30))
    sweeps = []
    lab, k = ndi.label(falling)
    for i in range(1, k + 1):
        idx = np.where(lab == i)[0]
        if t[idx[-1]] - t[idx[0]] >= 0.18 and cs[idx[0]] - cs[idx[-1]] > 500:
            sweeps.append({"t": round(float(t[idx[0]]), 3), "end": round(float(t[idx[-1]]), 3), "drop_hz": int(cs[idx[0]] - cs[idx[-1]])})

    # Sections from a novelty curve (mfcc + low-end), snapped to bar starts.
    mf = librosa.feature.mfcc(y=y, sr=SR, hop_length=HOP, n_mfcc=13)[:, :n]
    feat = np.vstack([librosa.util.normalize(mf, axis=1), np.atleast_2d(librosa.util.normalize(low_db))])
    feat = ndi.uniform_filter1d(feat, size=int(1.0 * SR / HOP), axis=1)
    lag = int(2.0 * SR / HOP)
    nov = np.zeros(n)
    for i in range(lag, n - lag):
        nov[i] = np.linalg.norm(feat[:, i:i + lag].mean(axis=1) - feat[:, i - lag:i].mean(axis=1))
    nov = ndi.uniform_filter1d(nov, size=int(0.5 * SR / HOP))
    nb = sig.find_peaks(nov, distance=int(6 * SR / HOP), prominence=np.percentile(nov, 75) * 0.5)[0]
    db = np.array(downbeats) if downbeats else beat_arr
    bounds = sorted({0.0, *[float(db[np.argmin(np.abs(db - t[i]))]) for i in nb], dur})
    sections = []
    for i in range(len(bounds) - 1):
        a, b = bounds[i], bounds[i + 1]
        if b - a < 1.0:
            continue
        sl = slice(int(a * SR / HOP), max(int(a * SR / HOP) + 1, int(b * SR / HOP)))
        sections.append({"id": f"S{len(sections) + 1}", "start": round(a, 3), "end": round(b, 3), "loudness_db": round(float(np.mean(loud[sl])), 1), "low_end_db": round(float(np.mean(low_db[sl])), 1)})
    if sections:
        q = np.array([s["loudness_db"] for s in sections])
        for s in sections:
            s["energy"] = "high" if s["loudness_db"] >= np.percentile(q, 66) else "low" if s["loudness_db"] <= np.percentile(q, 33) else "mid"

    # Payoff candidates: strong hits near bar starts with a big before→after contrast.
    def mean_db(arr, a, b):
        i, j = int(max(0, a) * SR / HOP), int(min(dur, b) * SR / HOP)
        seg = arr[i:j] if j > i else arr[min(i, len(arr) - 1):min(i, len(arr) - 1) + 1]
        # Average energy, not decibels, so a near-silent moment can't dominate the window.
        return float(10 * np.log10(np.mean(10 ** (seg / 10)) + 1e-12))
    low_floor = float(np.percentile(low_db, 30))
    low_loud = float(np.percentile(low_db, 95))
    payoffs = []
    for e in events:
        if e["strength"] < 0.3:
            continue
        s = e["t"]
        if s - lead_silence < 1.5 or dur - s < 2.0:
            continue
        # The step right at the hit: 1.5 s before vs the next 0.6 s, so the first hit
        # of a drop outscores the ones after it.
        before_low, after_low = mean_db(low_db, s - 1.5, s - 0.03), mean_db(low_db, s + 0.02, s + 0.6)
        before, after = mean_db(loud, s - 1.5, s - 0.03), mean_db(loud, s + 0.02, s + 0.6)
        # The low end must arrive AT this hit (first 120 ms), not a moment later, so a
        # pickup just before the drop doesn't get the drop's credit.
        floor = low_floor  # a near-silent band can't make a small leak look like a big jump
        before_low = max(before_low, floor)
        immediate = mean_db(low_db, s, s + 0.12) - max(floor, mean_db(low_db, s - 0.15, s - 0.01))
        reached = float(np.clip(1 + (after_low - low_loud) / 12, 0, 1))  # did the low end get loud?
        bass_arrival = max(0.0, min(after_low - before_low, immediate + 6)) * reached
        contrast = max(0.0, after - before)
        near_bar = float(np.min(np.abs(db - s))) < 0.08 if len(db) else False
        gap_before = any(g["end"] <= s + 0.05 and s - g["end"] < 0.6 for g in gaps)
        score = 0.35 * min(1, bass_arrival / 10) + 0.25 * min(1, contrast / 8) + 0.2 * e["strength"] + 0.1 * near_bar + 0.1 * gap_before
        if score > 0.35:
            payoffs.append({"t": s, "score": round(score, 3), "bass_arrival_db": round(bass_arrival, 1), "contrast_db": round(contrast, 1), "on_bar_start": near_bar, "after_gap": gap_before})
    # Keep the best payoff per 3 s.
    payoffs.sort(key=lambda p: -p["score"])
    kept = []
    for p in payoffs:
        if all(abs(p["t"] - k["t"]) > 3 for k in kept):
            kept.append(p)
    payoffs = sorted(kept[:12], key=lambda p: p["t"])

    # Returns: a later section whose low-end pattern recurs after a quieter stretch.
    returns = []
    for i, s in enumerate(sections):
        if s["energy"] != "high":
            continue
        prev = sections[:i]
        if any(p["energy"] == "high" for p in prev) and i > 0 and sections[i - 1]["energy"] != "high":
            returns.append({"t": s["start"], "section": s["id"]})

    # Stable ids.
    for i, e in enumerate(events):
        e["id"] = f"E{i + 1:03d}"
    for i, p in enumerate(payoffs):
        p["id"] = f"P{i + 1:02d}"
    beats = [{"id": f"B{i + 1:03d}", "t": round(b, 3), "bar_start": (i - best_phase) % beats_per_bar == 0} for i, b in enumerate(beat_times)]

    warnings = []
    if tracking_conf < 0.5:
        warnings.append("Pulse tracking is weak; treat the beat grid as approximate and prefer measured hits.")
    if tempo_change:
        warnings.append(f"Tempo drifts or changes across the song (section estimates {seg_bpm}); beats follow the measured hits, not one grid.")
    if bar_conf < 0.3:
        warnings.append("Bar starts are a low-confidence guess; four-beat grouping is assumed.")
    if lead_silence > 0.05:
        warnings.append(f"{lead_silence:.2f} s of silence before the first sound.")

    return {
        "analyzer_version": VERSION,
        "settings": settings,
        "source": {"duration": round(dur, 3), "lead_silence": round(lead_silence, 3), "master": "master.wav", "master_rate": 44100},
        "tempo": {"bpm": round(float(local_bpm), 2), "tracker_bpm": round(bpm, 2), "candidates": tempo_candidates, "section_bpm": seg_bpm, "tempo_change": bool(tempo_change), "tracking_confidence": round(tracking_conf, 2), "grid": "regular grid fitted to the hits" if grid_used else "tracked beats", "tracker_beats": [round(b, 3) for b in tracker_beats]},
        "bars": {"beats_per_bar": beats_per_bar, "phase": best_phase, "confidence": round(bar_conf, 2), "downbeats": [round(d, 3) for d in downbeats]},
        "beats": beats,
        "events": events,
        "gaps": gaps,
        "sweeps": sweeps,
        "sections": sections,
        "payoffs": payoffs,
        "returns": returns,
        "warnings": warnings,
    }


def excerpt_candidates(a, durations=(15, 30)):
    """Best windows: start on a bar, payoff in the back half with room to read after it."""
    out = []
    db = a["bars"]["downbeats"] or [b["t"] for b in a["beats"]]
    for D in durations:
        best = []
        for start in db:
            end = start + D
            if end > a["source"]["duration"]:
                break
            inside = [p for p in a["payoffs"] if start + D * 0.35 <= p["t"] <= end - min(3.0, D * 0.2)]
            if not inside:
                continue
            p = max(inside, key=lambda x: x["score"])
            pos = (p["t"] - start) / D
            clean_entry = 1.0 if any(abs(start - g["end"]) < 0.3 for g in a["gaps"]) or abs(start - db[0]) < 0.01 else 0.6
            score = p["score"] * 0.6 + (1 - abs(pos - 0.6)) * 0.25 + clean_entry * 0.15
            best.append({"duration": D, "start": round(start, 3), "end": round(end, 3), "payoff": p["id"], "payoff_t": p["t"], "score": round(score, 3), "why": f"payoff {p['id']} at {p['t']:.2f}s ({pos * 100:.0f}% in, +{p['bass_arrival_db']} dB low end)"})
        best.sort(key=lambda x: -x["score"])
        picked = []
        for b in best:
            if all(abs(b["start"] - p["start"]) > D * 0.5 for p in picked):
                picked.append(b)
            if len(picked) == 3:
                break
        out += picked
    return out


def write_reports(a, proj, song):
    with open(os.path.join(proj, "markers.csv"), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "seconds", "kind", "strength", "notes"])
        for b in a["beats"]:
            w.writerow([b["id"], b["t"], "bar_start" if b["bar_start"] else "beat", "", ""])
        for e in a["events"]:
            w.writerow([e["id"], e["t"], e["type"], e["strength"], "offbeat" if e["offbeat"] else ("on beat" if e["on_beat"] else "")])
        for p in a["payoffs"]:
            w.writerow([p["id"], p["t"], "payoff_candidate", p["score"], f"+{p['bass_arrival_db']} dB low end, +{p['contrast_db']} dB overall"])
        for g in a["gaps"]:
            w.writerow(["", g["start"], "gap", "", f"until {g['end']} s, {g['depth_db']} dB down"])
        for s in a["sweeps"]:
            w.writerow(["", s["t"], "descending_sweep", "", f"until {s['end']} s"])
    tm = a["tempo"]
    lines = [f"# Music map: {os.path.basename(song)}", "",
             f"- Duration {a['source']['duration']} s, first sound at {a['source']['lead_silence']} s.",
             f"- Tempo ≈ **{tm['bpm']} BPM** (one beat ≈ {60 / tm['bpm']:.3f} s). Candidates: " + ", ".join(f"{c['bpm']}" for c in tm["candidates"]) + f". Tracking confidence {tm['tracking_confidence']}.",
             f"- Bars: {a['bars']['beats_per_bar']} beats assumed, first bar start at {a['bars']['downbeats'][0] if a['bars']['downbeats'] else '?'} s (confidence {a['bars']['confidence']}).", ""]
    if a["warnings"]:
        lines += ["**Warnings:** " + " ".join(a["warnings"]), ""]
    lines += ["## Best excerpts", ""]
    for c in a["excerpts"]:
        lines.append(f"- **{c['duration']} s from {c['start']:.2f}–{c['end']:.2f} s** (score {c['score']}): {c['why']}.")
    lines += ["", "## Sections", ""]
    for s in a["sections"]:
        lines.append(f"- {s['id']} {s['start']:.2f}–{s['end']:.2f} s · {s['energy']} energy ({s['loudness_db']} dB, low end {s['low_end_db']} dB)")
    lines += ["", "## Most useful hits", ""]
    for p in sorted(a["payoffs"], key=lambda x: -x["score"])[:8]:
        follow = [e for e in a["events"] if p["t"] < e["t"] <= p["t"] + 1.5 and e["strength"] > 0.35][:2]
        extra = f" · smaller hits follow at {', '.join(f'{e['t']:.2f}' for e in follow)}" if follow else ""
        gap = " after a gap" if p["after_gap"] else ""
        lines.append(f"- {p['t']:.3f} s • {p['id']} • low end +{p['bass_arrival_db']} dB{gap}, overall +{p['contrast_db']} dB • score {p['score']}{extra}")
    ex = [e for e in a["events"] if e["type"].startswith("exposed")]
    if ex:
        lines += ["", "Exposed hits (sound alone): " + ", ".join(f"{e['t']:.2f}" for e in ex[:12])]
    if a["gaps"]:
        lines += ["Gaps: " + ", ".join(f"{g['start']:.2f}–{g['end']:.2f}" for g in a["gaps"][:12])]
    if a["sweeps"]:
        lines += ["Descending sweeps: " + ", ".join(f"{s['t']:.2f}" for s in a["sweeps"][:12])]
    lines += ["", "Labels describe the signal (low hit, bright tick, strike, exposed = little sound around it), not instruments or lyrics."]
    with open(os.path.join(proj, "music-map.md"), "w") as f:
        f.write("\n".join(lines) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--song", required=True)
    ap.add_argument("--project", required=True)
    ap.add_argument("--bpm", type=float, help="tempo hint if the tracker picks half/double")
    ap.add_argument("--half-double", choices=["half", "double"], help="correct a half/double-time beat grid")
    ap.add_argument("--beats-per-bar", type=int, default=4)
    ap.add_argument("--tempo-change", action="store_true", help="loosen tracking for songs that change tempo")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    if not os.path.isfile(a.song):
        raise SystemExit(f"Song not found: {a.song}")
    os.makedirs(a.project, exist_ok=True)
    settings = {"bpm": a.bpm, "half_double": a.half_double, "beats_per_bar": a.beats_per_bar, "tempo_change": a.tempo_change}
    key = sha(a.song, settings)
    out = os.path.join(a.project, "analysis.json")
    if not a.force and os.path.exists(out):
        try:
            if json.load(open(out)).get("cache_key") == key:
                print(f"analysis cached ({key})")
                return
        except Exception:
            pass
    master = os.path.join(a.project, "master.wav")
    decode_master(a.song, master)
    res = analyze(master, settings)
    res["cache_key"] = key
    res["source"]["file"] = os.path.abspath(a.song)
    res = json.loads(json.dumps(res, default=lambda o: o.item() if hasattr(o, "item") else str(o)))
    res["excerpts"] = excerpt_candidates(res)
    with open(out, "w") as f:
        json.dump(res, f, indent=1, default=lambda o: o.item() if hasattr(o, "item") else str(o))
    write_reports(res, a.project, a.song)
    print(f"{os.path.basename(a.song)}: {res['tempo']['bpm']} BPM, {len(res['beats'])} beats, {len(res['events'])} hits, {len(res['payoffs'])} payoff candidates")


if __name__ == "__main__":
    main()
