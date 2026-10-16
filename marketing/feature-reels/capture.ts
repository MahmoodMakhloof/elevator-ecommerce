/**
 * Records the feature reels' clips from the browser test stack as 30 fps JPEG
 * sequences in <workDir>/clips/<name>/. Run setup.ts first (it leaves the
 * quote-only product in <workDir>/setup.json).
 *
 *   npx tsx capture.ts <workDir> [clip…]      (from e2e/, NODE_PATH=e2e/node_modules)
 *
 * Clips: quote (product → cart → request sent), quote-accept (the priced
 * quote, accepted), repair, install, maint (service pages and booking), project
 * (laptop: a three-building project and its bill of materials), calc (the
 * price calculator, figures blurred; run calc-setup.ts first).
 */
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { cues, fx, record, settle, tapOn, Cursor } from "../studio-ad/capture-kit";
import { CREDS } from "../../e2e/tests/helpers";
import { apiLogin, ok } from "../../e2e/tests/money-flow-helpers";

const CLIENT = process.env.CLIENT_URL || "http://localhost:3004";
const [workDir, ...only] = process.argv.slice(2);
const want = (name: string) => !only.length || only.includes(name);
const setupFile = path.join(workDir, "setup.json");
const setup = JSON.parse(fs.readFileSync(setupFile, "utf8"));

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const LAPTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

const DEMO_UPLOADS = path.resolve(__dirname, "../../backend/uploads");

async function context(browser: Browser, opts: object) {
  const ctx = await browser.newContext({ ...opts, locale: "ar-EG" });
  // Next refuses to optimise images from a loopback host; serve the demo
  // uploads straight from disk instead (capture only).
  await ctx.route("**/_next/image?**", async (route) => {
    const src = new URL(route.request().url()).searchParams.get("url") ?? "";
    const m = /\/uploads\/(.+)$/.exec(src);
    const file = m ? path.join(DEMO_UPLOADS, decodeURIComponent(m[1])) : "";
    if (file && fs.existsSync(file)) await route.fulfill({ path: file, contentType: "image/jpeg" });
    else await route.continue();
  });
  await ctx.addInitScript(() => {
    localStorage.setItem("preferred-locale", "ar");
    // The floating WhatsApp / chat buttons would sit over every shot.
    const style = document.createElement("style");
    style.textContent = "a[aria-label*='واتساب'][class*='fixed'],[data-chat-launcher],nextjs-portal{display:none!important}";
    document.documentElement.appendChild(style);
  });
  return ctx;
}

/** Opens `url` with the real clock, then freezes time for recording. */
async function freeze(page: Page, url: string, ready: Locator, kind: "touch" | "cursor") {
  await page.goto(url);
  await ready.first().waitFor({ timeout: 45_000 });
  await page.waitForTimeout(1500);
  await hideFloating(page);
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.clock.install();
  await settle(page, 500);
  await fx(page, kind);
}

/** The floating WhatsApp / chat launchers, whatever their markup. */
async function hideFloating(page: Page) {
  await page.evaluate(() => {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      const cs = getComputedStyle(el);
      if (cs.position !== "fixed") continue;
      const r = el.getBoundingClientRect();
      const corner = r.width < 120 && r.height < 200 && r.bottom > innerHeight - 260;
      if (corner) el.style.display = "none";
    }
  });
}

/** Eased window scroll, a little per frame. */
class WindowScroll {
  private from = 0;
  private to = 0;
  private n = 0;
  private i = 0;
  constructor(private page: Page) {}
  async toY(y: number, secs: number) {
    this.from = await this.page.evaluate(() => window.scrollY);
    this.to = y;
    this.n = Math.max(1, Math.round(secs * 30));
    this.i = 0;
  }
  async toElement(target: Locator, offset: number, secs: number) {
    const y = await target.first().evaluate((el, off) => el.getBoundingClientRect().top + window.scrollY - off, offset);
    await this.toY(y, secs);
  }
  async step() {
    if (this.i >= this.n) return;
    this.i++;
    const k = this.i / this.n;
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    await this.page.evaluate((y) => window.scrollTo(0, y), this.from + (this.to - this.from) * e);
  }
}

/** Types into the focused field one character every other frame. */
class Typer {
  private queue: string[] = [];
  private tick = 0;
  constructor(private page: Page, private every = 2) {}
  type(text: string) {
    this.queue.push(...text);
  }
  async step() {
    if (!this.queue.length || this.tick++ % this.every) return;
    await this.page.keyboard.type(this.queue.shift()!);
  }
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_EXECUTABLE || undefined });
  const out = (name: string) => path.join(workDir, "clips", name);

  // The quote request, as a guest on a phone: the product with no price → the
  // cart → name, mobile, address → sent.
  if (want("quote")) {
    const ctx = await context(browser, PHONE);
    const page = await ctx.newPage();
    const productUrl = `${CLIENT}/items/${encodeURIComponent(setup.quoteItem.slug || setup.quoteItem.id)}`;
    const addBtn = page.getByRole("button", { name: "ضيف لطلب عرض السعر" }).filter({ visible: true }).first();
    await freeze(page, productUrl, addBtn, "touch");
    const scroll = new WindowScroll(page);
    let tick = cues([
      [0.3, () => scroll.toY(160, 1.0)],
      [1.6, () => tapOn(page, addBtn)],
    ]);
    await record(page, out("quote-a"), 3.6, undefined, async (t) => {
      await tick(t);
      await scroll.step();
    });

    // The cart, in a second tab of the same session (the cart lives in localStorage).
    const cart = await ctx.newPage();
    const field = (id: string) => cart.locator(`#quote-${id}`);
    await freeze(cart, `${CLIENT}/cart`, field("contactName"), "touch");
    const cscroll = new WindowScroll(cart);
    const typer = new Typer(cart);
    const fill = (id: string, text: string) => async () => {
      await tapOn(cart, field(id));
      typer.type(text);
    };
    tick = cues([
      [0.8, () => cscroll.toElement(field("contactName"), 330, 0.9)],
      [2.0, fill("contactName", "م. أحمد سمير")],
      [3.3, async () => {
        await tapOn(cart, field("phone"));
        await cart.keyboard.press("Control+A");
        typer.type("01098765432");
      }],
      [4.6, () => cscroll.toElement(field("governorate"), 200, 0.5)],
      [5.2, fill("governorate", "القاهرة")],
      [6.1, fill("address", "٢٢ شارع النزهة، مصر الجديدة")],
      [7.9, () => cscroll.toElement(cart.getByText("إنستاباي", { exact: true }), 300, 0.5)],
      [8.5, () => tapOn(cart, cart.getByText("إنستاباي", { exact: true }))],
      [9.1, () => cscroll.toElement(cart.getByRole("button", { name: "إرسال طلب عرض السعر" }), 520, 0.5)],
      [9.8, () => tapOn(cart, cart.getByRole("button", { name: "إرسال طلب عرض السعر" }))],
      [10.6, () => cscroll.toY(0, 0.1)],
    ]);
    await record(cart, out("quote-b"), 14, undefined, async (t) => {
      await tick(t);
      await typer.step();
      await cscroll.step();
    });
    const page2 = cart;
    const url = page2.url();
    const token = /#t=([A-Za-z0-9_-]+)/.exec(url)?.[1];
    if (!token) throw new Error(`quote request not sent, at ${url}`);
    setup.quoteToken = token;
    fs.writeFileSync(setupFile, JSON.stringify(setup, null, 2));
    await ctx.close();
  }

  // The team prices it (API), then the customer opens the link and accepts.
  if (want("quote-accept")) {
    const admin = await apiLogin(CREDS.admin.email, CREDS.admin.password, "admin");
    const customerView = await (await fetch(`${new URL(CLIENT).origin.replace("3004", "4422")}/api/v1/quote-requests/access`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: CLIENT, "X-Montra-App": "client" },
      body: JSON.stringify({ token: setup.quoteToken }),
    })).json();
    const detail = await ok<any>(admin.api.get(`admin/quote-requests/${customerView.id}`), "quote detail");
    if (detail.status === "NEW") {
      await ok(
        admin.api.put(`admin/quote-requests/${detail.id}/quote`, {
          data: {
            lines: detail.items.map((i: any) => ({ id: i.id, unitPrice: 3850, unitCost: 3300, sourceNote: "demo" })),
            shippingFee: 0,
            deliveryDays: 2,
            validDays: 3,
            customerNote: "القطعة أصلية ومتوفرة — بتوصلك خلال يومين.",
          },
        }),
        "send quote",
      );
    }
    const ctx = await context(browser, PHONE);
    const page = await ctx.newPage();
    const accept = page.getByRole("button", { name: "موافق على العرض" });
    await freeze(page, `${CLIENT}/quote/track#t=${setup.quoteToken}`, accept, "touch");
    const scroll = new WindowScroll(page);
    const tick = cues([
      [0.4, () => scroll.toElement(page.getByTestId("quote-total"), 420, 1.4)],
      [2.6, () => scroll.toElement(accept, 520, 0.8)],
      [3.8, () => tapOn(page, accept)],
      [4.6, () => scroll.toY(0, 0.8)],
    ]);
    await record(page, out("quote-accept"), 7, undefined, async (t) => {
      await tick(t);
      await scroll.step();
    });
    await ctx.close();
  }

  // Repair: the booking form — building, floors, what is wrong.
  if (want("repair")) {
    const ctx = await context(browser, PHONE);
    const page = await ctx.newPage();
    await freeze(page, `${CLIENT}/services/book?type=REPAIR`, page.locator("#floors"), "touch");
    const scroll = new WindowScroll(page);
    const typer = new Typer(page, 1);
    const tick = cues([
      [0.3, () => scroll.toElement(page.getByText("نوع المبنى", { exact: false }), 120, 0.6)],
      [1.0, () => tapOn(page, page.getByRole("button", { name: "سكني" }).first())],
      [1.6, async () => {
        await tapOn(page, page.locator("#floors"));
        typer.type("8");
      }],
      [2.2, () => scroll.toElement(page.getByText("الحمولة المطلوبة", { exact: false }), 120, 0.5)],
      [2.8, () => tapOn(page, page.getByRole("button", { name: "630" }).first())],
      [3.4, () => scroll.toElement(page.locator("#problemDescription"), 260, 0.6)],
      [4.1, async () => {
        await tapOn(page, page.locator("#problemDescription"));
        typer.type("الأسانسير بيقف بين الدورين وبيعمل صوت عالي");
      }],
      [7.6, () => scroll.toElement(page.getByRole("button", { name: "التالي" }), 600, 0.6)],
      [8.3, () => tapOn(page, page.getByRole("button", { name: "التالي" }))],
      [8.8, () => scroll.toY(0, 0.4)],
    ]);
    await record(page, out("repair"), 11, undefined, async (t) => {
      await tick(t);
      await typer.step();
      await scroll.step();
    });
    await ctx.close();
  }

  // The price calculator on a phone. The rate card on the test stack is a
  // placeholder (calc-setup.ts), so every figure it prints is blurred.
  if (want("calc")) {
    const ctx = await context(browser, PHONE);
    const page = await ctx.newPage();
    await freeze(page, `${CLIENT}/elevator-price-calculator`, page.getByText("نوع المبنى"), "touch");
    await page.addStyleTag({
      content:
        "html{scroll-behavior:auto!important}[aria-live='polite'] p.text-electric,[aria-live='polite'] td{filter:blur(11px)}",
    });
    const scroll = new WindowScroll(page);
    const plus = page.getByRole("button", { name: "أكتر" });
    const result = page.locator("[aria-live='polite']");
    const tick = cues([
      [0.3, () => scroll.toElement(page.locator("legend", { hasText: "نوع المبنى" }), 90, 0.6)],
      [1.0, () => tapOn(page, page.getByRole("button", { name: "عمارة سكنية" }))],
      [1.6, () => tapOn(page, plus)],
      [1.95, () => tapOn(page, plus)],
      [2.3, () => tapOn(page, plus)],
      [2.65, () => tapOn(page, plus)],
      [3.1, () => scroll.toElement(page.locator("legend", { hasText: "الحمولة" }), 90, 0.5)],
      [3.7, () => tapOn(page, page.getByRole("button", { name: /1000/ }))],
      [4.3, () => scroll.toElement(page.locator("legend", { hasText: "الفئة" }), 90, 0.5)],
      [4.9, () => tapOn(page, page.getByRole("button", { name: /فاخر/ }))],
      [5.6, () => scroll.toElement(result, 70, 0.8)],
    ]);
    await record(page, out("calc"), 9, undefined, async (t) => {
      await tick(t);
      await scroll.step();
    });
    await ctx.close();
  }

  // New installation and maintenance contracts: the service pages, scrolled.
  for (const [name, url, secs] of [
    ["install", "/services/installation", 9],
    ["maint", "/services/maintenance", 9],
  ] as const) {
    if (!want(name)) continue;
    const ctx = await context(browser, PHONE);
    const page = await ctx.newPage();
    await freeze(page, `${CLIENT}${url}`, page.locator("main h1"), "touch");
    const scroll = new WindowScroll(page);
    const height = await page.evaluate(() => document.body.scrollHeight - innerHeight);
    const tick = cues([
      [0.6, () => scroll.toY(Math.min(height * 0.33, 900), 2.4)],
      [3.6, () => scroll.toY(Math.min(height * 0.66, 1900), 2.4)],
      [6.6, () => scroll.toY(Math.min(height * 0.9, 2700), 2.0)],
    ]);
    await record(page, out(name), secs, undefined, async (t) => {
      await tick(t);
      await scroll.step();
    });
    await ctx.close();
  }

  // A whole project on a laptop: name it, three steps, the bill of materials appears.
  if (want("project")) {
    const ctx = await context(browser, LAPTOP);
    const page = await ctx.newPage();
    await page.goto(`${CLIENT}/login`);
    await page.locator("#email").fill(CREDS.customer.email);
    await page.locator("#password").fill(CREDS.customer.password);
    await page.getByRole("button", { name: /تسجيل الدخول/ }).click();
    await page.waitForURL(/\/items/, { timeout: 30_000 });
    await freeze(page, `${CLIENT}/projects/new`, page.locator("#name"), "cursor");
    const cur = new Cursor(page, { x: 900, y: 500 });
    const typer = new Typer(page, 1);
    const scroll = new WindowScroll(page);
    const numbers = page.locator("main input[type=number]");
    const next = page.getByRole("button", { name: "التالي" });
    // The visible click, then focus and select explicitly: a raw click on a
    // number field does not always move focus under the frozen clock.
    const setNumber = (i: number, v: string) => async () => {
      await cur.click();
      await numbers.nth(i).focus();
      await numbers.nth(i).evaluate((el: HTMLInputElement) => el.select());
      typer.type(v);
    };
    const tick = cues([
      [0.1, () => scroll.toElement(page.locator("#name"), 260, 0.8)],
      [0.9, () => cur.toward(page.locator("#name"))],
      [1.4, async () => {
        await cur.click();
        await page.locator("#name").focus();
        typer.type("أبراج النيل — ٣ مباني");
      }],
      [3.0, () => cur.toward(numbers.nth(0))],
      [3.4, setNumber(0, "3")],
      [3.8, () => cur.toward(numbers.nth(1))],
      [4.2, setNumber(1, "12")],
      [4.7, () => cur.toward(numbers.nth(2))],
      [5.1, setNumber(2, "6")],
      [5.6, () => scroll.toElement(next, 640, 0.5)],
      [6.2, () => cur.toward(next)],
      [6.7, () => cur.click()],
      [7.4, () => scroll.toY(300, 0.5)],
      [8.2, () => scroll.toElement(next, 640, 0.6)],
      [8.9, () => cur.toward(next)],
      [9.3, () => cur.click()],
      [9.9, () => scroll.toElement(page.getByRole("button", { name: "إنشاء المشروع" }), 640, 0.5)],
      [10.5, () => cur.toward(page.getByRole("button", { name: "إنشاء المشروع" }))],
      [11.0, () => cur.click()],
      [12.4, () => scroll.toY(200, 0.8)],
      [14.0, () => cur.toward(page.getByRole("button", { name: /تأكيد القائمة/ }))],
    ]);
    await record(page, out("project"), 16, undefined, async (t) => {
      await tick(t);
      await typer.step();
      await scroll.step();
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
