# Upbeat beds for the "punch" reels, synthesised from scratch (no samples): kick, clap, hats, bass and a plucked arpeggio.
# Original work for unhype; owes no licence. Run: python3 music/make-upbeat.py  (needs numpy, ffmpeg)
import numpy as np, subprocess, os
SR = 48000
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "upbeat")
NOTE = {n: i for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}
hz = lambda n, o: 440.0 * 2 ** ((NOTE[n] + 12 * (o + 1) - 69) / 12)
t = lambda d: np.arange(int(d * SR)) / SR

def make(name, bpm, chords, seed, bars=32):
    B = 60 / bpm; BAR = 4 * B; L = int((bars * BAR + 2) * SR); mix = np.zeros((2, L)); rng = np.random.default_rng(seed)
    def add(sig, at, pan=0.0):
        i = int(at * SR); j = min(L, i + len(sig)); mix[0, i:j] += sig[: j - i] * (1 - pan); mix[1, i:j] += sig[: j - i] * (1 + pan)
    def kick():
        x = t(0.35); f = 45 + 110 * np.exp(-x * 28); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 9) * 0.9
    def clap():
        x = t(0.25); return np.diff(rng.standard_normal(len(x)), prepend=0) * np.exp(-x * 22) * 0.35
    def hat(open_=False):
        x = t(0.12 if open_ else 0.04); n = np.diff(np.diff(rng.standard_normal(len(x)), prepend=0), prepend=0); return n * np.exp(-x * (25 if open_ else 90)) * 0.08
    def bass(f, d):
        x = t(d); s = np.sign(np.sin(2 * np.pi * f * x)) * 0.25 + np.sin(2 * np.pi * f * x); return s * np.minimum(1, x / 0.005) * np.exp(-x * 3.5) * 0.32
    def pluck(f, d=0.22):
        x = t(d); return sum(a * np.sin(2 * np.pi * f * k * x) for k, a in [(1, 1), (2, 0.4), (3, 0.15)]) * np.exp(-x * 14) * np.minimum(1, x / 0.003) * 0.16
    def pad(fs, d):
        x = t(d); return sum(np.sin(2 * np.pi * f * (1 + dt) * x) for f in fs for dt in (-0.004, 0.004)) / (2 * len(fs)) * np.minimum(1, x / 0.3) * np.minimum(1, (d - x) / 0.3) * 0.12
    for bar in range(bars):
        at0 = bar * BAR; root, notes = chords[bar % len(chords)]; intro = bar < 1
        add(pad([hz(n, 4) for n in notes], BAR), at0)
        for b in range(4):
            add(kick(), at0 + b * B)
            if b in (1, 3) and not intro: add(clap(), at0 + b * B, 0.1)
            for e in range(2): add(hat(open_=(e == 1 and b == 3)), at0 + b * B + e * B / 2, -0.3)
            if not intro:
                for e in range(2): add(bass(hz(root, 2), B / 2 * 0.9), at0 + b * B + e * B / 2)
        arp = [notes[0], notes[1], notes[2], notes[1]]
        for k in range(16):
            add(pluck(hz(arp[k % 4], 5 if k % 8 < 4 else 6)), at0 + k * B / 4, 0.35 if k % 2 else -0.35)
    mix *= 1 - 0.25 * np.exp(-((np.arange(L) / SR) % B) * 10)
    mix /= np.abs(mix).max() * 1.12
    fade = int(2 * SR); mix[:, -fade:] *= np.linspace(1, 0, fade)
    os.makedirs(OUT, exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "aac", "-b:a", "160k", os.path.join(OUT, name + ".m4a")], input=(mix.T * 32767).astype("<i2").tobytes(), check=True)
    print(name, round(bars * BAR), "s")

make("bright-start", 120, [("A", ["A", "C", "E"]), ("F", ["F", "A", "C"]), ("C", ["C", "E", "G"]), ("G", ["G", "B", "D"])], 7)
make("city-pulse", 124, [("D", ["D", "F#", "A"]), ("B", ["B", "D", "F#"]), ("G", ["G", "B", "D"]), ("A", ["A", "C#", "E"])], 11)
make("quick-step", 116, [("E", ["E", "G", "B"]), ("C", ["C", "E", "G"]), ("G", ["G", "B", "D"]), ("D", ["D", "F#", "A"])], 23)
