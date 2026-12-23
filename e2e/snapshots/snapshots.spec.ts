import fs from "node:fs";
import { test, type Page } from "@playwright/test";
import { CREDS, submitClientEmailLogin } from "../tests/helpers";
import { REGISTERED_CUSTOMER_PASSWORD, apiLogin, ok, registerCustomer } from "../tests/money-flow-helpers";
import { API_URL, TRADER_URL } from "../playwright.config";

/**
 * UI snapshots for design review (not assertions). Each page is captured at
 * phone and desktop widths into snapshots/out/<viewport>/<name>.png; the
 * ui-snapshots workflow pushes them to the `ui-snapshots` branch.
 */
const OUT = process.env.SNAPSHOT_OUT || "snapshots/out";

async function shot(page: Page, name: string, path: string, folder?: string) {
  try {
    await page.goto(path, { waitUntil: "networkidle", timeout: 45_000 });
  } catch {
    /* capture whatever rendered */
  }
  await page.waitForTimeout(900);
  // Scroll through once so scroll-triggered reveals and lazy images render
  // before the full-page capture, then return to the top. Instant: the site
  // sets `scroll-behavior: smooth`, which would swallow quick steps.
  await page
    .evaluate(async () => {
      const step = Math.max(300, Math.floor(window.innerHeight * 0.8));
      for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
        window.scrollTo({ top: y, behavior: "instant" });
        await new Promise((r) => setTimeout(r, 120));
      }
      window.scrollTo({ top: 0, behavior: "instant" });
    })
    .catch(() => undefined);
  await page.waitForTimeout(700);
  const vp = page.viewportSize();
  const tag = folder ?? (vp && vp.width < 600 ? "phone" : "desktop");
  await page.screenshot({ path: `${OUT}/${tag}/${name}.png`, fullPage: true });
}

/**
 * Mobile QA numbers for the page on screen: horizontal overflow and tap
 * targets under 44×44 (visible links, buttons, inputs; inline text links in
 * running text are skipped). Written next to the PNGs as qa.json.
 */
async function qa(page: Page) {
  return page
    .evaluate(() => {
      const vw = window.innerWidth;
      const overflow = document.documentElement.scrollWidth - vw;
      const small: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, [role=button]")) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(el).visibility === "hidden") continue;
        if (el.tagName === "A" && getComputedStyle(el).display === "inline" && el.closest("p")) continue;
        if (r.width < 44 || r.height < 44) {
          const label = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("placeholder") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40);
          small.push(`${Math.round(r.width)}x${Math.round(r.height)} ${label}`);
        }
      }
      const wide = [...document.querySelectorAll<HTMLElement>("body *")]
        .filter((el) => el.getBoundingClientRect().right > vw + 1 || el.getBoundingClientRect().left < -1)
        .filter((el) => !el.closest("[aria-hidden=true], .clients-marquee, [data-scroll-row]"))
        .slice(0, 8)
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`);
      return { overflow, small: small.slice(0, 30), smallCount: small.length, wide };
    })
    .catch((e) => ({ error: String(e) }));
}

/** The first product's page (slug or id), for the product snapshots. */
async function firstItemPath(page: Page): Promise<string | null> {
  try {
    const res = await page.request.get(`${API_URL}/client/items?limit=1`);
    const body = (await res.json()) as { items?: Array<{ slug?: string; id: string }> };
    const it = body.items?.[0];
    return it ? `/items/${encodeURIComponent(it.slug || it.id)}` : null;
  } catch {
    return null;
  }
}

for (const vp of [
  { name: "phone", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: "desktop", viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
]) {
  test.describe(vp.name, () => {
    test.use({ viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, locale: "ar-EG" });

    test(`guest pages (${vp.name})`, async ({ page }) => {
      test.setTimeout(240_000);
      for (const [name, path] of [
        ["01-home-guest", "/"],
        ["02-need", "/need"],
        ["03-market", "/market"],
        ["04-items", "/items"],
        ["05-technicians", "/technicians"],
        ["06-login", "/login"],
      ] as const) await shot(page, name, path);
      // The home again with reduced motion: every scene on its final key frame,
      // so reviewers see each animation's end state in one full-page capture.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await shot(page, "01b-home-guest-still", "/");
      await page.emulateMedia({ reducedMotion: "no-preference" });
    });

    test(`technician journey (${vp.name})`, async ({ page }) => {
      test.setTimeout(300_000);
      const stamp = `${Date.now().toString(36)}${vp.name}`;
      const customer = await registerCustomer(`snap${vp.name}`);
      let requestId: string | undefined;
      try {
        const req = await ok(customer.api.post("market/requests", { data: { title: `كارت كنترول ٨ وقفات ${stamp}`, countryCode: "EG", description: "مصعد ركاب ٦ أدوار" } }), "create request");
        requestId = req.id;
        const trader = await apiLogin(CREDS.trader.email, CREDS.trader.password, "trader");
        await ok(trader.api.put(`trader/market/requests/${requestId}/offer`, { data: { lines: [{ line: 1, unitPrice: 4150 }], total: 4150 } }), "offer");
      } catch (e) {
        console.log("snapshot setup:", String(e));
      }
      await page.goto("/login");
      await submitClientEmailLogin(page, customer.user.email, REGISTERED_CUSTOMER_PASSWORD);
      await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 }).catch(() => undefined);
      await shot(page, "10-home-signed-in", "/");
      await shot(page, "11-market-new-request", "/market");
      await shot(page, "12-my-requests", "/market/requests");
      if (requestId) await shot(page, "13-request-offers", `/market/requests/${requestId}`);
      await shot(page, "14-account", "/account");
    });
  });
}

/**
 * Mobile QA pass (owner, 2026-12-07: «no errors like this, especially on
 * mobile»): the main public pages at 360, 390 and 430px, guest and signed in,
 * into out/mobile-<width>/; the header alone (viewport) for both states; the
 * help button expanded; and qa.json with overflow and small tap targets.
 */
const QA_PAGES: Array<[string, string]> = [
  ["m01-home", "/"],
  ["m02-cart", "/cart"],
  ["m04-market", "/market"],
  ["m05-tenders", "/tenders"],
  ["m06-studio", "/studio"],
  ["m07-join", "/join"],
  ["m08-categories", "/categories"],
];
for (const width of [360, 390, 430]) {
  test.describe(`mobile QA ${width}`, () => {
    test.use({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true, locale: "ar-EG" });
    test(`public pages at ${width}px`, async ({ page }) => {
      test.setTimeout(420_000);
      const folder = `mobile-${width}`;
      const report: Record<string, unknown> = {};
      const item = await firstItemPath(page);
      const pages = [...QA_PAGES];
      if (item) pages.splice(2, 0, ["m03-item", item]);
      for (const [name, path] of pages) {
        await shot(page, name, path, folder);
        report[name] = await qa(page);
      }
      // The header alone (guest), then the help button opened.
      await page.goto("/cart", { waitUntil: "networkidle" }).catch(() => undefined);
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${OUT}/${folder}/h1-header-guest.png` });
      const help = page.getByTestId("help-fab").getByRole("button").last();
      // Desktop only: on phones the assistant is in «الرسائل».
      if (await help.isVisible().catch(() => false)) {
        await help.click().catch(() => undefined);
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${OUT}/${folder}/h3-help-open.png` });
      }
      // Signed in: the header, the drawer it opens, and the cart page.
      const customer = await registerCustomer(`qa${width}`);
      await page.goto("/login");
      await submitClientEmailLogin(page, customer.user.email, REGISTERED_CUSTOMER_PASSWORD);
      await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 }).catch(() => undefined);
      await page.goto("/cart", { waitUntil: "networkidle" }).catch(() => undefined);
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${OUT}/${folder}/h2-header-signed-in.png` });
      report["h2-header-signed-in"] = await qa(page);
      const menu = page.locator("header").getByTestId("account-menu");
      if (await menu.count()) {
        await menu.first().click().catch(() => undefined);
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${OUT}/${folder}/h4-menu-signed-in.png` });
        await page.keyboard.press("Escape").catch(() => undefined);
      }
      fs.mkdirSync(`${OUT}/${folder}`, { recursive: true });
      fs.writeFileSync(`${OUT}/${folder}/qa.json`, JSON.stringify(report, null, 2));
    });
  });
}

test.use({ locale: "ar-EG" });
test("trader inbox (desktop)", async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext({ locale: "ar-EG", viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${TRADER_URL}/login?method=email`);
  await page.locator("#email").fill(CREDS.trader.email).catch(() => undefined);
  await page.locator("#password").fill(CREDS.trader.password).catch(() => undefined);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(4000);
  await shot(page, "20-trader-market", `${TRADER_URL}/dashboard/market`);
  await ctx.close();
});
