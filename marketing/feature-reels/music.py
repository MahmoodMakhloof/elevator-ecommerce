"""
Original music for the Montra feature reels, built from the Studio ad's
synthesised instruments (no samples). One function per reel, all on the same
skeleton: an intro, a build into a drop on the reel's first big cut, a groove
under the demo, hits on the scene cuts, and a final hit for the end card.

Usage: python3 music.py <reel> out.wav     (reel: quote | repair | install | project | maint | calc)
"""
import os
import sys
import wave

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "studio-ad"))
import music as m  # noqa: E402  (the Studio ad's instruments)

MINOR = dict(
    prog=[["A3", "C4", "E4"], ["F3", "A3", "C4"], ["C4", "E4", "G4"], ["G3", "B3", "D4"]],
    bass=["A1", "F1", "C2", "G1"],
    arp=[["A4", "C5", "E5", "A5"], ["F4", "A4", "C5", "F5"], ["C5", "E5", "G5", "C6"], ["G4", "B4", "D5", "G5"]],
)
MAJOR = dict(
    prog=[["C4", "E4", "G4"], ["G3", "B3", "D4"], ["A3", "C4", "E4"], ["F3", "A3", "C4"]],
    bass=["C2", "G1", "A1", "F1"],
    arp=[["C5", "E5", "G5", "C6"], ["G4", "B4", "D5", "G5"], ["A4", "C5", "E5", "A5"], ["F4", "A4", "C5", "F5"]],
)


def setup(length, bpm):
    m.LENGTH = float(length)
    m.N = int(m.LENGTH * m.SR)
    m.BPM = bpm
    m.BEAT = 60 / bpm
    m.BAR = 4 * m.BEAT


def tone(freq, dur, kind="sine"):
    n = int(dur * m.SR)
    t = np.arange(n) / m.SR
    if kind == "square":
        x = np.sign(np.sin(2 * np.pi * freq * t)) * 0.5
    else:
        x = np.sin(2 * np.pi * freq * t)
    return x * m.env_adsr(n, 0.004, 0.05, 0.8, 0.05)


def siren(dur, lo=620, hi=980, rate=1.6):
    """Two-tone alarm sweep."""
    n = int(dur * m.SR)
    t = np.arange(n) / m.SR
    f = lo + (hi - lo) * (0.5 + 0.5 * np.sin(2 * np.pi * rate * t))
    ph = 2 * np.pi * np.cumsum(f) / m.SR
    x = np.sign(np.sin(ph)) * 0.25 + np.sin(ph) * 0.4
    return m.lowpass(x, 3200) * m.env_adsr(n, 0.05, 0.1, 0.9, 0.2)


def ding(fx, at, gain=1.0, notes=("E6", "B6")):
    m.place(fx, m.pluck(notes[0], 0.6) * 1.4, at, 0.9 * gain)
    m.place(fx, m.pluck(notes[1], 0.8) * 1.4, at + 0.17, 0.8 * gain)


class Mix:
    def __init__(self, keyset, swing=0.0):
        n = m.N
        self.drums, self.bass, self.music, self.fx = (np.zeros(n) for _ in range(4))
        self.duck = np.ones(n)
        self.K, self.S, self.C, self.H, self.HO = m.kick(), m.snare(), m.clap(), m.hat(), m.hat(True)
        self.key = keyset

    def side(self, tb):
        i, L = int(tb * m.SR), int(0.28 * m.SR)
        if i < m.N:
            j = min(m.N, i + L)
            self.duck[i:j] = np.minimum(self.duck[i:j], 0.25 + 0.75 * np.linspace(0, 1, j - i) ** 0.6)

    def groove(self, start, end, hats="eighths", clap=True, kick_every=1):
        b = start
        while b < end - 1e-6:
            for beat in range(4):
                tb = b + beat * m.BEAT
                if tb >= end:
                    break
                if beat % kick_every == 0:
                    m.place(self.drums, self.K, tb, 1.0)
                    self.side(tb)
                if clap and beat in (1, 3):
                    m.place(self.drums, self.C, tb, 0.85)
                    m.place(self.drums, self.S, tb, 0.45)
                m.place(self.drums, self.HO, tb + m.BEAT / 2, 0.7)
                offs = (0.25, 0.75) if hats == "eighths" else (0.125, 0.25, 0.375, 0.625, 0.75, 0.875)
                for s in offs:
                    m.place(self.drums, self.H, tb + s * m.BEAT, 0.55)
            b += m.BAR

    def harmony(self, start, end, bright=1.0, arp=True, stabs=True, bass=True):
        b, i = start, 0
        while b < end - 1e-6:
            idx = i % 4
            for k in range(8):
                at = b + k * m.BEAT / 2
                if at >= end:
                    break
                if stabs and k % 2 == 1:
                    m.place(self.music, m.chord_stab(self.key["prog"][idx], m.BEAT * 0.45, bright), at, 0.3)
                if bass:
                    m.place(self.bass, m.bass_note(self.key["bass"][idx], m.BEAT * 0.45), at, 0.55)
            if arp:
                for k in range(16):
                    at = b + k * m.BEAT / 4
                    if at >= end:
                        break
                    nm = self.key["arp"][idx][[0, 1, 2, 3, 2, 1, 2, 3][k % 8]]
                    m.place(self.music, m.pluck(nm, m.BEAT * 0.5), at, 0.15)
            b += m.BAR
            i += 1

    def pads(self, start, end, gain=0.45):
        b, i = start, 0
        while b < end - 1e-6:
            # the pad envelope needs ~1.6 s; stretch a short tail instead
            m.place(self.music, m.pad(self.key["prog"][i % 4], max(1.7, min(m.BAR + 0.2, end - b + 0.3))), b, gain)
            b += m.BAR
            i += 1

    def build(self, start, end, gain=0.6):
        m.place(self.fx, m.riser(end - start), start, gain)
        t = start + (end - start) / 2
        while t < end - 1e-6:
            m.place(self.drums, self.S, t, 0.3 + 0.45 * (t - start) / (end - start))
            t += m.BEAT / 4

    def hit(self, at, gain=0.9):
        m.place(self.fx, m.impact(), at, gain)
        m.place(self.drums, self.K, at, 1.0)

    def whooshes(self, cuts):
        for c in cuts:
            m.place(self.fx, m.whoosh(0.8), c - 0.55, 0.85)

    def outro(self, at):
        self.hit(at, 1.0)
        m.place(self.music, m.chord_stab(self.key["prog"][0], 5.0, 1.0), at, 0.55)
        m.place(self.music, m.pad(self.key["prog"][0], 6.0), at, 0.6)
        m.place(self.bass, m.bass_note(self.key["bass"][0], 3.0), at, 0.6)

    def write(self, out):
        music = m.reverb(self.music * self.duck, 2.0, 0.25)
        bass = self.bass * self.duck
        drums = m.reverb(self.drums, 0.9, 0.08)
        fx = m.reverb(self.fx, 2.4, 0.3)
        mono = drums * 0.9 + bass * 0.9 + music + fx * 0.8
        d = int(0.012 * m.SR)
        right = drums * 0.9 + bass * 0.9 + np.concatenate([np.zeros(d), (music + fx * 0.8)[:-d]])
        st = np.stack([mono, right], axis=1)
        st = np.tanh(st * 1.2) / np.tanh(1.2)
        fade = int(1.4 * m.SR)
        st[-fade:] *= np.linspace(1, 0, fade)[:, None]
        st /= np.max(np.abs(st)) / 0.94
        pcm = (st * 32767).astype(np.int16)
        with wave.open(out, "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(m.SR)
            w.writeframes(pcm.tobytes())


def quote(out):
    """القطعة الشبح — 28 s, 120 BPM, A minor. Searching… «مش متوفر» ×3 → على مونترا → drop."""
    setup(28, 120)
    x = Mix(MINOR)
    m.place(x.music, m.pad(MINOR["prog"][0], 3.2), 0, 0.45)
    for k in range(6):  # keyboard ticks while typing
        m.place(x.drums, x.H, 0.2 + k * 0.2, 0.5)
    for at in (1.4, 1.75, 2.1):  # the three stamps
        m.place(x.drums, x.K, at, 1.0)
        m.place(x.fx, m.impact(), at, 0.45)
        m.place(x.drums, x.C, at, 0.6)
    x.build(2.3, 3.0, 0.5)
    x.hit(3.0, 1.0)
    m.place(x.music, m.pad(MINOR["prog"][1], 2.2), 3.0, 0.5)
    x.build(3.9, 5.0, 0.6)
    x.hit(5.0, 0.9)
    x.groove(5, 23)
    x.harmony(5, 23)
    ding(x.fx, 16.6)  # the WhatsApp message
    x.build(21.5, 23.0, 0.55)
    x.outro(23.0)
    x.whooshes([3, 5, 9, 15, 19, 23])
    x.write(out)


def repair(out):
    """الأسانسير وقف؟ — 26 s, 128 BPM, A minor. Alarm, a stop, then a confident groove."""
    setup(26, 128)
    x = Mix(MINOR)
    m.place(x.fx, siren(3.2), 0.0, 0.55)
    for k in range(6):  # alarm beeps
        m.place(x.fx, tone(1320, 0.12, "square"), 0.1 + k * 0.5, 0.35)
    m.place(x.music, m.pad(MINOR["prog"][0], 3.4), 0, 0.35)
    x.hit(3.0, 1.0)  # the lift jolts to a stop
    m.place(x.bass, m.bass_note("A1", 1.5), 3.0, 0.7)
    x.build(4.0, 5.2, 0.6)
    x.hit(5.2, 0.9)
    x.groove(5.2, 21.5, hats="sixteenths")
    x.harmony(5.2, 21.5, bright=1.15)
    for at in (13.2, 13.7, 14.2):  # the three promises
        ding(x.fx, at, 0.45, ("A5", "E6"))
    x.build(20.0, 21.5, 0.55)
    x.outro(21.5)
    x.whooshes([3, 5.2, 13, 21.5])
    x.write(out)


def install(out):
    """أسانسير جديد في ٤ خطوات — 28 s, 124 BPM, C major. A floor of the building per step."""
    setup(28, 124)
    x = Mix(MAJOR)
    x.pads(0, 3.0, 0.4)
    for k in range(6):
        m.place(x.drums, x.H, k * 0.48 + 0.24, 0.45)
    x.build(1.8, 3.0, 0.5)
    x.hit(3.0, 0.9)
    x.groove(3, 23.5)
    x.harmony(3, 23.5, bright=1.1)
    for k, at in enumerate((7.0, 10.0, 13.0, 16.0)):  # the four steps, rising
        ding(x.fx, at, 0.6, (["C6", "D6", "E6", "G6"][k], ["G6", "A6", "B6", "D7"][k]))
        m.place(x.fx, m.impact(), at, 0.35)
    x.build(22.0, 23.5, 0.55)
    x.outro(23.5)
    x.whooshes([3, 7, 10, 13, 16, 19, 23.5])
    x.write(out)


def project(out):
    """مشروع كامل بعرض سعر واحد — 28 s, 118 BPM, A minor, techy."""
    setup(28, 118)
    x = Mix(MINOR)
    x.pads(0, 5.0, 0.4)
    t = 0.0
    while t < 5.0:  # data ticks while the counters spin
        m.place(x.drums, x.H, t, 0.35 + 0.3 * (t / 5.0))
        t += m.BEAT / 4
    for at in (1.2, 2.2, 3.2):
        m.place(x.fx, m.impact(), at, 0.35)
        m.place(x.drums, x.K, at, 0.8)
    x.build(4.0, 5.0, 0.6)
    x.hit(5.0, 1.0)
    x.groove(5, 23)
    x.harmony(5, 23)
    ding(x.fx, 17.0, 0.7, ("E6", "A6"))  # one quote
    x.build(21.5, 23.0, 0.55)
    x.outro(23.0)
    x.whooshes([5, 8, 17, 23])
    x.write(out)


def maint(out):
    """ميعطلش فجأة — 26 s, 112 BPM, C major, warm."""
    setup(26, 112)
    x = Mix(MAJOR)
    x.pads(0, 4.3, 0.45)
    t = 0.0
    while t < 4.2:  # a clock
        m.place(x.drums, x.H, t, 0.5 if int(round(t / m.BEAT)) % 2 == 0 else 0.3)
        t += m.BEAT
    x.hit(4.3, 0.8)
    m.place(x.bass, m.bass_note("C2", 1.2), 4.3, 0.6)
    x.build(5.2, 6.4, 0.5)
    x.hit(6.4, 0.85)
    x.groove(6.4, 21.5, clap=True)
    x.harmony(6.4, 21.5, bright=0.95)
    for k in range(12):  # a check mark for every month
        ding(x.fx, 14.0 + k * 0.25, 0.25, ("C6", "G6"))
    x.build(20.0, 21.5, 0.5)
    x.outro(21.5)
    x.whooshes([4.3, 6.4, 14, 21.5])
    x.write(out)


def calc(out):
    """الأسانسير بكام؟ — 25 s, 122 BPM, A minor → playful. Three bubbles, a slam, then the calculator."""
    setup(25, 122)
    x = Mix(MINOR)
    x.pads(0, 4.5, 0.4)
    for at in (0.9, 1.7, 2.5):  # the three non-answers
        m.place(x.fx, tone(880, 0.09, "square"), at, 0.3)
        m.place(x.drums, x.K, at, 0.6)
    x.build(3.4, 4.5, 0.6)
    x.hit(4.5, 1.0)
    m.place(x.bass, m.bass_note("A1", 1.4), 4.5, 0.7)
    x.build(5.6, 6.5, 0.5)
    x.hit(6.5, 0.9)
    x.groove(6.5, 20.5, hats="sixteenths")
    x.harmony(6.5, 20.5, bright=1.1)
    for k, at in enumerate((15.8, 16.4, 17.0, 17.6)):  # the four answers
        ding(x.fx, at, 0.45, (["A5", "C6", "E6", "A6"][k], ["E6", "G6", "B6", "E7"][k]))
    x.build(19.0, 20.5, 0.55)
    x.outro(20.5)
    x.whooshes([4.5, 6.5, 15.5, 20.5])
    x.write(out)


if __name__ == "__main__":
    reel, out = sys.argv[1], sys.argv[2]
    {"quote": quote, "repair": repair, "install": install, "project": project, "maint": maint, "calc": calc}[reel](out)
