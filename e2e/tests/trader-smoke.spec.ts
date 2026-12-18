import { test, expect } from "@playwright/test";
import { loginTrader } from "./helpers";

/**
 * Smoke test for the TRADER app (port 3002): log in as trader1 and assert the
 * dashboard renders. The dashboard layout has a client-side auth guard, so a
 * successful UI login is required to reach it.
 */
test("trader can log in and the dashboard renders", async ({ page }) => {
  await loginTrader(page);

  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  // The sidebar's account card shows the signed-in supplier's email once
  // authenticated — a stable signal independent of the analytics data load.
  await expect(page.getByText("trader1@elevatorparts.com")).toBeVisible({
    timeout: 30_000,
  });
  // The portal navigation (طلبات العملاء = the customer orders I fulfil).
  await expect(page.getByRole("link", { name: "طلبات العملاء" }).first()).toBeVisible();

  // The dashboard headline greets the supplier ("أهلاً يا <company>" or the
  // generic "أهلاً بيك").
  await expect(
    page.getByRole("heading", { level: 1, name: /أهلًا (يا|بك)|أهلاً (يا|بيك)|welcome|dashboard/i }),
  ).toBeVisible({ timeout: 45_000 });
});
