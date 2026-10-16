"""
Original music for the Montra partners reel (suppliers and cabin factories),
built from the Studio ad's synthesised instruments (no samples, owned
outright). 120 BPM, A minor, 60 s, on the reel's storyboard:
  0-4   dark pad + ticking hats (hook)
  4-8   impact, riser + snare roll ("customers are looking for you")
  8     DROP (logo + "free to join") -> full groove
  28    notification "ding" (the WhatsApp order)
  52-54 build
  54    final hit + outro chord (end card)
Whooshes mark every scene cut.

Usage: python3 music.py out.wav
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "studio-ad"))
import music as m  # noqa: E402  (the Studio ad's instruments)

m.LENGTH = 60.0
m.N = int(m.LENGTH * m.SR)
SR, BEAT, BAR = m.SR, m.BEAT, m.BAR
CUTS = [4, 8, 12, 20, 28, 34, 40, 48, 54]


def main(out):
    N = m.N
    drums, bass, music, fx = np.zeros(N), np.zeros(N), np.zeros(N), np.zeros(N)
    duck = np.ones(N)
    K, S, C, H, HO = m.kick(), m.snare(), m.clap(), m.hat(), m.hat(True)
    place = m.place

    def groove(start, end):
        b = start
        while b < end - 1e-6:
            for beat in range(4):
                tb = b + beat * BEAT
                place(drums, K, tb, 1.0)
                i, L = int(tb * SR), int(0.28 * SR)
                if i < N:
                    j = min(N, i + L)
                    duck[i:j] = np.minimum(duck[i:j], 0.25 + 0.75 * np.linspace(0, 1, j - i) ** 0.6)
                if beat in (1, 3):
                    place(drums, C, tb, 0.9)
                    place(drums, S, tb, 0.5)
                place(drums, HO, tb + BEAT / 2, 0.8)
                for s in (0.25, 0.75):
                    place(drums, H, tb + s * BEAT, 0.7)
            b += BAR

    def harmony(start, end, bright=1.0):
        b, i = start, int(round(start / BAR))
        while b < end - 1e-6:
            idx = i % 4
            for k in range(8):
                if k % 2 == 1:
                    place(music, m.chord_stab(m.PROG[idx], BEAT * 0.45, bright), b + k * BEAT / 2, 0.33)
                place(bass, m.bass_note(m.BASS[idx], BEAT * 0.45), b + k * BEAT / 2, 0.55)
            for k in range(16):
                nm = m.ARP[idx][[0, 1, 2, 3, 2, 1, 2, 3][k % 8]]
                place(music, m.pluck(nm, BEAT * 0.5), b + k * BEAT / 4, 0.16)
            b += BAR
            i += 1

    # 0-4 hook
    place(music, m.pad(m.PROG[0], 4.2), 0, 0.5)
    for k in range(16):
        place(drums, H, k * BEAT / 2 + BEAT / 4, 0.5)
    place(drums, K, 0, 0.8)
    # 4-8 impact, riser, roll
    place(fx, m.impact(), 4.0, 0.9)
    place(music, m.pad(m.PROG[1], 4.2), 4, 0.5)
    place(fx, m.riser(4.0), 4.0, 0.55)
    t, step = 6.0, BEAT / 2
    while t < 8.0 - 1e-6:
        place(drums, S, t, 0.25 + 0.5 * (t - 6) / 2)
        if t >= 7.0:
            step = BEAT / 4
        t += step
    # 8 DROP
    place(fx, m.impact(), 8.0, 0.8)
    groove(8, 52)
    harmony(8, 52)
    # 28: the WhatsApp "ding" (two bell notes)
    for at, note in ((28.25, "E6"), (28.42, "B6")):
        place(fx, m.pluck(note, 0.6) * 1.4, at, 0.9)
    # 52-54 build
    harmony(52, 54, bright=1.3)
    place(fx, m.riser(2.0), 52.0, 0.6)
    t = 52.0
    while t < 54 - 1e-6:
        place(drums, S, t, 0.35 + 0.4 * (t - 52) / 2)
        t += BEAT / 4
    # 54 end card
    place(fx, m.impact(), 54.0, 1.0)
    place(drums, K, 54.0, 1.0)
    place(music, m.chord_stab(m.PROG[0], 5.0, 1.0), 54.0, 0.55)
    place(music, m.pad(m.PROG[0], 5.5), 54.0, 0.6)
    place(bass, m.bass_note("A1", 3.0), 54.0, 0.6)

    for c in CUTS:
        place(fx, m.whoosh(0.8), c - 0.55, 0.9)

    music = m.reverb(music * duck, 2.0, 0.25)
    bass = bass * duck
    drums = m.reverb(drums, 0.9, 0.08)
    fx = m.reverb(fx, 2.4, 0.3)

    mono = drums * 0.9 + bass * 0.9 + music + fx * 0.8
    d = int(0.012 * SR)
    left = mono.copy()
    right = drums * 0.9 + bass * 0.9 + np.concatenate([np.zeros(d), (music + fx * 0.8)[:-d]])
    st = np.stack([left, right], axis=1)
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
