/**
 * «الشبكة الحية»: a request leaves a buyer, passes through Montra and fans out
 * to several suppliers; offers come back. Endless (no final frame); the still
 * frame is one request fanned out with offers on their way back.
 */
import { $, E, curvePath, curvePoint, el, ic, logoSvg, pick, rnd, shuffle, svgEl, type Ctx, type El, type Locale, type Pt, type SceneDef } from "../engine";

const T = {
  ar: {
    types: { buyer: "مشترون", trader: "تجار", tech: "فنيون", factory: "مصانع", company: "شركات" },
    parts: [["ماكينة جيرلس 630 كجم", "القاهرة"], ["لوحة تحكم 8 وقفات", "جدة"], ["حبال جر 10 مم", "عمّان"], ["صيانة عاجلة لمصعد", "الرياض"], ["أبواب أوتوماتيك", "الإسكندرية"], ["كابينة ستانلس", "دبي"], ["بكرة جر 240 مم", "الدار البيضاء"]],
    request: "طلب",
    offer: "عرض",
    idle: "الشبكة تعمل الآن",
    newReq: "طلب جديد",
    sent: (n: number) => `أُرسل إلى ${n} موردين`,
    first: "وصل أول عرض",
    offers: (n: number) => `${n} عروض`,
  },
  en: {
    types: { buyer: "Buyers", trader: "Traders", tech: "Technicians", factory: "Factories", company: "Companies" },
    parts: [["Gearless machine 630 kg", "Cairo"], ["Controller, 8 stops", "Jeddah"], ["Traction ropes 10 mm", "Amman"], ["Urgent lift repair", "Riyadh"], ["Automatic doors", "Alexandria"], ["Stainless cabin", "Dubai"], ["Traction sheave 240 mm", "Casablanca"]],
    request: "Request",
    offer: "Offer",
    idle: "The network is live",
    newReq: "New request",
    sent: (n: number) => `sent to ${n} suppliers`,
    first: "First offer in",
    offers: (n: number) => `${n} offers`,
  },
};

type Kind = keyof typeof T.ar.types;
const ICON: Record<Kind, string> = { buyer: "user", trader: "store", tech: "wrench", factory: "factory", company: "building" };
const ORDER: Kind[] = ["buyer", "trader", "tech", "company", "factory", "trader", "buyer", "tech", "trader", "company", "buyer", "factory", "tech", "trader"];

export default function create(l: Locale): SceneDef {
  const t = T[l];
  const W = 640, H = 540, C: Pt = [320, 250];
  type Node = { t: Kind; p: Pt; b: number; n: El; path: SVGPathElement; ring: El; am: El };
  let N: Node[] = [];
  let core: El, fx: El, capT: El, capK: El, halo: El;
  const idle = "rgba(175,192,216,.16)";
  return {
    w: W,
    h: H,
    hold: 0,
    build(st) {
      N = [];
      const labelled = new Set<Kind>();
      const svg = svgEl("svg");
      svg.setAttribute("width", String(W));
      svg.setAttribute("height", String(H));
      (svg as unknown as HTMLElement).style.cssText = "left:0;top:0";
      st.appendChild(svg);
      ORDER.forEach((k, i) => {
        const a = (i / ORDER.length) * Math.PI * 2 - Math.PI / 2 + 0.12, r = i % 2 ? 1 : 0.8;
        const p: Pt = [Math.round(C[0] + Math.cos(a) * 250 * r), Math.round(C[1] + Math.sin(a) * 190 * r)];
        const b = i % 2 ? 0.14 : -0.14;
        const path = svgEl("path") as SVGPathElement;
        path.setAttribute("d", curvePath(p, C, b));
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", idle);
        path.setAttribute("stroke-width", "1");
        svg.appendChild(path);
        const n = el("div", "nnode", `${ic(ICON[k], 20)}<i class="ring"></i><i class="ring am"></i>`, st, p[0], p[1]);
        if (!labelled.has(k)) {
          labelled.add(k);
          el("span", "lb", t.types[k], n);
        }
        N.push({ t: k, p, b, n, path, ring: $(".ring", n), am: $(".am", n) });
      });
      halo = el("div", "halo", null, st, C[0], C[1]);
      core = el("div", "ncore", logoSvg(), st, C[0], C[1]);
      fx = el("div", "fx", null, st);
      el("div", "nleg", `<span><i style="background:#3B8EEA"></i>${t.request}</span><span><i style="background:#fff"></i>${t.offer}</span>`, st);
      const cap = el("div", "ncap", '<i class="live"></i><span class="t"></span><span class="k num"></span>', st);
      capT = $(".t", cap);
      capK = $(".k", cap);
    },
    reset() {
      fx.innerHTML = "";
      N.forEach((n) => n.path.setAttribute("stroke", idle));
      capT.textContent = t.idle;
      capK.textContent = "";
    },
    async play(_st, c: Ctx) {
      c.loop(halo, [{ transform: "scale(1)", opacity: 0.8 }, { transform: "scale(1.9)", opacity: 0 }], 2400, { e: E });
      const buyers = N.filter((n) => n.t === "buyer"), sup = N.filter((n) => n.t !== "buyer");
      const dot = (cls: string) => el("i", `pdot${cls}`, null, fx);
      if (c.still) {
        const b = buyers[0], ss = sup.filter((_, i) => i % 2 === 0).slice(0, 5);
        [b, ...ss].forEach((n) => n.path.setAttribute("stroke", "rgba(59,142,234,.55)"));
        const put = (cls: string, p0: Pt, p1: Pt, bend: number, k: number) => {
          const q = curvePoint(p0, p1, bend, k);
          dot(cls).style.transform = `translate(${q[0]}px,${q[1]}px)`;
        };
        put("", b.p, C, b.b, 0.55);
        ss.forEach((s, i) => put(i % 2 ? " w" : "", i % 2 ? s.p : C, i % 2 ? C : s.p, i % 2 ? s.b : -s.b, 0.5));
        capT.textContent = `${t.parts[0][0]} · ${t.parts[0][1]} — ${t.sent(5)}`;
        capK.textContent = t.offers(3);
        return;
      }
      const pulse = (r: El) => c.a(r, [{ transform: "scale(1)", opacity: 0.9 }, { transform: "scale(1.7)", opacity: 0 }], 700);
      const cycle = async () => {
        const b = pick(buyers), ss = shuffle(sup).slice(0, 4 + Math.floor(Math.random() * 3)), [part, city] = pick(t.parts);
        capT.textContent = `${part} · ${city}`;
        capK.textContent = t.newReq;
        b.path.setAttribute("stroke", "rgba(59,142,234,.5)");
        const d0 = dot("");
        await c.fly(d0, b.p, C, 700, { bend: b.b });
        d0.remove();
        void c.a(core, [{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }], 300);
        capT.textContent = `${part} · ${city} — ${t.sent(ss.length)}`;
        capK.textContent = "";
        let got = 0;
        ss.forEach(async (s, i) => {
          s.path.setAttribute("stroke", "rgba(59,142,234,.4)");
          const d = dot("");
          await c.fly(d, C, s.p, 800, { bend: -s.b, d: i * 70 });
          d.remove();
          void pulse(s.ring);
          await c.w(rnd(500, 1600));
          const o = dot(" w");
          await c.fly(o, s.p, C, 800, { bend: s.b });
          s.path.setAttribute("stroke", idle);
          await c.fly(o, C, b.p, 650, { bend: -b.b });
          o.remove();
          got++;
          capK.textContent = got === 1 ? t.first : t.offers(got);
          void pulse(got === 1 ? b.am : b.ring);
          if (got === ss.length) b.path.setAttribute("stroke", idle);
        });
      };
      for (;;) {
        void cycle();
        await c.w(1700);
      }
    },
  };
}
