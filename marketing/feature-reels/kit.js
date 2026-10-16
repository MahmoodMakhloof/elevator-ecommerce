// Shared helpers for the Montra feature reels. A reel defines
// window.renderAt = async (t) => {…} using these, then `await K.done()`.
// Time is the stage time in seconds; the renderer calls renderAt per frame.
(function () {
  const FPS = 30;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  const easeIn = (x) => x * x * x;
  const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const back = (x) => { const c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  const lerp = (a, b, x) => a + (b - a) * x;
  const $ = (id) => document.getElementById(id);
  const pending = [];
  let flash = 0;
  let tint = 0;

  /** Scene visibility with quick fades at the edges. Returns whether it is on. */
  function show(id, t, a, b, fade = 0.12) {
    const el = $(id);
    const o = t < a || t > b ? 0 : Math.min(seg(t, a, a + fade), 1 - seg(t, b - fade, b));
    el.style.opacity = o;
    el.style.display = o <= 0 ? 'none' : 'block';
    return o > 0;
  }

  /** Word-by-word kinetic headline. list: [text, cls?]; '\n' breaks the line. */
  function words(id, list, t, start, step = 0.14, style = 'rise') {
    const el = $(id);
    if (!el.dataset.built) {
      el.innerHTML = list.map(([w, cls]) => (w === '\n' ? '<br>' : `<span class="word ${cls || ''}">${w}</span>`)).join(' ');
      el.dataset.built = '1';
    }
    [...el.querySelectorAll('.word')].forEach((s, i) => {
      const x = seg(t, start + i * step, start + i * step + 0.3);
      s.style.opacity = x;
      if (style === 'slam') {
        s.style.transform = `scale(${lerp(2.2, 1, easeOut(x))})`;
        s.style.filter = `blur(${(1 - x) * 10}px)`;
      } else if (style === 'drop') {
        s.style.transform = `translateY(${(1 - back(x)) * -90}px)`;
      } else {
        s.style.transform = `translateY(${(1 - easeOut(x)) * 70}px) scale(${lerp(0.85, 1, back(x))})`;
        s.style.filter = `blur(${(1 - x) * 8}px)`;
      }
    });
  }

  /** Pills that pop in one after another. items: [icon, text]. */
  function chips(id, items, t, start, step = 0.45) {
    const el = $(id);
    if (!el.dataset.built) {
      el.innerHTML = items.map(([ic, txt]) => `<span class="chip"><span class="ic">${ic}</span>${txt}</span>`).join('');
      el.dataset.built = '1';
    }
    [...el.children].forEach((s, i) => {
      const x = seg(t, start + i * step, start + i * step + 0.32);
      s.style.opacity = x;
      s.style.transform = `translateX(${(1 - easeOut(x)) * 140}px) scale(${lerp(0.7, 1, back(x))})`;
    });
  }

  /** Shows frame `localT` of a recorded clip in an <img>. */
  function frame(imgId, clip, localT, opts = {}) {
    const c = (window.CLIPS || {})[clip];
    const img = $(imgId);
    if (!c || !c.count) return;
    let f = Math.floor((localT * (opts.speed || 1) + (opts.offset || 0)) * FPS);
    f = clamp(f, 0, c.count - 1);
    const src = `clips/${clip}/f${String(f + 1).padStart(5, '0')}.jpg`;
    if (img.getAttribute('src') !== src) {
      img.setAttribute('src', src);
      pending.push(img.decode().catch(() => {}));
    }
  }

  /** Pop-in transform for a single element (scale with overshoot). */
  function pop(id, t, a, dur = 0.35, from = 0.6) {
    const x = seg(t, a, a + dur);
    const el = $(id);
    el.style.opacity = x;
    el.style.transform = (el.dataset.base || '') + ` scale(${lerp(from, 1, back(x))})`;
    return x;
  }

  function hit(at, t, amount = 0.8, len = 0.25) {
    if (t >= at && t < at + len) flash = Math.max(flash, amount * (1 - (t - at) / len));
  }
  function hitTint(at, t, amount = 0.35, len = 0.35) {
    if (t >= at && t < at + len) tint = Math.max(tint, amount * (1 - (t - at) / len));
  }
  /** A decaying shake offset (px) after `at`. */
  function shake(t, at, len = 0.5, amp = 22) {
    if (t < at || t > at + len) return [0, 0];
    const k = 1 - (t - at) / len;
    return [Math.sin(t * 90) * amp * k, Math.cos(t * 77) * amp * 0.6 * k];
  }
  /** 1 + a kick on every beat between a and b. */
  function pulse(t, a, b, beat = 0.5, amount = 0.03) {
    if (t < a || t > b) return 1;
    const p = ((t - a) % beat) / beat;
    return 1 + amount * Math.exp(-p * 6);
  }
  /** Types `text` into #id at `cps` characters per second from `start`. */
  function type(id, text, t, start, cps = 22, caret = true) {
    const n = Math.floor(clamp((t - start) * cps, 0, text.length));
    const on = caret && t >= start && Math.floor(t * 2.4) % 2 === 0;
    $(id).textContent = text.slice(0, n) + (on && n < text.length ? '|' : '');
  }

  /** Background drift; call first in renderAt. */
  function background(t) {
    flash = 0;
    tint = 0;
    pending.length = 0;
    const g = $('grid');
    if (g) g.style.transform = `translate(${(t * 22) % 80}px, ${(t * 14) % 80}px)`;
    const a = $('blobA'), b = $('blobB');
    if (a) a.style.transform = `translate(${Math.sin(t * 0.4) * 120}px, ${Math.cos(t * 0.3) * 80}px)`;
    if (b) b.style.transform = `translate(${Math.cos(t * 0.35) * 140}px, ${Math.sin(t * 0.45) * 90}px)`;
  }

  /** The shared end card: logo, line, call to action, URL. */
  function endCard(t, a, b, lines, cta, url) {
    if (!show('end', t, a, b, 0.08)) return;
    const x = seg(t, a, a + 0.6);
    $('endLogo').style.transform = `scale(${lerp(0.6, 1, back(x))})`;
    $('endLogo').style.opacity = x;
    words('endT', lines, t, a + 0.35, 0.16);
    const c = seg(t, a + 1.3, a + 1.7);
    $('endCta').textContent = cta;
    $('endCta').style.opacity = c;
    $('endCta').style.transform = `translateX(-50%) scale(${lerp(0.7, 1, back(c)) * pulse(t, a + 2, b, 0.5, 0.025)})`;
    $('endUrl').textContent = url;
    $('endUrl').style.opacity = seg(t, a + 1.7, a + 2.1);
  }

  async function done(t, total) {
    $('flash').style.opacity = flash;
    const ti = $('tint');
    if (ti) ti.style.opacity = tint;
    const p = document.querySelector('.progress i');
    if (p && total) p.style.width = `${clamp(t / total) * 100}%`;
    await Promise.all(pending);
    await document.fonts.ready;
  }

  window.K = { FPS, clamp, seg, easeOut, easeIn, easeInOut, back, lerp, $, show, words, chips, frame, pop, hit, hitTint, shake, pulse, type, background, endCard, done };
})();
