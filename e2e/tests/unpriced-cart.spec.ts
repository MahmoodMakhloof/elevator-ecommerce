import { expect, test } from "@playwright/test";
import { CREDS, cartCount, submitClientEmailLogin } from "./helpers";
import { REGISTERED_CUSTOMER_PASSWORD, apiLogin, ok, registerCustomer } from "./money-flow-helpers";

/**
 * Unpriced products (docs/STORE.md «Unpriced items»). The manual quote
 * request («طلب عرض سعر» priced by the Montra team) is retired:
 * POST /quote-requests answers 410 QUOTE_REQUESTS_RETIRED.
 *
 * Owner decision 2026-12-07: a quote-only product page has ONE action,
 * «اطلب عروض أسعار لهذه القطعة», which opens the open-market request form
 * prefilled with the item; it is no longer added to the cart. Unpriced lines
 * already in a cart keep their flow: the cart posts them as ONE open-market
 * request (POST /quote-requests/to-market) that traders answer
 * (docs/OPEN_MARKET.md); the posted items leave the cart.
 *
 * Replaces quote-requests.spec.ts (the retired guest → admin pricing flow).
 * Writes (a new catalog item, market requests), so it runs only on the
 * isolated stack.
 */
test("a cart with an unpriced product posts it to the open market instead of checking out", async ({ page }) => {
  test.setTimeout(180_000);
  const admin = await apiLogin(CREDS.admin.email, CREDS.admin.password, "admin");
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1e4)}`;

  // A product with no supplier listing: the storefront has no price for it.
  const categories: Array<{ id: string; parentId?: string | null }> = await ok(admin.api.get("categories/flat"), "categories");
  const sub = categories.find((c) => c.parentId);
  expect(sub, "the seed has no sub-category").toBeTruthy();
  const nameAr = `قطعة بعرض سعر ${stamp}`;
  const item = await ok<{ id: string; slug?: string | null }>(
    admin.api.post("items", {
      data: { name: `Quote-only part ${stamp}`, nameAr, categoryId: sub!.id },
    }),
    "create item",
  );
  await admin.api.dispose();

  // A fresh customer (the shared seeded one must not collect test requests).
  const customer = await registerCustomer("unpriced");

  // The retired manual quote request.
  const retired = await customer.api.post("quote-requests", { data: {} });
  expect(retired.status(), await retired.text()).toBe(410);
  expect((await retired.json()).code).toBe("QUOTE_REQUESTS_RETIRED");

  // Sign in first (posting to the market needs an account).
  await page.goto("/login");
  await submitClientEmailLogin(page, customer.user.email, REGISTERED_CUSTOMER_PASSWORD);
  await page.waitForURL(/\/items(\?|$)/, { timeout: 30_000 });

  // Product page: «متاح عبر السوق المفتوح» with one action, the prefilled open-market request.
  await page.goto(`/items/${item.slug || item.id}`);
  await expect(page.getByText("متاح عبر السوق المفتوح")).toBeVisible();
  await expect(page.getByText("تصلك عروض من التجار في منطقتك. الطلب مجاني.")).toBeVisible();
  await expect(page.getByRole("button", { name: "أضِف إلى السلة للسوق المفتوح" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "قارن بأسعار تجار آخرين" })).toHaveCount(0);
  const before = await cartCount(page);
  await page.getByRole("link", { name: "اطلب عروض أسعار لهذه القطعة" }).filter({ visible: true }).first().click();
  await page.waitForURL(/\/market\?/, { timeout: 30_000 });
  expect(await cartCount(page)).toBe(before);
  await expect(page.locator("#pr-title")).toHaveValue(nameAr);
  const send = page.getByRole("button", { name: /أرسل (الطلب )?لتجار|send to traders/i });
  await expect(send).toBeEnabled();
  await send.click();
  await page.waitForURL(/\/market\/requests\/[0-9a-f-]{36}(\?sent=\d+)?$/, { timeout: 30_000 });
  const direct = await ok(
    customer.api.get(`market/requests/${new URL(page.url()).pathname.split("/").pop()}`),
    "the request from the product page",
  );
  expect(direct).toMatchObject({ title: nameAr, quantity: 1, categoryId: sub!.id });

  // An unpriced line already in a cart (added before the change) keeps its flow.
  const stored = await ok<Record<string, unknown>>(customer.api.get(`client/items/${item.id}`), "the catalog item");
  await page.evaluate(
    ({ line }) => {
      const raw = localStorage.getItem("cart-storage");
      const parsed = raw ? JSON.parse(raw) : { state: { items: [] }, version: 0 };
      parsed.state = { ...(parsed.state ?? {}), items: [...(parsed.state?.items ?? []), line] };
      localStorage.setItem("cart-storage", JSON.stringify(parsed));
    },
    { line: { item: { ...stored, finalPrice: 0 }, quantity: 1, price: 0 } },
  );
  await expect.poll(() => cartCount(page), { timeout: 10_000 }).toBe(before + 1);

  // The cart offers the open market for it, not checkout.
  await page.goto("/cart");
  await expect(page.getByText("في سلتك قطع بلا سعر")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "اطلب القطع غير المسعّرة" })).toBeVisible();
  await expect(page.getByRole("button", { name: /المتابعة للدفع|checkout/i })).toHaveCount(0);
  await page.getByPlaceholder("ملاحظات للتجار (اختياري)").fill("أحتاجها خلال أسبوع");
  await page.getByRole("button", { name: "أرسل إلى السوق المفتوح" }).click();

  // Lands on the new request; the posted item left the cart.
  await page.waitForURL(/\/market\/requests\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  const requestId = page.url().split("/").pop()!;
  await expect.poll(() => cartCount(page), { timeout: 10_000 }).toBe(before);

  // The API agrees: one PART line named after the catalog item, in its category.
  const detail = await ok(customer.api.get(`market/requests/${requestId}`), "the posted request");
  expect(detail.lines).toHaveLength(1);
  expect(detail.lines[0]).toMatchObject({ no: 1, kind: "PART", name: nameAr, quantity: 1, categoryId: sub!.id });
  expect(detail.description).toBe("أحتاجها خلال أسبوع");
  expect(detail.offers).toHaveLength(0);

  await customer.api.dispose();
});
