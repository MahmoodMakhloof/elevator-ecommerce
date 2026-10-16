import { expect, test } from "@playwright/test";
import { ADMIN_URL } from "../playwright.config";
import { CREDS, loginAdmin } from "./helpers";
import { adminContext, apiLogin, ok } from "./money-flow-helpers";

/**
 * Quote requests («طلب عرض سعر»): a product no supplier prices can still go
 * in the cart, and then the whole cart is sent to the Montra team instead of
 * checking out. A guest (name + mobile, no account) sends it, the team prices
 * it in the admin panel, and the customer accepts from their private link.
 *
 * Writes (a new catalog item, a quote request), so it runs only on the
 * isolated stack.
 */
test("guest sends a cart with an unpriced product as a quote request; admin prices it; customer accepts", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const admin = await apiLogin(CREDS.admin.email, CREDS.admin.password, "admin");
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1e4)}`;

  // A product with no supplier listing: the storefront has no price for it.
  const categories: Array<{ id: string; parentId?: string | null }> = await ok(admin.api.get("categories/flat"), "categories");
  const sub = categories.find((c) => c.parentId);
  expect(sub, "the seed has no sub-category").toBeTruthy();
  const item = await ok<{ id: string; slug?: string | null }>(
    admin.api.post("items", {
      data: { name: `Quote-only part ${stamp}`, nameAr: `قطعة بعرض سعر ${stamp}`, categoryId: sub!.id },
    }),
    "create item",
  );

  // Product page: «متاح بعرض سعر», add it to the quote request.
  await page.goto(`/items/${item.slug || item.id}`);
  await expect(page.getByText("متاح بعرض سعر")).toBeVisible();
  await page.getByRole("button", { name: "ضيف لطلب عرض السعر" }).filter({ visible: true }).first().click();

  // The cart becomes a quote request: no checkout, a form instead.
  await page.goto("/cart");
  await expect(page.getByText("سلتك هتتبعت كطلب عرض سعر")).toBeVisible();
  await expect(page.getByRole("button", { name: /إتمام|checkout/i })).toHaveCount(0);
  const form = page.getByRole("form", { name: "طلب عرض سعر" });
  await form.getByLabel("الاسم").fill("محمود علي");
  await form.getByLabel("رقم الموبايل").fill("01012345678");
  await form.getByLabel("المحافظة").fill("القاهرة");
  await form.getByLabel("العنوان بالتفصيل").fill("12 شارع عباس العقاد، الدور الثالث");
  await form.getByText("إنستاباي", { exact: true }).click();
  await form.getByRole("button", { name: "إرسال طلب عرض السعر" }).click();

  // The private page: received, being priced, no prices yet.
  await page.waitForURL(/\/quote\/track#t=/);
  await expect(page.getByText("طلبك وصل — شكراً!")).toBeVisible();
  await expect(page.getByTestId("quote-status")).toHaveText("بنسعّر طلبك");
  const reference = (await page.getByRole("heading", { level: 1 }).filter({ hasText: /^QR-/ }).innerText()).trim();
  expect(reference).toMatch(/^QR-[A-Z0-9]{6}$/);
  const link = page.url();

  // The team prices it in the admin panel.
  const ctx = await adminContext(browser);
  const adminPage = await ctx.newPage();
  await loginAdmin(adminPage);
  await adminPage.goto(`${ADMIN_URL}/dashboard/quote-requests`);
  await adminPage.getByPlaceholder("ابحث برقم الطلب أو الاسم أو الموبايل").fill(reference);
  await adminPage.getByText(reference).first().click();
  await adminPage.waitForURL(/\/dashboard\/quote-requests\/[0-9a-f-]+$/);
  const line = adminPage.getByTestId("quote-line").first();
  await line.getByLabel("التكلفة للوحدة (داخلي)").fill("800");
  await line.getByLabel("سعر البيع للوحدة").fill("1,000");
  await line.getByLabel("المصدر (داخلي)").fill("مخزن العباسية");
  await adminPage.getByLabel("الشحن").fill("150");
  await adminPage.getByLabel("التوصيل خلال (يوم)").fill("3");
  await expect(adminPage.getByTestId("draft-total")).toContainText(/1[,٬]?150|١[,٬]?١٥٠/);
  await adminPage.getByRole("button", { name: "ابعت عرض السعر" }).click();
  await expect(adminPage.getByRole("link", { name: "ابعت العرض على واتساب" })).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/201012345678\?text=/,
  );
  await ctx.close();

  // The customer sees the price — never the cost or the source — and accepts.
  await page.goto("about:blank");
  await page.goto(link.replace(/&new=1/, ""));
  await expect(page.getByTestId("quote-status")).toHaveText("عرض السعر جاهز");
  await expect(page.getByTestId("quote-total")).toContainText(/1[,٬]?150|١[,٬]?١٥٠/);
  await expect(page.getByText("مخزن العباسية")).toHaveCount(0);
  await page.getByRole("button", { name: "موافق على العرض" }).click();
  await expect(page.getByTestId("quote-status")).toHaveText("موافق عليه");

  // Reference + mobile opens it too (the link the team sends on WhatsApp).
  await page.goto(`/quote/track?ref=${reference}`);
  await page.getByLabel("رقم الموبايل").fill("01012345678");
  await page.getByRole("button", { name: "اعرض الطلب" }).click();
  await expect(page.getByTestId("quote-status")).toHaveText("موافق عليه");
});
