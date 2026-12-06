/**
 * «السوق المفتوح» (10 s): photo + voice note → the request collapses into the
 * buyer's pin and radiates to the traders of the area → offers land live →
 * re-sorted by price → «أقل سعر». Still frame: offers sorted, badge shown.
 * Amber: the «new offers» pill (1).
 */
import { $, $$, EO, EP, IN, el, ic, priceHtml, rating, sheaveSVG, type El, type Locale, type SceneDef } from "../engine";

const T = {
  ar: {
    reqLabel: "طلب قطعة",
    part: "بكرة جر 240 مم",
    send: "أرسل لتجار القاهرة",
    reached: '<span class="num">0</span> تاجرًا في القاهرة وصلهم طلبك',
    newOffers: '<span class="num">0</span> عروض جديدة',
    lowest: "أقل سعر",
    off: [["مؤسسة الرواد", 4.8, 112, 2350], ["المصاعد الحديثة", 4.9, 87, 1980], ["الصفوة للتجارة", 4.6, 40, 2600], ["مخازن الشرق", 4.7, 63, 2150]] as Array<[string, number, number, number]>,
  },
  en: {
    reqLabel: "Part request",
    part: "Traction sheave 240 mm",
    send: "Send to Cairo traders",
    reached: 'Reached <span class="num">0</span> traders in Cairo',
    newOffers: '<span class="num">0</span> new offers',
    lowest: "Lowest price",
    off: [["Pioneers Trading", 4.8, 112, 2350], ["Modern Lifts Store", 4.9, 87, 1980], ["Safwa Supplies", 4.6, 40, 2600], ["East Depots", 4.7, 63, 2150]] as Array<[string, number, number, number]>,
  },
};

export default function create(l: Locale): SceneDef {
  const t = T[l];
  const W = 560, H = 440, PIN: [number, number] = [404, 236], SLOT = 68, OY = 72;
  let cur: El, comp: El, photo: El, flash: El, bars: El[], send: El, pin: El, rings: El[], trs: El[], cntPill: El, cnt: El, offPill: El, offN: El, offers: El[], badge: El;
  return {
    w: W,
    h: H,
    hold: 1600,
    build(st) {
      el("div", "mmap", null, st, 256, 16, 288, 408);
      trs = [];
      for (let i = 0; i < 18; i++) {
        const a = i * 2.399 + 0.4, d = 44 + ((i * 53) % 100);
        let x = PIN[0] + Math.cos(a) * d, y = PIN[1] + Math.sin(a) * d * 1.15;
        x = Math.max(272, Math.min(528, x));
        y = Math.max(72, Math.min(410, y));
        const tr = el("div", "mtr", '<i class="on"></i>', st, Math.round(x), Math.round(y));
        tr._d = Math.hypot(x - PIN[0], y - PIN[1]);
        trs.push(tr);
      }
      rings = [0, 1, 2].map(() => el("div", "mring", null, st, PIN[0], PIN[1]));
      pin = el("div", "mpin", ic("pin", 20), st, PIN[0], PIN[1]);
      cntPill = el("div", "pill pill-act", `${ic("send", 13)}${t.reached}`, st, 280, 30);
      cnt = $(".num", cntPill);
      comp = el("div", "card mcomp", `<div class="row t12 faint" style="margin-bottom:8px;gap:6px">${ic("camera", 14)}${t.reqLabel}</div>
      <div class="mphoto"><span class="sv">${sheaveSVG(76)}</span><i class="mflash"></i></div>
      <div class="row" style="gap:4px;margin-top:8px"><span style="color:var(--act)">${ic("mic", 16)}</span><div class="wave">${"<i></i>".repeat(20)}</div></div>
      <div class="t13 w5" style="margin:4px 0 8px">${t.part}</div><div class="sbtn" style="font-size:13px">${t.send}</div>`, st, 360, 64);
      photo = $(".sv", comp);
      flash = $(".mflash", comp);
      bars = $$(".wave i", comp);
      send = $(".sbtn", comp);
      bars.forEach((b, i) => (b.style.transform = `scaleY(${(0.3 + 0.6 * Math.abs(Math.sin(i * 1.7))).toFixed(2)})`));
      offPill = el("div", "pill pill-sig", t.newOffers, st, 16, 32);
      offN = $(".num", offPill);
      offers = t.off.map((o, i) => el("div", "card moffer", `<div class="av">${o[0][0]}</div><div class="grow"><div class="nm">${o[0]}</div>${rating(o[1], o[2])}</div><div class="pr">${priceHtml(l, o[3])}</div>`, st, 16, OY + i * SLOT, 236, 60));
      badge = el("div", "pill pill-ok mbadge", `${ic("check", 12)}${t.lowest}`, st, l === "ar" ? 28 : 150, OY - 10);
      cur = el("div", "cursor", null, st);
    },
    reset() {
      cur._p = null;
      cnt.textContent = "0";
      offN.textContent = "0";
      offPill.style.opacity = "0";
      cntPill.style.opacity = "0";
    },
    async play(_st, c) {
      await c.a(comp, IN(10), 350);
      await c.w(250);
      void c.a(flash, [{ opacity: 0 }, { opacity: 0.9 }, { opacity: 0 }], 320);
      await c.a(photo, [{ transform: "scale(.85)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], 320, { e: EO });
      await c.w(200);
      await c.tap(cur, 360 + 90, 64 + 150);
      bars.forEach((b, i) => void c.a(b, [{ transform: "scaleY(.25)" }, { transform: "scaleY(1)" }, { transform: "scaleY(.25)" }], 420, { it: 3, d: i * 35 }));
      await c.w(1500);
      await c.tap(cur, 360 + send.offsetLeft + send.offsetWidth / 2, 64 + send.offsetTop + 20);
      await c.press(send);
      c.untap(cur);
      /* the request collapses into the buyer's pin, then radiates */
      const cx = 360 + 90, cy = 64 + 135;
      void c.a(comp, [{ transform: "none", opacity: 1 }, { transform: `translate(${PIN[0] - cx}px,${PIN[1] - cy}px) scale(.12)`, opacity: 0 }], 480, { e: EP });
      await c.w(300);
      await c.a(pin, [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, transform: "scale(1)" }], 320, { e: EO });
      void c.a(cntPill, IN(-6), 300);
      if (!c.still) rings.forEach((r, i) => void c.a(r, [{ opacity: 0.9, transform: "scale(1)" }, { opacity: 0, transform: "scale(7)" }], 1700, { d: i * 420, e: "cubic-bezier(.1,.6,.3,1)" }));
      trs.forEach((tr) => {
        const d = Math.max(0, (((tr._d ?? 0) - 20) / 120) * 900);
        void c.a($(".on", tr), [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, transform: "scale(1.25)" }, { opacity: 1, transform: "scale(1)" }], 400, { d });
      });
      void c.count(cnt, 0, 18, 1200);
      await c.w(1500);
      /* offers land live, in arrival order */
      void c.a(offPill, IN(-6), 250);
      for (let i = 0; i < offers.length; i++) {
        void c.a(offers[i], [{ opacity: 0, transform: "translateY(-28px)" }, { opacity: 1, transform: "none" }], 460, { e: EO });
        offN.textContent = String(i + 1);
        void c.a(offPill, [{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }], 220);
        await c.w(560);
      }
      await c.w(500);
      /* sort by price */
      const rank = t.off.map((o, i) => [o[3], i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
      offers.forEach((o, i) => void c.a(o, [{ transform: "none", opacity: 1 }, { transform: `translateY(${(rank.indexOf(i) - i) * SLOT}px)`, opacity: 1 }], 600));
      await c.w(650);
      await c.a(badge, [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1)" }], 300, { e: EO });
    },
  };
}
