import { expect, test } from "@playwright/test";

/**
 * «محتاج إيه؟» (docs/WHAT_DO_YOU_NEED.md): the storefront entry asks two
 * questions and routes to the existing create flows. Anonymous visitors are
 * enough: /market and /technicians/request are public, and /tenders/new
 * sends guests to /login?redirect=/tenders/new, which still proves the route.
 * The page defaults to Arabic (rtl); choices carry stable test ids.
 */

test.describe("«محتاج إيه؟» entry", () => {
  test("home links to the entry, which opens on the first question", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("home-need-cta").click();
    await page.waitForURL(/\/need$/);
    await expect(page.getByRole("heading", { level: 2 })).toContainText(/قطع غيار|parts/i);
    await expect(page.getByTestId("need-choice-parts")).toBeVisible();
    await expect(page.getByTestId("need-choice-work")).toBeVisible();
  });

  test("parts goes to the open-market quote request", async ({ page }) => {
    await page.goto("/need");
    await page.getByTestId("need-choice-parts").click();
    await page.waitForURL(/\/market$/, { timeout: 30_000 });
  });

  test("work + a single job goes to «اطلب فني»", async ({ page }) => {
    await page.goto("/need");
    await page.getByTestId("need-choice-work").click();
    await page.getByTestId("need-choice-single").click();
    await page.waitForURL(/\/technicians\/request$/, { timeout: 30_000 });
  });

  test("work + a full project goes to a tender", async ({ page }) => {
    await page.goto("/need");
    await page.getByTestId("need-choice-work").click();
    await page.getByTestId("need-choice-project").click();
    await page.waitForURL(/\/tenders\/new$|\/login\?redirect=(%2F|\/)tenders(%2F|\/)new/, { timeout: 30_000 });
  });

  test("the second question can be backed out of", async ({ page }) => {
    await page.goto("/need");
    await page.getByTestId("need-choice-work").click();
    await expect(page.getByTestId("need-choice-single")).toBeVisible();
    await page.getByRole("button", { name: /رجوع|back/i }).click();
    await expect(page.getByTestId("need-choice-parts")).toBeVisible();
  });
});
