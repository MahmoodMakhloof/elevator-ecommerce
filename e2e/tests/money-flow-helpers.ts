import {
  expect,
  test,
  request as pwRequest,
  type APIRequestContext,
  type APIResponse,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { ADMIN_URL, API_URL, CLIENT_URL, TRADER_URL } from "../playwright.config";
import { CREDS } from "./helpers";

/**
 * Helpers for critical-money-flows.spec.ts. That spec WRITES (orders,
 * receipts, settlements, shipments, returns, service requests, platform
 * settings), so it only ever runs against the isolated stack that
 * scripts/ci/browser-stack.sh builds from a freshly seeded montra_test_* DB.
 */

/** Every supplier company the dev seed creates (backend/prisma/seed.ts). */
export const SEEDED_SUPPLIER_COMPANIES = [
  "Ahmed Elevator Supplies Co.",
  "Mohamed Elevator Solutions",
  "Nile Elevator Parts & Services",
  "Delta Lift Components Ltd.",
  "Pharaoh Elevators Trading Co.",
  "Elevator Parts Co.",
];

/** The seeded supplier accounts (all share the seed password). */
export const SEEDED_TRADER_EMAILS = [
  "trader1@elevatorparts.com",
  "trader2@elevatorparts.com",
  "trader3@elevatorparts.com",
  "trader4@elevatorparts.com",
  "trader5@elevatorparts.com",
  "trader@elevatorparts.com",
];
export const TRADER_PASSWORD = CREDS.trader.password;
/** For accounts a test registers itself: new passwords must be ≥10 chars (password-policy.ts). */
export const NEW_ACCOUNT_PASSWORD = "QuickEdit-Pass-2026";

/** A real 1×1 PNG: what a phone camera roll would hand the file input. */
export const RECEIPT_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

/** Test-only bank account the admin publishes for transfers (isolated DB). */
export const TEST_BANK = {
  bankName: "بنك الاختبار",
  accountName: "مونترا للاختبارات",
  accountNumber: "1234567890123",
  iban: "EG000000000000000000000000001",
  instapay: "montra.e2e@instapay",
};

type AppAudience = "client" | "admin" | "trader";
const ORIGIN: Record<AppAudience, string> = {
  client: CLIENT_URL,
  admin: ADMIN_URL,
  trader: TRADER_URL,
};

export interface Actor {
  api: APIRequestContext;
  user: { id: string; email: string; name: string; role: string };
}

/**
 * Signs in through the real login route. The session is the httpOnly cookie
 * the API sets (the body carries no token); the context keeps it. Every
 * request names its app and an allow-listed Origin, exactly like the
 * browser apps do — cookie-authenticated writes without one are refused.
 */
export async function apiLogin(
  email: string,
  password: string,
  app: AppAudience = "client",
): Promise<Actor> {
  const api = await pwRequest.newContext({
    baseURL: `${API_URL}/`,
    extraHTTPHeaders: { Origin: ORIGIN[app], "X-Montra-App": app },
  });
  const res = await api.post("auth/login", { data: { email, password } });
  expect(res.status(), `login as ${email} failed: ${await res.text()}`).toBe(200);
  const body = await res.json();
  return { api, user: body.user };
}

export const REGISTERED_CUSTOMER_PASSWORD = "e2e-customer-pass";

/**
 * A brand-new customer. Used where a test must own the account: logging out
 * revokes EVERY session of that user (tokenVersion bump), so a logout with
 * the shared seeded customer would sign every other running test out.
 */
export async function registerCustomer(label: string): Promise<Actor> {
  const api = await pwRequest.newContext({
    baseURL: `${API_URL}/`,
    extraHTTPHeaders: { Origin: CLIENT_URL, "X-Montra-App": "client" },
  });
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
  const res = await api.post("auth/register", {
    data: {
      name: `عميل ${label}`,
      email: `e2e-${label}-${stamp}@example.com`,
      password: REGISTERED_CUSTOMER_PASSWORD,
      phone: "01000000001",
    },
  });
  expect(res.status(), `register failed: ${await res.text()}`).toBe(201);
  return { api, user: (await res.json()).user };
}

/** Fails with the response body in the message, so a red run says why. */
export async function ok<T = any>(res: APIResponse | Promise<APIResponse>, what: string): Promise<T> {
  const r = await res;
  const text = await r.text();
  expect(r.ok(), `${what}: HTTP ${r.status()} ${text.slice(0, 500)}`).toBeTruthy();
  return (text ? JSON.parse(text) : null) as T;
}

/**
 * Creates a managed service request (the paused Montra booking, owner decision
 * 2026-12-06). With MANAGED_SERVICES_ENABLED off the API answers 410
 * MANAGED_SERVICE_PAUSED: the test is skipped (the flow for existing requests
 * cannot be driven without creating one). Enable the flag on the stack to run it.
 */
export async function createManagedServiceRequest<T = any>(actor: Actor, data: Record<string, unknown>, what: string): Promise<T> {
  const r = await actor.api.post("service-requests", { data });
  if (r.status() === 410) {
    const body = await r.json().catch(() => null);
    test.skip(body?.code === "MANAGED_SERVICE_PAUSED", "managed services paused (MANAGED_SERVICES_ENABLED off)");
  }
  return ok<T>(r, what);
}

/** Uploads a receipt as `actor` (receipts are attachable only by their uploader). */
export async function uploadReceipt(actor: Actor): Promise<string> {
  const body = await ok<{ url: string }>(
    actor.api.post("upload/receipt", {
      multipart: { file: { name: "receipt.png", mimeType: "image/png", buffer: RECEIPT_PNG } },
    }),
    "upload receipt",
  );
  expect(body.url).toBeTruthy();
  return body.url;
}

/**
 * Admin-side preconditions for every money flow: a published platform bank
 * account (otherwise the order page honestly shows "no payment details") and
 * the deposit option open at 25 %. Idempotent — both projects call it.
 */
export async function ensurePaymentSettings(admin: Actor) {
  await ok(
    admin.api.patch("admin/settings", {
      data: [
        { key: "platform_bank_details", value: JSON.stringify(TEST_BANK) },
        { key: "order_deposit_enabled", value: "1" },
        { key: "order_deposit_percent", value: "0.25" },
      ],
    }),
    "publish payment settings",
  );
  const options = await ok(admin.api.get("public/payment-options"), "payment options");
  expect(options.depositEnabled).toBe(true);
  expect(options.bank?.isConfigured).toBe(true);
}

export interface CatalogItem {
  id: string;
  slug?: string | null;
  name: string;
  nameAr?: string | null;
  finalPrice?: number;
}

/** In-stock catalogue items, as the storefront lists them. */
export async function inStockItems(actor: Actor): Promise<CatalogItem[]> {
  const body = await ok(actor.api.get("client/items?limit=60"), "list items");
  const items: any[] = body.items ?? body.data ?? body;
  const available = items.filter((i) => i.stockAvailability?.isAvailable !== false);
  expect(available.length, "the seed has no in-stock items").toBeGreaterThan(0);
  return available;
}

/** Options for a second browser context that matches the running project's device. */
export function deviceOptions(use: Record<string, any>) {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, locale } = use;
  return { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, locale };
}

/** The admin panel sits behind its basic-auth gate on a `next start` build. */
export async function adminContext(browser: Browser): Promise<BrowserContext> {
  const user = process.env.ADMIN_BASIC_AUTH_USER;
  const pass = process.env.ADMIN_BASIC_AUTH_PASS;
  return browser.newContext({
    locale: "ar-EG",
    viewport: { width: 1440, height: 900 },
    ...(user && pass ? { httpCredentials: { username: user, password: pass } } : {}),
  });
}

/** Trader portal login through the real UI, for any seeded supplier. */
export async function loginTraderAs(page: Page, email: string, password: string = TRADER_PASSWORD) {
  await page.goto(`${TRADER_URL}/login?method=email`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  // The supplier portal's submit reads "دخول".
  await page.getByRole("button", { name: /^(دخول|تسجيل الدخول)$|^log ?in$|^sign ?in$/i }).click();
  await page.waitForURL(/\/dashboard(\/|\?|$)/, { timeout: 30_000 });
}

/** Every string anywhere in a JSON value. */
export function allStrings(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (v && typeof v === "object") return Object.values(v).flatMap(allStrings);
  return [];
}

/** Every key anywhere in a JSON value. */
export function allKeys(v: unknown): string[] {
  if (Array.isArray(v)) return v.flatMap(allKeys);
  if (v && typeof v === "object") {
    return Object.entries(v).flatMap(([k, child]) => [k, ...allKeys(child)]);
  }
  return [];
}

/** Text a person can actually read on the page right now. */
export async function visibleText(page: Page): Promise<string> {
  return page.locator("body").innerText();
}
