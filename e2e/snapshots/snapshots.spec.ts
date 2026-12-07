import { test, type Page } from "@playwright/test";
import { CREDS, submitClientEmailLogin } from "../tests/helpers";
import { REGISTERED_CUSTOMER_PASSWORD, apiLogin, ok, registerCustomer } from "../tests/money-flow-helpers";
import { TRADER_URL } from "../playwright.config";

/**
 * UI snapshots for design review (not assertions). Each page is captured at
 * phone and desktop widths into snapshots/out/<viewport>/<name>.png; the
 * ui-snapshots workflow pushes them to the `ui-snapshots` branch.
 */
const OUT = process.env.SNAPSHOT_OUT || "snapshots/out";

async function shot(page: Page, name: string, path: string) {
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
  const tag = vp && vp.width < 600 ? "phone" : "desktop";
  await page.screenshot({ path: `${OUT}/${tag}/${name}.png`, fullPage: true });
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
