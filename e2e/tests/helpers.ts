import { expect, type Page } from "@playwright/test";
import { ADMIN_URL, TRADER_URL } from "../playwright.config";

/**
 * Seed credentials verified against the running backend
 * (POST /api/v1/auth/login → 200 for each).
 */
export const CREDS = {
  customer: { email: "customer@elevatorparts.com", password: "customer123" },
  trader: { email: "trader1@elevatorparts.com", password: "trader123" },
  admin: { email: "admin@elevatorparts.com", password: "admin123" },
} as const;

/**
 * Log in to the CLIENT (customer) marketplace via the real UI.
 * Login route is /login; default post-login redirect is /items.
 */
export async function loginClient(page: Page) {
  await page.goto("/login");
  await page.locator("#email").fill(CREDS.customer.email);
  await page.locator("#password").fill(CREDS.customer.password);
  await page.getByRole("button", { name: /تسجيل الدخول|log ?in|sign ?in/i }).click();
  // After login the client pushes to /items.
  await page.waitForURL(/\/items(\?|$)/, { timeout: 30_000 });
}

/**
 * Log in to the ADMIN app via UI. Admin login page is Arabic; the dashboard
 * layout has a client-side guard that redirects non-admins to /login.
 */
export async function loginAdmin(page: Page) {
  await page.goto(`${ADMIN_URL}/login`);
  await page.locator("#email").fill(CREDS.admin.email);
  await page.locator("#password").fill(CREDS.admin.password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  // Login does a hard navigation to /dashboard on success.
  await page.waitForURL(/\/dashboard(\/|\?|$)/, { timeout: 30_000 });
}

/**
 * Log in to the TRADER app via UI. Trader login uses i18n (Arabic default);
 * the dashboard layout guards on canAccessDashboard().
 */
export async function loginTrader(page: Page) {
  await page.goto(`${TRADER_URL}/login`);
  await page.locator("#email").fill(CREDS.trader.email);
  await page.locator("#password").fill(CREDS.trader.password);
  await page.getByRole("button", { name: /تسجيل الدخول|log ?in|sign ?in/i }).click();
  // Login does a hard navigation to /dashboard on success.
  await page.waitForURL(/\/dashboard(\/|\?|$)/, { timeout: 30_000 });
}

/**
 * Read the cart unit count from the persisted zustand cart store
 * (localStorage key "cart-storage"). More robust than scraping the badge,
 * which is hidden when the count is 0.
 */
export async function cartCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    try {
      const raw = localStorage.getItem("cart-storage");
      if (!raw) return 0;
      const parsed = JSON.parse(raw);
      const items = parsed?.state?.items ?? [];
      return items.reduce(
        (n: number, ci: { quantity?: number }) => n + (ci.quantity ?? 0),
        0,
      );
    } catch {
      return 0;
    }
  });
}
