import { expect, test, type Page, type Route } from "@playwright/test";
import { CREDS, cartCount, submitClientEmailLogin } from "./helpers";
import { REGISTERED_CUSTOMER_PASSWORD, apiLogin, inStockItems, ok, registerCustomer, type Actor } from "./money-flow-helpers";
import { API_URL, CLIENT_URL } from "../playwright.config";

/**
 * Quote-only products and the quote cart (v11, owner decisions 2026-12-07;
 * docs/STORE.md «Unpriced items»). The manual quote request («طلب عرض سعر»
 * priced by the Montra team) stays retired: POST /quote-requests → 410.
 *
 * 1. A priced product has one path, buy from Montra: no «قارن بأسعار تجار آخرين».
 * 2. A quote-only product page has «اطلب عرض سعر» (primary) and «أضف للسلة»
 *    (secondary). The request form shows the catalog item LOCKED (a catalog
 *    card, no editable name) and sends `storeItemId`.
 * 3. The cart has section A «اشترِ من مونترا» (checkout) and section B
 *    «اطلب عروض أسعار» (one batch request). Priced lines move between them;
 *    quote-only lines stay in B. After the batch is sent, B leaves the cart.
 *
 * The batch endpoints (POST /market/requests/batch, GET
 * /market/requests/batches/:id) are mocked, as the other UI specs mock their
 * API: this spec checks what the storefront sends and shows. Writes (catalog
 * items, a market request), so it runs only on the isolated stack.
 */

const V11_FIELDS = ["storeItemId", "customerNote"] as const;

/** A quote-only catalog item (no supplier listing → no price). */
async function createQuoteOnlyItem(stamp: string) {
  const admin = await apiLogin(CREDS.admin.email, CREDS.admin.password, "admin");
  const categories: Array<{ id: string; parentId?: string | null }> = await ok(admin.api.get("categories/flat"), "categories");
  const sub = categories.find((c) => c.parentId);
  expect(sub, "the seed has no sub-category").toBeTruthy();
  const nameAr = `قطعة بعرض سعر ${stamp}`;
  const name = `Quote-only part ${stamp}`;
  const item = await ok<{ id: string; slug?: string | null }>(
    admin.api.post("items", { data: { name, nameAr, categoryId: sub!.id } }),
    "create item",
  );
  await admin.api.dispose();
  return { item, name, nameAr, categoryId: sub!.id };
}

async function signIn(page: Page, customer: Actor) {
  await page.goto("/login");
  await submitClientEmailLogin(page, customer.user.email, REGISTERED_CUSTOMER_PASSWORD);
  await page.waitForURL((u) => u.pathname === "/", { timeout: 30_000 });
}

test("a quote-only product page asks for a quote with the catalog item locked", async ({ page }) => {
  test.setTimeout(180_000);
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1e4)}`;
  const { item, name, nameAr, categoryId } = await createQuoteOnlyItem(stamp);
  const customer = await registerCustomer("unpriced");

  // The retired manual quote request.
  const retired = await customer.api.post("quote-requests", { data: {} });
  expect(retired.status(), await retired.text()).toBe(410);
  expect((await retired.json()).code).toBe("QUOTE_REQUESTS_RETIRED");

  // What the form posts. Until the v11 backend is deployed the API refuses the
  // new fields (forbidNonWhitelisted): the request is then replayed without
  // them, so the real request is still created and checked below.
  const sent: { body: Record<string, unknown> | null } = { body: null };
  await page.route("**/api/v1/market/requests", async (route: Route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const posted: Record<string, unknown> = route.request().postDataJSON();
    sent.body = posted;
    let res = await route.fetch();
    if (res.status() === 400 && /storeItemId|customerNote/.test(await res.text())) {
      const stripped = { ...posted };
      V11_FIELDS.forEach((k) => delete stripped[k]);
      res = await route.fetch({ postData: JSON.stringify(stripped) });
    }
    await route.fulfill({ response: res });
  });

  await signIn(page, customer);

  // Product page: two short actions, no compare link.
  await page.goto(`/items/${item.slug || item.id}`);
  await expect(page.getByText("السعر حسب الكمية والمورد")).toBeVisible();
  await expect(page.getByRole("link", { name: "قارن بأسعار تجار آخرين" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "أضفها لطلب عرض سعر متعدد" }).filter({ visible: true }).first()).toBeVisible();
  const before = await cartCount(page);
  await page.getByRole("link", { name: "اطلب عرض سعر" }).filter({ visible: true }).first().click();
  await page.waitForURL(/\/market\?.*storeItemId=/, { timeout: 30_000 });
  expect(await cartCount(page)).toBe(before);

  // Decision 4: the catalog identity is a locked card, not an editable name.
  const card = page.getByTestId("catalog-card");
  await expect(card).toContainText("من كتالوج مونترا");
  await expect(card).toContainText(nameAr);
  await expect(page.locator("#pr-title")).toHaveCount(0);
  await page.locator("#note-pr").fill("المقاس 8 مم");

  const send = page.getByRole("button", { name: /أرسل (الطلب )?لتجار|send to traders/i });
  await expect(send).toBeEnabled();
  await send.click();
  await page.waitForURL(/\/market\/requests\/[0-9a-f-]{36}(\?sent=\d+)?$/, { timeout: 30_000 });

  expect(sent.body).toMatchObject({ storeItemId: item.id, customerNote: "المقاس 8 مم", quantity: 1 });
  expect(sent.body).not.toHaveProperty("description");
  const direct = await ok(
    customer.api.get(`market/requests/${new URL(page.url()).pathname.split("/").pop()}`),
    "the request from the product page",
  );
  expect([nameAr, name]).toContain(direct.title);
  expect(direct).toMatchObject({ quantity: 1, categoryId });

  await customer.api.dispose();
});

test("a guest from a product meets that product first, may ask on WhatsApp, and the request goes out by itself after the code", async ({ page }) => {
  test.setTimeout(180_000);
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1e4)}`;
  const { item, nameAr } = await createQuoteOnlyItem(stamp);
  const customer = await registerCustomer("guestask");

  // The code itself is not under test: a right one signs this customer in.
  await page.route("**/api/v1/auth/otp/request", (route) => route.fulfill({ status: 201, json: { sent: true, resendInSeconds: 60, channel: "whatsapp" } }));
  await page.route("**/api/v1/auth/otp/verify", async (route) => {
    const res = await page.context().request.post(`${API_URL}/auth/login`, {
      data: { email: customer.user.email, password: REGISTERED_CUSTOMER_PASSWORD },
      headers: { Origin: CLIENT_URL, "X-Montra-App": "client" },
    });
    await route.fulfill({ status: 201, json: await res.json() });
  });
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/v1/market/requests", async (route) => {
    if (route.request().method() === "POST") sent.push(route.request().postDataJSON());
    await route.fallback();
  });

  await page.goto(`/items/${item.slug || item.id}`);
  const message = async () => decodeURIComponent((await page.locator('a[href*="wa.me/"]').filter({ visible: true }).first().getAttribute("href"))!.split("text=")[1]);
  await expect(page.getByRole("link", { name: "أو اسأل عن السعر على واتساب" })).toBeVisible();
  expect(await message()).toContain(nameAr);
  expect(await message()).toContain(`/items/${item.id}`);

  await page.getByRole("link", { name: "اطلب عرض سعر" }).filter({ visible: true }).first().click();
  await page.waitForURL(/\/market\?.*storeItemId=/, { timeout: 30_000 });
  await expect(page.getByTestId("catalog-card")).toContainText(nameAr);
  await expect(page.getByText("صوّر القطعة أو لوحة بياناتها")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "أو اطلبه على واتساب" })).toBeVisible();

  const send = page.getByRole("button", { name: /أرسل (الطلب )?لتجار/ });
  await expect(send).toBeEnabled({ timeout: 30_000 });
  await send.click();
  const sheet = page.getByRole("dialog");
  await sheet.locator('input[type="tel"]').fill("01012345678");
  await sheet.getByRole("button", { name: "أرسل الرمز على واتساب" }).click();
  await sheet.locator('input[autocomplete="one-time-code"]').fill("123456");

  // No second press.
  await page.waitForURL(/\/market\/requests\/[0-9a-f-]{36}(\?sent=\d+)?$/, { timeout: 30_000 });
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ storeItemId: item.id, quantity: 1 });
  await customer.api.dispose();
});

test("a quote-only product goes to the cart's quote section and out as one batch request", async ({ page }) => {
  test.setTimeout(180_000);
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1e4)}`;
  const { item, nameAr } = await createQuoteOnlyItem(stamp);
  const customer = await registerCustomer("quotecart");
  const priced = (await inStockItems(customer)).find((i) => (i.finalPrice ?? 0) > 0);
  expect(priced, "the seed has no priced in-stock item").toBeTruthy();

  // The batch API (v11) is mocked: record what the cart sends.
  const batchId = "0b6a8f8e-4f0e-4c1a-9a43-2a1f9f1b2c3d";
  const requestId = "5f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f";
  let batchBody: any = null;
  await page.route("**/api/v1/market/requests/batch", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    batchBody = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      json: { batchId, reference: "PR-E2E-1", requests: [{ id: requestId, reference: "PR-E2E-1", title: nameAr }] },
    });
  });
  await page.route(`**/api/v1/market/requests/batches/${batchId}`, (route) =>
    route.fulfill({
      json: {
        batchId,
        reference: "PR-E2E-1",
        createdAt: new Date().toISOString(),
        requests: [
          {
            id: requestId,
            reference: "PR-E2E-1",
            title: nameAr,
            status: "OPEN",
            offersCount: 0,
            quantity: 1,
            images: [],
            storeItemId: item.id,
            customerNote: "موديل 2020",
          },
        ],
      },
    }),
  );

  await signIn(page, customer);

  // A priced product (section A) and the quote-only one (section B).
  await page.goto(`/items/${encodeURIComponent(priced!.slug || priced!.id)}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("link", { name: "قارن بأسعار تجار آخرين" })).toHaveCount(0);
  const start = await cartCount(page);
  await page.getByRole("button", { name: /أضف للسلة/ }).filter({ visible: true }).first().click();
  await expect.poll(() => cartCount(page), { timeout: 10_000 }).toBe(start + 1);

  await page.goto(`/items/${item.slug || item.id}`);
  await expect(page.getByText("السعر حسب الكمية والمورد")).toBeVisible();
  await page.getByRole("button", { name: "أضفها لطلب عرض سعر متعدد" }).filter({ visible: true }).first().click();
  await expect.poll(() => cartCount(page), { timeout: 10_000 }).toBe(start + 2);

  // The cart: A with checkout, B with the quote-only line.
  await page.goto("/cart");
  await expect(page.getByRole("heading", { name: "اشترِ من مونترا" })).toBeVisible({ timeout: 30_000 });
  const sectionB = page.getByTestId("cart-quote-section");
  await expect(sectionB.getByRole("heading", { name: "اطلب عروض أسعار" })).toBeVisible();
  await expect(sectionB).toContainText(nameAr);
  await expect(sectionB.getByRole("button", { name: "اشترِها من مونترا" })).toHaveCount(0);
  const checkout = page.getByRole("button", { name: /المتابعة للدفع/ });
  await expect(checkout).toBeVisible();

  // A priced line moves to B and back.
  const pricedLine = page.locator(`[data-cart-line="${priced!.id}"]`);
  await pricedLine.getByRole("button", { name: "أضفها لطلب عرض السعر" }).click();
  await expect(sectionB.locator(`[data-cart-line="${priced!.id}"]`)).toBeVisible();
  await expect(checkout).toHaveCount(0);
  await sectionB.locator(`[data-cart-line="${priced!.id}"]`).getByRole("button", { name: "اشترِها من مونترا" }).click();
  await expect(sectionB.locator(`[data-cart-line="${priced!.id}"]`)).toHaveCount(0);
  await expect(checkout).toBeVisible();

  // Section B → the batch screen.
  await page.getByRole("link", { name: "أرسل طلب عرض السعر" }).click();
  await page.waitForURL(/\/cart\/quote$/, { timeout: 30_000 });
  const line = page.locator(`[data-batch-line="${item.id}"]`);
  await expect(line).toContainText("من كتالوج مونترا");
  await expect(line).toContainText(nameAr);
  await line.getByRole("radio", { name: "جديدة أو مستعملة" }).click();
  await page.locator(`#note-${item.id}`).fill("موديل 2020");

  const send = page.getByRole("button", { name: "أرسل الطلب (1)" });
  await expect(send).toBeEnabled({ timeout: 30_000 });
  await send.click();
  await page.waitForURL(new RegExp(`/market/batches/${batchId}$`), { timeout: 30_000 });

  expect(batchBody?.countryCode).toBeTruthy();
  expect(batchBody?.items).toHaveLength(1);
  expect(batchBody.items[0]).toMatchObject({ storeItemId: item.id, quantity: 1, condition: "ANY", customerNote: "موديل 2020" });

  // The batch page; section B left the cart, section A stayed.
  await expect(page.getByRole("heading", { name: "طلب من قطعة واحدة" })).toBeVisible();
  await expect(page.getByText(nameAr)).toBeVisible();
  await expect.poll(() => cartCount(page), { timeout: 10_000 }).toBe(start + 1);

  await customer.api.dispose();
});
