import { expect, request as pwRequest, type Page } from "@playwright/test";
import { ADMIN_URL, TRADER_URL, API_URL } from "../playwright.config";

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
 * Signs in on the storefront's /login page (already open) with e-mail and
 * password. The page opens on WhatsApp-code sign-in (phone first); e-mail +
 * password sits behind the «بالبريد الإلكتروني» tab. The test stack never
 * sends a WhatsApp code, so e2e always takes the e-mail tab. The tab click is
 * retried: a click that lands before hydration does nothing.
 */
export async function submitClientEmailLogin(page: Page, email: string, password: string) {
  const emailField = page.getByLabel(/^(البريد الإلكتروني|email)$/i);
  await expect(async () => {
    await page.getByRole("tab", { name: /بالبريد الإلكتروني|with email/i }).click();
    await expect(emailField).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await emailField.fill(email);
  await page.getByLabel(/^(كلمة المرور|password)$/i).fill(password);
  await page.getByRole("button", { name: /^(تسجيل الدخول|log ?in|sign ?in)$/i }).click();
}

/**
 * Log in to the CLIENT (customer) marketplace via the real UI.
 * Login route is /login; default post-login redirect is /items.
 */
export async function loginClient(page: Page) {
  await page.goto("/login");
  await submitClientEmailLogin(page, CREDS.customer.email, CREDS.customer.password);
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
  // The supplier portal's submit reads "دخول" (lib/i18n/messages/ar/auth.ts).
  await page.getByRole("button", { name: /^(دخول|تسجيل الدخول)$|^log ?in$|^sign ?in$/i }).click();
  // Login does a hard navigation to /dashboard on success.
  await page.waitForURL(/\/dashboard(\/|\?|$)/, { timeout: 30_000 });
}

/**
 * Montra-managed awarding is retired (docs/BOM_TOOL.md, 410
 * PROJECT_AWARDING_RETIRED): as the ADMIN, over the API, the project has no
 * internal supplier offers and publishing a Montra quotation is refused, so
 * no supplier can end up behind a customer's project. Logs in fresh via a
 * standalone request context so this never touches the customer's browser
 * cookie jar.
 */
export async function assertManagedAwardingRetired(projectId: string): Promise<void> {
  // baseURL + a leading-slash path resets to the origin root per WHATWG URL
  // resolution, silently dropping the "/api/v1" prefix — every path below is
  // relative (no leading slash) so it joins onto API_URL correctly.
  //
  // Cookie-authenticated writes must name an allow-listed Origin (the API's
  // CSRF check whenever CORS_ORIGINS is an explicit list), so this context
  // speaks as the admin app does.
  const api = await pwRequest.newContext({
    baseURL: `${API_URL}/`,
    extraHTTPHeaders: { Origin: ADMIN_URL, "X-Montra-App": "admin" },
  });
  try {
    const loginRes = await api.post("auth/login", {
      data: { email: CREDS.admin.email, password: CREDS.admin.password },
    });
    expect(loginRes.ok(), `admin login failed: ${await loginRes.text()}`).toBeTruthy();

    // History view still readable; nothing was generated for a new project.
    const offersRes = await api.get(`admin/projects/${projectId}/offers`);
    expect(offersRes.ok(), `fetching internal offers failed: ${await offersRes.text()}`).toBeTruthy();
    const offers: unknown[] = await offersRes.json();
    expect(offers, "internal supplier offers were generated for a new project").toHaveLength(0);

    // A well-formed publish (valid DTO) is refused as retired, not validated.
    const publishRes = await api.post(`admin/projects/${projectId}/quote`, {
      data: { offerId: "00000000-0000-4000-8000-000000000000", customerPrice: 1000, deliveryDays: 7 },
    });
    expect(publishRes.status(), `publishing a quote: ${await publishRes.text()}`).toBe(410);
    expect((await publishRes.json()).code).toBe("PROJECT_AWARDING_RETIRED");
  } finally {
    await api.dispose();
  }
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
