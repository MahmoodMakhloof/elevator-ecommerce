import { test, expect } from "@playwright/test";
import { ADMIN_URL } from "../playwright.config";

/**
 * «توليد صورة احترافية» in a real browser, with the API answered here: the
 * window frames the cut-out, stamps the watermark and sends both files only
 * when the picture is accepted. (Backend: test/e2e/image-studio.e2e-spec.ts.)
 */
const admin = { id: "admin-pictures", name: "مسؤول الاختبار", email: "admin@example.test", role: "ADMIN" };
/** A dark 24×48 part in the middle of a transparent 64×64 picture. */
const CUTOUT = "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAoklEQVR4Xu3RMRWAMBTF0IIaBkb8K2BkwA2sCGiGHHIF9PzmjZEkSf5qmf3xbT+e2W9+3dc59eaVPNagAIaVSAUg6xoUwLASqQBkXYMCGFYiFYCsa1AAw0qkApB1DQpgWIlUALKuQQEMK5EKQNY1KIBhJVIByLoGBTCsRCoAWdegAIaVSAUg6xoUwLASqQBkXYMCGFYiFYCsa1AAw0pJkiSEF/qOBGB0VZM3AAAAAElFTkSuQmCC";
const item = {
  id: "item-1", name: "Door lock", nameAr: "كالون باب", isActive: true, categoryId: "c2", images: [], studioImage: null, createdAt: "2026-12-24T10:00:00Z",
  category: { id: "c2", name: "Locks", nameAr: "كوالين", parentId: "c1", parent: { id: "c1", name: "Doors", nameAr: "الأبواب" } },
  supplierListings: [],
};

test("a product opened from a filtered list goes back to the same list", async ({ page }) => {
  const asked: string[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/api/v1", "");
    if (path === "/auth/me") return route.fulfill({ json: admin });
    if (path === "/items/search") {
      asked.push(url.searchParams.get("pictures") ?? "all");
      return route.fulfill({ json: { data: [item, { ...item, id: "item-2", nameAr: "واير 8 مم" }], total: 2, page: 1, limit: 50 } });
    }
    if (path.startsWith("/items/item-")) return route.fulfill({ json: { ...item, id: path.split("/").pop(), nameAr: path.endsWith("2") ? "واير 8 مم" : item.nameAr } });
    return route.fulfill({ json: path === "/notifications/unread-count" ? { count: 0 } : [] });
  });
  await page.goto(`${ADMIN_URL}/dashboard/items?pictures=plain`);
  await page.getByRole("table").getByRole("link", { name: "كالون باب" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "كالون باب" })).toBeVisible();
  await page.getByRole("link", { name: "الصنف التالي" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "واير 8 مم" })).toBeVisible();
  await page.locator("main").getByRole("link", { name: "الأصناف", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/items\?pictures=plain$/);
  await expect(page.getByRole("combobox").filter({ hasText: "بدون صورة احترافية" })).toBeVisible();
  expect(new Set(asked)).toEqual(new Set(["plain"]));
});

test("a product gets a professional picture: framed, watermarked, saved when accepted", async ({ page }) => {
  let polls = 0;
  let saved: string | null = null;
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/v1", "");
    if (path === "/auth/me") return route.fulfill({ json: admin });
    if (path === "/items/item-1") return route.fulfill({ json: item });
    if (path === "/admin/image-studio/status") return route.fulfill({ json: { ready: true, model: "meta/muse-image-2", estimatedCostUsd: 0.02, leftToday: 300, sharedWith: 0 } });
    if (path === "/admin/image-studio/jobs") {
      expect(request.postDataJSON()).toEqual({ kind: "ITEM", id: "item-1", mode: "STUDIO", note: "من الأمام" });
      return route.fulfill({ status: 202, json: { jobId: "job-1" } });
    }
    if (path === "/admin/image-studio/jobs/job-1") {
      polls += 1;
      const done = polls > 1;
      return route.fulfill({ json: { status: done ? "DONE" : "RUNNING", step: "CUTTING", costUsd: 0.02, picture: done ? { mime: "image/png", base64: CUTOUT } : null, error: null, detail: null } });
    }
    if (path === "/admin/image-studio/pictures") {
      saved = request.postData();
      return route.fulfill({ status: 201, json: { url: "https://media.example/new.webp", pictures: ["https://media.example/new.webp"], updated: 1 } });
    }
    return route.fulfill({ json: path === "/notifications/unread-count" ? { count: 0 } : [] });
  });

  await page.goto(`${ADMIN_URL}/dashboard/items/item-1`);
  await expect(page.getByRole("heading", { level: 1, name: "كالون باب" })).toBeVisible();
  await page.getByRole("button", { name: "توليد صورة احترافية" }).click();
  const studio = page.getByRole("dialog");
  // No photo to work from: the choice is the name alone, and it says what that means.
  await expect(studio.getByText("بدون صورة يرسم الموديل شكلًا عامًا")).toBeVisible();
  await studio.getByLabel("ملاحظات (اختياري)").fill("من الأمام");
  await studio.getByRole("button", { name: "توليد الصورة" }).click();

  const result = studio.getByRole("img", { name: "الصورة الجديدة" });
  await expect(result).toBeVisible();
  // Framed: a square, the part centred with the same margin, and a lighter mark across the dark part.
  const look = await result.evaluate(async (el) => {
    const img = el as HTMLImageElement;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const alpha = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[3];
    const middle = ctx.getImageData(340, 545, 520, 110).data;
    let lightest = 0;
    for (let i = 0; i < middle.length; i += 4) if (middle[i + 3] > 200) lightest = Math.max(lightest, middle[i]);
    return { size: [c.width, c.height], corner: alpha(4, 4), top: alpha(600, 90), side: alpha(200, 600), lightest };
  });
  expect(look.size).toEqual([1200, 1200]);
  expect(look.corner).toBe(0);
  expect(look.top).toBeGreaterThan(200);
  expect(look.side).toBe(0);
  expect(look.lightest).toBeGreaterThan(110);

  expect(saved).toBeNull();
  await studio.getByRole("button", { name: "اعتماد الصورة" }).click();
  await expect(studio).toBeHidden();
  expect(saved).toContain('name="file"; filename="picture.');
  expect(saved).toContain('name="clean"; filename="clean.');
});
