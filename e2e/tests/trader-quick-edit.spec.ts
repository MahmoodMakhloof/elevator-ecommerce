import { expect, test } from "@playwright/test";
import { TRADER_URL } from "../playwright.config";
import { CREDS } from "./helpers";
import { apiLogin, loginTraderAs, NEW_ACCOUNT_PASSWORD, ok } from "./money-flow-helpers";

/**
 * Quick edit mode («وضع التعديل السريع») on the supplier's products: add a
 * catalog category to the grid, price some items, get warned about the
 * half-filled ones, save, and see the products grouped by category.
 *
 * A brand-new (unverified) supplier, so nothing here is visible to customers
 * or touches the seeded supplier other tests rely on.
 */
/** Counts as the Arabic portal shows them (Arabic-Indic digits). */
// Latin digits everywhere (DESIGN_PREMIUM rule 6; portal INTL_LOCALE.ar = ar-EG-u-nu-latn).
const n = (x: number) => new Intl.NumberFormat("ar-EG-u-nu-latn").format(x);

test("quick edit: add a catalog category, price items, warnings for half-filled rows, save", async ({ page }) => {
  test.setTimeout(120_000);
  const admin = await apiLogin(CREDS.admin.email, CREDS.admin.password, "admin");
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1e4)}`;
  const email = `e2e-quick-${stamp}@example.com`;
  await ok(
    admin.api.post("auth/register-trader", {
      data: { name: "مورد التعديل السريع", email, password: NEW_ACCOUNT_PASSWORD, phone: "01000000123", companyName: "شركة التعديل السريع" },
    }),
    "register trader",
  );
  await loginTraderAs(page, email, NEW_ACCOUNT_PASSWORD);

  await page.goto(`${TRADER_URL}/dashboard/listings`);
  await page.getByRole("link", { name: "عدّل الأسعار والمخزون" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "وضع التعديل السريع" })).toBeVisible();

  // No products yet: add one category from the Montra catalog.
  await page.getByRole("button", { name: "أضف كتالوج مونترا للتعديل" }).first().click();
  const picker = page.getByRole("dialog", { name: "أضف كتالوج مونترا للتعديل" });
  await expect(picker).toBeVisible({ timeout: 30_000 });
  await picker.getByRole("listitem").first().getByRole("checkbox").check();
  await picker.getByRole("button", { name: /^إضافة [0-9٠-٩]+ صنف$/ }).click();
  await expect(picker).toBeHidden();

  const prices = page.locator('[data-qe="price"]');
  const stocks = page.locator('[data-qe="stock"]');
  const added = await prices.count();
  expect(added).toBeGreaterThan(2);
  // Every added row starts blank: not set, not available.
  await expect(page.getByText("غير محدد · غير متاح").first()).toBeVisible();

  // «التفاصيل» shows the item's photo, names and Arabic description, to check it is the right one.
  await page.getByRole("button", { name: /^عرض تفاصيل / }).nth(1).click();
  const details = page.getByRole("dialog", { name: "تفاصيل الصنف" });
  await expect(details).toBeVisible();
  await expect(details.getByText("لا يوجد وصف لهذا الصنف بعد.")).toHaveCount(0);
  await expect(details.locator("bdi[dir=auto]").first()).not.toBeEmpty();
  await details.getByRole("button", { name: "حسنًا" }).click();
  await expect(details).toBeHidden();

  // Row 1 complete (Enter moves price → stock), row 2 stock only, row 3 price only.
  await prices.nth(0).fill("150");
  await prices.nth(0).press("Enter");
  await expect(stocks.nth(0)).toBeFocused();
  await stocks.nth(0).fill("٧");
  await stocks.nth(1).fill("4");
  await prices.nth(2).fill("90");
  await expect(page.getByText(/صنف كتبت مخزونه بدون سعر/)).toBeVisible();
  await expect(page.getByText(/لها سعر بدون مخزون/)).toBeVisible();

  // A bad number blocks saving until fixed.
  await prices.nth(3).fill("abc");
  await expect(page.getByText("صحّح الأرقام المعلّمة بالأحمر أولًا")).toBeVisible();
  await prices.nth(3).fill("");

  // Two rows go out (the stock-only one does not), the price-only one with stock 0.
  await page.getByRole("button", { name: `حفظ ${n(2)}`, exact: true }).click();
  const confirm = page.getByRole("alertdialog").or(page.getByRole("dialog")).filter({ hasText: "هل تريد حفظ التعديلات؟" });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByText(`${n(2)} منتج جديد`)).toBeVisible();
  await expect(confirm.getByText(`${n(1)} منتج سيُحفظ بمخزون 0`)).toBeVisible();
  await confirm.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(page.getByText(new RegExp(`^تم الحفظ: ${n(2)} منتج جديد`))).toBeVisible({ timeout: 30_000 });

  // The stock-only row is still waiting for a price; the saved ones are now products.
  await expect(page.getByText("بدون سعر · لن يُحفظ")).toBeVisible();
  const me = await apiLogin(email, NEW_ACCOUNT_PASSWORD, "trader");
  const listings = await ok<any[]>(me.api.get("supplier/listings"), "listings");
  expect(listings.map((l) => [Number(l.supplierPrice), l.stock]).sort()).toEqual([
    [150, 7],
    [90, 0],
  ].sort());

  // My products: grouped under the category, with the quick edit button.
  await page.goto(`${TRADER_URL}/dashboard/listings`);
  await expect(page.getByRole("link", { name: "عدّل الأسعار والمخزون" })).toBeVisible();
  const section = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) }).first();
  await expect(section.getByRole("heading", { level: 2 })).toContainText(`${n(2)} منتج`);

  // Adding a single product: the Arabic description shows under the chosen item's name.
  const available = await ok<any[]>(me.api.get("supplier/listings/available-items"), "available items");
  const pick = available.find((i) => i.descriptionAr?.trim());
  expect(pick, "a catalog item with an Arabic description").toBeTruthy();
  await page.goto(`${TRADER_URL}/dashboard/listings/new`);
  const itemSearch = page.getByRole("combobox", { name: "الصنف" });
  await itemSearch.fill(pick.nameAr || pick.name);
  const option = page.getByRole("option").first();
  await expect(option).toContainText(pick.descriptionAr.trim().slice(0, 20));
  await option.click();
  await expect(page.getByText(pick.descriptionAr.trim()).first()).toBeVisible();
});
