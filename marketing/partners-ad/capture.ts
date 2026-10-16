/**
 * Records the partners reel's clips (suppliers and cabin factories) as 30 fps
 * JPEG sequences in <workDir>/clips/<name>/, from the browser test stack.
 * Run setup.ts first: it leaves an order for the seeded supplier and a cabin
 * order offer for the demo factory in <workDir>/setup.json.
 *
 *   npx tsx capture.ts <workDir> [clip…]      (from e2e/, NODE_PATH=e2e/node_modules)
 */
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { Cursor, cues, fx, record, settle, tapOn } from "../studio-ad/capture-kit";

const CLIENT = process.env.CLIENT_URL || "http://localhost:3004";
const TRADER = process.env.TRADER_URL || "http://localhost:3002";
const [workDir, ...only] = process.argv.slice(2);
const want = (name: string) => !only.length || only.includes(name);
const setup = JSON.parse(fs.readFileSync(path.join(workDir, "setup.json"), "utf8"));
const SUPPLIER = { email: "trader1@elevatorparts.com", password: "trader123" };

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const LAPTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

async function context(browser: Browser, opts: object) {
  const ctx = await browser.newContext({ ...opts, locale: "ar-EG" });
  await ctx.addInitScript(() => {
    localStorage.setItem("preferred-locale", "ar");
    localStorage.setItem("trader-preferred-locale", "ar");
    document.cookie = "trader-locale=ar; path=/";
  });
  return ctx;
}

async function traderLogin(ctx: BrowserContext, email: string, password: string) {
  const page = await ctx.newPage();
  await page.goto(`${TRADER}/login`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: /^(دخول|تسجيل الدخول)$/ }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  return page;
}

/** Opens `url` with the real clock, then freezes time for recording. */
async function freeze(page: Page, url: string, ready: Locator, kind: "touch" | "cursor") {
  await page.goto(url);
  await ready.first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await page.clock.install();
  await settle(page, 500);
  await fx(page, kind);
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
  constructor(private page: Page) {}
  type(text: string) {
    this.queue.push(...text);
  }
  async step() {
    if (!this.queue.length || this.tick++ % 2) return;
    await this.page.keyboard.type(this.queue.shift()!);
  }
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_EXECUTABLE || undefined });
  const out = (name: string) => path.join(workDir, "clips", name);

  // Customers browsing the store, on a phone.
  if (want("store")) {
    const ctx = await context(browser, PHONE);
    const page = await ctx.newPage();
    await freeze(page, `${CLIENT}/items`, page.locator("main a[href*='/items/']"), "touch");
    const scroll = new WindowScroll(page);
    const tick = cues([[0.2, () => scroll.toY(1400, 3.6)]]);
    await record(page, out("store"), 4, undefined, async (t) => {
      await tick(t);
      await scroll.step();
    });
    await ctx.close();
  }

  // The join page: pick «مورد قطع غيار», fill the form, send it.
  if (want("join")) {
    const ctx = await context(browser, PHONE);
    const page = await ctx.newPage();
    const types = page.getByRole("radiogroup", { name: "نوع النشاط" });
    await page.goto(`${CLIENT}/join`);
    await types.waitFor({ timeout: 30_000 });
    await types.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 140));
    await page.waitForTimeout(1200);
    await page.clock.install();
    await settle(page, 400);
    await fx(page, "touch");
    const typer = new Typer(page);
    const scroll = new WindowScroll(page);
    const field = (id: string) => page.locator(`#join-${id}`);
    const fill = (id: string, text: string) => async () => {
      await tapOn(page, field(id));
      typer.type(text);
    };
    const tick = cues([
      [0.4, () => tapOn(page, types.getByRole("radio").first())],
      [1.0, () => scroll.toElement(field("companyName"), 160, 0.5)],
      [1.6, fill("companyName", "النيل لقطع غيار المصاعد")],
      [3.3, fill("contactName", "محمود")],
      [4.0, fill("phone", "01012345678")],
      [4.9, () => scroll.toElement(field("governorate"), 220, 0.4)],
      [5.4, fill("governorate", "القاهرة")],
      [6.1, () => scroll.toElement(page.getByRole("button", { name: "ابعت طلب الانضمام" }), 520, 0.5)],
      [6.8, () => tapOn(page, page.getByRole("button", { name: "ابعت طلب الانضمام" }))],
      [7.4, () => scroll.toElement(page.getByRole("status"), 120, 0.4).catch(() => {})],
    ]);
    await record(page, out("join"), 8, undefined, async (t) => {
      await tick(t);
      await typer.step();
      await scroll.step();
    });
    await ctx.close();
  }

  // Quick edit: new prices and stock, then save.
  if (want("quick")) {
    const ctx = await context(browser, LAPTOP);
    const page = await traderLogin(ctx, SUPPLIER.email, SUPPLIER.password);
    await freeze(page, `${TRADER}/dashboard/listings/quick-edit`, page.locator('[data-qe="price"]'), "cursor");
    const cur = new Cursor(page, { x: 1100, y: 500 });
    const typer = new Typer(page);
    const price = (n: number) => page.locator('[data-qe="price"]').nth(n);
    const stock = (n: number) => page.locator('[data-qe="stock"]').nth(n);
    const aim = (box: Locator) => () => cur.toward(box);
    // A small, realistic price move (+5%), so nothing is held for review.
    const typeInto = (box: Locator, text: string) => async () => {
      await cur.click();
      await page.keyboard.press("Control+A");
      const now = Number((await box.inputValue()).replace(/,/g, ""));
      typer.type(text === "+5%" && now > 0 ? String(Math.round(now * 1.05)) : text);
    };
    const tick = cues([
      [0.2, aim(price(0))],
      [0.7, typeInto(price(0), "+5%")],
      [1.6, () => page.keyboard.press("Enter")],
      [1.7, () => page.keyboard.press("Control+A")],
      [1.8, () => (typer.type("40"), Promise.resolve())],
      [2.4, aim(price(1))],
      [2.9, typeInto(price(1), "+5%")],
      [3.7, aim(stock(2))],
      [4.1, typeInto(stock(2), "25")],
      [4.8, aim(price(3))],
      [5.2, typeInto(price(3), "+5%")],
      [5.9, () => cur.toward(page.getByRole("button", { name: /^احفظ / }))],
      [6.5, () => cur.click()],
      [7.3, () => cur.toward(page.getByRole("alertdialog").or(page.getByRole("dialog")).getByRole("button", { name: "احفظ", exact: true }))],
      [7.8, () => cur.click()],
    ]);
    await record(page, out("quick"), 9, undefined, async (t) => {
      await tick(t);
      await typer.step();
      await cur.step();
    });
    await ctx.close();
  }

  // The order the WhatsApp message points to: ship it.
  if (want("order")) {
    const ctx = await context(browser, LAPTOP);
    const page = await traderLogin(ctx, SUPPLIER.email, SUPPLIER.password);
    const ship = page.getByRole("button", { name: "جهّز واشحن" }).filter({ visible: true });
    await freeze(page, `${TRADER}/dashboard/orders/${setup.supplier.subOrderId}`, ship, "cursor");
    const cur = new Cursor(page, { x: 800, y: 600 });
    const dialog = page.getByRole("dialog");
    const tick = cues([
      [0.3, () => cur.toward(ship.first())],
      [1.4, () => cur.click()],
      [2.2, () => cur.toward(dialog.getByRole("radio").first())],
      [3.0, () => cur.click()],
      [3.7, () => cur.toward(dialog.getByRole("button", { name: "أكّد الشحن" }))],
      [4.6, () => cur.click()],
    ]);
    await record(page, out("order"), 6, undefined, async (t) => {
      await tick(t);
      await cur.step();
    });
    await ctx.close();
  }

  // A cabin factory's offer: the full spec, then accept.
  if (want("cabin")) {
    const ctx = await context(browser, LAPTOP);
    const page = await traderLogin(ctx, setup.cabin.factoryEmail, setup.cabin.factoryPassword);
    const accept = page.getByRole("button", { name: "اقبل العرض" });
    await freeze(page, `${TRADER}/dashboard/cabin-orders/${setup.cabin.cabinOrderId}`, page.locator("main h1"), "cursor");
    const cur = new Cursor(page, { x: 900, y: 500 });
    const scroll = new WindowScroll(page);
    const tick = cues([
      [0.4, () => scroll.toY(520, 2.4)],
      [3.2, () => scroll.toY(1100, 2.2)],
      [5.6, () => scroll.toY(0, 1.0)],
      [6.7, () => cur.toward(accept.first()).catch(() => {})],
    ]);
    await record(page, out("cabin"), 8, undefined, async (t) => {
      await tick(t);
      await scroll.step();
      await cur.step();
    });
    await ctx.close();
  }

  // The supplier's home: orders and money at a glance.
  if (want("home")) {
    const ctx = await context(browser, LAPTOP);
    const page = await traderLogin(ctx, SUPPLIER.email, SUPPLIER.password);
    await freeze(page, `${TRADER}/dashboard`, page.locator("main h1"), "cursor");
    const scroll = new WindowScroll(page);
    const tick = cues([[0.8, () => scroll.toY(150, 3.5)]]);
    await record(page, out("home"), 6, undefined, async (t) => {
      await tick(t);
      await scroll.step();
    });
    await ctx.close();
  }

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
