import { test, expect } from "@playwright/test";
import { loginTrader } from "./helpers";

/**
 * Smoke test for the TRADER app (port 3002): log in as trader1 and assert the
 * dashboard renders. The dashboard layout has a client-side auth guard, so a
 * successful UI login is required to reach it.
 */
test("trader can log in and the dashboard renders", async ({ page }) => {
  await loginTrader(page);

  // The dashboard sidebar always shows the Montra brand mark + the trader's
  // account email once authenticated — a stable signal independent of the
  // analytics data load.
  await expect(
    page.getByRole("heading", { name: /^montra$/i }).first(),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("trader1@elevatorparts.com")).toBeVisible({
    timeout: 30_000,
  });

  // The dashboard headline (h1 = "لوحة التحكم" / "Dashboard") renders once the
  // analytics load. Accept either the headline or the financial-overview cards.
  const dashboardHeading = page.getByRole("heading", {
    level: 1,
    name: /لوحة التحكم|dashboard/i,
  });
  await expect(dashboardHeading).toBeVisible({ timeout: 45_000 });
});
