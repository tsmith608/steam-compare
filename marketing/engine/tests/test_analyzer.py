#!/usr/bin/env python3
"""Checks the analyzer against the synthetic songs' answer keys (it never sees them).

    python3 tests/test_analyzer.py

Measures: median error on sharp onsets (beats in the loud sections, knocks), beat
F-measure within 70 ms, whether the drop and the bass return are the top payoff
candidates, whether the three knocks are found as exposed hits, and that silent or
very short files fail with a clear message.
"""
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
PY = sys.executable
failures = []


def check(name, ok, detail):
    print(f"  {'PASS' if ok else 'FAIL'}  {name}: {detail}")
    if not ok:
        failures.append(name)


def run(song, proj, *extra):
    r = subprocess.run([PY, os.path.join(ROOT, "analyzer/analyze.py"), "--song", song, "--project", proj, "--force", *extra], capture_output=True, text=True)
    return r


def nearest(arr, x):
    arr = np.asarray(arr)
    return float(np.min(np.abs(arr - x))) if len(arr) else 9e9


songs = os.path.join(ROOT, "examples/songs")
if not os.path.exists(os.path.join(songs, "song-a.wav")):
    subprocess.run([PY, os.path.join(ROOT, "analyzer/make_test_song.py"), "--out", songs], check=True)

for name in ("song-a", "song-b"):
    print(name)
    truth = json.load(open(os.path.join(songs, f"{name}.truth.json")))
    with tempfile.TemporaryDirectory() as proj:
        r = run(os.path.join(songs, f"{name}.wav"), proj)
        if r.returncode:
            check("analyze", False, r.stderr[-300:])
            continue
        a = json.load(open(os.path.join(proj, "analysis.json")))
    ev = [e["t"] for e in a["events"]]
    beats = [b["t"] for b in a["beats"]]
    # Sharp onsets we placed: knocks, the drop, the return, and every beat after the drop.
    sharp = list(truth["knocks"]) + [x for x in (truth["drop"], truth.get("bass_return")) if x]
    sharp += [b for b in truth["beats"] if truth["drop"] and b >= truth["drop"] and not (truth.get("break") and truth["break"][0] <= b < truth["break"][1])]
    errs = [nearest(ev, x) for x in sharp]
    med = float(np.median(errs)) * 1000
    check("median sharp-onset error < 30 ms", med < 30, f"{med:.1f} ms over {len(errs)} onsets")
    hit = sum(nearest(beats, b) < 0.07 for b in truth["beats"])
    prec = sum(nearest(truth["beats"], b) < 0.07 for b in beats) / max(1, len(beats))
    rec = hit / len(truth["beats"])
    f = 2 * prec * rec / max(1e-9, prec + rec)
    check("beat F-measure ≥ 0.8", f >= 0.8, f"F={f:.2f} (precision {prec:.2f}, recall {rec:.2f}), {a['tempo']['bpm']} BPM")
    top = sorted(a["payoffs"], key=lambda p: -p["score"])
    check("drop is the top payoff candidate (±50 ms)", bool(top) and abs(top[0]["t"] - truth["drop"]) < 0.05 or any(abs(p["t"] - truth["drop"]) < 0.05 for p in top[:1]), f"top {top[0]['t'] if top else None} vs drop {truth['drop']}")
    if truth.get("bass_return"):
        check("bass return is a payoff candidate (±50 ms)", any(abs(p["t"] - truth["bass_return"]) < 0.05 for p in top[:3]), f"candidates {[p['t'] for p in top[:3]]} vs {truth['bass_return']}")
    if truth["knocks"]:
        exp = [e["t"] for e in a["events"] if e["type"].startswith("exposed")]
        check("three knocks found as exposed hits", all(nearest(exp, k) < 0.04 for k in truth["knocks"]), f"exposed {[round(x, 2) for x in exp]}")
    if truth.get("tempo_change") or isinstance(truth["bpm"], str):
        check("tempo change flagged", a["tempo"]["tempo_change"], f"section BPM {a['tempo']['section_bpm']}")

print("edge cases")
with tempfile.TemporaryDirectory() as d:
    sr = 44100
    sf.write(os.path.join(d, "silent.wav"), np.zeros((sr * 5, 2)), sr)
    r = run(os.path.join(d, "silent.wav"), os.path.join(d, "p1"))
    check("silent file gives a clear error", r.returncode != 0 and "silent" in (r.stderr + r.stdout).lower(), (r.stderr or r.stdout).strip()[-120:])
    sf.write(os.path.join(d, "short.wav"), np.random.default_rng(1).standard_normal((sr, 2)) * 0.1, sr)
    r = run(os.path.join(d, "short.wav"), os.path.join(d, "p2"))
    check("1-second file gives a clear error", r.returncode != 0, (r.stderr or r.stdout).strip()[-120:])
    quiet = sf.read(os.path.join(songs, "song-a.wav"))[0] * 0.01  # about -40 dB
    sf.write(os.path.join(d, "quiet.wav"), quiet, sr)
    r = run(os.path.join(d, "quiet.wav"), os.path.join(d, "p3"))
    ok = r.returncode == 0
    if ok:
        qa = json.load(open(os.path.join(d, "p3", "analysis.json")))
        truth = json.load(open(os.path.join(songs, "song-a.truth.json")))
        ok = bool(qa["payoffs"]) and abs(sorted(qa["payoffs"], key=lambda p: -p["score"])[0]["t"] - truth["drop"]) < 0.05
    check("quiet (−40 dB) copy still finds the drop", ok, "")

print(f"\n{'ALL PASSED' if not failures else 'FAILED: ' + ', '.join(failures)}")
sys.exit(1 if failures else 0)
