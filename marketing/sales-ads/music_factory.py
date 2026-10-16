"""
Original score for the cabin-factory reel (factory.html), 43 s, 110 BPM, E minor.
Industrial: metal clanks in the groove. Synthesised from scratch with the voices
in ../studio-ad/music.py.

  0-4    typing clicks on quote #47, send swoosh, "seen" tick, STAMP at 3.0
  4-7    paper rustles for each falling quote, tension pad
  7-9    "wait…" silence, riser + roll
  9      DROP: clank groove under the blueprint and the auto price
  16-21  countdown ticks, accept chime at 18.8
  22.7   vault clunk · 26 / 33 success chimes
  35     final drop, outro chord

Usage: python3 music_factory.py out.wav
"""
import os
import sys
import wave

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "studio-ad"))
import music as m  # noqa: E402

SR = m.SR
BPM = 110
BEAT = 60 / BPM
BAR = 4 * BEAT
LENGTH = 43.0
N = int(LENGTH * SR)

PROG = [["E3", "G3", "B3"], ["C3", "E3", "G3"], ["G3", "B3", "D4"], ["D3", "F#3", "A3"]]
BASS = ["E1", "C2", "G1", "D2"]
ARP = [["E4", "G4", "B4", "E5"], ["C4", "E4", "G4", "C5"], ["G4", "B4", "D5", "G5"], ["D4", "F#4", "A4", "D5"]]


def clank(gain=1.0):
    """Metallic hit: inharmonic partials + a noise transient."""
    n = int(0.5 * SR)
    t = m.t_axis(n)
    sig = np.zeros(n)
    for f, d in ((523, 9), (1187, 12), (1873, 14), (2711, 18), (3517, 22)):
        sig += np.sin(2 * np.pi * f * t) * np.exp(-t * d)
    hit = m.highpass(m.rng.standard_normal(n), 2500) * np.exp(-t * 80)
    return (sig * 0.25 + hit * 0.5) * gain


def key_click():
    n = int(0.04 * SR)
    t = m.t_axis(n)
    return m.bandpass(m.rng.standard_normal(n), 1500, 6000) * np.exp(-t * 150) * 0.6


def rustle(dur=0.35):
    n = int(dur * SR)
    t = m.t_axis(n)
    env = np.sin(np.pi * t / dur) ** 2
    return m.bandpass(m.rng.standard_normal(n), 1800, 7000) * env * 0.35


def stamp():
    n = int(0.7 * SR)
    t = m.t_axis(n)
    body = np.sin(2 * np.pi * (55 + 90 * np.exp(-t * 25)) * t) * np.exp(-t * 8)
    slap = m.bandpass(m.rng.standard_normal(n), 200, 3000) * np.exp(-t * 40)
    return np.tanh((body + slap * 0.8) * 2.2) * 0.95


def tick():
    n = int(0.05 * SR)
    t = m.t_axis(n)
    return np.sin(2 * np.pi * 2200 * t) * np.exp(-t * 90) * 0.4


def chime(f1=1318.5, f2=1975.5):
    n = int(1.0 * SR)
    t = m.t_axis(n)
    out = np.sin(2 * np.pi * f1 * t) * np.exp(-t * 4) * 0.5
    j = int(0.09 * SR)
    t2 = m.t_axis(n - j)
    out[j:] += np.sin(2 * np.pi * f2 * t2) * np.exp(-t2 * 4) * 0.45
    return out


def vault():
    n = int(0.8 * SR)
    t = m.t_axis(n)
    thunk = np.sin(2 * np.pi * (70 + 60 * np.exp(-t * 30)) * t) * np.exp(-t * 10)
    c = clank(0.6)
    latch = np.pad(c, (0, max(0, n - len(c))))[:n]
    return np.tanh(thunk * 2) * 0.8 + np.roll(latch, int(0.12 * SR)) * 0.6


def main(out):
    drums, bass, mus, fx = (np.zeros(N) for _ in range(4))
    duck = np.ones(N)
    K, S, H, HO = m.kick(), m.snare(), m.hat(), m.hat(True)
    CL = clank(0.6)

    def groove(start, end):
        b = start
        while b < end - 1e-6:
            for beat in range(4):
                tb = b + beat * BEAT
                m.place(drums, K, tb, 1.0)
                i, L = int(tb * SR), int(0.26 * SR)
                if i < N:
                    j = min(N, i + L)
                    duck[i:j] = np.minimum(duck[i:j], 0.3 + 0.7 * np.linspace(0, 1, j - i) ** 0.6)
                if beat in (1, 3):
                    m.place(drums, S, tb, 0.6)
                    m.place(drums, CL, tb, 0.7)
                m.place(drums, H, tb + BEAT / 2, 0.6)
                m.place(drums, CL, tb + 0.75 * BEAT, 0.25)
            m.place(drums, HO, b + 3.5 * BEAT, 0.5)
            b += BAR

    def harmony(start, end, bright=1.0):
        b, i = start, 0
        while b < end - 1e-6:
            idx = i % 4
            for k in range(1, 8, 2):
                m.place(mus, m.chord_stab(PROG[idx], BEAT * 0.4, bright), b + k * BEAT / 2, 0.28)
            for k in range(8):
                m.place(bass, m.bass_note(BASS[idx], BEAT * 0.42), b + k * BEAT / 2, 0.6)
            for k in range(16):
                nm = ARP[idx][[0, 1, 2, 3, 2, 1, 0, 1][k % 8]]
                m.place(mus, m.pluck(nm, BEAT * 0.4), b + k * BEAT / 4, 0.11)
            b += BAR
            i += 1

    # 0-4: writing quote #47
    m.place(mus, m.pad(["E3", "B3", "E4"], 4.2), 0, 0.35)
    for k in range(60):
        a = 0.3 + k * 0.026 + (k // 12) * 0.08
        if a < 1.95:
            m.place(fx, key_click(), a, 0.5 + 0.3 * ((k * 7) % 3) / 2)
    m.place(fx, m.whoosh(0.5), 2.05, 0.8)
    m.place(fx, tick(), 2.75, 1.0)
    m.place(fx, stamp(), 3.0, 1.0)
    # 4-7: the pile
    m.place(mus, m.pad(["C3", "G3", "E4"], 3.2), 4.0, 0.45)
    for i in range(16):
        m.place(fx, rustle(), 4.05 + i * 0.13 + 0.25, 0.6)
    for k in range(12):
        m.place(bass, m.bass_note("E1", BEAT * 0.3), 4.0 + k * BEAT / 2, 0.35)
    m.place(fx, m.whoosh(0.9), 6.4, 0.9)
    # 7-9: wait…
    m.place(mus, m.pad(PROG[0], 2.2), 7.0, 0.45)
    m.place(fx, m.riser(1.6), 7.4, 0.6)
    t = 8.0
    while t < 9.0 - 1e-6:
        m.place(drums, S, t, 0.3 + 0.5 * (t - 8.0))
        t += BEAT / 4
    # 9: drop
    m.place(fx, m.impact(), 9.0, 0.9)
    groove(9.0, 35.0)
    harmony(9.0, 35.0)
    for i in range(4):  # price lines tick in
        m.place(fx, chime(1760, 2349), 12.6 + i * 0.4, 0.25)
    for k in range(int((18.8 - 16.5) / 0.5)):
        m.place(fx, tick(), 16.5 + k * 0.5, 0.6)
    m.place(fx, chime(), 18.8, 0.7)
    m.place(fx, vault(), 22.7, 0.9)
    m.place(fx, chime(1046.5, 1568), 25.8, 0.6)
    m.place(fx, chime(), 32.9, 0.7)
    # 35: final drop
    m.place(fx, m.riser(1.2), 33.8, 0.45)
    m.place(fx, m.impact(), 35.0, 1.0)
    m.place(fx, stamp(), 35.9, 0.6)
    groove(35.0, 41.0)
    harmony(35.0, 41.0, bright=1.3)
    m.place(fx, m.impact(), 41.0, 0.7)
    m.place(mus, m.chord_stab(PROG[0], 2.0), 41.0, 0.5)
    m.place(mus, m.pad(PROG[0], 2.0), 41.0, 0.55)
    m.place(bass, m.bass_note("E1", 1.8), 41.0, 0.6)

    for c in (16.0, 21.0, 27.0, 31.0):
        m.place(fx, m.whoosh(0.8), c - 0.55, 0.75)

    mus = m.reverb(mus * duck, 2.0, 0.25)
    bass = bass * duck
    drums = m.reverb(drums, 1.0, 0.1)
    fx = m.reverb(fx, 1.8, 0.22)
    d = int(0.012 * SR)
    left = drums * 0.9 + bass * 0.9 + mus + fx * 0.8
    right = drums * 0.9 + bass * 0.9 + np.concatenate([np.zeros(d), (mus + fx * 0.8)[:-d]])
    st = np.stack([left, right], axis=1)
    st = np.tanh(st * 1.2) / np.tanh(1.2)
    fade = int(1.0 * SR)
    st[-fade:] *= np.linspace(1, 0, fade)[:, None]
    st /= np.max(np.abs(st)) / 0.94
    with wave.open(out, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((st * 32767).astype(np.int16).tobytes())


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "music_factory.wav")
