/**
 * «سوق المستعمل» (9 s): a part leaves the seller, sits in the market with a
 * clear condition and price (and the saving against new), then reaches the
 * buyer, who contacts the seller directly. Still frame: one part in the
 * middle with its condition and price. No amber.
 */
import { $, $$, EO, FADE, IN, curvePath, el, fmt, ic, motorSVG, num, panelSVG, sheaveSVG, type El, type Locale, type SceneDef } from "../engine";

const T = {
  ar: {
    seller: "بائع",
    sellerSub: "قطعة لم يعد يحتاجها",
    sell: "اعرض للبيع",
    buyer: "مشترٍ",
    buyerSub: "يبحث بسعر أقل",
    contact: "تواصل مع البائع",
    laneS: "بيع",
    laneB: "شراء",
    market: "سوق المستعمل",
    conds: ["ممتاز", "جيد جدًا", "تحتاج صيانة"],
    items: ["لوحة تحكم مستعملة", "ماكينة 450 كجم", "بكرة جر 240 مم"],
    was: (n: number) => `بدل ${num(fmt(n))} جديدة`,
    save: (p: number) => `توفير ${num(`${p}%`)}`,
    note: "صور حقيقية وحالة واضحة لكل قطعة",
    cur: "ج.م",
  },
  en: {
    seller: "Seller",
    sellerSub: "A part they no longer need",
    sell: "List for sale",
    buyer: "Buyer",
    buyerSub: "Looking for a lower price",
    contact: "Contact the seller",
    laneS: "Sell",
    laneB: "Buy",
    market: "Used market",
    conds: ["Excellent", "Very good", "Needs service"],
    items: ["Used controller", "Machine 450 kg", "Traction sheave 240 mm"],
    was: (n: number) => `instead of ${num(fmt(n))} new`,
    save: (p: number) => `Save ${num(`${p}%`)}`,
    note: "Real photos and a clear condition for every part",
    cur: "EGP",
  },
};
const IT: Array<[(s?: number) => string, number, number, number]> = [[panelSVG, 1, 3200, 7500], [motorSVG, 0, 18000, 41000], [sheaveSVG, 2, 650, 2400]];

export default function create(l: Locale): SceneDef {
  const t = T[l];
  const W = 560, H = 440, SC: [number, number] = [476, 96], HC: [number, number] = [280, 182], BC: [number, number] = [84, 318];
  let cur: El, seller: El, buyer: El, hub: El, slot: El, nm: El, chips: El[], pr: El, was: El, save: El, fly1: El, fly2: El, bchk: El, note: El, laneS: El, laneB: El;
  return {
    w: W,
    h: H,
    hold: 1200,
    build(st) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("width", String(W));
      svg.setAttribute("height", String(H));
      (svg as unknown as HTMLElement).style.cssText = "left:0;top:0";
      svg.innerHTML = `<path d="${curvePath(SC, HC, -0.25)}" fill="none" stroke="#C9D1DE" stroke-width="1.5" stroke-dasharray="4 5"/><path d="${curvePath(HC, BC, -0.25)}" fill="none" stroke="#C9D1DE" stroke-width="1.5" stroke-dasharray="4 5"/>`;
      st.appendChild(svg);
      seller = el("div", "card ucard", `<div class="av" style="margin:0 auto 8px">${ic("user", 18)}</div><div class="t13 w5">${t.seller}</div><div class="t12 muted">${t.sellerSub}</div><div class="sbtn ghost" style="margin-top:8px;height:36px;font-size:13px">${t.sell}</div>`, st, 408, 28);
      buyer = el("div", "card ucard", `<div class="av" style="margin:0 auto 8px">${ic("user", 18)}</div><div class="t13 w5">${t.buyer}</div><div class="t12 muted">${t.buyerSub}</div><div class="bchk t12 row" style="justify-content:center;gap:4px;margin-top:8px;color:var(--ok);height:36px">${ic("msg", 14)}${t.contact}</div>`, st, 16, 250);
      bchk = $(".bchk", buyer);
      laneS = el("div", "pill pill-act o0", t.laneS, st, 386, 170);
      laneB = el("div", "pill pill-act o0", t.laneB, st, 120, 218);
      hub = el("div", "card uhub", `<div class="row t12 faint" style="gap:6px;margin-bottom:8px">${ic("repeat", 14)}${t.market}</div>
      <div class="slot" style="height:104px;border-radius:12px;background:var(--sunk);display:grid;place-items:center"></div>
      <div class="t15 w5 nm" style="margin-top:8px">&nbsp;</div>
      <div class="cchips">${t.conds.map((x) => `<span>${x}</span>`).join("")}</div>
      <div class="row" style="justify-content:space-between"><span class="price pr"><b class="num">0</b><small>${t.cur}</small></span><span class="pill pill-ok sv"></span></div>
      <div class="t12 faint was" style="margin-top:2px">&nbsp;</div>`, st, 192, 96);
      slot = $(".slot", hub);
      nm = $(".nm", hub);
      chips = $$(".cchips span", hub);
      pr = $(".pr b", hub);
      was = $(".was", hub);
      save = $(".sv", hub);
      fly1 = el("div", "uitem", null, st);
      fly2 = el("div", "uitem", null, st);
      note = el("div", "t12 muted row o0", `${ic("shield", 14)}${t.note}`, st, 196, 404);
      note.style.gap = "6px";
      cur = el("div", "cursor", null, st);
    },
    reset() {
      cur._p = null;
      slot.innerHTML = "";
      nm.innerHTML = "&nbsp;";
      chips.forEach((ch) => ch.classList.remove("on"));
      pr.textContent = "0";
      was.innerHTML = "&nbsp;";
      save.textContent = "";
      save.style.opacity = "0";
    },
    async play(_st, c) {
      void c.a(seller, IN(8), 300);
      void c.a(buyer, IN(8), 300, { d: 80 });
      await c.a(hub, IN(8), 300, { d: 160 });
      void c.a(laneS, FADE, 250);
      void c.a(laneB, FADE, 250, { d: 100 });
      const sb = $(".sbtn", seller);
      await c.tap(cur, 408 + sb.offsetLeft + sb.offsetWidth / 2, 28 + sb.offsetTop + 18);
      await c.press(sb);
      c.untap(cur);
      const items = c.still ? [0] : [0, 1, 2];
      for (const k of items) {
        const [svgf, cond, p, np] = IT[k];
        fly1.innerHTML = svgf(80);
        fly2.innerHTML = svgf(80);
        void c.a(seller, [{ transform: "scale(1)" }, { transform: "scale(.97)" }, { transform: "scale(1)" }], 220);
        if (!c.still) await c.fly(fly1, SC, HC, 750, { s0: 0.45, s1: 0.86, fade: true, bend: -0.25 });
        slot.innerHTML = svgf(80);
        void c.a(slot.firstElementChild, [{ opacity: 0, transform: "scale(.9)" }, { opacity: 1, transform: "scale(1)" }], 250);
        nm.textContent = t.items[k];
        void c.a(nm, IN(4), 200);
        chips.forEach((ch, i) => ch.classList.toggle("on", i === cond));
        was.innerHTML = t.was(np);
        save.innerHTML = t.save(Math.round((1 - p / np) * 100));
        void c.a(save, [{ opacity: 0, transform: "scale(.7)" }, { opacity: 1, transform: "scale(1)" }], 280, { e: EO });
        await c.count(pr, 0, p, 500);
        await c.w(700);
        if (!c.still) {
          void c.fly(fly2, HC, BC, 750, { s0: 0.6, s1: 0.4, fade: true, bend: -0.25 });
          await c.w(700);
        }
        void c.a(buyer, [{ transform: "scale(1)" }, { transform: "scale(1.04)" }, { transform: "scale(1)" }], 280, { e: EO });
        void c.a(bchk, [{ opacity: 0.4 }, { opacity: 1 }], 200);
        await c.w(500);
      }
      await c.a(note, IN(4), 300);
    },
  };
}
