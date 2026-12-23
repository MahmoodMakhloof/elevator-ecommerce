import { expect, test } from "@playwright/test";

/**
 * «ماذا تحتاج؟» (docs/WHAT_DO_YOU_NEED.md): the storefront entry shows every
 * choice on one page and links each to its existing create flow. Anonymous
 * visitors are enough: /market and /technicians/request are public, and
 * /tenders/new sends guests to /login?redirect=/tenders/new, which still
 * proves the route. The page defaults to Arabic (rtl); choices carry stable
 * test ids.
 */

test.describe("«ماذا تحتاج؟» entry", () => {
  test("home links to the entry, which shows every choice at once", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("home-need-cta").click();
    await page.waitForURL(/\/need$/);
    await expect(page.getByRole("heading", { level: 2, name: /قطع غيار|parts/i })).toBeVisible();
    for (const id of ["parts", "repair", "maintenance", "installation", "modernization", "project", "cabin"]) {
      await expect(page.getByTestId(`need-choice-${id}`)).toBeVisible();
    }
  });

  test("parts goes to the open-market quote request", async ({ page }) => {
    await page.goto("/need");
    await page.getByTestId("need-choice-parts").click();
    await page.waitForURL(/\/market$/, { timeout: 30_000 });
  });

  test("a service goes to «اطلب فني» with that service picked", async ({ page }) => {
    await page.goto("/need");
    await page.getByTestId("need-choice-installation").click();
    await page.waitForURL(/\/technicians\/request\?service=installation$/, { timeout: 30_000 });
  });

  test("a full project goes to a tender", async ({ page }) => {
    await page.goto("/need");
    await page.getByTestId("need-choice-project").click();
    await page.waitForURL(/\/tenders\/new$|\/login\?redirect=(%2F|\/)tenders(%2F|\/)new/, { timeout: 30_000 });
  });

  test("a cabin goes to the studio", async ({ page }) => {
    await page.goto("/need");
    await expect(page.getByTestId("need-choice-cabin")).toHaveAttribute("href", "/studio");
  });
});
