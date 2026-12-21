#!/usr/bin/env python3
"""Synthesizes original diagnostic songs with a known answer key.

    python3 analyzer/make_test_song.py --out examples/songs

Writes, per song, <name>.wav (44.1 kHz stereo) and <name>.truth.json: every beat,
downbeat, offbeat tick, sweep, knock, the drop and the bass return, in seconds.
The truth file is for tests only; the analyzer never reads it.

song-a: ~100 BPM swagger groove. 0.37 s of silence, a thin riff with offbeat ticks,
        three descending sweeps and a pickup, a distorted bass drop, a quiet break with
        three exposed knocks, then the bass riff returns.
song-b: 124 BPM that slows to 110 BPM mid-song, with an offbeat pickup and a drop.
"""
import argparse
import json
import os

import numpy as np
import soundfile as sf

SR = 44100


def env(n, attack=0.002, decay=0.15):
    t = np.arange(n) / SR
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    return a * np.exp(-t / decay)


def kick(level=1.0):
    n = int(0.45 * SR)
    t = np.arange(n) / SR
    freq = 50 + 110 * np.exp(-t * 28)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    return level * np.sin(phase) * env(n, 0.001, 0.16)


def snare(level=0.7, rng=None):
    n = int(0.25 * SR)
    noise = rng.standard_normal(n)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * 190 * t)
    return level * (0.65 * noise + 0.35 * body) * env(n, 0.001, 0.07)


def tick(level=0.25, rng=None):
    n = int(0.05 * SR)
    noise = rng.standard_normal(n)
    # crude high-pass: difference
    hp = np.diff(noise, prepend=0)
    return level * hp * env(n, 0.0005, 0.012)


def knock(level=1.0, rng=None):
    n = int(0.6 * SR)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * 95 * t) + 0.5 * np.sin(2 * np.pi * 211 * t)
    noise = rng.standard_normal(n) * np.exp(-t * 60)
    # a little room: two quiet echoes
    s = (body * env(n, 0.001, 0.09) + 0.5 * noise)
    out = s.copy()
    for d, g in ((0.11, 0.35), (0.23, 0.18)):
        k = int(d * SR)
        out[k:] += g * s[: n - k]
    return level * out


def sweep(dur, level=0.35):
    n = int(dur * SR)
    t = np.arange(n) / SR
    freq = 1800 * np.exp(-t * 3.2) + 120
    phase = 2 * np.pi * np.cumsum(freq) / SR
    saw = 2 * ((phase / (2 * np.pi)) % 1) - 1
    e = np.minimum(1, t / 0.01) * np.exp(-t * 2.2)
    return level * saw * e


def bass_note(freq, dur, level=0.55, drive=3.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    saw = 2 * ((freq * t) % 1) - 1
    sub = np.sin(2 * np.pi * freq / 2 * t)
    x = np.tanh(drive * (0.7 * saw + 0.6 * sub))
    e = np.minimum(1, t / 0.004) * np.exp(-t * 2.5)
    return level * x * e


def pluck(freq, dur, level=0.18):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * 2 * freq * t)
    return level * x * env(n, 0.002, 0.18)


def vox(freq, dur, level=0.2):
    """A clipped 'vocal-ish' formant blip (not a real voice)."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    saw = 2 * ((freq * t) % 1) - 1
    form = np.sin(2 * np.pi * 700 * t) * 0.6 + np.sin(2 * np.pi * 1200 * t) * 0.4
    return level * saw * (0.5 + 0.5 * form) * env(n, 0.005, 0.12)


def add(buf, sig, at):
    i = int(round(at * SR))
    if i >= len(buf):
        return
    j = min(len(buf), i + len(sig))
    buf[i:j] += sig[: j - i]


def song_a(rng):
    bpm = 100.0
    beat = 60 / bpm
    offset = 0.37
    n_beats = 64
    total = offset + n_beats * beat + 2.5
    buf = np.zeros(int(total * SR))
    t_beat = lambda b: offset + b * beat
    truth = {"name": "song-a", "bpm": bpm, "offset": offset, "beats": [], "downbeats": [], "ticks": [], "sweeps": [], "knocks": [], "drop": None, "bass_return": None, "break": None}
    riff = [110.0, 110.0, 130.8, 98.0]
    for b in range(n_beats):
        tb = t_beat(b)
        truth["beats"].append(round(tb, 4))
        if b % 4 == 0:
            truth["downbeats"].append(round(tb, 4))
        sec = "intro" if b < 16 else "build" if b < 24 else "drop" if b < 40 else "break" if b < 48 else "return"
        if sec in ("intro", "build"):
            if b % 2 == 0:
                add(buf, kick(0.45), tb)
            add(buf, pluck(220 * (1.5 if b % 4 == 2 else 1), 0.4), tb)
            if b % 4 in (0, 2):
                add(buf, vox(165, 0.22), tb + beat * 0.5)
            add(buf, tick(0.2, rng), tb + beat * 0.5)
            truth["ticks"].append(round(tb + beat * 0.5, 4))
            if sec == "build" and b in (17, 18, 19):
                add(buf, sweep(beat * 0.95), tb)
                truth["sweeps"].append(round(tb, 4))
            if b == 23:
                add(buf, vox(196, 0.15, 0.3), tb + beat * 0.5)
        elif sec in ("drop", "return"):
            add(buf, kick(1.0), tb)
            if b % 2 == 1:
                add(buf, snare(0.75, rng), tb)
            add(buf, bass_note(riff[b % 4] / 2, beat * 0.95), tb)
            add(buf, tick(0.22, rng), tb + beat * 0.5)
            truth["ticks"].append(round(tb + beat * 0.5, 4))
            if b == 24:
                truth["drop"] = round(tb, 4)
            if b == 48:
                truth["bass_return"] = round(tb, 4)
        elif sec == "break":
            if b == 40:
                truth["break"] = [round(tb, 4), round(t_beat(48), 4)]
            if b in (40, 41):
                add(buf, pluck(196, 0.5, 0.08), tb)
            if b in (44, 45, 46):
                add(buf, knock(1.0, rng), tb)
                truth["knocks"].append(round(tb, 4))
    # tail: one last low hit that rings out
    add(buf, kick(0.9), t_beat(n_beats))
    add(buf, bass_note(55, 2.0, 0.5), t_beat(n_beats))
    return buf, truth


def song_b(rng):
    tempos = [(0, 124.0), (32, 110.0)]  # (beat index where tempo starts, bpm)
    offset = 0.8
    n_beats = 64
    times = []
    t = offset
    for b in range(n_beats + 1):
        times.append(t)
        bpm = tempos[1][1] if b >= tempos[1][0] else tempos[0][1]
        t += 60 / bpm
    total = times[-1] + 2.5
    buf = np.zeros(int(total * SR))
    truth = {"name": "song-b", "bpm": "124 then 110 from beat 32", "offset": offset, "beats": [round(x, 4) for x in times[:n_beats]], "downbeats": [round(times[b], 4) for b in range(0, n_beats, 4)], "ticks": [], "sweeps": [], "knocks": [], "drop": None, "bass_return": None, "break": None, "pickup": None}
    for b in range(n_beats):
        tb = times[b]
        beat = times[b + 1] - tb
        if b < 12:
            add(buf, pluck(262 if b % 2 == 0 else 196, 0.35), tb)
            add(buf, tick(0.2, rng), tb + beat * 0.5)
            truth["ticks"].append(round(tb + beat * 0.5, 4))
        elif b < 16:
            add(buf, sweep(beat * 0.9, 0.3), tb)
            truth["sweeps"].append(round(tb, 4))
            if b == 15:
                add(buf, snare(0.6, rng), tb + beat * 0.75)
                truth["pickup"] = round(tb + beat * 0.75, 4)
        else:
            add(buf, kick(1.0), tb)
            if b % 2 == 1:
                add(buf, snare(0.7, rng), tb)
            add(buf, bass_note(73.4 if b % 8 < 4 else 82.4, beat * 0.9), tb)
            add(buf, tick(0.2, rng), tb + beat * 0.5)
            truth["ticks"].append(round(tb + beat * 0.5, 4))
            if b == 16:
                truth["drop"] = round(tb, 4)
    return buf, truth


def write(buf, truth, out):
    os.makedirs(out, exist_ok=True)
    peak = np.max(np.abs(buf)) or 1
    mono = buf / peak * 0.89  # about -1 dBFS
    # slight stereo width: delay the right channel by 0.3 ms
    d = int(0.0003 * SR)
    right = np.concatenate([np.zeros(d), mono[:-d]])
    sf.write(os.path.join(out, f"{truth['name']}.wav"), np.stack([mono, right], axis=1), SR, subtype="PCM_16")
    with open(os.path.join(out, f"{truth['name']}.truth.json"), "w") as f:
        json.dump(truth, f, indent=1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="examples/songs")
    a = ap.parse_args()
    rng = np.random.default_rng(7)
    for maker in (song_a, song_b):
        buf, truth = maker(rng)
        write(buf, truth, a.out)
        print(f"wrote {truth['name']}.wav ({len(buf) / SR:.1f} s)")


if __name__ == "__main__":
    main()
