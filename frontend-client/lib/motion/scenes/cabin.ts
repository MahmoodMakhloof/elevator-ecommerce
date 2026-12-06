/**
 * «استوديو الكابينة» (11 s): each finish changes the cabin and the price at
 * once → order from a verified factory (40% deposit in escrow) → the floors
 * run from design to delivery. Still frame: final cabin, last floor.
 * Amber: the current floor (1).
 */
import { $, $$, EO, FADE, IN, OUT, el, floors, ic, num, priceHtml, type El, type Floors, type Locale, type SceneDef } from "../engine";

type P3 = [number, number];
/** Isometric cabin; walls, floors and lights are 3 groups each, one visible at a time. */
export function cabinSVG(cx: number, cy: number, S: number, id: string) {
  const P = (x: number, y: number, z: number): P3 => [cx + (x - y) * S * 0.866, cy + (x + y) * S * 0.5 - z * S].map((v) => +v.toFixed(1)) as P3;
  const poly = (pts: P3[], fill: string, extra = "") => `<polygon points="${pts.map((p) => p.join(",")).join(" ")}" fill="${fill}" ${extra}/>`;
  const line = (a: P3, b: P3, st: string, w = 1, extra = "") => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${st}" stroke-width="${w}" ${extra}/>`;
  const Hh = 1.5;
  const LW = [P(0, 0, 0), P(0, 1, 0), P(0, 1, Hh), P(0, 0, Hh)], RW = [P(0, 0, 0), P(1, 0, 0), P(1, 0, Hh), P(0, 0, Hh)], FL = [P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0)];
  const WALLS = [["#B9C3D1", "#D3DAE4", "#9AA6B8"], ["#7A4E33", "#94603F", "#5E3A25"], ["#17305A", "#22406F", "#3A5578"]];
  const FLOORS = [["#5B6678", "#46546B"], ["#ECE6DA", "#D3C8B4"], ["#1B2537", "#2E3B52"]];
  const LIGHTS = ["#EAF4FF", "#FFD49A", "#9CC7FF"];
  const walls = WALLS.map(([lc, rc, s], i) => `<g class="cw" data-i="${i}">${poly(LW, lc)}${poly(RW, rc)}
    ${[1 / 3, 2 / 3].map((k) => line(P(0, k, 0), P(0, k, Hh), s, 1.2) + line(P(k, 0, 0), P(k, 0, Hh), s, 1.2)).join("")}
    ${i === 2 ? poly([P(0.4, 0, 0.35), P(0.95, 0, 0.35), P(0.95, 0, 1.3), P(0.4, 0, 1.3)], "#3A5578", 'opacity=".55"') : ""}</g>`).join("");
  const fls = FLOORS.map(([f, s], i) => `<g class="cf" data-i="${i}">${poly(FL, f)}${line(P(0.5, 0, 0), P(0.5, 1, 0), s, 1)}${line(P(0, 0.5, 0), P(1, 0.5, 0), s, 1)}</g>`).join("");
  const fc = P(0.5, 0.5, 0);
  const lights = LIGHTS.map((L, i) => `<g class="cl" data-i="${i}"><defs><linearGradient id="${id}g${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${L}" stop-opacity=".7"/><stop offset=".55" stop-color="${L}" stop-opacity="0"/></linearGradient><radialGradient id="${id}r${i}"><stop offset="0" stop-color="${L}" stop-opacity=".55"/><stop offset="1" stop-color="${L}" stop-opacity="0"/></radialGradient></defs>
    ${poly(LW, `url(#${id}g${i})`)}${poly(RW, `url(#${id}g${i})`)}<ellipse cx="${fc[0]}" cy="${fc[1]}" rx="${S * 0.62}" ry="${S * 0.34}" fill="url(#${id}r${i})"/>
    <polyline points="${[P(0, 1, Hh - 0.05), P(0, 0, Hh - 0.05), P(1, 0, Hh - 0.05)].map((p) => p.join(",")).join(" ")}" fill="none" stroke="${L}" stroke-width="${i === 2 ? 3 : 5}" stroke-linecap="round"/></g>`).join("");
  const shell = `${line(P(0.1, 0, 0.55), P(0.9, 0, 0.55), "#E8ECF2", 3, 'stroke-linecap="round"')}${line(P(0, 0.15, 0.55), P(0, 0.85, 0.55), "#E8ECF2", 3, 'stroke-linecap="round"')}
    ${poly([P(0, 1, 0), P(0, 1, Hh), P(0, 1.08, Hh + 0.04), P(0, 1.08, -0.04)], "#0B1B3A")}${poly([P(1, 0, 0), P(1, 0, Hh), P(1.08, 0, Hh + 0.04), P(1.08, 0, -0.04)], "#0B1B3A")}
    <polyline points="${[P(0, 1, 0), P(1, 1, 0), P(1, 0, 0)].map((p) => p.join(",")).join(" ")}" fill="none" stroke="#0B1B3A" stroke-width="3" stroke-linejoin="round"/>
    <polyline points="${[P(0, 1.08, Hh + 0.04), P(0, 0, Hh + 0.04), P(1.08, 0, Hh + 0.04)].map((p) => p.join(",")).join(" ")}" fill="none" stroke="#0B1B3A" stroke-width="5" stroke-linejoin="round"/>`;
  return `<g>${walls}</g><g>${fls}</g><g>${lights}</g>${shell}`;
}

const T = {
  ar: {
    studio: "استوديو الكابينة",
    opts: [["الجدران", ["ستانلس", "خشب الجوز", "زجاج كحلي"]], ["الأرضية", ["جرانيت", "رخام فاتح", "جرانيت أسود"]], ["الإضاءة", ["باردة", "دافئة", "مخفية"]]] as Array<[string, string[]]>,
    estimate: "السعر التقديري",
    order: "اطلب من مصنع موثّق",
    factory: "مصنع الإتقان للكبائن",
    verified: "مصنع موثّق",
    deposit: `عربون ${num("40%")} في الضمان`,
    floors: ["التصميم", "العربون", "التصنيع", "الشحن", "الاستلام"],
  },
  en: {
    studio: "Cabin Studio",
    opts: [["Walls", ["Stainless", "Walnut", "Navy glass"]], ["Floor", ["Granite", "Light marble", "Black granite"]], ["Lighting", ["Cool", "Warm", "Hidden"]]] as Array<[string, string[]]>,
    estimate: "Estimated price",
    order: "Order from a verified factory",
    factory: "Itqan Cabin Works",
    verified: "Verified factory",
    deposit: `${num("40%")} deposit held in escrow`,
    floors: ["Design", "Deposit", "Making", "Shipping", "Delivery"],
  },
};
const SW = [["#D3DAE4", "#94603F", "#22406F"], ["#5B6678", "#ECE6DA", "#1B2537"], ["#EAF4FF", "#FFD49A", "#9CC7FF"]];
const STEPS: Array<[number, number, number]> = [[0, 1, 204900], [1, 1, 212100], [2, 1, 214900]];

export default function create(l: Locale): SceneDef {
  const t = T[l];
  const W = 560, H = 440;
  let cur: El, svg: El, opt: El, orows: El[], tick: El, obtn: El, order: El, F: Floors, dep: El;
  return {
    w: W,
    h: H,
    hold: 1600,
    build(st) {
      svg = el("div", "o0", `<svg width="300" height="420" viewBox="0 0 300 420">${cabinSVG(156, 262, 132, "cb")}</svg>`, st, 8, 10);
      opt = el("div", "card copt", `<div class="t12 faint" style="margin-bottom:4px">${t.studio}</div>
      ${t.opts.map((o, r) => `<div class="orow"><div class="row t13" style="justify-content:space-between"><span class="muted">${o[0]}</span><span class="w5 on">${o[1][0]}</span></div><div class="sws">${SW[r].map((cl) => `<i class="swc" style="background:${cl}"></i>`).join("")}<i class="swring"></i></div></div>`).join("")}
      <div class="t12 muted" style="margin-top:12px">${t.estimate}</div><div style="margin-bottom:12px">${priceHtml(l, 186400).replace('class="num"', 'class="num ctick"')}</div>
      <div class="sbtn" style="height:44px">${t.order}</div>`, st, 316, 36);
      orows = $$(".orow", opt);
      tick = $(".ctick", opt);
      obtn = $(".sbtn", opt);
      order = el("div", "card corder", `<div class="row" style="gap:8px"><div class="av" style="width:32px;height:32px">${ic("factory", 16)}</div><div><div class="t13 w5">${t.factory}</div><div class="vf">${ic("shield", 13)}${t.verified}</div></div></div>
      <div class="pill pill-act dep" style="margin:12px 0 4px;padding:6px 10px">${t.deposit}</div><div class="fwrap" style="margin-top:12px"></div>`, st, 316, 24);
      dep = $(".dep", order);
      cur = el("div", "cursor", null, st);
      F = floors($(".fwrap", order), t.floors, { v: true });
    },
    reset(st) {
      $$(".cw,.cf,.cl", st).forEach((g) => (g.style.opacity = g.dataset.i === "0" ? "1" : "0"));
      orows.forEach((r, i) => ($(".on", r).textContent = t.opts[i][1][0]));
      tick.textContent = "186,400";
      F.reset();
      cur._p = null;
    },
    async play(_st, c) {
      void c.a(svg, [{ opacity: 0, transform: "translateY(10px) scale(.98)" }, { opacity: 1, transform: "none" }], 450);
      await c.a(opt, IN(10), 350, { d: 120 });
      let p = 186400;
      for (const [row, idx, np] of STEPS) {
        await c.w(700);
        const r = orows[row], cls = [".cw", ".cf", ".cl"][row];
        const sws = $(".sws", r), sw = $$(".swc", r)[idx];
        await c.tap(cur, 316 + sws.offsetLeft + sw.offsetLeft + 14, 36 + sws.offsetTop + sw.offsetTop + 14, 450);
        void c.a($(".swring", r), [{ transform: "translateX(0)" }, { transform: `translateX(${40 * idx * c.sx}px)` }], 300);
        const lbl = $(".on", r);
        lbl.textContent = t.opts[row][1][idx];
        void c.a(lbl, IN(4), 200);
        $$(cls, svg).forEach((g) => {
          const on = +(g.dataset.i ?? 0) === idx, was = g.dataset.i === "0";
          if (on !== was) void c.a(g, on ? FADE : OUT, 450);
        });
        void c.a(tick, [{ transform: "translateY(0)" }, { transform: "translateY(-3px)" }, { transform: "translateY(0)" }], 300, { d: 150 });
        await c.count(tick, p, np, 600);
        p = np;
      }
      await c.w(700);
      await c.tap(cur, 316 + obtn.offsetLeft + obtn.offsetWidth / 2, 36 + obtn.offsetTop + 22);
      await c.press(obtn);
      c.untap(cur);
      void c.a(opt, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-8px)" }], 250);
      await c.a(order, IN(10), 350, { d: 150 });
      F.set(c, 0);
      for (const i of [1, 2, 3, 4]) {
        await c.w(i === 1 ? 600 : 850);
        F.set(c, i);
        if (i === 1) void c.a(dep, [{ transform: "scale(.96)" }, { transform: "scale(1.03)" }, { transform: "scale(1)" }], 300, { e: EO });
        if (i >= 3) void c.a(svg, [{ transform: "translateY(0)" }, { transform: "translateY(-4px)" }, { transform: "translateY(0)" }], 500);
      }
    },
  };
}
