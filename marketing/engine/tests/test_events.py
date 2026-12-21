#!/usr/bin/env python3
"""Checks the transient event map (analyzer/events.py) against song A's answer key.

    python3 tests/test_events.py

Song A is synthetic, so every kick, hat tick, knock and the drop are at known times.
Measures how close the refined transient times land, and that the drop and the
breakdown are labelled.
"""
import json
import os
import subprocess
import sys
import tempfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
PY = sys.executable
failures = []


def check(name, ok, detail):
    print(f"  {'PASS' if ok else 'FAIL'}  {name}: {detail}")
    if not ok:
        failures.append(name)


songs = os.path.join(ROOT, "examples/songs")
if not os.path.exists(os.path.join(songs, "song-a.wav")):
    subprocess.run([PY, os.path.join(ROOT, "analyzer/make_test_song.py"), "--out", songs], check=True)
truth = json.load(open(os.path.join(songs, "song-a.truth.json")))

with tempfile.TemporaryDirectory() as proj:
    for cmd in (["analyzer/analyze.py", "--song", os.path.join(songs, "song-a.wav"), "--project", proj, "--force"],
                ["analyzer/events.py", "--project", proj]):
        r = subprocess.run([PY, os.path.join(ROOT, cmd[0]), *cmd[1:]], capture_output=True, text=True)
        if r.returncode:
            print(r.stderr[-400:]); sys.exit(1)
    ev = json.load(open(os.path.join(proj, "events.json")))

events = ev["events"]
def times(*types, min_i=0.0):
    return np.array([e["t"] for e in events if e["type"] in types and e["intensity"] >= min_i])

def score(name, truth_times, found, tol=0.03, need=0.9, med_ms=10):
    found = np.asarray(found)
    errs = [float(np.min(np.abs(found - t))) for t in truth_times] if len(found) else [9.0]
    hit = [e for e in errs if e < tol]
    rate = len(hit) / max(1, len(truth_times))
    med = 1000 * float(np.median(hit)) if hit else 9e9
    check(name, rate >= need and med <= med_ms, f"{len(hit)}/{len(truth_times)} within {int(tol*1000)} ms, median {med:.1f} ms")

loud_beats = [b for b in truth["beats"] if truth["drop"] and b >= truth["drop"] and not (truth.get("break") and truth["break"][0] <= b < truth["break"][1])]
score("kicks land on the beats after the drop", loud_beats, times("kick", "bass_accent"))
score("hats land on the ticks", truth["ticks"], times("hat", "snare", "syncopation"))
score("knocks are found as transients", truth["knocks"], np.concatenate([times("kick", "snare", "bass_accent", "hat", "syncopation")]), need=1.0)
drops = times("drop")
check("drop is labelled (±50 ms)", len(drops) and float(np.min(np.abs(drops - truth["drop"]))) < 0.05, f"drops {[round(x, 3) for x in drops]} vs {truth['drop']}")
if truth.get("break"):
    b0, b1 = truth["break"]
    bd = [e for e in events if e["type"] == "breakdown"]
    check("breakdown is labelled inside the break", any(b0 - 0.5 <= e["t"] <= b1 for e in bd), f"breakdowns {[round(e['t'], 2) for e in bd]} vs break {truth['break']}")
check("every event has type, intensity, confidence and context",
      all({"t", "type", "intensity", "confidence", "context"} <= set(e) for e in events), f"{len(events)} events")

print(f"\n{'ALL PASSED' if not failures else 'FAILED: ' + ', '.join(failures)}")
sys.exit(1 if failures else 0)
