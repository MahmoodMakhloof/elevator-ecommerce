import { expect, test } from "@playwright/test";

/**
 * Elevator work is an open market (owner decision, 2026-12-06): Montra no
 * longer books paid surveys. Every old «احجز معاينة» entry lands on the
 * technician/company offers request with the service pre-selected, and the
 * home sections link there. Anonymous visitors are enough: the request page
 * is public (sign-in is asked for at submit).
 */

test.describe("services → offers request", () => {
  test("/services/book redirects to the request, keeping the service", async ({ page }) => {
    await page.goto("/services/book?type=NEW_INSTALLATION&floors=6&buildingType=RESIDENTIAL");
    await page.waitForURL(/\/technicians\/request\?/, { timeout: 30_000 });
    const url = new URL(page.url());
    expect(url.searchParams.get("service")).toBe("installation");
    expect(url.searchParams.get("floors")).toBe("6");
  });

  test("/services/book without a type still opens the request (no 404)", async ({ page }) => {
    const res = await page.goto("/services/book");
    await page.waitForURL(/\/technicians\/request$/, { timeout: 30_000 });
    expect(res?.status() ?? 200).toBeLessThan(400);
  });

  test("the request pre-selects the category and starts the title", async ({ page }) => {
    await page.goto("/technicians/request?service=maintenance");
    await expect(page.locator("#job-title")).toHaveValue(/صيانة|maintenance/i, { timeout: 30_000 });
    // Categories come from the API; when they are seeded, the matching one is pressed.
    const pressed = page.locator("button[aria-pressed='true']");
    if ((await pressed.count()) > 0) await expect(pressed.first()).toContainText(/صيانة|maintenance/i);
  });

  // Home v12: the technicians card of «ماذا تحتاج اليوم؟» opens the offers request.
  test("home technicians card opens the offers request", async ({ page }) => {
    await page.goto("/");
    // Phones get the canvas card, desktop the scene card: the visible one is tapped.
    const cta = page.locator('[data-testid^="power-cta-techs"]:visible').first();
    await cta.scrollIntoViewIfNeeded();
    await expect(cta).toHaveAttribute("href", /\/technicians\/request/);
    await cta.click();
    await page.waitForURL(/\/technicians\/request/, { timeout: 30_000 });
  });

  test("home cabin studio keeps its anchor and actions", async ({ page }) => {
    await page.goto("/");
    const studio = page.locator("#cabin-studio");
    await expect(studio).toBeVisible();
    await expect(studio.getByTestId("power-cta-cabin")).toHaveAttribute("href", "/studio");
    // The installer link shows on desktop; on phones the compact tile keeps only the main action.
    await expect(studio.locator('a[href*="service=installation"]').first()).toHaveAttribute(
      "href",
      /\/technicians\/request\?service=installation/,
    );
  });
});
