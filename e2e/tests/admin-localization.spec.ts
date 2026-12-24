import { test, expect } from "@playwright/test";
import { ADMIN_URL } from "../playwright.config";

const admin = { id: "admin-localization", name: "مسؤول الاختبار", email: "admin@example.test", role: "ADMIN" };
const order = { id: "order-localization", status: "PENDING", total: 250, createdAt: "2026-09-16T12:00:00Z", user: admin, items: [] };

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    let body: unknown = [];
    if (path === "/auth/me") body = admin;
    if (path === "/orders") body = [order];
    if (path === "/users") body = [admin, { ...admin, id: "customer", role: "CUSTOMER", name: "عميل الاختبار" }];
    if (path === "/notifications/unread-count") body = { count: 0 };
    if (path === "/admin/stats") body = { users: 2, traders: 1, items: 1, listings: 1, orders: 1, paidOrders: 0, deliveredOrders: 0, totalRevenue: 0, commission: { total: 0, paid: 0, pending: 0 } };
    await route.fulfill({ json: body });
  });
});

test("Arabic dashboard and mobile navigation stay within the viewport", async ({ page }, testInfo) => {
  await page.goto(`${ADMIN_URL}/dashboard`);
  await expect(page.getByRole("heading", { level: 1, name: "لوحة التحكم" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("main").getByText("المستخدمون", { exact: true }).first()).toBeVisible();
  const positions = await page.evaluate(() => ({ sidebar: document.querySelector("aside")!.getBoundingClientRect().x, main: document.querySelector("main")!.getBoundingClientRect().x }));
  expect(positions.sidebar).toBeGreaterThan(positions.main);
  await page.screenshot({ path: testInfo.outputPath("admin-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "فتح القائمة" }).click();
  // The drawer is a dialog titled "القائمة" (closed by Escape / the overlay).
  const drawer = page.getByRole("dialog", { name: "القائمة" });
  await expect(drawer).toBeVisible();
  // Groups are folded until one is opened.
  await expect(drawer.getByRole("link", { name: "التجار", exact: true })).toBeHidden();
  await drawer.getByRole("button", { name: "السوق المفتوح" }).click();
  await expect(drawer.getByRole("link", { name: "التجار", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: testInfo.outputPath("admin-mobile.png") });
});

test("Arabic status selection preserves the API status value", async ({ page }) => {
  await page.goto(`${ADMIN_URL}/dashboard/orders`);
  await expect(page.getByRole("heading", { level: 1, name: "الطلبات" })).toBeVisible();
  // The row's own status control (the last combobox on the page is the page-size picker).
  await page.getByRole("combobox", { name: /^تحديث حالة الطلب / }).filter({ visible: true }).first().click();
  await expect(page.getByRole("option", { name: "مؤكد", exact: true })).toBeVisible();
  expect(await page.getByRole("listbox").evaluate((element) => getComputedStyle(element).direction)).toBe("rtl");
  const updated = page.waitForRequest((request) => request.url().endsWith("/orders/order-localization/status") && request.method() === "PATCH");
  await page.getByRole("option", { name: "مؤكد", exact: true }).click();
  expect((await updated).postDataJSON()).toEqual({ status: "CONFIRMED" });
});

test("a page with tabs can be left for another page", async ({ page }) => {
  await page.goto(`${ADMIN_URL}/dashboard/orders`);
  await expect(page.getByRole("navigation", { name: "صفحات مرتبطة" }).getByRole("link", { name: "كل الطلبات" })).toBeVisible();
  await page.locator("aside").getByRole("link", { name: "لوحة التحكم", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "لوحة التحكم" })).toBeVisible();
});

test("user roles appear in Arabic", async ({ page }) => {
  await page.goto(`${ADMIN_URL}/dashboard/users`);
  await expect(page.getByRole("heading", { level: 1, name: "المستخدمون" })).toBeVisible();
  await expect(page.locator("main").getByText("مسؤول النظام", { exact: true }).first()).toBeVisible();
  await expect(page.locator("main").getByText("عميل", { exact: true }).first()).toBeVisible();
});

test("login shows Arabic server errors and keeps email input left to right", async ({ page }) => {
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ status: 401, json: { message: "Unauthorized" } }));
  await page.route("**/api/v1/auth/login", (route) => route.fulfill({ status: 401, json: { message: "Invalid credentials" } }));
  await page.goto(`${ADMIN_URL}/login`);
  await expect(page.getByText("تسجيل دخول الإدارة", { exact: true })).toBeVisible();
  await expect(page.locator("#email")).toHaveAttribute("dir", "ltr");
  await page.locator("#email").fill("admin@example.test");
  await page.locator("#password").fill("wrong-password");
  await page.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
  await expect(page.getByText("البريد الإلكتروني أو كلمة المرور غير صحيحة").first()).toBeVisible();
});
