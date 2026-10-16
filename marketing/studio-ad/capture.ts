/**
 * Records the studio clips the ad cuts to, as 30 fps JPEG sequences in
 * <workDir>/clips/<name>/. Time is virtual (Playwright's fake clock): each
 * frame advances the page exactly 1/30 s, so the motion is smooth however
 * slowly the 3D view renders here.
 *
 *   CLIENT_URL=http://localhost:3004 npx tsx capture.ts <workDir> [clip…]
 *
 * Runs against the browser test stack (scripts/ci/browser-stack.sh up) with
 * the cabin catalog seeded; the export clip signs in as the seeded customer.
 */
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import * as path from "path";
import {
  Cursor,
  FPS,
  PanelScroll,
  Swipe,
  cues,
  fx,
  record as recordTo,
  settle,
  tapOn,
  zoom,
  type Rect,
} from "./capture-kit";

const BASE = process.env.CLIENT_URL || "http://localhost:3004";
const [workDir, ...only] = process.argv.slice(2);
const want = (name: string) => !only.length || only.includes(name);
const record = (page: Page, name: string, seconds: number, clip: Rect | undefined, each: (t: number, i: number) => Promise<void>) =>
  recordTo(page, path.join(workDir, "clips", name), seconds, clip, each);


async function open(browser: Browser, opts: { width: number; height: number; scale?: number; mobile?: boolean; locale: "ar" | "en"; mode?: "simple" | "pro"; dark?: boolean; full?: boolean }) {
  const ctx = await browser.newContext({
    viewport: { width: opts.width, height: opts.height },
    deviceScaleFactor: opts.scale ?? 1,
    isMobile: opts.mobile,
    hasTouch: opts.mobile,
  });
  await ctx.addInitScript((o) => {
    localStorage.setItem("preferred-locale", o.locale);
    localStorage.setItem("montra-studio-ui", JSON.stringify({ state: { mode: o.mode ?? "simple", onboarded: true }, version: 0 }));
    // The full renderer (relief maps, real mirror) even on this GPU-less machine.
    if (o.full) localStorage.setItem("montra-quality", "full");
    if (o.dark) localStorage.setItem("montra-theme", JSON.stringify({ state: { theme: "dark" }, version: 0 }));
  }, opts);
  return ctx;
}

async function studio(ctx: BrowserContext, query = ""): Promise<Page> {
  const page = await ctx.newPage();
  await page.goto(`${BASE}/studio${query}`);
  await page.locator("canvas").first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(4000);
  return page;
}

/** Hides every overlay on the canvas (and toasts), leaving the 3D view alone. */
async function canvasOnly(page: Page): Promise<Rect> {
  return page.evaluate(() => {
    const c = document.querySelector("canvas")!;
    let el: HTMLElement = c;
    const section = c.closest("section")!;
    while (el && el !== section) {
      for (const sib of Array.from(el.parentElement!.children)) if (sib !== el) (sib as HTMLElement).style.visibility = "hidden";
      el = el.parentElement!;
    }
    const st = document.createElement("style");
    st.textContent = "[data-sonner-toaster]{display:none!important}";
    document.head.appendChild(st);
    const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
}

/** Orbit by dragging the canvas; released around UI actions (time stands still meanwhile). */
class Orbit {
  private down = false;
  private x = 0;
  constructor(private page: Page, private at: { x: number; y: number }) {}
  async start() {
    this.x = this.at.x;
    await this.page.mouse.move(this.x, this.at.y);
    await this.page.mouse.down();
    this.down = true;
  }
  async step(dx: number, dy = 0) {
    if (!this.down) return;
    this.x += dx;
    await this.page.mouse.move(this.x, this.at.y + dy);
  }
  async pause<T>(fn: () => Promise<T>): Promise<T> {
    const was = this.down;
    if (was) {
      await this.page.mouse.up();
      this.down = false;
    }
    const out = await fn();
    if (was) await this.start();
    return out;
  }
  async stop() {
    if (this.down) await this.page.mouse.up();
    this.down = false;
  }
}

// ─── full-frame 3D clips (portrait, overlays hidden) ────────────────────────
const TALL = { width: 1500, height: 1920, locale: "en" as const, full: !!process.env.AD_FULL };

const SECS = process.env.AD_SECS ? Number(process.env.AD_SECS) : 0;

async function cinema(browser: Browser, name: string, seconds: number, setup: (page: Page, o: Orbit) => Promise<(t: number) => Promise<void>>, opts: { zoomIn?: number; speed?: number; query?: string; mode?: "simple" | "pro" } = {}) {
  const ctx = await open(browser, { ...TALL, mode: opts.mode });
  const page = await studio(ctx, opts.query);
  const rect = await canvasOnly(page);
  const mid = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  await page.clock.install();
  await zoom(page, mid, opts.zoomIn ?? -900);
  await settle(page);
  const orbit = new Orbit(page, mid);
  const tick = await setup(page, orbit);
  await settle(page, 2500);
  await orbit.start();
  await record(page, name, SECS || seconds, rect, async (t) => {
    await tick(t);
    // A slow sway around the three-quarter view rather than a full turn.
    await orbit.step(opts.speed ?? 4 * Math.cos((2 * Math.PI * t) / 8));
  });
  await orbit.stop();
  await ctx.close();
}

/** The ride's floors: [ride time (s), style]. Slow floors behind closing doors, then one per half beat. */
const RIDE_FLOORS: [number, string][] = [
  [3.0, "Grand hotel"],
  [4.5, "Industrial black"],
  [6.0, "Classic wood"],
  [7.5, "Marble & cove light"],
  [9.0, "Royal gold"],
  [10.0, "Modern white"],
  [10.5, "Warm villa"],
  [11.0, "Executive office"],
  [11.5, "Industrial black"],
  [12.0, "Classic wood"],
  [12.5, "Royal gold"],
  [13.0, "Marble & cove light"],
  [13.5, "Grand hotel"],
];

const applyStyle = (page: Page, en: string) => page.getByRole("button", { name: `Apply style: ${en}` }).evaluate((e: HTMLElement) => e.click());

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_EXECUTABLE || undefined,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });

  // Three look-alike plain cabins for the opening (shown greyscale).
  const plain: [string, (p: Page) => Promise<unknown>][] = [
    ["boring1", async () => {}],
    ["boring2", (p) => applyStyle(p, "Smart economy")],
    ["boring3", (p) => applyStyle(p, "Clean clinic")],
  ];
  for (const [name, dress] of plain)
    if (want(name))
      await cinema(browser, name, 1.4, async (page, o) => {
        await o.pause(() => dress(page));
        return async () => {};
      }, { speed: 2.2 });

  if (want("themes"))
    await cinema(browser, "themes", 10, async (page, o) => {
      return cues([
        [1.85, () => o.pause(() => applyStyle(page, "Grand hotel"))],
        [3.85, () => o.pause(() => applyStyle(page, "Modern white"))],
        [5.85, () => o.pause(() => applyStyle(page, "Industrial black"))],
        [7.85, () => o.pause(() => applyStyle(page, "Classic wood"))],
      ]);
    });

  if (want("walls"))
    await cinema(browser, "walls", 10, async (page, o) => {
      await o.pause(async () => {
        await page.getByRole("button", { name: "Walls", exact: true }).evaluate((e: HTMLElement) => e.click());
      });
      const sel = page.getByRole("radiogroup", { name: "Choose a wall" });
      // "Wall finish", or "Upper finish" once the wall is two-tone.
      const finish = page.getByRole("radiogroup", { name: /^(Wall|Upper) finish$/ }).first();
      const pickFinish = async (n: number) => {
        const radios = finish.getByRole("radio");
        await radios.nth(Math.min(n, (await radios.count()) - 1)).evaluate((e: HTMLElement) => e.click());
      };
      return cues([
        [1.8, () => o.pause(async () => { await sel.getByRole("radio", { name: /^Back wall/ }).evaluate((e: HTMLElement) => e.click()); await pickFinish(6); })],
        [3.0, () => o.pause(() => pickFinish(9))],
        [3.8, () => o.pause(() => page.getByRole("switch", { name: "Two-tone wall" }).evaluate((e: HTMLElement) => e.click()))],
        [5.8, () => o.pause(async () => { await sel.getByRole("radio", { name: /^Left wall/ }).evaluate((e: HTMLElement) => e.click()); await page.getByRole("switch", { name: "Panoramic glass" }).evaluate((e: HTMLElement) => e.click()); })],
        [7.8, () => o.pause(async () => { await sel.getByRole("radio", { name: /^Right wall/ }).evaluate((e: HTMLElement) => e.click()); await pickFinish(4); })],
      ]);
    }, { query: "?mode=pro", mode: "pro" }); // panoramic glass is a Pro control

  if (want("lighting"))
    await cinema(browser, "lighting", 6, async (page, o) => {
      // Opening the ceiling panel selects the ceiling (a highlight box in 3D):
      // set the light, then go back to References so the view is clean.
      const jsClick = (l: import("@playwright/test").Locator) => l.evaluate((e: HTMLElement) => e.click());
      const light = async (name: string) => {
        await jsClick(page.getByRole("button", { name: "Ceiling", exact: true }));
        await jsClick(page.getByRole("radiogroup", { name: "Light colour" }).getByRole("radio", { name }));
        await jsClick(page.getByRole("button", { name: "References", exact: true }));
      };
      await o.pause(async () => {
        await applyStyle(page, "Marble & cove light");
        await light("Warm");
      });
      return cues([[2.6, () => o.pause(() => light("Cool"))]]);
    }, { speed: 1.2 });

  if (want("beauty"))
    await cinema(browser, "beauty", 8, async (page, o) => {
      await o.pause(() => applyStyle(page, "Grand hotel"));
      return async () => {};
    }, { speed: 2.4 });

  if (want("walkin")) {
    const ctx = await open(browser, TALL);
    const page = await studio(ctx);
    await applyStyle(page, "Grand hotel");
    await page.waitForTimeout(1500);
    let rect = await canvasOnly(page);
    const mid = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    // The clock is frozen before stepping in, so the fly-in is filmed too
    // (an animation already under way when the clock is swapped never ends).
    await page.clock.install();
    await zoom(page, mid, -450);
    await settle(page);
    let x = mid.x;
    let y = mid.y;
    let looking = false;
    const tick = cues([
      [0.3, async () => {
        const ok = await page.evaluate(() => {
          const b = document.querySelector<HTMLElement>("[data-immersive-tools] button");
          b?.click();
          return !!b;
        });
        if (!ok) throw new Error("walk-in button missing");
        await page.clock.runFor(50);
        rect = await canvasOnly(page);
      }],
      // Widen the view once inside (the wheel steps the field of view up to its 95° cap).
      ...[1.0, 1.08, 1.16, 1.24, 1.32, 1.4].map((at) => [at, async () => {
        await page.mouse.move(mid.x, mid.y);
        await page.mouse.wheel(0, 100);
      }] as [number, () => Promise<unknown>]),
      [1.0, async () => { rect = await canvasOnly(page); }],
      [1.6, async () => {
        await page.mouse.move(x, mid.y);
        await page.mouse.down();
        looking = true;
      }],
    ]);
    await record(page, "walkin", 6, rect, async (t) => {
      await tick(t);
      if (!looking) return;
      // Look around: slowly to one side, then back across the cabin.
      x += t < 3.8 ? -1.3 : 1.1;
      y += t < 2.4 ? 1.2 : 0;
      await page.mouse.move(x, y);
    });
    await page.mouse.up();
    await ctx.close();
  }

  // «الأسانسير المجنون»: standing inside, the cabin turns into another world on every floor.
  // RIDE_FLOORS is shared with the stage (stage time = ride time + 3 s).
  if (want("ride")) {
    const ctx = await open(browser, TALL);
    const page = await studio(ctx);
    await applyStyle(page, "Smart economy");
    await page.waitForTimeout(1500);
    let rect = await canvasOnly(page);
    const mid = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    await page.clock.install();
    await zoom(page, mid, -450);
    await settle(page);
    let x = mid.x;
    let looking = false;
    const tick = cues([
      [0.3, async () => {
        const ok = await page.evaluate(() => {
          const b = document.querySelector<HTMLElement>("[data-immersive-tools] button");
          b?.click();
          return !!b;
        });
        if (!ok) throw new Error("walk-in button missing");
        await page.clock.runFor(50);
        rect = await canvasOnly(page);
      }],
      ...[1.0, 1.08, 1.16, 1.24, 1.32, 1.4].map((at) => [at, async () => {
        await page.mouse.move(mid.x, mid.y);
        await page.mouse.wheel(0, 100);
      }] as [number, () => Promise<unknown>]),
      [1.0, async () => { rect = await canvasOnly(page); }],
      [1.6, async () => {
        await page.mouse.move(x, mid.y);
        await page.mouse.down();
        looking = true;
      }],
      ...RIDE_FLOORS.map(([at, theme]) => [at, () => applyStyle(page, theme)] as [number, () => Promise<unknown>]),
    ]);
    await record(page, "ride", 15, rect, async (t) => {
      await tick(t);
      if (!looking) return;
      // A slow look from wall to wall.
      x += 1.4 * Math.cos((2 * Math.PI * (t - 1.6)) / 6);
      await page.mouse.move(x, mid.y + 40);
    });
    await page.mouse.up();
    await ctx.close();
  }

  // Outside, a new style on every beat while the camera circles.
  if (want("strobe"))
    await cinema(browser, "strobe", 8, async (page, o) => {
      const order = ["Grand hotel", "Industrial black", "Modern white", "Royal gold", "Classic wood", "Marble & cove light", "Warm villa", "Executive office", "Clean clinic"];
      return cues(
        Array.from({ length: 16 }, (_, k) => [0.5 + k * 0.5, () => o.pause(() => applyStyle(page, order[k % order.length]))] as [number, () => Promise<unknown>]),
      );
    }, { speed: 3.2 });

  // ─── the phone (real mobile UI, Arabic) ───────────────────────────────────
  if (want("phone")) {
    const ctx = await open(browser, { width: 390, height: 844, scale: 2, mobile: true, locale: "ar" });
    const page = await studio(ctx);
    await page.clock.install();
    await settle(page);
    await fx(page, "touch");
    const canvas = (await page.locator("canvas").first().boundingBox())!;
    const cx = canvas.x + canvas.width / 2, cy = canvas.y + canvas.height * 0.55;
    const tab = (name: string) => page.getByRole("button", { name, exact: true });
    const group = (name: string) => page.getByRole("radiogroup", { name });
    const pan = new PanelScroll(page);
    const drag = new Swipe(page);
    const tick = cues([
      [0.2, () => drag.start(cx + 60, cy)],
      [1.2, () => drag.end()],
      [1.4, () => tapOn(page, tab("الحوائط"))],
      [1.9, () => pan.to(group("خامة الحوائط"), 0.5)],
      [2.7, () => tapOn(page, group("خامة الحوائط").getByRole("radio").nth(1))],
      [3.6, () => tapOn(page, group("خامة الحوائط").getByRole("radio").nth(4))],
      [4.4, () => tapOn(page, tab("الأرضية"))],
      [4.8, () => pan.to(group("الأرضية والرخام"), 0.4)],
      [5.5, () => tapOn(page, group("الأرضية والرخام").getByRole("radio").nth(2))],
      [6.3, () => tapOn(page, group("الأرضية والرخام").getByRole("radio").nth(4))],
      [7.0, () => tapOn(page, tab("السقف"))],
      [7.4, () => pan.to(group("لون الإضاءة"), 0.4)],
      [8.1, () => tapOn(page, group("لون الإضاءة").getByRole("radio", { name: "دافية" }))],
      [8.6, () => drag.start(cx - 60, cy)],
    ]);
    await record(page, "phone", 10, undefined, async (t) => {
      await tick(t);
      await pan.step();
      await drag.step(-4.5);
    });
    await drag.end();
    await ctx.close();
  }

  // ─── export, share, order (desktop UI, Arabic, signed in) ─────────────────
  if (want("export")) {
    const ctx = await open(browser, { width: 1440, height: 900, locale: "ar" });
    const login = await ctx.newPage();
    await login.goto(`${BASE}/login`);
    await login.locator("#email").fill("customer@elevatorparts.com");
    await login.locator("#password").fill("customer123");
    await login.getByRole("button", { name: "تسجيل الدخول" }).click();
    await login.waitForURL(/\/items(\?|$)/, { timeout: 30_000 });
    await login.close();
    const page = await studio(ctx);
    await page.getByRole("button", { name: "طبّق ستايل: فندقي فاخر" }).click();
    await page.waitForTimeout(1500);
    await page.clock.install();
    await settle(page);
    await fx(page, "cursor");
    const cur = new Cursor(page, { x: 900, y: 600 });
    const btn = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" }).first();
    const item = (n: number) => page.getByRole("menuitem").nth(n);
    const tick = cues([
      [0.2, () => cur.toward(btn("تصدير"))],
      [0.9, () => cur.click()],
      [1.2, () => cur.toward(item(0))],
      [2.6, () => cur.toward(item(1))],
      [3.6, () => page.keyboard.press("Escape")],
      [3.7, () => cur.toward(btn("مشاركة"))],
      [4.3, () => cur.click()],
      [4.6, () => page.evaluate(() => {
        // The demo stack's address is no place for an ad: show the public one.
        for (const i of Array.from(document.querySelectorAll("input"))) if (i.value.includes("/studio/shared/")) i.value = i.value.replace(/^https?:\/\/[^/]+/, "https://montralift.com");
      })],
      [5.0, () => cur.toward(page.getByRole("link", { name: /واتساب/ }).first())],
      [6.0, () => page.keyboard.press("Escape")],
      [6.1, () => cur.toward(btn("اطلب"))],
      [6.8, () => cur.click()],
      [7.6, () => cur.move({ x: 760, y: 560 })],
    ]);
    await record(page, "export", 10, undefined, async (t) => {
      await tick(t);
      // The review page: ease down to the factory's price.
      if (t >= 7.9) {
        const k = Math.min(1, (t - 7.9) / 1.6);
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        await page.evaluate((y) => window.scrollTo(0, y), e * 560);
      }
      await cur.step();
    });
    await ctx.close();
  }

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
