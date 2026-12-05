import { defineConfig } from "@playwright/test";
import { CLIENT_URL } from "../playwright.config";

export default defineConfig({
  testDir: ".",
  testMatch: /snapshots\.spec\.ts$/,
  timeout: 300_000,
  retries: 0,
  workers: 1,
  reporter: "list",
  use: { baseURL: CLIENT_URL, locale: "ar-EG", trace: "off" },
});
