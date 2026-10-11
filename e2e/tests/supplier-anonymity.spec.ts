import { test, expect, request as pwRequest } from "@playwright/test";
import { API_URL } from "../playwright.config";
import { CREDS, loginClient, publishQuoteAsAdmin } from "./helpers";

/**
 * Direct API proof (not just the rendered page): log in as the customer
 * via a standalone request context and fetch the raw JSON for the project
 * and its quote, asserting neither `companyName` nor `supplierTotalPrice`
 * (the two fields that would leak supplier identity/cost) appear anywhere
 * in the response body.
 */
async function assertCustomerApiHidesSupplierData(projectId: string) {
  const api = await pwRequest.newContext({ baseURL: `${API_URL}/` });
  try {
    const loginRes = await api.post("auth/login", {
      data: { email: CREDS.customer.email, password: CREDS.customer.password },
    });
    expect(loginRes.ok(), `customer login failed: ${await loginRes.text()}`).toBeTruthy();
    // The login body carries no token: the session is the httpOnly cookie
    // this request context now holds, and it is sent automatically.
    const headers = {};

    const projectRes = await api.get(`projects/${projectId}`, { headers });
    expect(projectRes.ok(), `GET /projects/:id failed: ${await projectRes.text()}`).toBeTruthy();
    const projectBody = await projectRes.text();
    expect(projectBody).not.toContain("companyName");
    expect(projectBody).not.toContain("supplierTotalPrice");

    const quoteRes = await api.get(`projects/${projectId}/quote`, { headers });
    expect(quoteRes.ok(), `GET /projects/:id/quote failed: ${await quoteRes.text()}`).toBeTruthy();
    const quoteBody = await quoteRes.text();
    expect(quoteBody).not.toContain("companyName");
    expect(quoteBody).not.toContain("supplierTotalPrice");
  } finally {
    await api.dispose();
  }
}

/**
 * Browser-level proof for the 2026-09-20 supplier-anonymity plan: a customer
 * creates a project, confirms its BOM (which generates internal supplier
 * offers server-side), Montra publishes a single branded quotation, the
 * customer accepts it — and at no point does any seeded supplier company
 * name reach a customer-facing page.
 *
 * Selectors are read from the real DOM (ProjectForm, BOMTable, QuoteCard,
 * their i18n strings), not guessed — the project creation form is a 3-step
 * wizard where only "project name" is a labelled field; buildings/floors/
 * elevators are plain inputs with no htmlFor/id pairing, so this test relies
 * on their defaults (1 building, 6 floors, 1 elevator) instead of filling
 * them via getByLabel.
 */
test("a customer never sees a supplier name", async ({ page }) => {
  // page.goto() doesn't throw on a 4xx/5xx — an error page or an empty shell
  // would still let the "absence of X" assertion below pass for the wrong
  // reason. Assert the navigation actually succeeded and a real homepage
  // element rendered (the hero <h1> — HomeContent.tsx renders exactly one,
  // either the banner slider's or the static fallback's, never both, and
  // it's not supplier-related) before checking for absence.
  const homeRes = await page.goto("/");
  expect(homeRes?.ok(), `homepage failed to load: ${homeRes?.status()}`).toBeTruthy();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("موردون موثوقون")).toHaveCount(0);

  await loginClient(page);

  await page.goto("/projects/new");
  // Timestamped so repeated runs never collide on project name.
  const projectName = `مشروع اختبار ${Date.now()}`;
  await page.getByLabel("اسم المشروع").fill(projectName);

  // Step 1 (project basics) -> Step 2 (specs) -> Step 3 (review). Buildings/
  // floors/elevators keep their form defaults (1 / 6 / 1).
  await page.getByRole("button", { name: "التالي" }).click();
  await page.getByRole("button", { name: "التالي" }).click();
  await page.getByRole("button", { name: "إنشاء المشروع" }).click();

  await page.waitForURL(/\/projects\/(?!new)[^/]+$/, { timeout: 30_000 });
  const projectId = new URL(page.url()).pathname.split("/").pop()!;
  expect(projectId).toBeTruthy();

  // The project's spec auto-populates a starter BOM from an admin-curated
  // BOM pattern (seed: "1 BOM pattern with 5 items", 3 of them "selection
  // rules") — so the table already has rows before this test adds anything.
  // Some of those rows are category-only placeholders with no concrete
  // catalog item (no itemId) until a customer picks one; offer generation
  // refuses to run at all while any BOM line lacks an itemId ("don't have
  // an item selected"), which would leave this test with zero internal
  // offers to publish. Clear the auto-populated BOM first so the two lines
  // this test adds (both backed by a real item, via BOMItemSelector) are
  // the only ones on the project. A second, hidden copy of the same table
  // also exists off-screen (#print-content, class "hidden") for the print
  // view, so every row locator below is scoped to `:visible` rows only.
  //
  // The BOM heading only renders once the project finishes loading (it's
  // behind the page's loading-skeleton branch), so waiting for it first
  // guarantees the auto-populated rows are already in the DOM before they're
  // counted/deleted.
  await expect(
    page.getByRole("heading", { level: 2, name: "قائمة المواد" }),
  ).toBeVisible({ timeout: 30_000 });
  const bomRows = page.locator("tbody tr:visible");

  page.on("dialog", (dialog) => dialog.accept());
  let remaining = await bomRows.count();
  while (remaining > 0) {
    // Row action buttons (not editing/adding): edit (pencil) then delete
    // (trash) — delete is always the last button in the row.
    await bomRows.first().getByRole("button").last().click();
    remaining -= 1;
    await expect(bomRows).toHaveCount(remaining, { timeout: 15_000 });
  }

  // Two BOM lines, added from a clean slate. "إضافة مادة" is the table's
  // add-row action (its label is the same whether the BOM starts empty or
  // already has rows). Each addition: open the item Select, pick the first
  // available option (the selector already excludes items already in the
  // BOM), then confirm via the check-icon button in the newly-added row —
  // always the last visible <tr> while `adding` is true.
  for (let i = 1; i <= 2; i++) {
    await page.getByRole("button", { name: "إضافة مادة" }).click();
    const addRow = bomRows.last();
    // The row has two comboboxes: the item picker (BOMItemSelector, class
    // h-10) and the unit picker (class "h-9 w-24"). The item picker also
    // renders a loading <Skeleton> (no combobox role) until it has fetched
    // the catalog, so `.first()` right after the row appears can resolve to
    // the unit combobox instead — scope by its distinct class and wait for
    // it explicitly rather than racing the fetch.
    const itemCombobox = addRow.locator('button[role="combobox"].h-10');
    await expect(itemCombobox).toBeVisible({ timeout: 15_000 });
    await itemCombobox.click();
    await expect(page.getByRole("option").first()).toBeVisible();
    await page.getByRole("option").first().click();
    await expect(itemCombobox).not.toHaveText(/اختر مادة/);
    await addRow.getByRole("button").first().click();
    await expect(bomRows).toHaveCount(i, { timeout: 15_000 });
  }

  // Confirm the BOM — this generates internal supplier offers server-side;
  // none of that internal data ever reaches this page.
  await page.getByRole("button", { name: "تأكيد القائمة" }).click();
  await expect(page.getByText("جاري تجهيز عرض السعر")).toBeVisible({
    timeout: 15_000,
  });

  // Admin reviews the internal offers and publishes the one Montra quote —
  // a pure API workflow, never the admin UI. Collect every supplier company
  // name visible on those internal offers so the rest of this test can prove
  // none of them ever reach the customer.
  const { supplierCompanyNames } = await publishQuoteAsAdmin(projectId);
  expect(supplierCompanyNames.length).toBeGreaterThan(0);

  await page.reload();
  await expect(page.getByText("عرض سعر Montra")).toBeVisible({ timeout: 15_000 });

  // The project page, before accept (quote published, offer/cost/margin data
  // now exists server-side), must not leak any supplier's identity either.
  const beforeAcceptContent = await page.content();
  for (const name of supplierCompanyNames) {
    expect(beforeAcceptContent).not.toContain(name);
  }

  // Same proof, straight from the API the page itself calls — no
  // companyName, no supplierTotalPrice in the raw JSON either.
  await assertCustomerApiHidesSupplierData(projectId);

  await page.getByRole("button", { name: "قبول العرض" }).click();
  await expect(page.getByText("تم قبول العرض")).toBeVisible({ timeout: 15_000 });

  // The project page, after accept, must not leak any supplier's identity.
  const projectPageContent = await page.content();
  for (const name of supplierCompanyNames) {
    expect(projectPageContent).not.toContain(name);
  }

  // And once more after accept: revealing BOM/price detail must never
  // reveal supplier identity or cost.
  await assertCustomerApiHidesSupplierData(projectId);

  // Neither must the project-order page the customer is routed to. Guard
  // the navigation itself (same reasoning as the homepage above) before
  // trusting the absence check.
  const orderRes = await page.goto(`/project-orders/${projectId}`);
  expect(orderRes?.ok(), `project-orders page failed to load: ${orderRes?.status()}`).toBeTruthy();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
    timeout: 30_000,
  });
  const orderPageContent = await page.content();
  for (const name of supplierCompanyNames) {
    expect(orderPageContent).not.toContain(name);
  }

  // Nor the homepage. Same navigation guard as the first visit.
  const homeRes2 = await page.goto("/");
  expect(homeRes2?.ok(), `homepage failed to load: ${homeRes2?.status()}`).toBeTruthy();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const homeContent = await page.content();
  for (const name of supplierCompanyNames) {
    expect(homeContent).not.toContain(name);
  }
});
