import { test, expect } from "@playwright/test";
import { loginAdmin } from "./helpers";

/**
 * Smoke test for the ADMIN app (port 3003): log in as admin and assert the
 * dashboard renders. The dashboard layout guards on isAdmin(), so a successful
 * UI login is required to reach it.
 */
test("admin can log in and the dashboard renders", async ({ page }) => {
  await loginAdmin(page);

  // Admin dashboard headline is English: "Admin Dashboard".
  await expect(
    page.getByRole("heading", { level: 1, name: /admin dashboard/i }),
  ).toBeVisible({ timeout: 45_000 });

  // A known stats widget ("Total Users") confirms the dashboard body rendered.
  await expect(page.getByText(/total users/i).first()).toBeVisible({
    timeout: 30_000,
  });
});
