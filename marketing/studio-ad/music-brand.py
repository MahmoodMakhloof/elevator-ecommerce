"""
Original score for the Montra brand reel (stage-brand-reel.html), 46 s,
120 BPM, A minor. Reuses the synth voices in music.py.

  0-4   dark pad, ticking hats, alarm buzz on "ERR" (1.15), low hit at 2
  4-8   riser + snare roll, elevator ding when the doors open (7.2)
  8     DROP (logo) -> groove under the three features + services (8-34)
  34-38 breakdown for "why Montra" (warm pad, soft arp)
  38-40 build into "Montra means trust"
  40    DROP (outro) -> 4 s groove, final chord + tail

Usage: python3 music-brand.py out.wav
"""
import sys
import wave

import numpy as np

import music as m

SR, BEAT, BAR = m.SR, m.BEAT, m.BAR
LENGTH = 46.0
N = int(LENGTH * SR)
CUTS = [2, 4, 6, 10, 16, 22, 28, 34]


def alarm(dur=0.5):
    n = int(dur * SR)
    t = m.t_axis(n)
    sq = np.sign(np.sin(2 * np.pi * 880 * t)) * 0.5 + np.sign(np.sin(2 * np.pi * 932 * t)) * 0.5
    gate = (np.floor(t * 10) % 2 == 0).astype(float)
    return m.lowpass(sq, 3500) * gate * 0.35


def ding():
    n = int(2.2 * SR)
    t = m.t_axis(n)
    out = np.zeros(n)
    for f, a, d in ((1318.5, 1.0, 2.2), (2637, 0.35, 4.0), (3955, 0.15, 6.0)):
        out += np.sin(2 * np.pi * f * t) * a * np.exp(-t * d)
    # second, lower note (the classic two-tone chime)
    j = int(0.32 * SR)
    t2 = m.t_axis(n - j)
    low = np.zeros(n)
    for f, a, d in ((1046.5, 1.0, 2.0), (2093, 0.3, 4.0)):
        low[j:] += np.sin(2 * np.pi * f * t2) * a * np.exp(-t2 * d)
    return (out + low) * 0.28


def main(out):
    drums, bass, mus, fx = (np.zeros(N) for _ in range(4))
    duck = np.ones(N)
    K, S, C, H, HO = m.kick(), m.snare(), m.clap(), m.hat(), m.hat(True)

    def groove(start, end, full=True):
        b = start
        while b < end - 1e-6:
            for beat in range(4):
                tb = b + beat * BEAT
                m.place(drums, K, tb, 1.0)
                i, L = int(tb * SR), int(0.28 * SR)
                if i < N:
                    j = min(N, i + L)
                    duck[i:j] = np.minimum(duck[i:j], 0.25 + 0.75 * np.linspace(0, 1, j - i) ** 0.6)
                if full and beat in (1, 3):
                    m.place(drums, C, tb, 0.9)
                    m.place(drums, S, tb, 0.5)
                m.place(drums, HO, tb + BEAT / 2, 0.8)
                for s in (0.25, 0.75):
                    m.place(drums, H, tb + s * BEAT, 0.7)
            b += BAR

    def harmony(start, end, arp=True, bright=1.0):
        b, i = start, int(round(start / BAR))
        while b < end - 1e-6:
            idx = i % 4
            for k in range(1, 8, 2):
                m.place(mus, m.chord_stab(m.PROG[idx], BEAT * 0.45, bright), b + k * BEAT / 2, 0.33)
            for k in range(8):
                m.place(bass, m.bass_note(m.BASS[idx], BEAT * 0.45), b + k * BEAT / 2, 0.55)
            if arp:
                for k in range(16):
                    nm = m.ARP[idx][[0, 1, 2, 3, 2, 1, 2, 3][k % 8]]
                    m.place(mus, m.pluck(nm, BEAT * 0.5), b + k * BEAT / 4, 0.16)
            b += BAR
            i += 1

    # 0-4 hook
    m.place(mus, m.pad(m.PROG[0], 4.2), 0, 0.5)
    for k in range(8):
        m.place(drums, H, k * BEAT / 2 + BEAT / 4, 0.5)
    m.place(drums, K, 0, 0.8)
    m.place(fx, alarm(0.6), 1.15, 0.8)
    m.place(fx, m.impact(), 1.15, 0.6)
    m.place(fx, m.impact(), 2.0, 0.7)
    m.place(mus, m.pad(m.PROG[1], 2.2), 2.0, 0.5)
    for k in range(4):
        m.place(drums, K, 2 + k * BEAT, 0.6)
    # 4-8 tension + doors
    m.place(mus, m.pad(m.PROG[3], 4.2), 4, 0.5)
    m.place(fx, m.riser(4.0), 4.0, 0.55)
    t = 6.0
    while t < 7.1:
        m.place(drums, S, t, 0.25 + 0.4 * (t - 6))
        t += BEAT / 2 if t < 6.6 else BEAT / 4
    m.place(fx, m.impact(), 6.0, 0.5)  # doors shut
    m.place(fx, ding(), 7.15, 0.9)
    # 8 drop
    m.place(fx, m.impact(), 8.0, 0.85)
    groove(8, 34)
    harmony(8, 34)
    # 34-38 breakdown (trust)
    m.place(mus, m.pad(m.PROG[2], 2.2), 34, 0.6)
    m.place(mus, m.pad(m.PROG[3], 2.2), 36, 0.6)
    harmony(34, 38, arp=True, bright=0.3)
    for k in range(8):
        m.place(drums, H, 34 + k * BEAT / 2, 0.35)
    # 38-40 build
    m.place(fx, m.riser(2.0), 38.0, 0.6)
    m.place(mus, m.pad(m.PROG[0], 2.2), 38, 0.55)
    t = 38.0
    while t < 40 - 1e-6:
        m.place(drums, S, t, 0.3 + 0.4 * (t - 38) / 2)
        t += BEAT / 4
    # 40 drop + outro
    m.place(fx, m.impact(), 40.0, 1.0)
    groove(40, 44)
    harmony(40, 44, bright=1.3)
    m.place(fx, m.impact(), 44.0, 0.8)
    m.place(drums, K, 44.0, 1.0)
    m.place(mus, m.chord_stab(m.PROG[0], 2.0, 1.0), 44.0, 0.55)
    m.place(mus, m.pad(m.PROG[0], 2.0), 44.0, 0.6)
    m.place(bass, m.bass_note("A1", 2.0), 44.0, 0.6)

    for c in CUTS:
        m.place(fx, m.whoosh(0.8), c - 0.55, 0.8)

    mus = m.reverb(mus * duck, 2.0, 0.25)
    bass = bass * duck
    drums = m.reverb(drums, 0.9, 0.08)
    fx = m.reverb(fx, 2.4, 0.3)

    d = int(0.012 * SR)
    left = drums * 0.9 + bass * 0.9 + mus + fx * 0.8
    right = drums * 0.9 + bass * 0.9 + np.concatenate([np.zeros(d), (mus + fx * 0.8)[:-d]])
    st = np.stack([left, right], axis=1)
    st = np.tanh(st * 1.2) / np.tanh(1.2)
    fade = int(1.2 * SR)
    st[-fade:] *= np.linspace(1, 0, fade)[:, None]
    st /= np.max(np.abs(st)) / 0.94
    with wave.open(out, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((st * 32767).astype(np.int16).tobytes())


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "music.wav")
