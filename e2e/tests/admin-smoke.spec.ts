import { test, expect } from "@playwright/test";
import { loginAdmin } from "./helpers";

/**
 * Smoke test for the ADMIN app (port 3003): log in as admin and assert the
 * dashboard renders. The dashboard layout guards on isAdmin(), so a successful
 * UI login is required to reach it.
 */
test("admin can log in and the dashboard renders", async ({ page }) => {
  await loginAdmin(page);

  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(
    page.getByRole("heading", { level: 1, name: "لوحة التحكم" }),
  ).toBeVisible({ timeout: 45_000 });

  // A stats widget confirms the dashboard body rendered.
  await expect(page.locator("main").getByText("المستخدمون", { exact: true }).first()).toBeVisible({
    timeout: 30_000,
  });
});
