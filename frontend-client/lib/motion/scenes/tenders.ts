/**
 * «المناقصات» (flagship, 13 s): the customer publishes the tender → each
 * verified company's sealed envelope arrives, time-stamped → the box opens at
 * the deadline, one envelope at a time → cards re-rank by overall value →
 * the winner is stamped → the customer approves the award.
 * Still frame: the ranked cards, the winner stamped, the award approved.
 * Amber: the current floor and the winner's glow (2).
 */
import {
  $, $$, EO, EP, FADE, IN, el, floors, ic, num, priceHtml, rating, IP,
  type El, type Floors, type Locale, type SceneDef,
} from "../engine";

export const envSVG = (w = 164, h = 64) => `<svg class="envsvg" width="${w}" height="${h}" viewBox="0 0 164 64" aria-hidden="true">
  <rect x="1" y="1" width="162" height="62" rx="6" fill="#E7F0FB" stroke="#0B1B3A" stroke-width="1.5"/>
  <path d="M1 62 L64 30 M163 62 L100 30" stroke="#0B1B3A" stroke-width="1.2" opacity=".35" fill="none"/>
  <path class="flap" d="M2 2 L82 42 L162 2 Z" fill="#D5E3F6" stroke="#0B1B3A" stroke-width="1.5" stroke-linejoin="round"/>
  <g class="seal"><circle cx="82" cy="40" r="13" fill="#0A6FD8"/><circle cx="82" cy="40" r="13" fill="none" stroke="#0B1B3A" stroke-opacity=".25" stroke-width="3" stroke-dasharray="2 3"/>
  <g transform="translate(75 33) scale(.58)" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${IP.lock}</g></g></svg>`;

const T = {
  ar: {
    floors: ["النشر", "عطاءات مختومة", "الفتح والمقارنة", "الترسية"],
    newTender: "مناقصة جديدة",
    project: "برج النخيل السكني",
    lines: [["ماكينة جيرلس 1000 كجم", "×4"], ["لوحة تحكم 12 وقفة", "×4"], ["أبواب طوابق أوتوماتيك", "×48"], ["كابينة ستانلس", "×4"]],
    publish: "انشر المناقصة",
    meta: `${num(4)} مصاعد · ${num(12)} دورًا`,
    opensIn: "يُفتح الصندوق بعد",
    sealed: (cnt: string) => `${cnt} / ${num(6)} عطاءات مختومة`,
    winner: "الفائز",
    approve: "موافقة على الترسية",
    approved: "تم اعتماد العقد",
    verified: "موثّقة",
    days: (d: number) => `${num(d)} يومًا`,
    submitted: (at: string) => `تم التقديم · ${num(at)}`,
    cos: ["الأفق للمصاعد", "رافعات الدلتا", "المسار الهندسية", "النيل للمصاعد", "نخبة الرفع", "برج للأنظمة"],
  },
  en: {
    floors: ["Published", "Sealed bids", "Open & compare", "Award"],
    newTender: "New tender",
    project: "Palm Residence Tower",
    lines: [["Gearless machine 1000 kg", "×4"], ["Controller, 12 stops", "×4"], ["Automatic landing doors", "×48"], ["Stainless cabin", "×4"]],
    publish: "Publish the tender",
    meta: `${num(4)} lifts · ${num(12)} floors`,
    opensIn: "The box opens in",
    sealed: (cnt: string) => `${cnt} / ${num(6)} sealed bids`,
    winner: "Winner",
    approve: "Approve the award",
    approved: "Contract approved",
    verified: "Verified",
    days: (d: number) => `${num(d)} days`,
    submitted: (at: string) => `Submitted · ${num(at)}`,
    cos: ["Horizon Lifts", "Riverline Hoists", "Masar Group", "Nilewave Lifts", "Elite Lifting", "Tower Systems"],
  },
};

/* [price, days, rating, value score, submitted at] */
export const TBID: Array<[number, number, number, number, string]> = [
  [1845000, 45, 4.9, 93, "09:12"], [1920000, 40, 4.6, 84, "10:05"], [1780000, 75, 4.2, 71, "11:40"],
  [1960000, 60, 4.4, 74, "13:18"], [2010000, 30, 4.7, 79, "15:02"], [1905000, 50, 4.5, 81, "16:47"],
];
const TRANK = TBID.map((b, i) => [b[3], i]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
const hms = (s: number) => {
  s = Math.max(0, Math.round(s));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((v) => String(v).padStart(2, "0")).join(":");
};

export default function create(l: Locale, compact = false): SceneDef {
  const t = T[l];
  /*
   * Wide (960×460): six cards in 3 columns, the side panel on the outer edge.
   * Compact (420×790, phones): the panel on top, cards in 2 columns, the
   * approval row at the bottom. RTL reads right→left, LTR left→right: the
   * first card sits at the reading start.
   */
  const CW = compact ? 188 : 196, CHh = 156, NC = compact ? 2 : 3;
  const W = compact ? 420 : 960, H = compact ? 790 : 460;
  const col = (k: number) => (l === "ar" ? NC - 1 - (k % NC) : k % NC);
  const X0 = compact ? 16 : 40, Y0 = compact ? 196 : 84, GAP = compact ? 12 : 16;
  const slot = (k: number): [number, number] => [X0 + col(k) * (CW + GAP), Y0 + Math.floor(k / NC) * (CHh + GAP)];
  const PX = compact ? 16 : 724, PY = compact ? 76 : 84;
  const FX = compact ? 18 : 158, BX = compact ? 40 : 310, BY = compact ? 160 : 70;
  const AX = compact ? 16 : PX, AY = compact ? 698 : PY;
  let F: Floors, bom: El, lines: El[], pub: El, panel: El, cd: El, cnt: El, appr: El, abtn: El, cards: El[], stamp: El, cur: El, fx: El;
  const envCard = (i: number) => `<div class="row" style="gap:8px"><span class="av" style="width:32px;height:32px;font-size:13px">${t.cos[i][0]}</span><div class="grow" style="line-height:1.3"><div class="t13 w5">${t.cos[i]}</div><div class="vf">${ic("shield", 12)}${t.verified}</div></div><span class="rk num">0</span></div>
  <div class="ewrap"><div class="eenv">${envSVG()}</div>
  <div class="ebid">${priceHtml(l, TBID[i][0])}<div class="t12 muted row" style="gap:6px;justify-content:center"><span>${t.days(TBID[i][1])}</span>·${rating(TBID[i][2])}</div></div></div>
  <div class="t12 faint row" style="gap:4px;justify-content:center">${ic("check", 12, 2)}${t.submitted(TBID[i][4])}</div><i class="eglow"></i>`;
  return {
    w: W,
    h: H,
    hold: 1800,
    build(st) {
      F = floors(st, t.floors, { x: FX, y: 16, w: 384 });
      bom = el("div", "card tbom", `<div class="row t12 faint">${ic("list", 16)}${t.newTender}</div>
      <div class="t18 w7" style="margin-top:4px;margin-bottom:8px">${t.project}</div>
      ${t.lines.map((b) => `<div class="line"><span>${b[0]}</span><span class="q num">${b[1]}</span></div>`).join("")}
      <div class="sbtn pub" style="margin-top:12px;height:44px">${ic("send", 18)}${t.publish}</div>`, st, BX, BY);
      lines = $$(".line", bom);
      pub = $(".pub", bom);
      const sealedRow = `<div class="row t13" style="gap:6px;margin-top:4px">${ic("lock", 15)}<span>${t.sealed('<span class="num cnt">0</span>')}</span></div>`;
      const cdHtml = `<div class="t12 muted"${compact ? "" : ' style="margin-top:16px"'}>${t.opensIn}</div><div class="num cd" style="font-size:28px;font-weight:700;line-height:1.25">72:00:00</div>`;
      const apprHtml = () => `<div style="height:1px;background:var(--dv);margin:16px 0"></div><div class="t12 muted">${t.winner}</div><div class="t15 w5">${t.cos[TRANK[0]]}</div>${priceHtml(l, TBID[TRANK[0]][0])}`;
      if (compact) {
        panel = el("div", "card tpanel", `<div class="row" style="justify-content:space-between;align-items:flex-end"><div><div class="t15 w7">${t.project}</div><div class="t12 faint">${t.meta}</div>${sealedRow}</div><div>${cdHtml}</div></div>`, st, PX, PY, 388);
        appr = el("div", "card tpanel appr", `<div class="row" style="justify-content:space-between"><div style="line-height:1.4"><div class="t12 muted">${t.winner}</div><div class="t13 w5">${t.cos[TRANK[0]]}</div>${priceHtml(l, TBID[TRANK[0]][0])}</div><div class="sbtn abtn" style="height:44px;padding:0 16px">${t.approve}</div></div>`, st, AX, AY, 388);
      } else {
        panel = el("div", "card tpanel", `<div class="t15 w7">${t.project}</div><div class="t12 faint">${t.meta}</div>${cdHtml}${sealedRow}
      <div class="appr">${apprHtml()}<div class="sbtn abtn" style="margin-top:12px;height:44px">${t.approve}</div></div>`, st, PX, PY, 212);
        appr = $(".appr", panel);
      }
      cd = $(".cd", panel);
      cnt = $(".cnt", panel);
      abtn = $(".abtn", compact ? appr : panel);
      cards = t.cos.map((_, i) => {
        const p = slot(i);
        return el("div", "card ecard", envCard(i), st, p[0], p[1], CW, CHh);
      });
      stamp = el("div", "stamp", `<b>${t.winner}</b>`, st);
      fx = el("div", "fx", null, st);
      cur = el("div", "cursor", null, st);
    },
    reset() {
      F.reset();
      fx.innerHTML = "";
      cd.textContent = "72:00:00";
      cnt.textContent = "0";
      cur._p = null;
      abtn.innerHTML = t.approve;
      abtn.style.background = "";
      cards.forEach((e, i) => ($(".rk", e).textContent = String(TRANK.indexOf(i) + 1)));
    },
    async play(_st, c) {
      /* 1. the customer's tender */
      await c.a(bom, IN(12), 400);
      for (const ln of lines) {
        void c.a(ln, [{ opacity: 0, transform: `translateX(${8 * c.sx}px)` }, { opacity: 1, transform: "none" }], 300);
        await c.w(100);
      }
      await c.tap(cur, BX + pub.offsetLeft + pub.offsetWidth / 2, BY + pub.offsetTop + 22);
      await c.press(pub);
      c.untap(cur);
      F.set(c, 0);
      void c.a(bom, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: compact ? "translate(0,-60px) scale(.6)" : "translate(330px,20px) scale(.6)" }], 550, { e: EP });
      await c.a(panel, IN(10), 400, { d: 250 });
      F.set(c, 1);
      /* 2. each company's own sealed envelope arrives, time-stamped */
      void c.count(cd, 72 * 3600, 0, 3700, hms);
      for (let i = 0; i < 6; i++) {
        void c.a(cards[i], [{ opacity: 0, transform: "translateY(-26px) rotate(-2deg)" }, { opacity: 1, transform: "none" }], 480, { e: EO });
        void c.a($(".seal", cards[i]), [{ transform: "scale(1.6)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], 300, { d: 260, e: EO });
        cnt.textContent = String(i + 1);
        void c.a(panel, [{ transform: "scale(1)" }, { transform: "scale(1.015)" }, { transform: "scale(1)" }], 220);
        await c.w(560);
      }
      await c.w(400);
      /* 3. deadline: opening, one envelope at a time */
      cd.textContent = "00:00:00";
      await c.a(cd, [{ transform: "scale(1)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }], 320, { e: EO });
      F.set(c, 2);
      for (let i = 0; i < 6; i++) {
        const e = cards[i];
        void c.a($(".seal", e), [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(.2)", opacity: 0 }], 220);
        void c.a($(".flap", e), [{ transform: "scaleY(1)" }, { transform: "scaleY(-.6)" }], 300, { d: 120 });
        void c.a($(".eenv", e), [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(14px)" }], 260, { d: 340 });
        void c.a($(".ebid", e), [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], 320, { d: 420, e: EO });
        await c.w(380);
      }
      await c.w(700);
      /* 4. ranked comparison: cards rearrange by overall value (FLIP, read once) */
      cards.forEach((e, i) => {
        const r = TRANK.indexOf(i), a = slot(i), b = slot(r);
        void c.a(e, [{ transform: "none" }, { transform: `translate(${b[0] - a[0]}px,${b[1] - a[1]}px)` }], 700, { e: "cubic-bezier(.65,0,.25,1)" });
        void c.a($(".rk", e), [{ opacity: 0, transform: "scale(.5)" }, { opacity: 1, transform: "scale(1)" }], 260, { d: 700 + r * 60, e: EO });
      });
      await c.w(1100);
      /* 5. winner */
      F.set(c, 3);
      const win = cards[TRANK[0]], ws = slot(0);
      cards.forEach((e, i) => {
        if (e === win) return;
        const a = slot(i), b = slot(TRANK.indexOf(i)), tr = `translate(${b[0] - a[0]}px,${b[1] - a[1]}px)`;
        void c.a(e, [{ transform: tr, opacity: 1 }, { transform: tr, opacity: 0.5 }], 300);
      });
      void c.a($(".eglow", win), FADE, 400);
      const sx = ws[0] + (l === "ar" ? -14 : CW - 96), sy = ws[1] + CHh - 30;
      await c.a(stamp, [
        { opacity: 0, transform: `translate(${sx}px,${sy}px) rotate(-10deg) scale(2)` },
        { opacity: 1, transform: `translate(${sx}px,${sy}px) rotate(-10deg) scale(1)` },
      ], 380, { e: EO });
      /* 6. the customer approves */
      await c.a(appr, IN(8), 350, { d: 300 });
      await c.w(300);
      const ax = AX + abtn.offsetLeft + abtn.offsetWidth / 2, ay = AY + abtn.offsetTop + 22;
      await c.tap(cur, ax, ay);
      await c.press(abtn);
      abtn.innerHTML = `${ic("check", 18, 2)}${t.approved}`;
      abtn.style.background = "var(--ok)";
      void c.a(abtn, [{ opacity: 0.6 }, { opacity: 1 }], 200);
      c.confetti(fx, ax, ay, 28);
      c.untap(cur);
    },
  };
}
