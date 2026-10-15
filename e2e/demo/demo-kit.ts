/**
 * Toolkit for the narrated portal demos (supplier / cabin factory).
 *
 * Everything drawn here sits on top of the real app in a fixed overlay, so the
 * screens underneath are the product as it is: an Arabic caption bar, a visible
 * pointer that glides to what it clicks, chapter cards, a phone showing the
 * WhatsApp messages the platform sends, and a spreadsheet view of the Excel
 * file being edited. Recorded with Playwright's recordVideo, then encoded to
 * MP4 by record.sh.
 */
import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";

export const VIEWPORT = { width: 1280, height: 720 };

const OVERLAY_SCRIPT = `
(() => {
  // tsx/esbuild wraps named functions passed to page.evaluate in __name().
  window.__name = window.__name || ((f) => f);
  if (window.__demo) return;
  const css = \`
    #demo-cursor{position:fixed;z-index:2147483647;width:22px;height:22px;margin:-4px 0 0 -4px;pointer-events:none;
      transition:transform .08s;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))}
    #demo-cursor.down{transform:scale(.8)}
    .demo-ripple{position:fixed;z-index:2147483646;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;
      border:3px solid #2D55C8;pointer-events:none;animation:demo-rip .6s ease-out forwards}
    @keyframes demo-rip{from{opacity:.9;transform:scale(.3)}to{opacity:0;transform:scale(1.4)}}
    #demo-caption{position:fixed;z-index:2147483645;left:50%;bottom:22px;transform:translateX(-50%);max-width:1080px;
      direction:rtl;font-family:var(--font-tajawal),Tajawal,"Segoe UI",sans-serif;color:#fff;
      background:rgba(15,23,42,.88);border-radius:14px;padding:14px 26px;font-size:24px;line-height:1.55;
      box-shadow:0 8px 30px rgba(0,0,0,.35);text-align:center;pointer-events:none;transition:opacity .25s}
    #demo-caption .step{display:inline-block;background:#2D55C8;border-radius:8px;padding:0 10px;margin-inline-end:10px;font-weight:700}
    #demo-caption:empty{opacity:0}
    .demo-focus{outline:4px solid rgba(45,85,200,.85)!important;outline-offset:3px!important;border-radius:8px}
    #demo-stage{position:fixed;inset:0;z-index:2147483640;direction:rtl;
      font-family:var(--font-tajawal),Tajawal,"Segoe UI",sans-serif;display:flex;align-items:center;justify-content:center}
  \`;
  const st = document.createElement('style'); st.textContent = css;
  const cursor = document.createElement('div'); cursor.id = 'demo-cursor';
  cursor.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M2 2 L2 18 L6.5 13.8 L9.6 20.4 L12.4 19.1 L9.4 12.6 L15.6 12.6 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  const cap = document.createElement('div'); cap.id = 'demo-caption';
  const mount = () => {
    if (!document.body) return requestAnimationFrame(mount);
    document.head.appendChild(st); document.body.appendChild(cursor); document.body.appendChild(cap);
    const saved = sessionStorage.getItem('demo-caption'); if (saved) cap.innerHTML = saved;
    const pos = sessionStorage.getItem('demo-cursor');
    if (pos) { const [x, y] = pos.split(','); cursor.style.left = x + 'px'; cursor.style.top = y + 'px'; }
    else { cursor.style.left = '640px'; cursor.style.top = '360px'; }
  };
  mount();
  document.addEventListener('mousemove', (e) => {
    cursor.style.left = e.clientX + 'px'; cursor.style.top = e.clientY + 'px';
    sessionStorage.setItem('demo-cursor', e.clientX + ',' + e.clientY);
  }, true);
  document.addEventListener('mousedown', (e) => {
    cursor.classList.add('down');
    const r = document.createElement('div'); r.className = 'demo-ripple';
    r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.body.appendChild(r);
    setTimeout(() => r.remove(), 700);
  }, true);
  document.addEventListener('mouseup', () => cursor.classList.remove('down'), true);
  window.__demo = {
    caption(html) { sessionStorage.setItem('demo-caption', html); const c = document.getElementById('demo-caption'); if (c) c.innerHTML = html; },
  };
})();
`;

export async function demoContext(
  browser: Browser,
  videoDir: string,
  extra: Parameters<Browser["newContext"]>[0] = {},
): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    locale: "ar-EG",
    recordVideo: { dir: videoDir, size: VIEWPORT },
    acceptDownloads: true,
    ...extra,
  });
  await ctx.addInitScript(OVERLAY_SCRIPT);
  return ctx;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Reading time for a caption: about 14 Arabic characters a second, never under 2.8s. */
export const readMs = (text: string) => Math.max(2800, Math.round(text.length * 70));

export async function pause(page: Page, ms: number) {
  await page.waitForTimeout(ms);
}

/** Shows a caption (optionally with a step badge) and holds it long enough to read. */
export async function say(page: Page, text: string, opts: { step?: string; hold?: number } = {}) {
  const html = (opts.step ? `<span class="step">${esc(opts.step)}</span>` : "") + esc(text);
  await page.evaluate((h) => (window as any).__demo?.caption(h), html).catch(() => undefined);
  await page.waitForTimeout(opts.hold ?? readMs(text));
}

export async function clearCaption(page: Page) {
  await page.evaluate(() => (window as any).__demo?.caption("")).catch(() => undefined);
}

/** Glides the visible pointer to the element's centre. */
export async function pointAt(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) return;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 22 });
  await page.waitForTimeout(250);
}

/** Highlights an element for a moment (outline), pointer on it. */
export async function spotlight(page: Page, target: Locator, ms = 1600) {
  await pointAt(page, target);
  await target.evaluate((el) => el.classList.add("demo-focus")).catch(() => undefined);
  await page.waitForTimeout(ms);
  await target.evaluate((el) => el.classList.remove("demo-focus")).catch(() => undefined);
}

export async function click(page: Page, target: Locator, after = 700) {
  await pointAt(page, target);
  await target.click();
  await page.waitForTimeout(after);
}

/** Types like a person: visible keystrokes. */
export async function type(page: Page, target: Locator, text: string, opts: { clear?: boolean; delay?: number } = {}) {
  await pointAt(page, target);
  await target.click();
  if (opts.clear !== false) await target.fill("");
  await target.pressSequentially(text, { delay: opts.delay ?? 45 });
  await page.waitForTimeout(250);
}

/** Smooth scroll of the page (or a scroller) so the viewer can follow. */
export async function scrollBy(page: Page, dy: number, ms = 900) {
  await page.evaluate(
    ({ dy, ms }) =>
      new Promise<void>((res) => {
        const start = window.scrollY;
        const t0 = performance.now();
        const step = (t: number) => {
          const k = Math.min(1, (t - t0) / ms);
          window.scrollTo(0, start + dy * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2));
          if (k < 1) requestAnimationFrame(step);
          else res();
        };
        requestAnimationFrame(step);
      }),
    { dy, ms },
  );
  await page.waitForTimeout(200);
}

// ─── Full-screen stages (chapter cards, phone, spreadsheet) ─────────────────

async function showStage(page: Page, html: string) {
  await page.evaluate((h) => {
    document.getElementById("demo-stage")?.remove();
    const d = document.createElement("div");
    d.id = "demo-stage";
    d.innerHTML = h;
    document.body.appendChild(d);
  }, html);
}

export async function hideStage(page: Page) {
  await page.evaluate(() => document.getElementById("demo-stage")?.remove()).catch(() => undefined);
}

/** A chapter card: number, title, one line of what comes next. */
export async function chapter(page: Page, n: number | string, title: string, sub: string, ms = 4200) {
  await clearCaption(page);
  await showStage(
    page,
    `<div style="position:absolute;inset:0;background:linear-gradient(135deg,#1e3a8a 0%,#2D55C8 55%,#3b82f6 100%)"></div>
     <div style="position:relative;text-align:center;color:#fff;max-width:980px;padding:0 40px">
       <div style="font-size:22px;letter-spacing:.5px;opacity:.85;margin-bottom:18px">Montra · مونترا</div>
       <div style="display:inline-block;background:rgba(255,255,255,.18);border-radius:999px;padding:6px 22px;font-size:24px;margin-bottom:22px">${esc(String(n))}</div>
       <div style="font-size:54px;font-weight:800;line-height:1.3;margin-bottom:18px">${esc(title)}</div>
       <div style="font-size:28px;opacity:.92;line-height:1.6">${esc(sub)}</div>
     </div>`,
  );
  await page.waitForTimeout(ms);
  await hideStage(page);
}

export interface WaBubble {
  from: "me" | "montra";
  text: string;
}

/**
 * A phone showing a WhatsApp chat with the Montra number. Bubbles appear one
 * by one. `note` is the line beside the phone explaining what is happening.
 */
export async function whatsappPhone(page: Page, bubbles: WaBubble[], note: string, perBubbleMs = 2600) {
  await clearCaption(page);
  const fmt = (t: string) =>
    esc(t)
      .replace(/\*([^*\n]+)\*/g, "<b>$1</b>")
      .replace(/(https?:\/\/\S+)/g, '<span style="color:#027eb5;text-decoration:underline">$1</span>')
      .replace(/\n/g, "<br>");
  await showStage(
    page,
    `<div style="position:absolute;inset:0;background:#e8edf5"></div>
     <div style="position:relative;display:flex;gap:56px;align-items:center">
       <div style="width:360px;height:660px;background:#111;border-radius:44px;padding:12px;box-shadow:0 20px 50px rgba(0,0,0,.35)">
         <div style="width:100%;height:100%;border-radius:34px;overflow:hidden;display:flex;flex-direction:column;background:#efeae2">
           <div style="background:#075e54;color:#fff;padding:16px 18px;display:flex;align-items:center;gap:12px">
             <div style="width:38px;height:38px;border-radius:50%;background:#fff;color:#2D55C8;display:flex;align-items:center;justify-content:center;font-weight:800">M</div>
             <div><div style="font-weight:700;font-size:17px">Montra · مونترا</div><div style="font-size:12px;opacity:.8">حساب أعمال</div></div>
           </div>
           <div id="wa-chat" style="flex:1;padding:14px 10px;display:flex;flex-direction:column;gap:8px;overflow:hidden;justify-content:flex-end"></div>
         </div>
       </div>
       <div style="width:520px;font-size:30px;line-height:1.7;color:#0f172a;font-weight:600">${esc(note)}</div>
     </div>`,
  );
  for (const b of bubbles) {
    await page.evaluate(
      ({ html, me }) => {
        const chat = document.getElementById("wa-chat")!;
        const d = document.createElement("div");
        d.style.cssText = `max-width:84%;padding:8px 11px;border-radius:10px;font-size:14.5px;line-height:1.55;box-shadow:0 1px 1px rgba(0,0,0,.12);
          align-self:${me ? "flex-start" : "flex-end"};background:${me ? "#d9fdd3" : "#fff"};opacity:0;transform:translateY(8px);transition:all .35s`;
        d.innerHTML = html + '<div style="text-align:left;font-size:11px;color:#667781;margin-top:2px">' + (me ? "✓✓ " : "") + "12:40</div>";
        chat.appendChild(d);
        requestAnimationFrame(() => {
          d.style.opacity = "1";
          d.style.transform = "none";
        });
      },
      { html: fmt(b.text), me: b.from === "me" },
    );
    await page.waitForTimeout(perBubbleMs);
  }
  await page.waitForTimeout(1500);
  await hideStage(page);
}

export interface SheetRow {
  cells: (string | number)[];
  /** Column indexes whose value changes, and to what. */
  edits?: Record<number, string | number>;
}

/**
 * The downloaded Excel file as a spreadsheet, then the supplier's edits typed
 * into it one by one (highlighted), so the viewer sees exactly what changes.
 */
export async function spreadsheet(
  page: Page,
  fileName: string,
  headers: string[],
  rows: SheetRow[],
  note: string,
  opts: { editMs?: number; holdMs?: number } = {},
) {
  await clearCaption(page);
  const head = headers.map((h) => `<th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 12px;font-weight:700;white-space:nowrap">${esc(h)}</th>`).join("");
  const body = rows
    .map(
      (r, i) =>
        `<tr>${r.cells
          .map(
            (c, j) =>
              `<td id="cell-${i}-${j}" style="border:1px solid #cbd5e1;padding:7px 12px;background:#fff;white-space:nowrap;${j === 0 ? "color:#64748b;font-size:12px;direction:ltr;max-width:160px;overflow:hidden;text-overflow:ellipsis" : ""}">${esc(String(c))}</td>`,
          )
          .join("")}</tr>`,
    )
    .join("");
  await showStage(
    page,
    `<div style="position:absolute;inset:0;background:#f1f5f9"></div>
     <div style="position:relative;width:1180px">
       <div style="display:flex;align-items:center;gap:12px;background:#107c41;color:#fff;padding:10px 16px;border-radius:10px 10px 0 0;font-size:16px">
         <b>Excel</b><span style="opacity:.9">${esc(fileName)}</span><span style="margin-inline-start:auto;opacity:.85">ورقة «المنتجات»</span>
       </div>
       <div style="background:#fff;border:1px solid #cbd5e1;border-top:0;max-height:440px;overflow:hidden">
         <table style="border-collapse:collapse;width:100%;font-size:15px;direction:rtl">${"<tr>" + head + "</tr>"}${body}</table>
       </div>
       <div id="sheet-note" style="margin-top:18px;font-size:26px;line-height:1.6;color:#0f172a;font-weight:600;text-align:center">${esc(note)}</div>
     </div>`,
  );
  await page.waitForTimeout(2600);
  for (let i = 0; i < rows.length; i++) {
    for (const [col, value] of Object.entries(rows[i].edits ?? {})) {
      await page.evaluate(
        async ({ id, value }) => {
          const td = document.getElementById(id)!;
          td.style.background = "#fef9c3";
          td.style.outline = "3px solid #16a34a";
          td.textContent = "";
          for (const ch of String(value)) {
            td.textContent += ch;
            await new Promise((r) => setTimeout(r, 90));
          }
          td.style.outline = "0";
          td.style.background = "#dcfce7";
          td.style.fontWeight = "700";
        },
        { id: `cell-${i}-${col}`, value },
      );
      await page.waitForTimeout(opts.editMs ?? 500);
    }
  }
  await page.waitForTimeout(opts.holdMs ?? 2500);
  await hideStage(page);
}

/** A closing card listing what was covered. */
export async function summaryCard(page: Page, title: string, lines: string[], ms = 9000) {
  await clearCaption(page);
  await showStage(
    page,
    `<div style="position:absolute;inset:0;background:linear-gradient(135deg,#1e3a8a 0%,#2D55C8 60%,#3b82f6 100%)"></div>
     <div style="position:relative;color:#fff;width:960px">
       <div style="font-size:46px;font-weight:800;margin-bottom:26px;text-align:center">${esc(title)}</div>
       <ol style="font-size:26px;line-height:1.85;margin:0;padding-inline-start:34px">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ol>
       <div style="text-align:center;margin-top:30px;font-size:22px;opacity:.9">Montra · مونترا — trader.montralift.com</div>
     </div>`,
  );
  await page.waitForTimeout(ms);
  await hideStage(page);
}
