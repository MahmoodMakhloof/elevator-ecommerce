import { test, expect } from "@playwright/test";
import { API_URL } from "../playwright.config";
import { CREDS, loginClient, cartCount, submitClientEmailLogin } from "./helpers";
import { REGISTERED_CUSTOMER_PASSWORD, registerCustomer } from "./money-flow-helpers";

/**
 * Critical customer-marketplace flows against the live CLIENT app (port 3004).
 * The app defaults to Arabic (dir=rtl); selectors prefer roles/labels/ids over
 * design-system CSS classes, which churn.
 */

test.describe("client critical flows", () => {
  test("1. login then logout", async ({ page }) => {
    // An account of its own: logout revokes EVERY session of the user
    // (tokenVersion bump), so logging the shared seeded customer out would
    // sign every other running test out with it.
    const own = await registerCustomer("logout");
    await own.api.dispose();

    await page.goto("/login");

    await submitClientEmailLogin(page, own.user.email, REGISTERED_CUSTOMER_PASSWORD);

    // Lands on the home page and the header now shows the authenticated account menu.
    await page.waitForURL((u) => u.pathname === "/", { timeout: 30_000 });

    // The logged-out "register" CTA is gone as the authenticated signal.
    await expect(
      page.getByRole("link", { name: /إنشاء حساب|register|sign ?up/i }),
    ).toHaveCount(0);

    // Open the account menu and log out. The trigger carries a stable test
    // id: the navigation row below it also holds buttons with text.
    const headerAccount = page.locator("header").getByTestId("account-menu");
    await headerAccount.click();
    const logout = page.getByRole("menuitem", {
      name: /تسجيل الخروج|log ?out|sign ?out/i,
    });
    await expect(logout).toBeVisible();
    await logout.click();

    // After logout the customer is redirected home and the login CTA returns.
    await expect(
      page.getByRole("link", { name: /تسجيل الدخول|^log ?in$|sign ?in/i }).first(),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("2. browse catalog and search filters results", async ({ page }) => {
    await page.goto("/items");
    // The page's visible title is its h1 («قطع غيار المصاعد والأسانسير»).
    await expect(
      page.getByRole("heading", { level: 1, name: /قطع غيار|المنتجات|products|items/i }),
    ).toBeVisible();

    // Product cards link to /items/<id>; the product NAME is an <h3> inside the
    // card link (sidebar filter <h3>s exist too, so scope to the card links).
    const productNames = page.locator('a[href^="/items/"] h3');
    await expect(productNames.first()).toBeVisible({ timeout: 30_000 });
    const initialCount = await productNames.count();
    expect(initialCount).toBeGreaterThan(0);

    // Grab a real product name to drive a search that must match.
    const firstName = (await productNames.first().innerText()).trim();
    const term = firstName.split(/\s+/)[0];

    // The on-page filter Input filters items client-side. It is distinct from
    // the header search box: page filter placeholder is "ابحث عن قطع الغيار...",
    // header is "ابحث عن قطع غيار المصاعد...".
    // On phones the page box is hidden (W-05: one search, the header's); type
    // there and submit, which lands on /items?search=… and filters the same way.
    const pageBox = page.getByPlaceholder("ابحث عن قطع الغيار...");
    if (await pageBox.isVisible()) {
      await pageBox.fill(term);
    } else {
      const headerBox = page.locator("#header-search-mobile");
      await headerBox.fill(term);
      await headerBox.press("Enter");
    }

    // Results narrow to the matches, best match first. The catalogue search
    // also matches descriptions, brands and words that sound alike (ranked
    // after name matches), so e.g. «باب» rightly also finds the light curtain
    // whose description mentions doors — not every name has to contain the
    // term. The first card is arbitrary on a fresh seed (ranking ties), so the
    // assertions must hold for any seeded product.
    await expect(async () => {
      const names = (await productNames.allInnerTexts()).map((n) => n.trim());
      expect(names.length).toBeGreaterThan(0);
      expect(names.length).toBeLessThan(initialCount);
      expect(names).toContain(firstName);
      expect(names[0].toLowerCase()).toContain(term.toLowerCase());
    }).toPass({ timeout: 10_000 });
  });

  test("3. open item detail and add to cart", async ({ page }) => {
    await page.goto("/items");
    const firstCard = page.locator('a[href^="/items/"]').first();
    await expect(firstCard).toBeVisible({ timeout: 30_000 });
    await firstCard.click();

    // Item detail page: the name is an <h1>, add-to-cart button reads "أضف للسلة".
    // Wait for the detail URL first: the listing page has two <h1>s (one
    // sr-only), so checking the heading before navigating is ambiguous.
    await page.waitForURL(/\/items\/[^/]+$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const before = await cartCount(page);
    await page
      .getByRole("button", { name: /أضف للسلة|add to cart/i })
      .first()
      .click();

    // The persisted cart store should increment.
    await expect(async () => {
      expect(await cartCount(page)).toBe(before + 1);
    }).toPass({ timeout: 10_000 });

    // The header cart badge should now surface the count.
    const cartLink = page.locator("header").getByRole("link", { name: /السلة|cart/i });
    await expect(cartLink).toBeVisible();
  });

  test("4. checkout happy path places a bank-transfer order", async ({ page }) => {
    // Cash on delivery is closed: every order is a bank transfer / InstaPay to
    // the platform, and checkout lands on the order page with the transfer
    // instructions and the receipt upload.
    // Sign in first. (A guest cart does not survive a full page load: the
    // session probe's 401 runs logout(), which clears the cart.)
    await loginClient(page);

    await page.goto("/items");
    await expect(page.locator('a[href^="/items/"]').first()).toBeVisible({
      timeout: 30_000,
    });
    await page
      .getByRole("button", { name: /أضف للسلة|add to cart/i })
      .first()
      .click();
    await expect(async () => {
      expect(await cartCount(page)).toBeGreaterThan(0);
    }).toPass({ timeout: 10_000 });

    await page.goto("/cart");
    await expect(
      page.getByRole("heading", { level: 1, name: /سلة التسوق|cart/i }),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: /المتابعة للدفع|إتمام الطلب|checkout|proceed/i,
      })
      .click();

    await page.waitForURL(/\/checkout(\?|$)/, { timeout: 30_000 });

    // Fill the contact + shipping form (fields are pre-filled from the user,
    // but assert/ensure required ones are populated).
    await expect(page.locator("#fullName")).toBeVisible({ timeout: 30_000 });
    await page.locator("#fullName").fill("E2E Test Customer");
    await page.locator("#phone").fill("01000000000");
    await page.locator("#email").fill(CREDS.customer.email);
    await page.locator("#street").fill("1 Test Street");
    await page.locator("#city").fill("Cairo");

    // Governorate is a Radix Select (button trigger #destinationSectionId).
    // Radix portals the listbox and an option can render outside the viewport,
    // so drive selection via the keyboard (fully supported by Radix Select)
    // rather than clicking an off-screen option.
    const govTrigger = page.locator("#destinationSectionId");
    await govTrigger.click();
    await expect(page.getByRole("option").first()).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    // Confirm a value was chosen (trigger no longer shows the placeholder).
    await expect(govTrigger).not.toHaveText(/اختر المحافظة|select governorate/i);

    // The full-transfer option is the default choice.
    await expect(
      page.getByRole("button", { name: /تحويل كامل قيمة الطلب|transfer the full order value/i }),
    ).toHaveAttribute("aria-pressed", "true");

    await page
      .getByRole("button", { name: /تأكيد الطلب|place order/i })
      .click();

    // The order page, waiting for the transfer.
    await page.waitForURL(/\/orders\/[0-9a-f-]{36}$/, { timeout: 45_000 });
    await expect(
      page.getByRole("heading", { name: /الدفع بالتحويل البنكي|payment by bank transfer/i }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      page.getByRole("button", { name: /رفع الإيصال|upload receipt/i }),
    ).toBeVisible();
  });

  test("5. my-orders view lists the customer's orders", async ({ page }) => {
    // Ensure at least one order exists for this customer by placing one via the
    // API (independent of the checkout UI test). Then assert the UI lists it.
    await loginClient(page);

    // The session is an httpOnly cookie on the API host, so the in-page
    // request must send credentials (there is no token in localStorage).
    const created = await page.evaluate(async (api) => {
      const itemsRes = await fetch(`${api}/client/items?limit=20`);
      const itemsJson = await itemsRes.json();
      const items = itemsJson.items ?? itemsJson.data ?? itemsJson;
      const inStock =
        items.find((i: any) => i.stockAvailability?.isAvailable) ?? items[0];
      const res = await fetch(`${api}/orders`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Montra-App": "client",
        },
        body: JSON.stringify({
          items: [{ itemId: inStock.id, quantity: 1 }],
          paymentMethod: "BANK_TRANSFER",
          bankTransferAmount: "FULL",
          shippingAddress: {
            fullName: "E2E Orders Test",
            phone: "01000000000",
            email: "customer@elevatorparts.com",
            street: "1 Test St",
            city: "Cairo",
            governorate: "Cairo",
          },
        }),
      });
      return res.ok;
    }, API_URL);
    expect(created).toBeTruthy();

    await page.goto("/orders");
    await expect(
      page.getByRole("heading", { level: 1, name: /طلباتي|orders/i }),
    ).toBeVisible();
    // At least one order card (link to an order detail) should be present.
    await expect(page.locator('a[href^="/orders/"]').first()).toBeVisible({
      timeout: 30_000,
    });
  });

  test("6. dark-mode toggle flips and persists across reload", async ({
    page,
  }) => {
    await page.goto("/items");
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({
      timeout: 30_000,
    });

    const html = page.locator("html");
    const initiallyDark = await html.evaluate((el) =>
      el.classList.contains("dark"),
    );

    // The theme toggle button carries an aria-label of "الوضع الداكن"
    // (Dark mode) / "الوضع الفاتح" (Light mode).
    // The toggle lives in the utility strip above the sticky header.
    const themeToggle = page
      .getByRole("button", {
        name: /الوضع الداكن|الوضع الفاتح|dark mode|light mode/i,
      })
      .first();
    await expect(themeToggle).toBeVisible();
    await themeToggle.click();

    // Class flips.
    await expect(async () => {
      const nowDark = await html.evaluate((el) =>
        el.classList.contains("dark"),
      );
      expect(nowDark).toBe(!initiallyDark);
    }).toPass({ timeout: 10_000 });

    // Persists across reload (inline head script re-applies from localStorage).
    await page.reload();
    await expect(async () => {
      const persistedDark = await html.evaluate((el) =>
        el.classList.contains("dark"),
      );
      expect(persistedDark).toBe(!initiallyDark);
    }).toPass({ timeout: 10_000 });
  });

  test("7. RTL/locale: default is RTL and toggling language flips dir", async ({
    page,
  }) => {
    await page.goto("/items");
    const html = page.locator("html");
    // The app defaults to Arabic → dir="rtl".
    await expect(html).toHaveAttribute("dir", "rtl", { timeout: 30_000 });

    // Language switcher (aria-label "Switch to English" while in Arabic).
    // The switcher lives in the utility strip above the sticky header.
    const langToggle = page
      .getByRole("button", { name: /switch to english|التبديل إلى العربية/i })
      .first();
    await expect(langToggle).toBeVisible();
    await langToggle.click();

    // Switching to English flips the document direction to LTR.
    await expect(html).toHaveAttribute("dir", "ltr", { timeout: 10_000 });
  });
});
