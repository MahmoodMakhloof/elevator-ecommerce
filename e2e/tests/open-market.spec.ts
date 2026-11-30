import { expect, test } from "@playwright/test";
import { TRADER_URL } from "../playwright.config";
import { CREDS } from "./helpers";
import {
  REGISTERED_CUSTOMER_PASSWORD,
  apiLogin,
  loginTraderAs,
  ok,
  registerCustomer,
} from "./money-flow-helpers";

/**
 * Open market («السوق المفتوح», docs/OPEN_MARKET.md) across the storefront and
 * the trader portal:
 *
 *   customer posts a part request on /market (signed in with e-mail: the
 *   WhatsApp code is never sent on the test stack) → trader1 opens it from
 *   /dashboard/market/:id and offers two prices → the customer sees the
 *   offer on /market/requests/:id and taps «تواصل مع التاجر» (contact
 *   reveal) → rating is refused until the rating window opens (24 h by
 *   default, so the rating form itself is not driven here).
 *
 * Needs the seeded stack (trader1, the catalogue categories, Egypt enabled in
 * geo_countries by migration 20261129120000_open_market). Writes (trader1's
 * market categories, a request, an offer, a reveal), so it runs only on the
 * isolated stack, like the other critical-* specs.
 */
test("customer posts a part request, trader offers two prices, customer contacts the trader", async ({ page, browser }) => {
  test.setTimeout(180_000);
  // Letters and digits: a long digit run would be masked as a phone number in the trader's view.
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const title = `ماكينة مونتناري 10 حصان ${stamp}`;

  // trader1 receives requests of the categories it picked (the seed picks none).
  const trader = await apiLogin(CREDS.trader.email, CREDS.trader.password, "trader");
  const categories: Array<{ id: string; parentId?: string | null }> = await ok(trader.api.get("categories/flat"), "categories");
  const top = categories.find((c) => !c.parentId) ?? categories[0];
  expect(top, "the seed has no categories").toBeTruthy();
  await ok(trader.api.put("trader/market/categories", { data: { categoryIds: [top.id] } }), "trader market categories");

  // A fresh customer (the shared seeded one must not collect test requests).
  const customer = await registerCustomer("market");

  // ── Storefront: sign in with e-mail, post the request ──
  await page.goto("/login?redirect=/market");
  await page.getByRole("tab", { name: /بالبريد الإلكتروني|with email/i }).click();
  await page.locator("#email").fill(customer.user.email);
  await page.locator("#password").fill(REGISTERED_CUSTOMER_PASSWORD);
  await page.getByRole("button", { name: /^(تسجيل الدخول|log ?in|sign ?in)$/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 });
  if (!new URL(page.url()).pathname.startsWith("/market")) await page.goto("/market");

  await page.locator("#pr-title").fill(title);
  // The delivery country is pre-selected (Egypt is the only open country on the seed).
  const send = page.getByRole("button", { name: /أرسل الطلب للتجار|send to traders/i });
  await expect(send).toBeEnabled();
  await send.click();
  await page.waitForURL(/\/market\/requests\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  const requestId = page.url().split("/").pop()!;
  await expect(page.getByText(title)).toBeVisible();

  // ── Trader portal: open the request, offer two prices ──
  const traderCtx = await browser.newContext({ locale: "ar-EG", viewport: { width: 1440, height: 900 } });
  try {
    const tpage = await traderCtx.newPage();
    await loginTraderAs(tpage, CREDS.trader.email);
    await tpage.goto(`${TRADER_URL}/dashboard/market/${requestId}`);
    await expect(tpage.getByText(title)).toBeVisible();

    const prices = tpage.locator('input[type="number"][dir="ltr"]');
    await prices.first().fill("85000");
    await tpage.getByRole("button", { name: /إضافة سعر آخر|add another price/i }).click();
    await expect(prices).toHaveCount(2);
    await tpage.getByPlaceholder(/سرعتين|two-speed/i).nth(1).fill("سرعتين");
    await prices.nth(1).fill("99000");
    await tpage.getByRole("button", { name: /^(أرسل العرض|send offer)$/i }).click();
    await expect(tpage.getByRole("button", { name: /^(تحديث العرض|update offer)$/i })).toBeVisible();
  } finally {
    await traderCtx.close();
  }

  // The API agrees: one offer, two prices, cheapest first, numbers hidden until contact.
  const detail = await ok(customer.api.get(`market/requests/${requestId}`), "my request");
  expect(detail.offers).toHaveLength(1);
  const offer = detail.offers[0];
  expect(offer.options.map((o: { price: number | string }) => Number(o.price))).toEqual([85000, 99000]);
  expect(offer.contacted).toBe(false);
  expect(offer.trader).not.toHaveProperty("phone");

  // ── Storefront: compare, contact the trader ──
  await page.reload();
  const contact = page.getByRole("button", { name: /تواصل مع التاجر|contact the trader/i });
  await expect(contact).toBeVisible({ timeout: 30_000 });
  await contact.click();
  await expect(page.getByRole("dialog")).toBeVisible();

  const after = await ok(customer.api.get(`market/requests/${requestId}`), "my request after contact");
  expect(after.offers[0].contacted).toBe(true);

  // Rating opens a while after the contact (anti-abuse window), so the API says "too soon" now.
  const early = await customer.api.post(`market/offers/${offer.id}/review`, { data: { rating: 5 } });
  expect(early.status()).toBe(403);
  expect((await early.json()).code).toBe("RATING_TOO_SOON");

  await customer.api.dispose();
  await trader.api.dispose();
});
