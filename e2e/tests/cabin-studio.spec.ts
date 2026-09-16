import { test, expect } from "@playwright/test";

const groups = [
  ["WALL_MATERIAL", ["STAINLESS_304_BRUSHED", "WOOD_VENEER_HPL"]],
  ["FLOOR_MARBLE", ["CARRARA_MARBLE", "GRANITE"]],
  ["CEILING_DESIGN", ["STAINLESS_LED_FRAME"]],
  ["DOOR_STYLE", ["CENTRE_OPENING_STAINLESS"]],
].map(([code, options]) => ({
  id: code,
  code,
  name: code,
  selectionMode: "SINGLE",
  isRequired: true,
  options: (options as string[]).map((code) => ({
    id: code,
    code,
    name: code,
  })),
}));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("preferred-locale", "en"),
  );
  await page.route("**/cabin/catalog", (route) =>
    route.fulfill({ json: { groups } }),
  );
  await page.route("**/cabin/quote", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.fulfill({
      json: {
        total: 45000,
        currency: "EGP",
        baseAmount: 18000,
        estimatedLeadTimeDays: 21,
        lines: [],
      },
    });
  });
});

test("3D finishes, assembly, sizes, review and persisted selections", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/design-cabin/configure");
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByRole("radio", { name: "WOOD_VENEER_HPL" }).click();
  await expect(
    page.getByRole("radio", { name: "WOOD_VENEER_HPL" }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Explore parts" }).click();
  await expect(
    page.getByRole("button", { name: "Assemble cabin" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Assemble cabin" }).click();
  await page.getByRole("button", { name: /Compact/ }).click();
  await expect(
    page.getByText("1000 × 1300 × 2200 mm", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Continue to review" }),
  ).toBeEnabled();
  await page.reload();
  await expect(
    page.getByRole("radio", { name: "WOOD_VENEER_HPL" }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Top view" }).click();
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "3D", exact: true }).click();
  await expect(page.locator("canvas")).toBeVisible();
  expect(errors).toEqual([]);
});

test("mobile RTL keeps the studio and controls within the screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() =>
    localStorage.setItem("preferred-locale", "ar"),
  );
  await page.goto("/design-cabin/configure");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const bounds = await page.locator("canvas").boundingBox();
  expect(bounds!.width).toBeLessThanOrEqual(390);
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
});

test("no WebGL keeps the 2D designer usable", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      type: string,
      ...args: unknown[]
    ) {
      if (type.includes("webgl")) return null;
      return getContext.apply(this, [type, ...args] as Parameters<
        typeof getContext
      >);
    } as typeof getContext;
  });
  await page.goto("/design-cabin/configure");
  await expect(
    page.getByText(
      "3D is unavailable on this device. Use the top or front view.",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Top view" }).click();
  await expect(
    page.getByRole("button", { name: "Continue to review" }),
  ).toBeEnabled();
});
