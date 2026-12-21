#!/usr/bin/env python3
"""Checks an encoded episode against its shot plan, from the file itself.

    python3 analyzer/sync_check.py --video renders/Defilade-02.mp4 --plan projects/defilade-v2/shotplan.json

1. Audio: cross-correlates the MP4's audio track with the plan's master excerpt and reports the offset.
2. Picture: for each flash-type impact (moments whose visual is a hard cut or flash), finds the frame
   with the largest luminance jump within ±6 frames and reports how far it is from the planned frame.
3. Transients: measures the refined onset in the MP4's own audio around each impact and reports its
   distance from that frame's timestamp.
Writes a CSV next to the video. Never claims anything about how it sounds.
"""
import argparse
import csv
import json
import os
import subprocess

import numpy as np
import scipy.signal as sig
import soundfile as sf

ap = argparse.ArgumentParser()
ap.add_argument("--video", required=True)
ap.add_argument("--plan", required=True)
ap.add_argument("--impacts", default="A.crash,C.boom,D.slam,I.drop,J.through,A.whip,E.turret")
args = ap.parse_args()
plan = json.load(open(args.plan))
fps = plan["fps"]
proj = os.path.dirname(os.path.abspath(args.plan))
tmp = os.path.join(proj, "_sync")
os.makedirs(tmp, exist_ok=True)

# Audio of the encoded file vs the master excerpt.
wav = os.path.join(tmp, "enc.wav")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", args.video, "-ac", "1", "-ar", "22050", wav], check=True)
enc, sr = sf.read(wav)
mas, msr = sf.read(os.path.join(proj, "master.wav"))
if mas.ndim > 1:
    mas = mas.mean(1)
s0 = plan["excerpt"]["startSeconds"]
ref = mas[int(s0 * msr): int((s0 + len(enc) / sr) * msr)]
if msr != sr:
    ref = sig.resample_poly(ref, sr, msr)
n = min(len(enc), len(ref), sr * 20)
xc = sig.correlate(enc[:n], ref[:n], mode="full", method="fft")
lag = (np.argmax(xc) - (n - 1)) / sr
print(f"audio offset vs master: {lag * 1000:+.1f} ms  (one frame = {1000 / fps:.1f} ms)")

# Per-frame mean luminance (small grey frames).
W, H = 54, 96
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", args.video, "-vf", f"scale={W}:{H},format=gray", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
frames = np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32)
lum = frames.mean((1, 2))
diff = np.abs(np.diff(frames, axis=0)).mean((1, 2))  # diff[i] = change from frame i to i+1

def onset_near(t, win=0.05):
    a, b = int((t - win) * sr), int((t + win) * sr)
    seg = np.abs(enc[max(0, a): b])
    env = np.convolve(seg, np.ones(int(0.002 * sr)) / int(0.002 * sr), mode="same")
    d = np.diff(np.convolve(env, np.ones(int(0.004 * sr)) / int(0.004 * sr), mode="same"))
    return (max(0, a) + int(np.argmax(d))) / sr

rows = []
print(f"{'moment':12} {'plan':>5} {'cut':>5} {'Δf':>3} {'onset ms vs frame':>18}")
for k in args.impacts.split(","):
    m = plan["moments"].get(k)
    if not m:
        continue
    fr = m["frame"]
    lo, hi = max(1, fr - 6), min(len(diff), fr + 6)
    cut = lo + int(np.argmax(diff[lo - 1: hi - 1]))  # frame where the change lands
    on = onset_near(fr / fps)
    rows.append({"moment": k, "plan_frame": fr, "visual_change_frame": cut, "delta_frames": cut - fr, "audio_onset_ms_from_frame": round((on - fr / fps) * 1000, 1), "luma_jump": round(float(diff[cut - 1]), 1)})
    r = rows[-1]
    print(f"{k:12} {fr:5d} {cut:5d} {cut - fr:+3d} {r['audio_onset_ms_from_frame']:+18.1f}")
out = os.path.splitext(args.video)[0] + ".sync.csv"
with open(out, "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0]))
    w.writeheader(); w.writerows(rows)
print("wrote", out)
