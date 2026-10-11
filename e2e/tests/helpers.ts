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
  // The supplier portal's submit reads "دخول" (lib/i18n/messages/ar/auth.ts).
  await page.getByRole("button", { name: /^(دخول|تسجيل الدخول)$|^log ?in$|^sign ?in$/i }).click();
  // Login does a hard navigation to /dashboard on success.
  await page.waitForURL(/\/dashboard(\/|\?|$)/, { timeout: 30_000 });
}

/**
 * Publish the Montra quotation for a project as an ADMIN API call (never
 * through the admin UI — the supplier-anonymity plan's admin surface for
 * this is a pure API workflow: GET the internal offers, pick one, POST the
 * published quote). Logs in fresh via a standalone request context so this
 * never touches the customer's browser cookie jar.
 *
 * Returns every supplier company name visible on the internal offers for
 * this project (not just the one picked), so the caller can assert none of
 * them ever reach the customer-facing pages.
 */
export async function publishQuoteAsAdmin(
  projectId: string,
): Promise<{ supplierCompanyNames: string[] }> {
  // baseURL + a leading-slash path resets to the origin root per WHATWG URL
  // resolution, silently dropping the "/api/v1" prefix — every path below is
  // relative (no leading slash) so it joins onto API_URL correctly.
  //
  // The session is the cookie the login sets. Cookie-authenticated writes must
  // name an allow-listed Origin (the API's CSRF check whenever CORS_ORIGINS is
  // an explicit list), so this context speaks as the admin app does.
  const api = await pwRequest.newContext({
    baseURL: `${API_URL}/`,
    extraHTTPHeaders: { Origin: ADMIN_URL, "X-Montra-App": "admin" },
  });
  try {
    const loginRes = await api.post("auth/login", {
      data: { email: CREDS.admin.email, password: CREDS.admin.password },
    });
    expect(loginRes.ok(), `admin login failed: ${await loginRes.text()}`).toBeTruthy();
    // The login body carries no token: the session is the httpOnly cookie
    // this request context now holds, and it is sent automatically.
    const headers = {};

    const offersRes = await api.get(`admin/projects/${projectId}/offers`, {
      headers,
    });
    expect(
      offersRes.ok(),
      `fetching internal offers failed: ${await offersRes.text()}`,
    ).toBeTruthy();
    const offers: Array<{
      id: string;
      supplierTotalPrice: number | string;
      deliveryEstimateDays: number;
      supplier?: { companyName?: string };
      items?: Array<{ supplier?: { companyName?: string } }>;
    }> = await offersRes.json();
    expect(offers.length, "no internal offers generated for this project").toBeGreaterThan(0);

    const supplierCompanyNames = Array.from(
      new Set(
        offers.flatMap((offer) => [
          offer.supplier?.companyName,
          ...(offer.items ?? []).map((i) => i.supplier?.companyName),
        ]),
      ),
    ).filter((name): name is string => !!name);

    const offer = offers[0];
    const supplierCost = Number(offer.supplierTotalPrice);
    // 30% margin — comfortably above the 10% floor (see MIN_MARGIN_SETTING_KEY
    // in project-quotes.service.ts) so this never needs confirmLowMargin.
    const customerPrice = Math.round(supplierCost * 1.3 * 100) / 100;

    const publishRes = await api.post(`admin/projects/${projectId}/quote`, {
      headers,
      data: { offerId: offer.id, customerPrice, deliveryDays: offer.deliveryEstimateDays },
    });
    expect(
      publishRes.ok(),
      `publishing the quote failed: ${await publishRes.text()}`,
    ).toBeTruthy();

    return { supplierCompanyNames };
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
