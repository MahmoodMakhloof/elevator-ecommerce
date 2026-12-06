/**
 * «الفنيون والشركات» (10 s): urgent pulse at the building → the radius lights
 * the verified technicians inside it → visit-fee offers arrive → the customer
 * picks the nearest; the route draws and the technician is on the way.
 * Still frame: route drawn, chosen offer highlighted. Amber: urgent pill +
 * its pulse (1 concept, 2 elements).
 */
import { $, $$, EO, FADE, IN, el, ic, num, priceHtml, rating, type El, type Locale, type SceneDef } from "../engine";

const T = {
  ar: {
    radius: `نطاق ${num(3)} كم`,
    urgent: "عاجل · المصعد متوقف",
    onWay: `الفني في الطريق · يصل خلال ${num(20)} دقيقة`,
    offersTitle: "عروض الزيارة",
    within: "خلال دقيقتين",
    fee: "رسوم الزيارة",
    meta: (km: string, min: string) => `· ${num(km)} كم · ${num(min)} د`,
    off: [["ك", "كريم س."], ["ش", "شركة المدار للصيانة"], ["س", "سامي ع."]],
  },
  en: {
    radius: `${num(3)} km radius`,
    urgent: "Urgent · lift stopped",
    onWay: `Technician on the way · ${num(20)} min`,
    offersTitle: "Visit offers",
    within: "within 2 minutes",
    fee: "Visit fee",
    meta: (km: string, min: string) => `· ${num(km)} km · ${num(min)} min`,
    off: [["K", "Karim S."], ["M", "Madar Maintenance"], ["S", "Sami A."]],
  },
};
const OFF: Array<[number, string, string, number]> = [[4.9, "1.8", "20", 250], [4.8, "2.4", "35", 300], [4.6, "3.1", "45", 200]];

export default function create(l: Locale): SceneDef {
  const t = T[l];
  const W = 560, H = 440, B: [number, number] = [400, 176], R = 140;
  const TP: Array<[number, number]> = [[-96, -40], [80, -102], [112, 52], [-48, 100], [30, -64], [-170, -86], [130, 128], [64, 34]];
  const ROUTE: Array<[number, number]> = [[480, 74], [480, 136], [400, 136], [400, 176]];
  let cur: El, pins: El[], bp: El, urings: El[], radius: El, rlabel: El, sheet: El, orows: El[], route: SVGPolylineElement, rlen: number, mover: El, status: El, upill: El, fx: El;
  return {
    w: W,
    h: H,
    hold: 1600,
    build(st) {
      el("div", null, `<svg width="528" height="408" viewBox="0 0 528 408"><rect width="528" height="408" rx="16" fill="#F6F8FB"/>
      ${[44, 120, 240, 340].map((y) => `<line x1="0" y1="${y}" x2="528" y2="${y}" stroke="#fff" stroke-width="12"/>`).join("")}
      ${[114, 234, 384, 464].map((x) => `<line x1="${x}" y1="0" x2="${x}" y2="408" stroke="#fff" stroke-width="12"/>`).join("")}
      ${[[130, 60, 90, 46], [250, 60, 120, 46], [400, 60, 50, 46], [250, 136, 120, 90], [130, 256, 90, 70], [400, 256, 50, 70], [130, 136, 90, 90], [480, 256, 40, 70]].map((r) => `<rect x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}" rx="6" fill="#EBEFF5"/>`).join("")}
      <path d="M0 380 Q140 350 260 392 T528 372" stroke="#DCE8F7" stroke-width="10" fill="none"/></svg>`, st, 16, 16);
      radius = el("div", "o0", `<svg width="${R * 2}" height="${R * 2}"><circle cx="${R}" cy="${R}" r="${R - 1}" fill="rgba(10,111,216,.05)" stroke="#0A6FD8" stroke-opacity=".5" stroke-width="1.5" stroke-dasharray="5 5"/></svg>`, st, B[0] - R, B[1] - R);
      rlabel = el("div", "pill pill-act o0", t.radius, st, B[0] + R - 64, B[1] + R - 8);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("width", String(W));
      svg.setAttribute("height", String(H));
      (svg as unknown as HTMLElement).style.cssText = "left:0;top:0";
      svg.innerHTML = `<polyline points="${ROUTE.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#0A6FD8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
      st.appendChild(svg);
      route = svg.firstChild as SVGPolylineElement;
      rlen = ROUTE.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - ROUTE[i][0], p[1] - ROUTE[i][1]), 0);
      route.style.strokeDasharray = String(rlen);
      route.style.strokeDashoffset = String(rlen);
      urings = [0, 1].map(() => el("div", "uring", null, st, B[0], B[1]));
      pins = TP.map(([dx, dy]) => {
        const x = B[0] + dx, y = B[1] + dy;
        const p = el("div", "tpin", `<div class="p">${ic("wrench", 14, 2)}</div><div class="on"><div class="p">${ic("wrench", 14, 2)}</div></div>`, st, x, y);
        p._d = Math.hypot(dx, dy);
        p._xy = [x, y - 16];
        return p;
      });
      bp = el("div", "bpin", ic("building", 22), st, B[0], B[1]);
      mover = el("div", "o0", `<div style="width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:#0A6FD8;box-shadow:0 0 0 4px rgba(10,111,216,.2),0 0 0 2px #fff inset"></div>`, st, 0, 0);
      upill = el("div", "pill pill-sig o0", `${ic("zap", 13, 2)}${t.urgent}`, st, 32, 32);
      status = el("div", "pill pill-act tstatus", `${ic("route", 13)}${t.onWay}`, st, 330, 392);
      sheet = el("div", "card tsheet", `<div class="row t13" style="justify-content:space-between;height:32px"><span class="w5">${t.offersTitle}</span><span class="faint t12">${t.within}</span></div>
      ${OFF.map((o, i) => `<div class="toffer"><i class="hl"></i><div class="av" style="width:32px;height:32px;font-size:14px">${t.off[i][0]}</div><div class="grow"><div class="t13 w5" style="line-height:1.3">${t.off[i][1]}</div><div class="t12 muted row" style="gap:6px">${rating(o[0])}<span>${t.meta(o[1], o[2])}</span></div></div><div style="line-height:1.25"><div class="t12 faint">${t.fee}</div>${priceHtml(l, o[3])}</div></div>`).join("")}`, st, 16, 212);
      orows = $$(".toffer", sheet);
      fx = el("div", "fx", null, st);
      cur = el("div", "cursor", null, st);
    },
    reset() {
      fx.innerHTML = "";
      cur._p = null;
    },
    async play(_st, c) {
      void c.a(bp, [{ opacity: 0, transform: "scale(.5)" }, { opacity: 1, transform: "scale(1)" }], 350, { e: EO });
      await c.a(upill, IN(-6), 300, { d: 150 });
      if (!c.still) urings.forEach((u, i) => void c.a(u, [{ opacity: 0.9, transform: "scale(1)" }, { opacity: 0, transform: "scale(2.6)" }], 1300, { it: 4, d: i * 650, e: "cubic-bezier(.1,.6,.3,1)" }));
      await c.w(400);
      await c.a(radius, [{ opacity: 0, transform: "scale(.3)" }, { opacity: 1, transform: "scale(1)" }], 600);
      void c.a(rlabel, FADE, 250);
      pins.forEach((p) => {
        void c.a(p, [{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], 250);
        if ((p._d ?? 0) < R) void c.a($(".on", p), [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1.15)" }, { opacity: 1, transform: "scale(1)" }], 380, { d: 150 + (p._d ?? 0) * 5, e: EO });
      });
      await c.w(1100);
      /* three in-range providers answer */
      if (!c.still)
        [1, 0, 3].forEach((pi, k) => {
          const d = el("i", "pdot", null, fx);
          d.style.cssText = "width:7px;height:7px;margin:-3.5px 0 0 -3.5px;border-radius:50%;background:#0A6FD8";
          void c.fly(d, pins[pi]._xy!, B, 600, { d: k * 180, fade: true, bend: 0.15 }).then(() => d.remove());
        });
      await c.w(500);
      await c.a(sheet, [{ transform: "translateY(240px)", opacity: 0 }, { transform: "none", opacity: 1 }], 400);
      for (const r of orows) {
        void c.a(r, IN(8), 300);
        await c.w(220);
      }
      await c.w(1100);
      /* choose the nearest: route draws, provider travels */
      await c.tap(cur, 16 + 150, 212 + orows[0].offsetTop + 28);
      c.untap(cur);
      void c.a($(".hl", orows[0]), FADE, 250);
      await c.a(orows[0], [{ transform: "scale(1)" }, { transform: "scale(.98)" }, { transform: "scale(1)" }], 220);
      const seg = ROUTE.slice(1).map((p, i) => Math.hypot(p[0] - ROUTE[i][0], p[1] - ROUTE[i][1]));
      let acc = 0;
      const kf = ROUTE.map((p, i) => {
        if (i) acc += seg[i - 1];
        return { offset: acc / rlen, transform: `translate(${p[0]}px,${p[1]}px)` };
      });
      void c.a(route, [{ strokeDashoffset: rlen }, { strokeDashoffset: 0 }], 1400, { e: "linear" });
      void c.a(mover, [{ opacity: 0 }, { opacity: 1 }], 200);
      await c.a(mover.firstChild as Element, kf, 1400, { e: "linear" });
      await c.a(status, IN(6), 300);
    },
  };
}
