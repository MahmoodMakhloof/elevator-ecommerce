/**
 * Motion engine of the feature scenes (approved prototype design/showcase,
 * owner sign-off 2026-12-06). Plain DOM + Web Animations API, no dependency.
 *
 * A scene is { w, h, hold, build(stage), reset(stage, c), play(stage, c) }
 * drawn on a fixed-size stage that the wrapper scales to its width. `c` is
 * the run context: every wait/animation resolves only while the run is
 * alive, so stopping a scene (offscreen, hidden tab) simply drops it.
 * In "still" mode (prefers-reduced-motion) every animation takes 0 ms and
 * loops are skipped: play() ends on the scene's final key frame.
 *
 * Only transform and opacity are animated (exception: the route line).
 */
import { MARK_SHAFTS, MARK_VIEWBOX, MARK_WINGS } from "@/components/brand/montra-glyphs";
import { MOTION_CSS } from "./css";

export type Locale = "ar" | "en";
export type Pt = [number, number];
export type Kf = Keyframe[];

/** Elements carry a few scene-private fields (cursor position, distance…). */
export type El = HTMLElement & { _p?: Pt | null; _d?: number; _xy?: Pt; _y?: number };

export interface AnimOpts {
  d?: number;
  e?: string;
  it?: number;
  dir?: PlaybackDirection;
}

export interface Ctx {
  still: boolean;
  dead: boolean;
  /** +1 in LTR, -1 in RTL: the reading direction of horizontal moves. */
  sx: number;
  timers: number[];
  w(ms: number): Promise<void>;
  a(e: Element | null | undefined, kf: Kf, ms: number, o?: AnimOpts): Promise<void>;
  loop(e: Element | null | undefined, kf: Kf, ms: number, o?: AnimOpts): void;
  count(e: Element, from: number, to: number, ms: number, f?: (n: number) => string): Promise<void>;
  fly(e: Element, p0: Pt, p1: Pt, ms: number, o?: { bend?: number; s0?: number; s1?: number; fade?: boolean; keep?: boolean; e?: string; d?: number }): Promise<void>;
  tap(cur: El, x: number, y: number, ms?: number): Promise<void>;
  untap(cur: El): void;
  press(e: Element): Promise<void>;
  confetti(fx: HTMLElement, x: number, y: number, n?: number): void;
}

export interface SceneDef {
  w: number;
  h: number;
  /** Pause on the final frame before the loop restarts (ms). */
  hold?: number;
  /** Plays once and stays on its last frame (no loop), e.g. counters. */
  once?: boolean;
  build(st: HTMLElement): void;
  reset(st: HTMLElement, c: Ctx): void;
  play(st: HTMLElement, c: Ctx): Promise<void>;
}

/* ---------- tokens ---------- */
export const E = "cubic-bezier(.2,.8,.2,1)";
export const EO = "cubic-bezier(.34,1.56,.64,1)";
export const EP = "cubic-bezier(.45,0,.25,1)";
export const IN = (dy = 8): Kf => [
  { opacity: 0, transform: `translateY(${dy}px)` },
  { opacity: 1, transform: "none" },
];
export const OUT: Kf = [{ opacity: 1 }, { opacity: 0 }];
export const FADE: Kf = [{ opacity: 0 }, { opacity: 1 }];

/* ---------- DOM helpers ---------- */
export const $ = <T extends Element = El>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
export const $$ = <T extends Element = El>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
export function el(tag: string, cls: string | null, html: string | null, parent?: Element | null, x?: number, y?: number, w?: number, h?: number): El {
  const e = document.createElement(tag) as El;
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  if (x != null) {
    e.style.left = `${x}px`;
    e.style.top = `${y ?? 0}px`;
  }
  if (w != null) e.style.width = `${w}px`;
  if (h != null) e.style.height = `${h}px`;
  if (parent) parent.appendChild(e);
  return e;
}
export const svgEl = (tag: string) => document.createElementNS("http://www.w3.org/2000/svg", tag);
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
export const shuffle = <T>(a: T[]) => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

/* ---------- copy helpers (Latin digits everywhere, premium rule 6) ---------- */
export const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
export const num = (v: string | number) => `<span class="num">${v}</span>`;
export const currency = (l: Locale) => (l === "ar" ? "ج.م" : "EGP");
export const priceHtml = (l: Locale, n: number, cls = "") =>
  `<span class="price ${cls}"><b class="num">${fmt(n)}</b><small>${currency(l)}</small></span>`;

/* Lucide icons (ISC licence), stroke 1.75 */
export const IP: Record<string, string> = {
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  factory: '<path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M17 18h1"/><path d="M12 18h1"/><path d="M7 18h1"/>',
  building: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/>',
  pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  list: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
  calc: '<rect width="16" height="20" x="4" y="2" rx="2"/><line x1="8" x2="16" y1="6" y2="6"/><line x1="16" x2="16" y1="14" y2="18"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/>',
  sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
  msg: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  rotate: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
};
export const ic = (n: string, s = 20, sw = 1.75) =>
  `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IP[n] ?? ""}</svg>`;
export const starIc = (s = 13) => `<svg class="ic star" width="${s}" height="${s}" viewBox="0 0 24 24" stroke="none" aria-hidden="true">${IP.star}</svg>`;
export const rating = (r: number, n?: number) =>
  `<span class="rt">${starIc(13)}<span class="num">${r}</span>${n ? `<span class="num faint">(${n})</span>` : ""}</span>`;

export const logoSvg = () =>
  `<svg viewBox="${MARK_VIEWBOX}" aria-hidden="true"><path fill="#0A7BE8" d="${MARK_WINGS}"/><path fill="#0A3F8F" d="${MARK_SHAFTS}"/></svg>`;

/* flat part illustrations (identity palette, stroke 1.5, no faces) */
export const sheaveSVG = (s = 72) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="28" fill="#C9D1DE"/><circle cx="36" cy="36" r="28" fill="none" stroke="#0B1B3A" stroke-width="1.5"/><circle cx="36" cy="36" r="22" fill="none" stroke="#46546B" stroke-width="1.5" stroke-dasharray="3 3"/><circle cx="36" cy="36" r="16" fill="#E7F0FB" stroke="#0B1B3A" stroke-width="1.5"/><circle cx="36" cy="36" r="6" fill="#0B1B3A"/><path d="M36 20v-6M36 58v-6M20 36h-6M58 36h-6" stroke="#0B1B3A" stroke-width="1.5"/></svg>`;
export const panelSVG = (s = 64) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 64 64" aria-hidden="true"><rect x="14" y="6" width="36" height="52" rx="4" fill="#E7F0FB" stroke="#0B1B3A" stroke-width="1.5"/><rect x="20" y="12" width="24" height="10" rx="2" fill="#0B1B3A"/><circle cx="26" cy="32" r="3" fill="#0A6FD8"/><circle cx="38" cy="32" r="3" fill="#C9D1DE"/><circle cx="26" cy="42" r="3" fill="#C9D1DE"/><circle cx="38" cy="42" r="3" fill="#C9D1DE"/><path d="M22 50h20" stroke="#46546B" stroke-width="1.5"/></svg>`;
export const motorSVG = (s = 64) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 64 64" aria-hidden="true"><rect x="8" y="20" width="30" height="26" rx="4" fill="#C9D1DE" stroke="#0B1B3A" stroke-width="1.5"/><path d="M14 20v26M20 20v26M26 20v26M32 20v26" stroke="#46546B" stroke-width="1"/><circle cx="46" cy="33" r="12" fill="#E7F0FB" stroke="#0B1B3A" stroke-width="1.5"/><circle cx="46" cy="33" r="4" fill="#0B1B3A"/><path d="M10 50h44" stroke="#0B1B3A" stroke-width="1.5"/></svg>`;

/* ---------- curves ---------- */
export function curvePoint(p0: Pt, p1: Pt, b: number, t: number): Pt {
  const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, dx = p1[0] - p0[0], dy = p1[1] - p0[1];
  const cx = mx - dy * b, cy = my + dx * b, u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * cx + t * t * p1[0], u * u * p0[1] + 2 * u * t * cy + t * t * p1[1]];
}
export function curvePath(p0: Pt, p1: Pt, b: number) {
  const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, dx = p1[0] - p0[0], dy = p1[1] - p0[1];
  return `M${p0[0]} ${p0[1]} Q${(mx - dy * b).toFixed(1)} ${(my + dx * b).toFixed(1)} ${p1[0]} ${p1[1]}`;
}
/** Centre of `e` in the coordinates of `root` (read once per tap; never inside a frame loop). */
export function rel(e: HTMLElement, root: HTMLElement): Pt {
  let x = 0, y = 0;
  let n: HTMLElement | null = e;
  while (n && n !== root) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return [x + e.offsetWidth / 2, y + e.offsetHeight / 2];
}
export async function tapOn(c: Ctx, cur: El, e: HTMLElement, root: HTMLElement) {
  const p = rel(e, root);
  await c.tap(cur, p[0], p[1]);
  await c.press(e);
}

/* ---------- run context ---------- */
const hang = () => new Promise<void>(() => undefined);
export function makeCtx(still: boolean, rtl: boolean): Ctx {
  const c: Ctx = {
    still,
    dead: false,
    sx: rtl ? -1 : 1,
    timers: [],
    w: (ms) =>
      c.still
        ? Promise.resolve()
        : new Promise((res) => {
            c.timers.push(window.setTimeout(() => !c.dead && res(), ms));
          }),
    a(e, kf, ms, o = {}) {
      if (!e) return Promise.resolve();
      const an = e.animate(kf, {
        duration: c.still ? 0 : ms,
        delay: c.still ? 0 : o.d ?? 0,
        easing: o.e ?? E,
        fill: "both",
        iterations: c.still ? 1 : o.it ?? 1,
        direction: o.dir ?? "normal",
      });
      return an.finished.then(() => (c.dead ? hang() : undefined), hang);
    },
    loop(e, kf, ms, o = {}) {
      if (c.still || !e) return;
      e.animate(kf, { duration: ms, delay: o.d ?? 0, easing: o.e ?? "linear", iterations: Infinity });
    },
    count(e, from, to, ms, f = fmt) {
      if (c.still || !ms) {
        e.textContent = f(to);
        return Promise.resolve();
      }
      return new Promise((res) => {
        const t0 = performance.now();
        const step = (t: number) => {
          if (c.dead) return;
          const k = Math.min(1, (t - t0) / ms);
          e.textContent = f(from + (to - from) * (1 - Math.pow(1 - k, 3)));
          if (k < 1) requestAnimationFrame(step);
          else res();
        };
        requestAnimationFrame(step);
      });
    },
    fly(e, p0, p1, ms, o = {}) {
      const b = o.bend ?? 0.2, s0 = o.s0 ?? 1, s1 = o.s1 ?? 1, N = 16, kf: Keyframe[] = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, [x, y] = curvePoint(p0, p1, b, t);
        const f: Keyframe = { offset: t, transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(s0 + (s1 - s0) * t).toFixed(3)})` };
        if (o.fade) f.opacity = t < 0.12 ? t / 0.12 : t > 0.88 && !o.keep ? (1 - t) / 0.12 : 1;
        kf.push(f);
      }
      return c.a(e, kf, ms, { e: o.e ?? EP, d: o.d });
    },
    /* simulated finger: moves to (x,y) in the stage, then presses */
    async tap(cur, x, y, ms = 550) {
      if (c.still) return;
      const f = cur._p ?? [x + 70, y + 90];
      await c.a(cur, [{ opacity: cur._p ? 1 : 0, transform: `translate(${f[0]}px,${f[1]}px)` }, { opacity: 1, transform: `translate(${x}px,${y}px)` }], ms);
      cur._p = [x, y];
      await c.a(cur, [
        { opacity: 1, transform: `translate(${x}px,${y}px) scale(1)` },
        { opacity: 1, transform: `translate(${x}px,${y}px) scale(.65)` },
        { opacity: 1, transform: `translate(${x}px,${y}px) scale(1)` },
      ], 220);
    },
    untap(cur) {
      if (!cur._p || c.still) return;
      const p = cur._p;
      cur._p = null;
      void c.a(cur, [{ opacity: 1, transform: `translate(${p[0]}px,${p[1]}px)` }, { opacity: 0, transform: `translate(${p[0] + 20}px,${p[1] + 30}px)` }], 300);
    },
    press: (e) => c.a(e, [{ transform: "scale(1)" }, { transform: "scale(.96)" }, { transform: "scale(1)" }], 220),
    /* celebration at the award: identity blues and ink only (amber stays for the winner) */
    confetti(fx, x, y, n = 24) {
      if (c.still) return;
      const C = ["#0A6FD8", "#3B8EEA", "#0B1B3A", "#AFC0D8"];
      for (let i = 0; i < n; i++) {
        const p = el("i", null, null, fx);
        p.style.cssText = `width:${rnd(5, 8)}px;height:${rnd(8, 12)}px;border-radius:2px;background:${C[i % C.length]}`;
        const a = rnd(-Math.PI * 0.95, -Math.PI * 0.05), d = rnd(50, 130), dx = Math.cos(a) * d, dy = Math.sin(a) * d;
        void c
          .a(p, [
            { transform: `translate(${x}px,${y}px) rotate(0)`, opacity: 1 },
            { transform: `translate(${x + dx * 0.8}px,${y + dy}px) rotate(${rnd(-200, 200)}deg)`, opacity: 1, offset: 0.55 },
            { transform: `translate(${x + dx}px,${y + dy + 70}px) rotate(${rnd(-360, 360)}deg)`, opacity: 0 },
          ], rnd(1100, 1500), { e: "cubic-bezier(.2,.7,.4,1)" })
          .then(() => p.remove());
      }
    },
  };
  return c;
}

/* ---------- floor indicator (Montra signature): glow travels to the new floor in 300 ms ---------- */
export interface Floors {
  box: El;
  set(c: Ctx, i: number): void;
  reset(): void;
}
export function floors(parent: Element, labels: string[], o: { x?: number; y?: number; w?: number; v?: boolean } = {}): Floors {
  const box = el("div", `floors${o.v ? " v" : ""}`, null, parent, o.x, o.y);
  if (o.x == null) box.style.position = "relative";
  if (o.w && !o.v) box.style.width = `${o.w}px`;
  const items = labels.map((l, i) => el("div", "fl", `<b class="num">${i + 1}</b><span>${l}</span>`, box));
  if (o.w && !o.v) items.forEach((it) => (it.style.width = `${o.w! / labels.length}px`));
  const glow = el("div", "fglow", null, box);
  const pos = (i: number): Pt => {
    const b = items[i].querySelector("b") as HTMLElement;
    return [b.offsetLeft + items[i].offsetLeft, b.offsetTop + items[i].offsetTop];
  };
  let cur = -1;
  return {
    box,
    set(c, i) {
      items.forEach((it, k) => (it.className = `fl${k < i ? " done" : k === i ? " cur" : ""}`));
      const p = pos(i);
      glow.classList.add("on");
      if (cur < 0 || c.still) {
        glow.getAnimations().forEach((a) => a.cancel());
        glow.style.transform = `translate(${p[0]}px,${p[1]}px)`;
      } else {
        const q = pos(cur);
        void c.a(glow, [{ transform: `translate(${q[0]}px,${q[1]}px)` }, { transform: `translate(${p[0]}px,${p[1]}px)` }], 300);
      }
      cur = i;
    },
    reset() {
      cur = -1;
      items.forEach((it) => (it.className = "fl"));
      glow.classList.remove("on");
      glow.getAnimations().forEach((a) => a.cancel());
    },
  };
}

/* ---------- mounting ---------- */
let cssDone = false;
export function injectCss() {
  if (cssDone || typeof document === "undefined") return;
  cssDone = true;
  if (document.getElementById("mx-css")) return;
  const s = document.createElement("style");
  s.id = "mx-css";
  s.textContent = MOTION_CSS;
  document.head.appendChild(s);
}

export interface SceneHandle {
  start(): void;
  stop(): void;
  replay(): void;
  setStill(v: boolean): void;
  destroy(): void;
}

/**
 * Builds `def` on a stage inside `wrap` (scaled to the wrapper's width) and
 * returns its controls. Nothing runs until start(). `onEnd` fires when a
 * still or `once` scene reaches its final frame.
 */
export function mountScene(wrap: HTMLElement, def: SceneDef, opts: { still: boolean; rtl: boolean; onEnd?: () => void }): SceneHandle {
  injectCss();
  const stage = el("div", "mx-stage", null, null);
  stage.style.width = `${def.w}px`;
  stage.style.height = `${def.h}px`;
  stage.dir = opts.rtl ? "rtl" : "ltr";
  stage.setAttribute("aria-hidden", "true");
  wrap.prepend(stage);
  def.build(stage);
  const fit = () => {
    const k = wrap.clientWidth / def.w;
    if (k > 0) stage.style.transform = `scale(${k})`;
  };
  const ro = new ResizeObserver(fit);
  ro.observe(wrap);
  fit();

  let c: Ctx | null = null;
  let still = opts.still;
  const cancelAll = () => stage.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  const run = async (ctx: Ctx) => {
    stage.style.opacity = "";
    if (ctx.still) {
      def.reset(stage, ctx);
      await def.play(stage, ctx);
      opts.onEnd?.();
      return;
    }
    while (!ctx.dead) {
      def.reset(stage, ctx);
      await ctx.a(stage, FADE, 300);
      await def.play(stage, ctx);
      if (def.once) {
        opts.onEnd?.();
        return;
      }
      await ctx.w(def.hold ?? 1400);
      await ctx.a(stage, OUT, 400);
      stage.style.opacity = "0";
      cancelAll();
    }
  };
  const stop = () => {
    if (!c) return;
    c.dead = true;
    c.timers.forEach((t) => window.clearTimeout(t));
    c = null;
    cancelAll();
  };
  const start = () => {
    if (c) return;
    c = makeCtx(still, opts.rtl);
    void run(c);
  };
  return {
    start,
    stop,
    replay() {
      stop();
      start();
    },
    setStill(v) {
      still = v;
      if (c) {
        stop();
        start();
      }
    },
    destroy() {
      stop();
      ro.disconnect();
      stage.remove();
    },
  };
}
