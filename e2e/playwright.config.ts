import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright config for the Montra marketplace critical-flow e2e suites.
 *
 * The stack is expected to be ALREADY RUNNING externally (Playwright does NOT
 * manage a webServer):
 *   - Backend API : http://localhost:4422 (prefix /api/v1)
 *   - Client app  : http://localhost:3004  (customer marketplace — served at root)
 *   - Admin app   : http://localhost:3003
 *   - Trader app  : http://localhost:3002
 *
 * URLs are overridable via env so the same suites can run against other hosts:
 *   CLIENT_URL, ADMIN_URL, TRADER_URL, API_URL
 *
 * CI (and anyone locally) gets an isolated, freshly seeded stack with
 *   scripts/ci/browser-stack.sh up && scripts/ci/browser-stack.sh test
 * which also enables the write-heavy critical-* projects (see below).
 */
export const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3004";
export const ADMIN_URL = process.env.ADMIN_URL || "http://localhost:3003";
export const TRADER_URL = process.env.TRADER_URL || "http://localhost:3002";
export const API_URL = process.env.API_URL || "http://localhost:4422/api/v1";

/**
 * Opt-in browser binary. The container these suites are developed in ships a
 * Chromium build that is not the revision this @playwright/test expects, and
 * `playwright install` is not available there. CI installs the matching
 * browser instead and leaves this unset.
 */
const chromiumExecutable = process.env.PW_CHROMIUM_EXECUTABLE || undefined;

/** The admin app's basic-auth gate (a `next start` admin build enforces it). */
const adminHttpCredentials =
  process.env.ADMIN_BASIC_AUTH_USER && process.env.ADMIN_BASIC_AUTH_PASS
    ? {
        httpCredentials: {
          username: process.env.ADMIN_BASIC_AUTH_USER,
          password: process.env.ADMIN_BASIC_AUTH_PASS,
        },
      }
    : {};

/** Set by scripts/ci/browser-stack.sh for a freshly seeded, disposable stack. */
export const isolatedStack = process.env.MONTRA_ISOLATED_STACK === "1";

/** Write-heavy specs (money flows, quick edit, unpriced cart, open market) run twice: desktop and phone, both in Arabic (RTL). */
const CRITICAL_SPEC = /(critical-money-flows|trader-quick-edit|unpriced-cart|open-market)\.spec\.ts$/;

export default defineConfig({
  testDir: "./tests",
  // Each test is independent; keep them serial-safe but allow parallel files.
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 1,
  // The whole suite runs against a SINGLE shared dev stack (Next.js dev servers
  // + one MySQL). Too many parallel browser contexts starve the dev servers and
  // make web-first assertions flake, so cap concurrency. Override with -j/--workers.
  workers: process.env.CI ? 1 : 2,
  reporter: [["list"], ["html", { open: "never" }]],

  timeout: 60_000,
  expect: { timeout: 15_000 },

  use: {
    // Default baseURL targets the CLIENT (customer) app. Admin/trader specs
    // navigate with absolute URLs (see ADMIN_URL / TRADER_URL).
    baseURL: CLIENT_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "off",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    locale: "en-US",
    ...(chromiumExecutable ? { launchOptions: { executablePath: chromiumExecutable } } : {}),
  },

  projects: [
    {
      // Everything except the specs that navigate a browser page to the
      // ADMIN app (those live in "chromium-admin" below, which is the only
      // project that needs httpCredentials).
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: [/admin-(smoke|localization|pictures|lift-prices)\.spec\.ts$/, CRITICAL_SPEC],
    },
    {
      // A `next start` (prod) admin build enforces the ADMIN_BASIC_AUTH_USER/
      // PASS gate (401/503) that the shared dev-mode admin at :3003 never
      // hits. Only set when both env vars are present, so the default
      // shared-stack run (dev-mode admin, no gate) is unaffected. Scoped to
      // just the specs that actually navigate a page to ADMIN_URL — no other
      // spec (including supplier-anonymity.spec.ts, whose admin calls are a
      // pure API request context, never a page navigation) needs it.
      name: "chromium-admin",
      use: {
        ...devices["Desktop Chrome"],
        ...adminHttpCredentials,
      },
      testMatch: /admin-(smoke|localization|pictures|lift-prices)\.spec\.ts$/,
    },
    // Write-heavy money flows (checkout, receipts, settlements, fulfilment,
    // returns, quotes) exist only when the isolated stack says so: the
    // `test` subcommand of scripts/ci/browser-stack.sh sets
    // MONTRA_ISOLATED_STACK=1. A plain `npm test` against a shared dev or
    // staging stack never sees these projects, so it can never write there.
    ...(isolatedStack
      ? [
          {
            name: "critical-desktop",
            use: { ...devices["Desktop Chrome"], locale: "ar-EG", ...adminHttpCredentials },
            testMatch: CRITICAL_SPEC,
          },
          {
            name: "critical-mobile",
            use: { ...devices["Pixel 7"], locale: "ar-EG", ...adminHttpCredentials },
            testMatch: CRITICAL_SPEC,
          },
        ]
      : []),
  ],
});
