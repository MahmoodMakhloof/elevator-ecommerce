import { test, expect, type Browser, type Page } from "@playwright/test";
import { ADMIN_URL, API_URL, TRADER_URL, isolatedStack } from "../playwright.config";
import { CREDS, cartCount, submitClientEmailLogin } from "./helpers";
import {
  RECEIPT_PNG,
  SEEDED_SUPPLIER_COMPANIES,
  SEEDED_TRADER_EMAILS,
  TEST_BANK,
  TRADER_PASSWORD,
  adminContext,
  allKeys,
  allStrings,
  apiLogin,
  deviceOptions,
  ensurePaymentSettings,
  inStockItems,
  loginTraderAs,
  ok,
  createManagedServiceRequest,
  registerCustomer,
  REGISTERED_CUSTOMER_PASSWORD,
  uploadReceipt,
  visibleText,
  type Actor,
  type CatalogItem,
} from "./money-flow-helpers";

/**
 * Money-critical flows, end to end, in Arabic (RTL) on desktop and on a phone
 * (projects critical-desktop / critical-mobile).
 *
 * The browser drives what a person does; the API sets up what is not the
 * subject of a test and double-checks what the page claims. Every test WRITES,
 * so this file runs only against the isolated stack from
 * scripts/ci/browser-stack.sh (fresh montra_test_* database, dev seed).
 */

let admin: Actor;
let customer: Actor;
let catalog: CatalogItem[];

test.beforeAll(async () => {
  // Belt and braces: the critical-* projects only exist on the isolated stack.
  expect(isolatedStack, "critical money flows write data: run them via scripts/ci/browser-stack.sh test").toBe(true);
  admin = await apiLogin(CREDS.admin.email, CREDS.admin.password, "admin");
  customer = await apiLogin(CREDS.customer.email, CREDS.customer.password, "client");
  await ensurePaymentSettings(admin);
  catalog = await inStockItems(customer);
});

test.afterAll(async () => {
  await admin?.api.dispose();
  await customer?.api.dispose();
});

/** The order badge once the transfer is confirmed (CONFIRMED / PROCESSING). */
// The order page (ui-flows) says «قيد التجهيز» for PROCESSING; older lists still say «قيد المعالجة».
const CONFIRMED_LABEL = /^(مؤكد|قيد التجهيز|قيد المعالجة)$/;

// ─── UI steps shared by the flows ───────────────────────────────────────────

async function loginCustomer(page: Page, email: string = CREDS.customer.email, password: string = CREDS.customer.password) {
  await page.goto("/login");
  await submitClientEmailLogin(page, email, password);
  await page.waitForURL((u) => u.pathname === "/", { timeout: 30_000 });
}

/** Item detail page → "أضف للسلة" → the persisted cart holds it. */
async function addToCart(page: Page, item: CatalogItem) {
  await page.goto(`/items/${encodeURIComponent(item.slug || item.id)}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 30_000 });
  const before = await cartCount(page);
  await page.getByRole("button", { name: /أضف للسلة/ }).filter({ visible: true }).first().click();
  await expect.poll(() => cartCount(page), { timeout: 10_000 }).toBe(before + 1);
}

interface Contact {
  fullName: string;
  phone: string;
  email: string;
  street: string;
  city: string;
}

function uniqueContact(tag: string): Contact {
  const n = `${Date.now()}`.slice(-8);
  return {
    fullName: `عميل اختبار ${tag}`,
    phone: `010${n}`,
    email: `private-${tag}-${n}@example.com`,
    street: `${n.slice(-3)} شارع التحرير`,
    city: "مدينة نصر",
  };
}

/**
 * Cart → checkout form (contact, address incl. governorate) → pick FULL or
 * DEPOSIT transfer → place order. Lands on the order page; returns its id.
 */
async function checkout(page: Page, contact: Contact, amount: "FULL" | "DEPOSIT"): Promise<string> {
  await page.goto("/cart");
  await page.getByRole("button", { name: /المتابعة للدفع|إتمام الطلب/ }).filter({ visible: true }).first().click();
  await page.waitForURL(/\/checkout(\?|$)/, { timeout: 30_000 });
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  await expect(page.locator("#fullName")).toBeVisible({ timeout: 30_000 });
  await page.locator("#fullName").fill(contact.fullName);
  await page.locator("#phone").fill(contact.phone);
  await page.locator("#email").fill(contact.email);
  await page.locator("#street").fill(contact.street);
  await page.locator("#city").fill(contact.city);

  // Governorate: a Radix Select. Keyboard selection works whatever the
  // viewport (the listbox can render partly off-screen on a phone).
  const governorate = page.locator("#destinationSectionId");
  await governorate.click();
  await expect(page.getByRole("option").first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(governorate).not.toHaveText(/اختر المحافظة/);

  // No cash on delivery: the only choices are a full or a deposit transfer.
  await expect(page.getByText("الدفع عند الاستلام", { exact: true })).toHaveCount(0);
  const option =
    amount === "FULL"
      ? page.getByRole("button", { name: /تحويل كامل قيمة الطلب/ })
      : page.getByRole("button", { name: /عربون \d+% والباقي عند الاستلام/ });
  await option.click();
  await expect(option).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "تأكيد الطلب" }).click();
  await page.waitForURL(/\/orders\/[0-9a-f-]{36}$/, { timeout: 45_000 });
  return new URL(page.url()).pathname.split("/").pop()!;
}

/** The order page explains where to send the money, for this amount. */
async function expectTransferInstructions(page: Page, amount: "FULL" | "DEPOSIT", depositAmount: number) {
  const heading =
    amount === "FULL" ? "الدفع بالتحويل البنكي" : "عربون التأكيد بالتحويل البنكي";
  await expect(page.getByRole("heading", { name: heading })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("بيانات تحويل المنصة")).toBeVisible();
  await expect(page.getByText(TEST_BANK.bankName, { exact: true })).toBeVisible();
  await expect(page.getByText(TEST_BANK.accountNumber, { exact: true })).toBeVisible();
  await expect(page.getByText(amount === "FULL" ? "المبلغ المطلوب تحويله" : "قيمة العربون")).toBeVisible();
  expect(depositAmount).toBeGreaterThan(0);
}

/** Real file upload from the order page, then submit it for review. */
async function submitReceiptFromOrderPage(page: Page, reference: string) {
  await page.locator("#order-payment-reference").fill(reference);
  await page.locator("#order-payment-receipt").setInputFiles({
    name: "transfer-receipt.png",
    mimeType: "image/png",
    buffer: RECEIPT_PNG,
  });
  await expect(page.getByText("تم الرفع")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "إرسال الإيصال" }).click();
  await expect(page.getByText("إيصالك قيد المراجعة")).toBeVisible({ timeout: 20_000 });
}

/** Finance confirms the transfer from the admin panel's deposits queue. */
async function confirmTransferInAdminUI(browser: Browser, orderNumber: string) {
  const ctx = await adminContext(browser);
  try {
    const page = await ctx.newPage();
    // Same login as helpers.loginAdmin, inside the gated context.
    await page.goto(`${ADMIN_URL}/login`);
    await page.locator("#email").fill(CREDS.admin.email);
    await page.locator("#password").fill(CREDS.admin.password);
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    await page.waitForURL(/\/dashboard(\/|\?|$)/, { timeout: 30_000 });

    await page.goto(`${ADMIN_URL}/dashboard/order-deposits`);
    const row = page.getByRole("row").filter({ hasText: orderNumber });
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect(row).toContainText("إيصال مرسل");
    await row.getByRole("button", { name: "تأكيد استلام العربون" }).click();
    await page.getByRole("button", { name: "تأكيد الاستلام" }).click();
    await expect(page.getByRole("row").filter({ hasText: orderNumber })).toHaveCount(0, { timeout: 30_000 });
  } finally {
    await ctx.close();
  }
}

/** Which seeded supplier the order was assigned to (each may read only its own). */
async function assignedSupplier(orderId: string): Promise<{ email: string; subOrderId: string; status: string }> {
  for (const email of SEEDED_TRADER_EMAILS) {
    const trader = await apiLogin(email, TRADER_PASSWORD, "trader");
    try {
      const res = await trader.api.get(`orders/${orderId}`);
      if (res.status() !== 200) continue;
      const own = await res.json();
      const subOrders: any[] = own.subOrders ?? [];
      expect(subOrders.length, "supplier view has no sub-order").toBeGreaterThan(0);
      return { email, subOrderId: subOrders[0].id, status: subOrders[0].status };
    } finally {
      await trader.api.dispose();
    }
  }
  throw new Error(`no seeded supplier can see order ${orderId} — it was not assigned`);
}

/** What a customer must never be shown: supplier identity or cost. */
async function expectNoSupplierDataForCustomer(page: Page, orderId: string) {
  const text = await visibleText(page);
  for (const company of SEEDED_SUPPLIER_COMPANIES) expect(text).not.toContain(company);
  for (const email of SEEDED_TRADER_EMAILS) expect(text).not.toContain(email);

  const body = await ok(customer.api.get(`orders/${orderId}`), "customer order view");
  const keys = new Set(allKeys(body));
  for (const leak of ["companyName", "supplierPrice", "internalSupplierPrice", "supplierTotalPrice", "traderId", "trader", "supplierListings"]) {
    expect(keys.has(leak), `customer order payload carries "${leak}"`).toBe(false);
  }
}

// ─── 1. Login and session handling ──────────────────────────────────────────

test("login, an expired session on a protected page, and logout", async ({ page, context }) => {
  // Its own account: logout revokes every session of the user, which would
  // sign the shared seeded customer out of the other running tests.
  const own = await registerCustomer("session");
  await own.api.dispose();

  await loginCustomer(page, own.user.email, REGISTERED_CUSTOMER_PASSWORD);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("header").getByTestId("account-menu")).toBeVisible();

  await page.goto("/orders");
  await expect(page.getByRole("heading", { level: 1, name: "طلباتي" })).toBeVisible({ timeout: 30_000 });

  // The session cookie lives on the API host. Swap it for a token the API
  // no longer accepts (what an expired session looks like to the app).
  const cookies = await context.cookies(API_URL);
  const session = cookies.find((c) => c.name === "montra_access_token");
  expect(session, "login set no session cookie on the API host").toBeTruthy();
  await context.addCookies([{ ...session!, value: "expired.session.token" }]);

  // A fresh tab opens the protected page. (The old tab notices the dead
  // session on its own next API call and bounces to /login too; a navigation
  // there would race that redirect, so it is closed.) The app redirects
  // client-side, possibly before "load", so only wait for the commit.
  await page.close();
  const tab = await context.newPage();
  await tab.goto("/orders", { waitUntil: "commit" });
  await tab.waitForURL(/\/login\?redirect=%2Forders/, { timeout: 30_000 });

  // Signing in again returns to the page the session expired on.
  await submitClientEmailLogin(tab, own.user.email, REGISTERED_CUSTOMER_PASSWORD);
  await tab.waitForURL(/\/orders(\?|$)/, { timeout: 30_000 });
  await expect(tab.getByRole("heading", { level: 1, name: "طلباتي" })).toBeVisible();

  // Logout: the account menu → "تسجيل الخروج". The header goes back to the
  // sign-in link (icon-only on a phone, so matched by its target).
  const header = tab.locator("header");
  // On a phone the "signed in" toast sits over the header and takes the tap
  // until it leaves.
  await expect(tab.locator("[data-rht-toaster] [role=status]")).toHaveCount(0, { timeout: 15_000 });
  // Desktop: the account dropdown. Phones (below lg, no drawer since 2026-12-21):
  // the header's avatar opens the profile page, which holds the logout.
  const phone = (tab.viewportSize()?.width ?? 1280) < 1024;
  await header.getByTestId("account-menu").click();
  if (phone) {
    await tab.waitForURL(/\/profile(\?|$)/, { timeout: 30_000 });
    await tab.getByRole("button", { name: "تسجيل الخروج" }).click();
  }
  else await tab.getByRole("menuitem", { name: "تسجيل الخروج" }).click();
  await expect(header.getByTestId("account-menu")).toHaveCount(0, { timeout: 15_000 });
  // Logging out on a protected page lands on /login. On a phone that is a
  // focused screen (v2): it draws its own app bar and hides the site header,
  // so the header's signed-out control is only asserted where the header shows
  // (desktop: the sign-in link; phone: the sign-in icon link, test id header-menu).
  if (!/\/login(\?|$)/.test(new URL(tab.url()).pathname + new URL(tab.url()).search)) {
    if (phone) await expect(header.getByTestId("header-menu")).toBeVisible({ timeout: 15_000 });
    else await expect(header.locator('a[href="/login"]').first()).toBeVisible({ timeout: 15_000 });
  }
  await expect
    .poll(async () => (await context.cookies(API_URL)).find((c) => c.name === "montra_access_token")?.value ?? "")
    .toBe("");

  await tab.goto("/orders", { waitUntil: "commit" });
  await tab.waitForURL(/\/login\?redirect=%2Forders/, { timeout: 30_000 });
});

// ─── 2. Full transfer → fulfilment → return ─────────────────────────────────

test("full transfer: checkout, receipt, admin confirmation, supplier delivery, refund request", async ({
  page,
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const item = catalog[0];
  const contact = uniqueContact("full");
  let orderId = "";
  let orderNumber = "";

  await test.step("cart → checkout with the address form → bank-transfer instructions", async () => {
    await loginCustomer(page);
    await addToCart(page, item);
    orderId = await checkout(page, contact, "FULL");

    const order = await ok(customer.api.get(`orders/${orderId}`), "order");
    orderNumber = order.orderNumber;
    expect(order.paymentMethod).toBe("BANK_TRANSFER");
    expect(order.depositStatus).toBe("PENDING");
    expect(Number(order.depositPercent)).toBe(1);
    expect(order.shippingAddress).toMatchObject({
      fullName: contact.fullName,
      phone: contact.phone,
      street: contact.street,
      city: contact.city,
    });
    expect(order.shippingAddress.governorate).toBeTruthy();
    await expectTransferInstructions(page, "FULL", Number(order.depositAmount));
    await expect(page.getByText(orderNumber).first()).toBeVisible();
  });

  await test.step("customer uploads the transfer receipt from the order page", async () => {
    await submitReceiptFromOrderPage(page, `FULL-${Date.now()}`);
    const order = await ok(customer.api.get(`orders/${orderId}`), "order");
    expect(order.depositStatus).toBe("RECEIPT_SUBMITTED");
  });

  await test.step("admin confirms the transfer; the customer sees a paid, confirmed order", async () => {
    await confirmTransferInAdminUI(browser, orderNumber);
    const order = await ok(customer.api.get(`orders/${orderId}`), "order");
    expect(order.depositStatus).toBe("CONFIRMED");
    expect(order.paymentStatus).toBe("PAID");

    expect(["CONFIRMED", "PROCESSING"]).toContain(order.status);

    await page.reload();
    await expect(page.getByText(CONFIRMED_LABEL).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "الدفع بالتحويل البنكي" })).toHaveCount(0);
    await expectNoSupplierDataForCustomer(page, orderId);
  });

  const { email: supplierEmail, subOrderId } = await test.step("the order is assigned to a supplier", () =>
    assignedSupplier(orderId),
  );

  await test.step("supplier sees the sub-order without the customer's email, ships and delivers it", async () => {
    const ctx = await browser.newContext(deviceOptions(testInfo.project.use));
    try {
      const tpage = await ctx.newPage();
      await loginTraderAs(tpage, supplierEmail);
      await tpage.goto(`${TRADER_URL}/dashboard/orders/${subOrderId}`);
      await expect(tpage.getByText(orderNumber).first()).toBeVisible({ timeout: 30_000 });
      // Delivery needs the address and phone; the email is never the supplier's.
      await expect(tpage.getByText(contact.street).first()).toBeVisible();
      let text = await visibleText(tpage);
      expect(text).not.toContain(contact.email);
      expect(text).not.toContain(CREDS.customer.email);

      await tpage.getByRole("button", { name: "جهّز واشحن" }).filter({ visible: true }).first().click();
      const dialog = tpage.getByRole("dialog");
      await dialog.getByRole("radio").first().click();
      await dialog.getByRole("button", { name: "أكّد الشحن" }).click();
      await expect(dialog).toBeHidden({ timeout: 20_000 });

      await tpage.getByRole("button", { name: "تم التسليم للعميل" }).filter({ visible: true }).first().click();
      await tpage.getByRole("button", { name: "نعم، تم التسليم" }).click();
      await expect(tpage.getByRole("button", { name: "تم التسليم للعميل" }).filter({ visible: true })).toHaveCount(0, {
        timeout: 20_000,
      });
      text = await visibleText(tpage);
      expect(text).not.toContain(contact.email);

      // And the raw supplier payload agrees with the page.
      const supplier = await apiLogin(supplierEmail, TRADER_PASSWORD, "trader");
      try {
        const view = await ok(supplier.api.get(`sub-orders/${subOrderId}`), "supplier sub-order view");
        expect(view.status).toBe("DELIVERED");
        const strings = allStrings(view);
        expect(strings).not.toContain(contact.email);
        expect(strings).not.toContain(CREDS.customer.email);
      } finally {
        await supplier.api.dispose();
      }
    } finally {
      await ctx.close();
    }
  });

  await test.step("customer sees the delivered order and requests a refund", async () => {
    await page.goto(`/orders/${orderId}`);
    await expect(page.getByText("تم التسليم", { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await page.getByRole("link", { name: "طلب إرجاع أو استبدال" }).click();
    await page.waitForURL(new RegExp(`/returns/new/${orderId}$`));

    await page.getByTestId("return-kind-refund").click();
    await page.getByRole("checkbox").first().check();
    await page.locator("#reason").fill("القطعة وصلت فيها كسر في الغطاء");
    await page.getByTestId("submit-return").click();
    await page.waitForURL(/\/returns(\?|$)/, { timeout: 30_000 });
  });

  await test.step("the supplier's view of the return hides the customer's phone and email", async () => {
    const returns: any[] = await ok(customer.api.get(`returns/order/${orderId}`), "customer returns");
    expect(returns.length).toBeGreaterThan(0);
    const supplier = await apiLogin(supplierEmail, TRADER_PASSWORD, "trader");
    try {
      const mine: any[] = await ok(supplier.api.get("returns/trader"), "supplier returns");
      const forOrder = mine.filter((r) => r.orderId === orderId || r.order?.id === orderId);
      expect(forOrder.length, "the supplier does not see the return").toBeGreaterThan(0);
      for (const r of forOrder) {
        const detail = await ok(supplier.api.get(`returns/${r.id}`), "supplier return detail");
        const strings = allStrings(detail);
        expect(strings).not.toContain(contact.email);
        expect(strings).not.toContain(contact.phone);
        expect(strings).not.toContain(CREDS.customer.email);
      }

      const ctx = await browser.newContext(deviceOptions(testInfo.project.use));
      try {
        const tpage = await ctx.newPage();
        await loginTraderAs(tpage, supplierEmail);
        await tpage.goto(`${TRADER_URL}/dashboard/returns/${forOrder[0].id}`);
        await expect(tpage.getByText(forOrder[0].returnNumber).first()).toBeVisible({ timeout: 30_000 });
        const text = await visibleText(tpage);
        expect(text).not.toContain(contact.email);
        expect(text).not.toContain(contact.phone);
        expect(text).not.toContain(CREDS.customer.email);
      } finally {
        await ctx.close();
      }
    } finally {
      await supplier.api.dispose();
    }
  });
});

// ─── 3. Deposit transfer ────────────────────────────────────────────────────

test("deposit transfer: checkout, receipt upload, admin confirmation, customer sees it confirmed", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const item = catalog[Math.min(1, catalog.length - 1)];
  const contact = uniqueContact("deposit");

  await loginCustomer(page);
  await addToCart(page, item);
  const orderId = await checkout(page, contact, "DEPOSIT");

  const placed = await ok(customer.api.get(`orders/${orderId}`), "order");
  expect(placed.depositStatus).toBe("PENDING");
  expect(Number(placed.depositPercent)).toBeCloseTo(0.25, 5);
  expect(Number(placed.depositAmount)).toBeLessThan(Number(placed.total));
  await expectTransferInstructions(page, "DEPOSIT", Number(placed.depositAmount));
  await expect(page.getByText(/25% من إجمالي الطلب/)).toBeVisible();
  // «ادفع قبل …» follows paymentDueAt (null when the hold window is off).
  if (placed.paymentDueAt) await expect(page.getByTestId("pay-deadline")).toBeVisible();
  else await expect(page.getByTestId("pay-deadline")).toHaveCount(0);

  // The neutral WhatsApp link /go/order/<id> lands on the same order page.
  await page.goto(`/go/order/${orderId}`);
  await page.waitForURL(new RegExp(`/orders/${orderId}$`), { timeout: 30_000 });
  await expectTransferInstructions(page, "DEPOSIT", Number(placed.depositAmount));

  await submitReceiptFromOrderPage(page, `DEP-${Date.now()}`);

  // Finance confirms through the API this time (the UI path is covered above).
  const settled = await ok(
    admin.api.patch(`orders/${orderId}/deposit`, { data: { action: "CONFIRM" } }),
    "confirm deposit",
  );
  expect(settled.action).toBe("CONFIRM");

  const order = await ok(customer.api.get(`orders/${orderId}`), "order");
  expect(order.depositStatus).toBe("CONFIRMED");
  // Confirmed money releases fulfilment: CONFIRMED, or PROCESSING once a
  // supplier holds the sub-order.
  expect(["CONFIRMED", "PROCESSING"]).toContain(order.status);
  // A deposit leaves the balance to collect on delivery: not paid in full.
  expect(order.paymentStatus).not.toBe("PAID");

  await page.reload();
  await expect(page.getByText(CONFIRMED_LABEL).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "عربون التأكيد بالتحويل البنكي" })).toHaveCount(0);
  await expectNoSupplierDataForCustomer(page, orderId);
});

// ─── 4. Maintenance invoice receipts ────────────────────────────────────────

test("maintenance invoice receipt: the owner can open it, another customer gets 404", async () => {
  test.setTimeout(120_000);
  const other = await registerCustomer("maint");
  try {
    const coverage: any[] = await ok(
      customer.api.get("public/services/coverage?type=MAINTENANCE_CONTRACT"),
      "maintenance coverage",
    );
    expect(coverage.length).toBeGreaterThan(0);

    const request = await createManagedServiceRequest(customer, {
      type: "MAINTENANCE_CONTRACT",
      buildingType: "RESIDENTIAL",
      floors: 6,
      sectionId: coverage[0].sectionId,
      city: "مدينة نصر",
      street: "12 شارع مكرم عبيد",
      contactName: "أحمد علي",
      contactPhone: "01012345678",
    }, "create maintenance request");
    const id = request.id;
    await quoteServiceRequest(id, {
      lines: [{ description: "عقد صيانة شهري", quantity: 12, unitPrice: 1000 }],
      // A deposit below one month's price leaves the first invoice to pay.
      depositPercent: 5,
      contractMonths: 12,
      visitsPerMonth: 1,
    });
    const quoted = await ok(customer.api.get(`service-requests/${id}`), "quoted request");
    await ok(
      customer.api.post(`service-requests/${id}/quote/accept`, { data: { revision: quoted.quote.revision } }),
      "accept maintenance quote",
    );
    await ok(
      customer.api.post(`service-requests/${id}/deposit-receipt`, { data: { receiptUrl: await uploadReceipt(customer) } }),
      "deposit receipt",
    );
    await ok(admin.api.patch(`admin/service-requests/${id}/confirm-deposit`), "confirm deposit");

    const subs: any[] = await ok(customer.api.get("maintenance"), "my maintenance contracts");
    const sub = subs.find((s) => s.serviceRequestId === id);
    expect(sub, "no subscription was created for the confirmed contract").toBeTruthy();
    const unpaid = (sub.invoices as any[]).find((i) => i.status === "UNPAID");
    expect(unpaid, "the first invoice should still be due").toBeTruthy();

    const receiptUrl = await uploadReceipt(customer);
    await ok(
      customer.api.post(`maintenance/${sub.id}/invoices/${unpaid.id}/receipt`, {
        data: { receiptUrl, reference: `MNT-${Date.now()}` },
      }),
      "attach invoice receipt",
    );
    const filename = receiptUrl.split("/").pop()!;

    const mine = await customer.api.get(`files/receipts/${filename}`);
    expect(mine.status()).toBe(200);
    expect(mine.headers()["content-type"]).toContain("image/png");
    expect((await mine.body()).subarray(0, 8)).toEqual(RECEIPT_PNG.subarray(0, 8));

    const theirs = await other.api.get(`files/receipts/${filename}`);
    expect(theirs.status()).toBe(404);
    expect((await other.api.get(`maintenance/${sub.id}`)).status()).toBe(404);
    expect(
      (
        await other.api.post(`maintenance/${sub.id}/invoices/${unpaid.id}/receipt`, {
          data: { receiptUrl: await uploadReceipt(other) },
        })
      ).status(),
    ).toBe(404);

    // Finance can open it.
    expect((await admin.api.get(`files/receipts/${filename}`)).status()).toBe(200);
  } finally {
    await other.api.dispose();
  }
});

// ─── 5. Service quote approval with revisions ───────────────────────────────

/** Drives a service request through the real flow up to a published quote. */
async function quoteServiceRequest(id: string, quote: Record<string, unknown>) {
  await ok(
    customer.api.post(`service-requests/${id}/receipt`, { data: { receiptUrl: await uploadReceipt(customer) } }),
    "inspection receipt",
  );
  await ok(admin.api.patch(`admin/service-requests/${id}/confirm-payment`), "confirm inspection fee");
  await ok(
    admin.api.patch(`admin/service-requests/${id}/schedule`, {
      data: { scheduledAt: new Date(Date.now() + 86_400_000).toISOString(), engineerName: "م. كريم" },
    }),
    "schedule visit",
  );
  await ok(
    admin.api.patch(`admin/service-requests/${id}/report`, {
      data: { findings: "الماكينة سليمة وتحتاج تغيير الحبال وضبط الفرامل." },
    }),
    "inspection report",
  );
  return ok(
    admin.api.put(`admin/service-requests/${id}/quote`, {
      data: { validUntil: new Date(Date.now() + 7 * 86_400_000).toISOString(), ...quote },
    }),
    "publish quote",
  );
}

test("service quote: a revision made while it is on screen is caught, then the new revision is approved", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const coverage: any[] = await ok(customer.api.get("public/services/coverage?type=REPAIR"), "repair coverage");
  expect(coverage.length).toBeGreaterThan(0);
  const request = await createManagedServiceRequest(customer, {
    type: "REPAIR",
    buildingType: "COMMERCIAL",
    floors: 8,
    sectionId: coverage[0].sectionId,
    city: "المعادي",
    street: "5 شارع 9",
    contactName: "سارة حسن",
    contactPhone: "01098765432",
    problemDescription: "الأسانسير بيقف بين الأدوار",
  }, "create repair request");
  const id = request.id;
  await quoteServiceRequest(id, {
    lines: [{ description: "تغيير حبال الجر", quantity: 1, unitPrice: 18000 }],
    depositPercent: 30,
  });

  await loginCustomer(page);
  await page.goto(`/service-requests/${id}`);
  const accept = page.getByRole("button", { name: "موافقة على العرض" });
  await expect(accept).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("cell", { name: "تغيير حبال الجر" })).toBeVisible();

  // Montra revises the quote while the customer is looking at revision 1.
  const revised = await ok(
    admin.api.put(`admin/service-requests/${id}/quote`, {
      data: {
        validUntil: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        lines: [
          { description: "تغيير حبال الجر", quantity: 1, unitPrice: 18000 },
          { description: "ضبط الفرامل", quantity: 1, unitPrice: 2500 },
        ],
        depositPercent: 30,
      },
    }),
    "revise quote",
  );
  const revision = revised.quote?.revision ?? revised.revision;
  expect(revision).toBe(2);

  // Accepting the stale figures is refused (409 QUOTE_CHANGED) and the page
  // shows the new quote instead of silently agreeing to it.
  const refused = page.waitForResponse(
    (r) => r.url().endsWith(`/service-requests/${id}/quote/accept`) && r.request().method() === "POST",
  );
  await accept.click();
  const conflict = await refused;
  expect(conflict.status()).toBe(409);
  expect((await conflict.json()).code).toBe("QUOTE_CHANGED");
  await expect(page.getByText("تم تعديل عرض السعر — راجع العرض الجديد قبل الموافقة")).toBeVisible();
  await expect(page.getByRole("cell", { name: "ضبط الفرامل" })).toBeVisible({ timeout: 15_000 });

  let after = await ok(customer.api.get(`service-requests/${id}`), "request after conflict");
  expect(after.status).toBe("QUOTED");
  expect(after.quote.acceptedAt).toBeFalsy();

  // Now the customer approves what they see: revision 2.
  const accepted = page.waitForResponse(
    (r) => r.url().endsWith(`/service-requests/${id}/quote/accept`) && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "موافقة على العرض" }).click();
  const acceptRes = await accepted;
  expect(acceptRes.status()).toBe(201);
  expect(acceptRes.request().postDataJSON()).toEqual({ revision: 2 });
  await expect(page.getByText("تمت الموافقة على العرض")).toBeVisible();

  after = await ok(customer.api.get(`service-requests/${id}`), "request after approval");
  expect(after.status).toBe("ACCEPTED");
  expect(after.quote.revision).toBe(2);
  expect(after.quote.acceptedAt).toBeTruthy();

  // A customer-facing service page shows Montra only — no supplier names.
  const text = await visibleText(page);
  for (const company of SEEDED_SUPPLIER_COMPANIES) expect(text).not.toContain(company);
});
