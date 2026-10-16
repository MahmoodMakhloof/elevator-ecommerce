"""
Original score for the supplier reel (supplier.html), 43 s, 100 BPM, D minor.
Synthesised from scratch with the voices in ../studio-ad/music.py.

  0-3.2   empty room: clock ticks speeding up with the lock-screen clock
  3.2-6.4 a message "pop" per haggling bubble over a nervous pulse
  6.4     hit on the title, riser + snare roll
  8.4     DROP: half-time groove; a chime for every order that lands
  17.0    upload toast · 21.4 stamp thud · 26.7 transfer chime
  35      second drop on the CTA, phone ring motif, outro chord

Usage: python3 music_supplier.py out.wav
"""
import os
import sys
import wave

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "studio-ad"))
import music as m  # noqa: E402

SR = m.SR
BPM = 100
BEAT = 60 / BPM
BAR = 4 * BEAT
LENGTH = 43.0
N = int(LENGTH * SR)

PROG = [["D4", "F4", "A4"], ["A#3", "D4", "F4"], ["F3", "A3", "C4"], ["C4", "E4", "G4"]]
BASS = ["D2", "A#1", "F1", "C2"]
ARP = [["D5", "F5", "A5", "D6"], ["A#4", "D5", "F5", "A#5"], ["F4", "A4", "C5", "F5"], ["C5", "E5", "G5", "C6"]]


def blip(freq, dur=0.18, gain=1.0):
    n = int(dur * SR)
    t = m.t_axis(n)
    return (np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * freq * 2 * t)) * np.exp(-t * 18) * gain


def chime():
    """Notification chime: two quick bell notes."""
    a = blip(1568, 0.5, 0.5)
    b = blip(2093, 0.6, 0.45)
    out = np.zeros(int(0.8 * SR))
    out[: len(a)] += a
    j = int(0.08 * SR)
    out[j : j + len(b)] += b
    return out


def pop():
    n = int(0.12 * SR)
    t = m.t_axis(n)
    f = 500 + 900 * np.exp(-t * 40)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 30) * 0.6


def tick():
    n = int(0.05 * SR)
    t = m.t_axis(n)
    return m.highpass(m.rng.standard_normal(n), 3000) * np.exp(-t * 120) * 0.5


def thud():
    n = int(0.6 * SR)
    t = m.t_axis(n)
    return np.tanh(np.sin(2 * np.pi * (60 + 80 * np.exp(-t * 20)) * t) * np.exp(-t * 9) * 2) * 0.9


def ring():
    """Soft two-tone phone ring, 0.9 s."""
    n = int(0.9 * SR)
    t = m.t_axis(n)
    gate = (np.floor(t * 16) % 2 == 0).astype(float)
    tone = np.sin(2 * np.pi * 880 * t) * 0.5 + np.sin(2 * np.pi * 1320 * t) * 0.3
    return m.lowpass(tone * gate, 4000) * np.exp(-t * 1.5) * 0.4


def main(out):
    drums, bass, mus, fx = (np.zeros(N) for _ in range(4))
    duck = np.ones(N)
    K, S, C, H, HO = m.kick(), m.snare(), m.clap(), m.hat(), m.hat(True)

    def groove(start, end):
        """Half-time: kick on 1 and the 'and' of 2, snare+clap on 3."""
        b = start
        while b < end - 1e-6:
            for k, tb in enumerate((b, b + 1.5 * BEAT, b + 3.5 * BEAT)):
                m.place(drums, K, tb, 1.0 if k == 0 else 0.8)
                i, L = int(tb * SR), int(0.3 * SR)
                if i < N:
                    j = min(N, i + L)
                    duck[i:j] = np.minimum(duck[i:j], 0.3 + 0.7 * np.linspace(0, 1, j - i) ** 0.6)
            m.place(drums, S, b + 2 * BEAT, 0.7)
            m.place(drums, C, b + 2 * BEAT, 0.8)
            for k in range(16):
                m.place(drums, H, b + k * BEAT / 4, 0.55 if k % 2 else 0.8)
            m.place(drums, HO, b + 3.5 * BEAT, 0.6)
            b += BAR

    def harmony(start, end, bright=1.0, arp=True):
        b, i = start, 0
        while b < end - 1e-6:
            idx = i % 4
            m.place(mus, m.chord_stab(PROG[idx], BEAT * 0.9, bright), b, 0.3)
            m.place(mus, m.chord_stab(PROG[idx], BEAT * 0.4, bright), b + 2.5 * BEAT, 0.22)
            for off in (0, 1.5, 2, 3):
                m.place(bass, m.bass_note(BASS[idx], BEAT * 0.7), b + off * BEAT, 0.6)
            if arp:
                for k in range(8):
                    nm = ARP[idx][[0, 2, 1, 3, 2, 1, 3, 2][k]]
                    m.place(mus, m.pluck(nm, BEAT * 0.45), b + k * BEAT / 2, 0.13)
            b += BAR
            i += 1

    # 0-3.2 empty room: ticks that speed up
    m.place(mus, m.pad(["D3", "A3", "D4"], 3.4), 0, 0.35)
    t, step = 0.0, 0.5
    while t < 3.1:
        m.place(fx, tick(), t, 0.7)
        t += step
        step = max(0.09, step * 0.86)
    # 3.2-6.4 haggling
    m.place(mus, m.pad(["A#2", "F3", "D4"], 3.4), 3.2, 0.4)
    for k in range(13):
        m.place(bass, m.bass_note("D2", BEAT * 0.25), 3.2 + k * BEAT / 2, 0.35)
    for a in (3.5, 3.9, 4.3, 4.7, 5.1):
        m.place(fx, pop(), a, 0.9)
    m.place(fx, m.riser(1.0), 5.4, 0.35)
    # 6.4 title hit + build
    m.place(fx, m.impact(), 6.4, 0.8)
    m.place(mus, m.pad(PROG[0], 2.1), 6.4, 0.5)
    m.place(fx, m.riser(2.0), 6.4, 0.55)
    t = 7.4
    while t < 8.4 - 1e-6:
        m.place(drums, S, t, 0.3 + 0.4 * (t - 7.4))
        t += BEAT / 4
    # 8.4 drop
    m.place(fx, m.impact(), 8.4, 0.85)
    groove(8.4, 35.0)
    harmony(8.4, 35.0)
    for i in range(8):
        m.place(fx, chime(), 8.8 + i * 0.36 + 0.35, 0.55)
    m.place(fx, chime(), 17.0, 0.7)
    m.place(fx, thud(), 21.45, 0.9)
    m.place(fx, chime(), 26.7, 0.75)
    for a in (29.85, 31.75, 33.65):  # answers pop in
        m.place(fx, pop(), a, 0.7)
    # 35 CTA drop
    m.place(fx, m.riser(1.2), 33.8, 0.45)
    m.place(fx, m.impact(), 35.0, 1.0)
    groove(35.0, 41.0)
    harmony(35.0, 41.0, bright=1.3)
    for a in (35.8, 37.0, 38.2):
        m.place(fx, ring(), a, 0.6)
    m.place(fx, m.impact(), 41.0, 0.7)
    m.place(mus, m.chord_stab(PROG[0], 2.0), 41.0, 0.5)
    m.place(mus, m.pad(PROG[0], 2.0), 41.0, 0.55)
    m.place(bass, m.bass_note("D2", 1.8), 41.0, 0.6)

    for c in (3.2, 14.0, 19.0, 24.0, 29.0):
        m.place(fx, m.whoosh(0.8), c - 0.55, 0.75)

    mus = m.reverb(mus * duck, 2.0, 0.25)
    bass = bass * duck
    drums = m.reverb(drums, 0.8, 0.07)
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
    main(sys.argv[1] if len(sys.argv) > 1 else "music_supplier.wav")
