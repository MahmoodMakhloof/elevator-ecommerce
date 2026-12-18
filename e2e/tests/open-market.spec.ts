import { expect, test } from "@playwright/test";
import { TRADER_URL } from "../playwright.config";
import { CREDS, submitClientEmailLogin } from "./helpers";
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
 *   /dashboard/market/:id and prices it by line (a single-part request is
 *   one line; the legacy «several prices» options are deprecated, see
 *   docs/OPEN_MARKET.md «Legacy price options») with a lower bundle total →
 *   the customer sees the offer on /market/requests/:id and taps «تواصل مع
 *   التاجر» (contact reveal) → rating is refused until the rating window
 *   opens (24 h by default, so the rating form itself is not driven here).
 *
 * Needs the seeded stack (trader1, the catalogue categories, Egypt enabled in
 * geo_countries by migration 20261129120000_open_market). Writes (trader1's
 * market categories, a request, an offer, a reveal), so it runs only on the
 * isolated stack, like the other critical-* specs.
 */
test("customer posts a part request, trader prices it with a discounted total, customer contacts the trader", async ({ page, browser }) => {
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
  await submitClientEmailLogin(page, customer.user.email, REGISTERED_CUSTOMER_PASSWORD);
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 });
  if (!new URL(page.url()).pathname.startsWith("/market")) await page.goto("/market");

  await page.locator("#pr-title").fill(title);
  // The delivery country is pre-selected (Egypt is the only open country on the seed).
  // v2 (T-Request): «أرسل لتجار <المنطقة/الدولة>», or «أرسل الطلب للتجار» before the place is known.
  const send = page.getByRole("button", { name: /أرسل (الطلب )?لتجار|send to traders/i });
  await expect(send).toBeEnabled();
  await send.click();
  await page.waitForURL(/\/market\/requests\/[0-9a-f-]{36}(\?sent=\d+)?$/, { timeout: 30_000 });
  const requestId = new URL(page.url()).pathname.split("/").pop()!;
  await expect(page.getByText(title)).toBeVisible();

  // ── Trader portal: open the request, price its line, offer a bundle total ──
  const traderCtx = await browser.newContext({ locale: "ar-EG", viewport: { width: 1440, height: 900 } });
  try {
    const tpage = await traderCtx.newPage();
    await loginTraderAs(tpage, CREDS.trader.email);
    await tpage.goto(`${TRADER_URL}/dashboard/market/${requestId}`);
    // The title is the page heading and also the name of the one line in the price table.
    await expect(tpage.getByRole("heading", { level: 1, name: title })).toBeVisible();

    const unitPrice = tpage.getByRole("spinbutton", { name: /سعر الوحدة|unit price/i });
    await expect(unitPrice).toHaveCount(1);
    await unitPrice.fill("85000");
    // A total below the lines' sum is a bundle discount.
    await tpage.getByRole("button", { name: /أضف خصمًا|add a discount/i }).click();
    await tpage.getByRole("spinbutton", { name: /^(الإجمالي|total)/i }).fill("80000");
    await tpage.getByRole("button", { name: /^(أرسل العرض( للعميل)?|send (the )?offer( to the customer)?)$/i }).click();
    // Sent: the portal goes back to the market inbox.
    await tpage.waitForURL(/\/dashboard\/market(\?|$)/, { timeout: 30_000 });
  } finally {
    await traderCtx.close();
  }

  // The API agrees: one offer, line 1 priced, the discounted total, numbers hidden until contact.
  const detail = await ok(customer.api.get(`market/requests/${requestId}`), "my request");
  expect(detail.offers).toHaveLength(1);
  const offer = detail.offers[0];
  expect(offer.lineItems.map((i: { line: number; unitPrice: number | string }) => [i.line, Number(i.unitPrice)])).toEqual([[1, 85000]]);
  expect(Number(offer.total)).toBe(80000);
  expect(Number(offer.discount)).toBe(Number(offer.linesSum) - 80000);
  expect(offer.coverage).toEqual({ priced: 1, of: 1, full: true });
  expect(offer.contacted).toBe(false);
  expect(offer.trader).not.toHaveProperty("phone");

  // ── Storefront: compare, open the offer (T-Offers → T-Offer), contact the trader ──
  await page.reload();
  await page.getByTestId("offer-row").first().click();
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
