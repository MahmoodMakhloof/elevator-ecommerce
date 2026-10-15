"""
Original music for the Montra Studio ad, synthesised from scratch (no samples,
no third-party audio, so Montra owns it outright).

120 BPM (one bar = 2 s), A minor, ~78 s, laid out on the ad's storyboard:
  0-4   dark pad + ticking hats (hook line 1)
  4-8   impact, riser + snare roll (hook line 2)
  8     DROP (logo reveal) -> full groove
  32-38 breakdown (lighting scene), build
  38    DROP (walk-in)
  64-72 final build + "5 minutes" hits
  72-78 outro chord + tail
Whooshes mark every scene cut.

Usage: python3 music.py out.wav
"""
import sys

import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 44100
BPM = 120
BEAT = 60 / BPM
BAR = 4 * BEAT
LENGTH = 78.0
N = int(LENGTH * SR)
rng = np.random.default_rng(7)

CUTS = [4, 8, 12, 22, 32, 38, 44, 54, 64, 72]


def t_axis(n):
    return np.arange(n) / SR


def env_adsr(n, a=0.005, d=0.1, s=0.6, r=0.1):
    out = np.ones(n) * s
    na, nd, nr = int(a * SR), int(d * SR), int(r * SR)
    na = max(na, 1)
    out[:na] = np.linspace(0, 1, na)
    if nd:
        out[na:na + nd] = np.linspace(1, s, min(nd, max(n - na, 0)))[: max(0, min(nd, n - na))]
    if nr and n > nr:
        out[-nr:] *= np.linspace(1, 0, nr)
    return out


def saw(freq, n, detune=0.0, harmonics=40):
    t = t_axis(n)
    f = freq * (1 + detune)
    out = np.zeros(n)
    for k in range(1, harmonics + 1):
        if k * f > SR / 2.2:
            break
        out += np.sin(2 * np.pi * k * f * t) / k
    return out * (2 / np.pi)


def supersaw(freq, n, voices=5, spread=0.012):
    out = np.zeros(n)
    for i in range(voices):
        d = spread * (i - (voices - 1) / 2) / ((voices - 1) / 2)
        out += saw(freq, n, d, harmonics=30)
    return out / voices


def lowpass(x, cutoff, order=2):
    sos = butter(order, min(cutoff, SR / 2.1), btype="low", fs=SR, output="sos")
    return sosfilt(sos, x)


def highpass(x, cutoff, order=2):
    sos = butter(order, cutoff, btype="high", fs=SR, output="sos")
    return sosfilt(sos, x)


def bandpass(x, lo, hi):
    sos = butter(2, [lo, hi], btype="band", fs=SR, output="sos")
    return sosfilt(sos, x)


def place(track, sig, at, gain=1.0):
    i = int(at * SR)
    if i >= len(track):
        return
    j = min(len(track), i + len(sig))
    track[i:j] += sig[: j - i] * gain


def note(name):
    names = {"C": -9, "C#": -8, "D": -7, "D#": -6, "E": -5, "F": -4, "F#": -3, "G": -2, "G#": -1, "A": 0, "A#": 1, "B": 2}
    pitch, octave = name[:-1], int(name[-1])
    return 440.0 * 2 ** ((names[pitch] + (octave - 4) * 12) / 12)


# ── drums ────────────────────────────────────────────────────────────────
def kick():
    n = int(0.45 * SR)
    t = t_axis(n)
    f = 45 + 110 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-t * 7.5)
    click = highpass(rng.standard_normal(n), 2000) * np.exp(-t * 300) * 0.25
    return np.tanh((body + click) * 1.6) * 0.95


def snare():
    n = int(0.3 * SR)
    t = t_axis(n)
    tone = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 25) * 0.5
    noise = bandpass(rng.standard_normal(n), 1200, 9000) * np.exp(-t * 16)
    return (tone + noise) * 0.7


def clap():
    n = int(0.25 * SR)
    t = t_axis(n)
    noise = bandpass(rng.standard_normal(n), 900, 5000)
    e = np.zeros(n)
    for off in (0, 0.009, 0.018):
        i = int(off * SR)
        e[i:] += np.exp(-(t[: n - i]) * 40)
    e += np.exp(-t * 12) * 0.4
    return noise * e * 0.45


def hat(open_=False):
    n = int((0.25 if open_ else 0.06) * SR)
    t = t_axis(n)
    noise = highpass(rng.standard_normal(n), 7000, 4)
    return noise * np.exp(-t * (14 if open_ else 70)) * (0.3 if open_ else 0.22)


def impact():
    n = int(2.5 * SR)
    t = t_axis(n)
    boom = np.sin(2 * np.pi * (38 + 60 * np.exp(-t * 6)) * t) * np.exp(-t * 2.2)
    noise = lowpass(rng.standard_normal(n), 3000) * np.exp(-t * 4) * 0.35
    return np.tanh((boom + noise) * 1.4)


def riser(dur):
    n = int(dur * SR)
    t = t_axis(n)
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    # sweep a band-pass upwards in chunks
    chunks = 40
    for c in range(chunks):
        a, b = c * n // chunks, (c + 1) * n // chunks
        lo = 300 + 6000 * (c / chunks) ** 2
        out[a:b] = bandpass(noise[a:b], lo, min(lo * 2.5, 18000))
    pitch = np.sin(2 * np.pi * np.cumsum(200 + 1600 * (t / dur) ** 2) / SR) * 0.15
    return (out * 0.5 + pitch) * (t / dur) ** 1.6


def whoosh(dur=0.7):
    n = int(dur * SR)
    t = t_axis(n)
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    chunks = 20
    for c in range(chunks):
        a, b = c * n // chunks, (c + 1) * n // chunks
        x = c / chunks
        centre = 400 + 5000 * np.sin(np.pi * x)
        out[a:b] = bandpass(noise[a:b], centre * 0.6, min(centre * 1.6, 18000))
    return out * np.sin(np.pi * t / dur) ** 2 * 0.35


# ── harmony: Am - F - C - G ──────────────────────────────────────────────
PROG = [["A3", "C4", "E4"], ["F3", "A3", "C4"], ["C4", "E4", "G4"], ["G3", "B3", "D4"]]
BASS = ["A1", "F1", "C2", "G1"]
ARP = [["A4", "C5", "E5", "A5"], ["F4", "A4", "C5", "F5"], ["C5", "E5", "G5", "C6"], ["G4", "B4", "D5", "G5"]]


def chord_stab(names, dur, bright=1.0):
    n = int(dur * SR)
    sig = sum(supersaw(note(nm), n) for nm in names) / len(names)
    sig = lowpass(sig, 1800 + 4000 * bright)
    return sig * env_adsr(n, 0.01, 0.2, 0.55, 0.15)


def pad(names, dur):
    n = int(dur * SR)
    sig = sum(supersaw(note(nm), n, voices=3, spread=0.006) for nm in names) / len(names)
    sig = lowpass(sig, 900)
    return sig * env_adsr(n, 0.6, 0.2, 0.9, 0.8)


def bass_note(name, dur):
    n = int(dur * SR)
    f = note(name)
    t = t_axis(n)
    sig = saw(f, n, harmonics=12) * 0.6 + np.sin(2 * np.pi * f * t) * 0.7
    sig = lowpass(sig, 420)
    return np.tanh(sig * 1.5) * env_adsr(n, 0.004, 0.08, 0.8, 0.05)


def pluck(name, dur):
    n = int(dur * SR)
    t = t_axis(n)
    f = note(name)
    sig = saw(f, n, harmonics=18) * 0.5 + np.sin(2 * np.pi * f * 2 * t) * 0.2
    sig = lowpass(sig, 5000)
    return sig * np.exp(-t * 9)


def reverb(x, seconds=1.8, mix=0.22):
    n = int(seconds * SR)
    t = t_axis(n)
    ir = rng.standard_normal(n) * np.exp(-t * 3.2 / seconds)
    ir = lowpass(ir, 6000)
    ir /= np.sqrt(np.sum(ir**2))
    wet = fftconvolve(x, ir)[: len(x)]
    return x * (1 - mix) + wet * mix * 2.2


def main(out):
    drums = np.zeros(N)
    bass = np.zeros(N)
    music = np.zeros(N)
    fx = np.zeros(N)
    duck = np.ones(N)

    K, S, C, H, HO = kick(), snare(), clap(), hat(), hat(True)

    def groove(start, end, full=True, hats=True):
        b = start
        while b < end - 1e-6:
            for beat in range(4):
                tb = b + beat * BEAT
                place(drums, K, tb, 1.0)
                # sidechain duck
                i = int(tb * SR)
                L = int(0.28 * SR)
                if i < N:
                    j = min(N, i + L)
                    duck[i:j] = np.minimum(duck[i:j], 0.25 + 0.75 * np.linspace(0, 1, j - i) ** 0.6)
                if full and beat in (1, 3):
                    place(drums, C, tb, 0.9)
                    place(drums, S, tb, 0.5)
                if hats:
                    place(drums, HO, tb + BEAT / 2, 0.8)
                    for s in (0.25, 0.75):
                        place(drums, H, tb + s * BEAT, 0.7)
            b += BAR

    def harmony(start, end, with_arp=True, bright=1.0):
        b, i = start, int(round(start / BAR))
        while b < end - 1e-6:
            idx = i % 4
            # stabs on the off-beats (house feel)
            for k in range(8):
                tt = b + k * BEAT / 2
                if k % 2 == 1:
                    place(music, chord_stab(PROG[idx], BEAT * 0.45, bright), tt, 0.33)
            # bass: driving eighths
            for k in range(8):
                place(bass, bass_note(BASS[idx], BEAT * 0.45), b + k * BEAT / 2, 0.55)
            if with_arp:
                for k in range(16):
                    nm = ARP[idx][[0, 1, 2, 3, 2, 1, 2, 3][k % 8]]
                    place(music, pluck(nm, BEAT * 0.5), b + k * BEAT / 4, 0.16)
            b += BAR
            i += 1

    # 0-4: dark pad + ticking hats
    place(music, pad(PROG[0], 4.2), 0, 0.5)
    for k in range(16):
        place(drums, H, k * BEAT / 2 + BEAT / 4, 0.5)
    place(drums, K, 0, 0.8)
    # 4-8: impact, riser, snare roll
    place(fx, impact(), 4.0, 0.9)
    place(music, pad(PROG[1], 4.2), 4, 0.5)
    place(fx, riser(4.0), 4.0, 0.55)
    roll_t = 6.0
    step = BEAT / 2
    while roll_t < 8.0 - 1e-6:
        place(drums, S, roll_t, 0.25 + 0.5 * (roll_t - 6) / 2)
        if roll_t >= 7.0:
            step = BEAT / 4
        roll_t += step
    # 8: DROP
    place(fx, impact(), 8.0, 0.8)
    groove(8, 32)
    harmony(8, 32)
    # 32-38: breakdown (lighting): pad + soft arp, build
    place(music, pad(PROG[2], 3.2), 32, 0.55)
    place(music, pad(PROG[3], 3.2), 34, 0.55)
    harmony(32, 36, with_arp=True, bright=0.3)
    for k in range(12):
        place(drums, H, 32 + k * BEAT / 2, 0.4)
    place(fx, riser(2.0), 36.0, 0.6)
    t = 36.0
    while t < 38 - 1e-6:
        place(drums, S, t, 0.35 + 0.4 * (t - 36) / 2)
        t += BEAT / 4
    # 38: DROP (walk-in)
    place(fx, impact(), 38.0, 0.8)
    groove(38, 64)
    harmony(38, 64)
    # 64-72: final build with hits on each bar
    groove(64, 70, full=True, hats=True)
    harmony(64, 70, bright=1.3)
    place(fx, riser(2.0), 70.0, 0.6)
    for k in range(4):
        place(drums, S, 70 + k * BEAT / 2, 0.6)
    # 72: final hit + outro chord
    place(fx, impact(), 72.0, 1.0)
    place(drums, K, 72.0, 1.0)
    place(music, chord_stab(PROG[0], 5.5, 1.0) * 1.0, 72.0, 0.55)
    place(music, pad(PROG[0], 6.0), 72.0, 0.6)
    place(bass, bass_note("A1", 3.0), 72.0, 0.6)

    for c in CUTS:
        place(fx, whoosh(0.8), c - 0.55, 0.9)

    music = reverb(music * duck, 2.0, 0.25)
    bass = bass * duck
    drums = reverb(drums, 0.9, 0.08)
    fx = reverb(fx, 2.4, 0.3)

    mono = drums * 0.9 + bass * 0.9 + music * 1.0 + fx * 0.8
    # stereo: widen music/fx with a short Haas delay
    d = int(0.012 * SR)
    left = mono.copy()
    right = drums * 0.9 + bass * 0.9 + np.concatenate([np.zeros(d), (music * 1.0 + fx * 0.8)[:-d]])
    st = np.stack([left, right], axis=1)
    # master: gentle glue + limiter-ish soft clip, fade the tail
    st = np.tanh(st * 1.2) / np.tanh(1.2)
    fade = int(1.5 * SR)
    st[-fade:] *= np.linspace(1, 0, fade)[:, None]
    st /= np.max(np.abs(st)) / 0.94
    pcm = (st * 32767).astype(np.int16)

    import wave

    with wave.open(out, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "music.wav")
