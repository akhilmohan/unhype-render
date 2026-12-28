# Makes unhype's background tracks from scratch: soft chords, a slow arpeggio and a little echo.
# Everything here is synthesised in this script, so the tracks are original, owe no licence
# and match nothing in any rights database. Run: python3 music/make-music.py  (needs numpy, ffmpeg)
import numpy as np, subprocess, os, sys
SR = 48000
NOTE = {n: i for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}
def hz(name, octave): return 440.0 * 2 ** ((NOTE[name] + 12 * (octave + 1) - 69) / 12)

def keys(f, dur, vel=0.5):
    # electric-piano-like tone: a few harmonics that fade at different rates
    t = np.arange(int(SR * dur)) / SR
    tone = sum(a * np.sin(2 * np.pi * f * k * t + k) * np.exp(-t * d) for k, a, d in [(1, 1, 1.6), (2, 0.35, 3.2), (3, 0.12, 5), (4, 0.05, 7)])
    att = np.minimum(1, t / 0.012)
    return vel * tone * att

def pad(f, dur, vel=0.18):
    t = np.arange(int(SR * dur)) / SR
    tone = sum(np.sin(2 * np.pi * f * (1 + det) * t) / k for det in (-0.003, 0.003) for k in (1, 2, 3) for _ in [0]) / 3
    env = np.minimum(1, t / 1.2) * np.minimum(1, (dur - t) / 1.2)
    return vel * tone * env

def place(buf, sig, at):
    i = int(at * SR); j = min(len(buf), i + len(sig)); buf[i:j] += sig[: j - i]

def echo(x, delay=0.33, fb=0.35, taps=6):
    y = x.copy(); d = int(delay * SR)
    for k in range(1, taps + 1):
        y[k * d:] += (fb ** k) * x[: len(x) - k * d]
    return y

def track(chords, bpm, bars_per_chord, rounds, arp_pattern, seed):
    rng = np.random.default_rng(seed)
    beat = 60 / bpm; bar = 4 * beat
    total = len(chords) * bars_per_chord * bar * rounds + 4
    L, R = np.zeros(int(total * SR)), np.zeros(int(total * SR))
    at = 0.0
    for _ in range(rounds):
        for chord in chords:
            span = bars_per_chord * bar
            root, *rest = chord
            for nm, oc in [root] + rest[:3]:
                s = pad(hz(nm, oc - 1), span + 1.5); place(L, s, at); place(R, s, at)
            notes = [hz(nm, oc) for nm, oc in chord]
            steps = int(span / (beat / 2))
            for k in range(steps):
                if arp_pattern[k % len(arp_pattern)] < 0: continue
                f = notes[arp_pattern[k % len(arp_pattern)] % len(notes)]
                v = 0.22 + 0.06 * rng.random()
                s = keys(f, 2.5, v); pan = 0.5 + 0.3 * np.sin(k)
                place(L, s * (1 - pan) * 1.4, at + k * beat / 2); place(R, s * pan * 1.4, at + k * beat / 2)
            at += span
    L, R = echo(L), echo(R, delay=0.41)
    mx = max(np.abs(L).max(), np.abs(R).max()) or 1
    st = np.stack([L, R], 1) / mx * 0.8
    fade = np.minimum(1, np.minimum(np.arange(len(st)) / (SR * 2), (len(st) - np.arange(len(st))) / (SR * 3)))
    return (st * fade[:, None] * 32767).astype("<i2")

TRACKS = {
    "morning-paper": ([[("C", 4), ("E", 4), ("G", 4), ("B", 4)], [("A", 3), ("C", 4), ("E", 4), ("G", 4)], [("F", 3), ("A", 3), ("C", 4), ("E", 4)], [("G", 3), ("B", 3), ("D", 4), ("E", 4)]], 72, 2, 2, [0, 2, 1, 3, 2, -1, 1, -1], 1),
    "slow-tide": ([[("D", 4), ("F", 4), ("A", 4), ("E", 5)], [("A#", 3), ("D", 4), ("F", 4), ("A", 4)], [("F", 3), ("A", 3), ("C", 4), ("E", 4)], [("C", 4), ("E", 4), ("G", 4), ("D", 5)]], 64, 2, 2, [0, -1, 2, 1, 3, -1, 2, -1], 2),
    "quiet-hour": ([[("D#", 4), ("G", 4), ("A#", 4), ("D", 5)], [("C", 4), ("D#", 4), ("G", 4), ("A#", 4)], [("G#", 3), ("C", 4), ("D#", 4), ("G", 4)], [("A#", 3), ("D", 4), ("F", 4), ("G#", 4)]], 80, 2, 3, [0, 1, 2, 3, 2, 1, -1, -1], 3),
}
out = os.path.dirname(os.path.abspath(__file__))
for name, args in TRACKS.items():
    pcm = track(*args)
    p = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "-",
                        "-af", "loudnorm=I=-20:TP=-2", "-ar", str(SR), "-c:a", "aac", "-b:a", "160k", os.path.join(out, name + ".m4a")], input=pcm.tobytes())
    print(name, round(len(pcm) / SR, 1), "s", "ok" if p.returncode == 0 else "failed")
