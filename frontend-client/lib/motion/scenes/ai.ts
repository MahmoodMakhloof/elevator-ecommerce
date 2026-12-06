/**
 * «مساعد مونترا» (10 s): one sentence → the assistant finds last month's order
 * and prepares it (with a price change flagged) → nothing happens until the
 * user confirms. Still frame: the confirmed order card. No amber.
 */
import { $, $$, FADE, IN, OUT, el, ic, num, priceHtml, type El, type Locale, type SceneDef } from "../engine";

const T = {
  ar: {
    name: "مساعد مونترا",
    sub: "يجهّز الطلب، وأنت تؤكد",
    q: "اطلب لي نفس طلب الشهر الماضي",
    a: `وجدت طلبك من ${num(6)} نوفمبر لدى «الأفق للمصاعد». جهّزته بنفس الكميات والعنوان.`,
    head: "طلب مكرر · جاهز للتأكيد",
    seller: "الأفق للمصاعد",
    lines: [["بكرة جر 240 مم", "×2", 4800], ["مفتاح باب طابق", "×6", 1920], ["زيت ماكينة 4 لتر", "×1", 650]] as Array<[string, string, number]>,
    change: `تغيّر سعر مفتاح الباب: ${num(320)} بدل ${num(300)} للقطعة`,
    total: "الإجمالي",
    confirm: "أكّد الطلب",
    sent: `أُرسل الطلب · رقم ${num("M-20931")}`,
    cur: "ج.م",
  },
  en: {
    name: "Montra assistant",
    sub: "It prepares the order; you confirm",
    q: "Order the same as last month",
    a: `Found your ${num(6)} November order from Horizon Lifts. Prepared with the same quantities.`,
    head: "Repeat order · ready to confirm",
    seller: "Horizon Lifts",
    lines: [["Traction sheave 240 mm", "×2", 4800], ["Landing door switch", "×6", 1920], ["Machine oil 4 L", "×1", 650]] as Array<[string, string, number]>,
    change: `Door switch price changed: ${num(320)} instead of ${num(300)} each`,
    total: "Total",
    confirm: "Confirm the order",
    sent: `Order sent · ${num("M-20931")}`,
    cur: "EGP",
  },
};

export default function create(l: Locale): SceneDef {
  const t = T[l];
  const W = 560, H = 440;
  let thread: El, me: El, typing: El, ai: El, card: El, ols: El[], tot: El, btn: El, note: El, cur: El;
  return {
    w: W,
    h: H,
    hold: 1800,
    build(st) {
      const chat = el("div", "card chat", `<div class="hd"><div class="av">${ic("sparkles", 18)}</div><div><div class="t15 w5" style="line-height:1.3">${t.name}</div><div class="t12 faint">${t.sub}</div></div></div><div class="body"></div>`, st);
      const body = $(".body", chat);
      thread = el("div", null, null, body, 0, 0, 528, 420);
      me = el("div", "bub me", "", thread);
      me.style.top = "16px";
      typing = el("div", "typing", "<i></i><i></i><i></i>", thread);
      typing.style.top = "76px";
      ai = el("div", "bub ai", t.a, thread);
      ai.style.top = "76px";
      card = el("div", "card ocard", `<div class="row t13" style="justify-content:space-between;margin-bottom:4px"><span class="w5">${t.head}</span><span class="faint t12">${t.seller}</span></div>
      ${t.lines.map((x) => `<div class="ol"><span>${x[0]} <span class="num muted">${x[1]}</span></span>${priceHtml(l, x[2])}</div>`).join("")}
      <div class="t12 nt" style="margin:4px 0;opacity:0;padding:4px 8px;border-radius:6px;background:var(--sig-s);color:var(--sig-t)">${t.change}</div>
      <div class="ol" style="border-top:1px solid var(--dv);height:36px"><span class="w5">${t.total}</span><span class="price"><b class="num tot">0</b><small>${t.cur}</small></span></div>
      <div class="sbtn" style="margin-top:8px;height:44px">${t.confirm}</div>`, thread);
      card.style.top = "148px";
      ols = $$(".ol", card);
      tot = $(".tot", card);
      btn = $(".sbtn", card);
      note = $(".nt", card);
      cur = el("div", "cursor", null, thread);
    },
    reset() {
      me.textContent = "";
      tot.textContent = "0";
      btn.innerHTML = t.confirm;
      btn.style.background = "";
    },
    async play(_st, c) {
      await c.w(300);
      void c.a(me, IN(6), 250);
      const words = t.q.split(" ");
      for (let i = 1; i <= words.length; i++) {
        me.textContent = words.slice(0, c.still ? words.length : i).join(" ");
        if (c.still) break;
        await c.w(170);
      }
      await c.w(300);
      if (!c.still) {
        await c.a(typing, FADE, 200);
        await c.w(900);
        void c.a(typing, OUT, 150);
      }
      await c.a(ai, IN(6), 300);
      await c.w(400);
      void c.a(thread, [{ transform: "none" }, { transform: "translateY(-60px)" }], 400);
      await c.a(card, IN(10), 350);
      for (const o of ols) {
        void c.a(o, [{ opacity: 0, transform: `translateX(${8 * c.sx}px)` }, { opacity: 1, transform: "none" }], 250);
        await c.w(140);
      }
      void c.a(note, FADE, 250);
      await c.count(tot, 0, 7370, 500);
      await c.w(700);
      /* the user stays in control: nothing happens until they confirm */
      const bx = card.offsetLeft + btn.offsetLeft + btn.offsetWidth / 2, by = 148 + btn.offsetTop + 22;
      await c.tap(cur, bx, by);
      await c.press(btn);
      c.untap(cur);
      btn.innerHTML = `${ic("check", 18, 2)}${t.sent}`;
      btn.style.background = "var(--ok)";
      void c.a(btn, [{ opacity: 0.6 }, { opacity: 1 }], 200);
    },
  };
}
