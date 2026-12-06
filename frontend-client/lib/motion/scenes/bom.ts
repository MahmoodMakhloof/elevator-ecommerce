/**
 * «قائمة المواد وحاسبة الأسعار» (9 s): the building grows with the floors
 * slider → load and speed → «احسب المواد» → each floor's quantities pour into
 * the bill of materials → the estimated price range. Still frame: the list
 * and the range. No amber.
 */
import { $, $$, IN, el, ic, num, priceHtml, type El, type Locale, type SceneDef } from "../engine";

const T = {
  ar: {
    building: "بيانات المبنى",
    floors: "عدد الأدوار",
    load: "الحمولة",
    speed: "السرعة",
    kg: "كجم",
    ms: "م/ث",
    calc: "احسب المواد",
    list: `قائمة المواد · ${num(12)} دورًا · ${num(1000)} كجم`,
    rows: [["ماكينة جيرلس 1000 كجم", "×1"], ["لوحة تحكم 12 وقفة", "×1"], ["أبواب طوابق أوتوماتيك", "×12"], ["قضبان دليلية", "78 م"], ["حبال جر 10 مم", "6 × 52 م"], ["كابينة 1000 كجم مع ثقل الموازنة", "×1"]],
    range: "النطاق التقديري",
    tender: "انشر كمناقصة",
  },
  en: {
    building: "Building data",
    floors: "Floors",
    load: "Load",
    speed: "Speed",
    kg: "kg",
    ms: "m/s",
    calc: "Calculate materials",
    list: `Bill of materials · ${num(12)} floors · ${num(1000)} kg`,
    rows: [["Gearless machine 1000 kg", "×1"], ["Controller, 12 stops", "×1"], ["Automatic landing doors", "×12"], ["Guide rails", "78 m"], ["Traction ropes 10 mm", "6 × 52 m"], ["Cabin 1000 kg + counterweight", "×1"]],
    range: "Estimated range",
    tender: "Publish as a tender",
  },
};

export default function create(l: Locale): SceneDef {
  const t = T[l];
  const W = 560, H = 440, BASE = 404, FH = 26, MAXF = 12, TRACK = 250;
  const sl = (n: number) => (n - 2) / 18;
  let cur: El, bld: El, frs: El[], cab: El, inp: El, numEl: El, fill: El, th: El, segr: El[], calc: El, list: El, brows: El[], range: El, lo: El, hi: El, fx: El;
  return {
    w: W,
    h: H,
    hold: 1600,
    build(st) {
      bld = el("div", "bld", null, st, 40, 0, 120, H);
      frs = [];
      for (let i = 0; i < MAXF; i++) {
        const f = el("i", "fr", null, bld);
        f.style.top = `${BASE - (i + 1) * FH}px`;
        frs.push(f);
      }
      const shaft = el("i", "sh", null, bld);
      shaft.style.top = `${BASE - MAXF * FH}px`;
      shaft.style.height = `${MAXF * FH - 4}px`;
      cab = el("i", null, null, bld);
      cab.style.cssText = `position:absolute;left:50px;top:${BASE - FH + 1}px;width:20px;height:20px;border-radius:4px;background:#0B1B3A`;
      el("i", null, null, bld).style.cssText = `position:absolute;left:-12px;width:144px;top:${BASE}px;height:2px;background:#C9D1DE`;
      inp = el("div", "card binp", `<div class="row t12 faint" style="gap:6px">${ic("calc", 14)}${t.building}</div>
      <div class="row" style="justify-content:space-between;margin-top:12px"><span class="t13 muted">${t.floors}</span><b class="num t18 fn">4</b></div>
      <div class="slider"><i class="fill"></i><i class="th"></i></div>
      <div class="t13 muted" style="margin-top:16px">${t.load}</div><div class="segs"><span>${num(450)} ${t.kg}</span><span>${num(630)} ${t.kg}</span><span>${num(1000)} ${t.kg}</span><i class="segring"></i></div>
      <div class="t13 muted" style="margin-top:16px">${t.speed}</div><div class="segs"><span>${num("1.0")} ${t.ms}</span><span>${num("1.6")} ${t.ms}</span><i class="segring"></i></div>
      <div class="sbtn" style="margin-top:20px;height:44px">${t.calc}</div>`, st, 246, 36);
      numEl = $(".fn", inp);
      fill = $(".fill", inp);
      th = $(".th", inp);
      segr = $$(".segring", inp);
      calc = $(".sbtn", inp);
      $$(".segs", inp).forEach((s, i) => {
        const n = i ? 2 : 3;
        segr[i].style.width = `calc((100% - ${(n - 1) * 8}px)/${n})`;
      });
      list = el("div", "card blist", `<div class="row t12 faint" style="gap:6px;margin-bottom:4px">${ic("list", 14)}${t.list}</div>
      ${t.rows.map((r) => `<div class="bl"><span>${r[0]}</span><span class="q num">${r[1]}</span></div>`).join("")}
      <div class="t12 muted" style="margin-top:12px">${t.range}</div><div class="range"><i></i></div>
      <div class="row" style="justify-content:space-between">${priceHtml(l, 612000, "lo")}${priceHtml(l, 694000, "hi")}</div>
      <div class="sbtn ghost" style="margin-top:12px;height:44px">${t.tender}</div>`, st, 246, 36);
      brows = $$(".bl", list);
      range = $(".range i", list);
      lo = $(".lo b", list);
      hi = $(".hi b", list);
      fx = el("div", "fx", null, st);
      cur = el("div", "cursor", null, st);
    },
    reset() {
      cur._p = null;
      fx.innerHTML = "";
      numEl.textContent = "4";
      lo.textContent = "0";
      hi.textContent = "0";
      range.style.opacity = "0";
    },
    async play(_st, c) {
      const thX = (n: number) => `translateX(${c.sx * sl(n) * TRACK}px)`;
      fill.style.transform = `scaleX(${sl(4)})`;
      th.style.transform = thX(4);
      frs.forEach((f, i) => (f.style.opacity = i < 4 ? "1" : "0"));
      void c.a(bld, [{ opacity: 0 }, { opacity: 1 }], 400);
      await c.a(inp, IN(10), 350, { d: 100 });
      await c.w(300);
      /* floors 4 → 12: the building grows with the slider */
      const D = 1800;
      void c.a(fill, [{ transform: `scaleX(${sl(4)})` }, { transform: `scaleX(${sl(12)})` }], D, { e: "cubic-bezier(.4,0,.2,1)" });
      void c.a(th, [{ transform: thX(4) }, { transform: thX(12) }], D, { e: "cubic-bezier(.4,0,.2,1)" });
      void c.count(numEl, 4, 12, D);
      for (let i = 4; i < 12; i++) void c.a(frs[i], [{ opacity: 0, transform: "scaleY(.2)" }, { opacity: 1, transform: "scaleY(1)" }], 260, { d: (i - 4) * (D / 8) });
      await c.w(D + 200);
      await c.a(segr[0], [{ transform: "translateX(0)" }, { transform: `translateX(${(c.sx * 2 * ((TRACK - 16) / 3 + 8)).toFixed(1)}px)` }], 300);
      void c.a(cab, [{ transform: "translateY(0)" }, { transform: `translateY(${-11 * FH}px)` }], 900, { e: "cubic-bezier(.45,0,.25,1)" });
      await c.w(500);
      await c.tap(cur, 246 + calc.offsetLeft + calc.offsetWidth / 2, 36 + calc.offsetTop + 22);
      await c.press(calc);
      c.untap(cur);
      void c.a(inp, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-8px)" }], 250);
      await c.a(list, IN(10), 300, { d: 120 });
      /* each floor's quantities pour into the list */
      for (let i = 0; i < brows.length; i++) {
        if (!c.still) {
          const d = el("i", null, null, fx);
          d.style.cssText = "width:7px;height:7px;margin:-3.5px 0 0 -3.5px;border-radius:50%;background:#0A6FD8";
          void c.fly(d, [100, BASE - (11 - i * 2) * FH], [300, 82 + i * 34], 500, { fade: true, bend: -0.15 }).then(() => d.remove());
        }
        void c.a(brows[i], [{ opacity: 0, transform: `translateX(${8 * c.sx}px)` }, { opacity: 1, transform: "none" }], 300, { d: 380 });
        await c.w(170);
      }
      await c.w(500);
      void c.a(range, [{ opacity: 0, transform: "scaleX(.2)" }, { opacity: 1, transform: "scaleX(1)" }], 700);
      void c.count(lo, 0, 612000, 700);
      await c.count(hi, 0, 694000, 700);
    },
  };
}
