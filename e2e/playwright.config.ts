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
 */
export const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3004";
export const ADMIN_URL = process.env.ADMIN_URL || "http://localhost:3003";
export const TRADER_URL = process.env.TRADER_URL || "http://localhost:3002";
export const API_URL = process.env.API_URL || "http://localhost:4422/api/v1";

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
  },

  projects: [
    {
      // Everything except the specs that navigate a browser page to the
      // ADMIN app (those live in "chromium-admin" below, which is the only
      // project that needs httpCredentials).
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: /admin-(smoke|localization)\.spec\.ts$/,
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
        ...(process.env.ADMIN_BASIC_AUTH_USER && process.env.ADMIN_BASIC_AUTH_PASS
          ? {
              httpCredentials: {
                username: process.env.ADMIN_BASIC_AUTH_USER,
                password: process.env.ADMIN_BASIC_AUTH_PASS,
              },
            }
          : {}),
      },
      testMatch: /admin-(smoke|localization)\.spec\.ts$/,
    },
  ],
});
