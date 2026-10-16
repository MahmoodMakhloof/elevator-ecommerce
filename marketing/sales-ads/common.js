// Shared timing helpers for the sales reels. Each stage defines window.renderAt(t).
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeIn = (x) => x * x * x;
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const back = (x) => { const c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const lerp = (a, b, x) => a + (b - a) * x;
const $ = (id) => document.getElementById(id);
const arDigits = (s) => String(s).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const money = (n) => arDigits(Math.round(n).toLocaleString('en-US'));

/** Scene visibility with quick fades at the edges. */
function show(id, t, a, b, fade = 0.15) {
  const el = $(id);
  const o = t < a || t > b ? 0 : Math.min(seg(t, a, a + fade), 1 - seg(t, b - fade, b));
  el.style.opacity = o;
  el.style.display = o <= 0 ? 'none' : 'block';
  return o > 0;
}

/** Fade + rise + scale-back pop. `base` keeps a positioning transform. */
function pop(el, t, a, d = 0.32, dy = 50, s0 = 0.85, out = null, base = '') {
  if (typeof el === 'string') el = $(el);
  let x = seg(t, a, a + d);
  if (out !== null) x = Math.min(x, 1 - seg(t, out, out + 0.22));
  el.style.opacity = x;
  el.style.transform = `${base || el.dataset.base || ''} translateY(${(1 - easeOut(x)) * dy}px) scale(${lerp(s0, 1, back(x))})`;
  return x;
}

/** Word-by-word kinetic headline. list: [text, cls]; '\n' breaks the line. */
function words(id, list, t, start, step = 0.12) {
  const el = $(id);
  if (!el.dataset.built) {
    el.innerHTML = list.map(([w, c]) => (w === '\n' ? '<br>' : `<span class="word ${c || ''}">${w}</span>`)).join(' ');
    el.dataset.built = '1';
  }
  [...el.querySelectorAll('.word')].forEach((s, i) => {
    const x = seg(t, start + i * step, start + i * step + 0.3);
    s.style.opacity = x;
    s.style.transform = `translateY(${(1 - easeOut(x)) * 60}px) scale(${lerp(0.88, 1, back(x))})`;
    s.style.filter = `blur(${(1 - x) * 8}px)`;
  });
}

/** Typewriter: reveals `text` from `start` at `cps` characters per second. */
function type(id, text, t, start, cps = 22) {
  const n = Math.max(0, Math.floor((t - start) * cps));
  $(id).textContent = text.slice(0, n);
}

/** Flashes: [[time, colour, strength]]. */
function flashes(t, list) {
  let f = 0, col = '#fff';
  for (const [a, c, s] of list) if (t >= a && t < a + 0.35) { const v = (1 - (t - a) / 0.35) * s; if (v > f) { f = v; col = c; } }
  $('flash').style.background = col;
  $('flash').style.opacity = f;
}
