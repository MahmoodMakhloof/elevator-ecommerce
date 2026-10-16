"""
Music for «الأسانسير المجنون» (the crazy elevator reel), built from the Studio
ad's synthesised instruments. 120 BPM, A minor, 42 s:
  0-3    dark pad, one elevator ding ("get in")
  3-12   tension: pulsing bass, ticking hats, a ding on every floor
  12-13  riser
  13-16.5 a floor every half beat: kick + ding on each
  16.5-18 big riser + snare roll
  18     impact, then a held breath (18-20)
  20     DROP: full groove (phone, then the strobe from 27)
  35     final hit + outro chord (end card)

Usage: python3 music-crazy.py out.wav
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import music as m  # noqa: E402

m.LENGTH = 42.0
m.N = int(m.LENGTH * m.SR)
SR, BEAT, BAR = m.SR, m.BEAT, m.BAR

# Floor changes on the stage timeline (the ride clip starts at 3 s).
SLOW_FLOORS = [6.0, 7.5, 9.0, 10.5, 12.0]
FAST_FLOORS = [13.0, 13.5, 14.0, 14.5, 15.0, 15.5, 16.0, 16.5]
CUTS = [3, 20, 27, 35]


def ding(fx, at, gain=1.0):
    """A lift chime: two bell notes a sixth apart."""
    m.place(fx, m.pluck("E6", 0.9) * 1.5, at, 0.8 * gain)
    m.place(fx, m.pluck("C6", 1.1) * 1.5, at + 0.16, 0.7 * gain)


def main(out):
    N = m.N
    drums, bass, music, fx = np.zeros(N), np.zeros(N), np.zeros(N), np.zeros(N)
    duck = np.ones(N)
    K, S, C, H, HO = m.kick(), m.snare(), m.clap(), m.hat(), m.hat(True)
    place = m.place

    def side(tb):
        i, L = int(tb * SR), int(0.28 * SR)
        if i < N:
            j = min(N, i + L)
            duck[i:j] = np.minimum(duck[i:j], 0.25 + 0.75 * np.linspace(0, 1, j - i) ** 0.6)

    def groove(start, end, extra_hats=False):
        b = start
        while b < end - 1e-6:
            for beat in range(4):
                tb = b + beat * BEAT
                place(drums, K, tb, 1.0)
                side(tb)
                if beat in (1, 3):
                    place(drums, C, tb, 0.9)
                    place(drums, S, tb, 0.5)
                place(drums, HO, tb + BEAT / 2, 0.8)
                for s in ((0.125, 0.25, 0.375, 0.625, 0.75, 0.875) if extra_hats else (0.25, 0.75)):
                    place(drums, H, tb + s * BEAT, 0.6)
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

    # 0-3: dark pad, the ding
    place(music, m.pad(m.PROG[0], 3.4), 0, 0.5)
    ding(fx, 1.0)
    # 3-12: tension
    place(fx, m.impact(), 3.0, 0.6)
    for k, ch in enumerate([0, 1, 0, 1, 3]):
        place(music, m.pad(m.PROG[ch], 2.2), 3 + 2 * k, 0.45)
    t = 3.0
    while t < 12.0 - 1e-6:
        place(bass, m.bass_note("A1", BEAT * 0.4), t, 0.5)
        place(drums, H, t + BEAT / 4, 0.45)
        if int(round((t - 3) / BEAT)) % 2 == 0:
            place(drums, K, t, 0.55)
        t += BEAT / 2
    for at in SLOW_FLOORS:
        ding(fx, at - 0.05)
    # 12-13: riser
    place(fx, m.riser(1.2), 11.8, 0.5)
    # 13-16.5: a floor every half beat
    for at in FAST_FLOORS:
        place(drums, K, at, 1.0)
        place(drums, C, at, 0.5)
        side(at)
        ding(fx, at, 0.6)
    harmony(13.0, 16.0, bright=1.2)
    # 16.5-18: riser + roll
    place(fx, m.riser(1.6), 16.4, 0.7)
    t = 16.5
    while t < 18.0 - 1e-6:
        place(drums, S, t, 0.35 + 0.45 * (t - 16.5) / 1.5)
        t += BEAT / 4
    # 18: impact, then a held breath
    place(fx, m.impact(), 18.0, 1.0)
    place(music, m.pad(m.PROG[2], 2.2), 18.0, 0.5)
    ding(fx, 19.2, 0.8)
    # 20: DROP
    place(fx, m.impact(), 20.0, 0.9)
    groove(20, 27)
    harmony(20, 27)
    groove(27, 35, extra_hats=True)
    harmony(27, 35, bright=1.3)
    place(fx, m.riser(1.5), 33.5, 0.6)
    # 35: final hit + outro
    place(fx, m.impact(), 35.0, 1.0)
    place(drums, K, 35.0, 1.0)
    ding(fx, 35.2)
    place(music, m.chord_stab(m.PROG[0], 5.0, 1.0), 35.0, 0.55)
    place(music, m.pad(m.PROG[0], 6.0), 35.0, 0.6)
    place(bass, m.bass_note("A1", 3.0), 35.0, 0.6)

    for c in CUTS:
        place(fx, m.whoosh(0.8), c - 0.55, 0.9)

    music = m.reverb(music * duck, 2.0, 0.25)
    bass = bass * duck
    drums = m.reverb(drums, 0.9, 0.08)
    fx = m.reverb(fx, 2.4, 0.3)

    mono = drums * 0.9 + bass * 0.9 + music + fx * 0.8
    d = int(0.012 * SR)
    right = drums * 0.9 + bass * 0.9 + np.concatenate([np.zeros(d), (music + fx * 0.8)[:-d]])
    st = np.stack([mono, right], axis=1)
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
