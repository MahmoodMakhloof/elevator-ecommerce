import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import elevatorTypes from "../fixtures/elevator-types.json";

/**
 * Montra Cabin Studio (/studio). Every API call the studio makes is mocked, so
 * the suite needs only the client app — no backend, no database.
 *
 * `fixtures/elevator-types.json` is generated from the backend's ELEVATOR_TYPES
 * constant (backend/src/cabin/elevator-types.ts); regenerate it when that changes.
 */

const groups = [
  ["WALL_MATERIAL", ["STAINLESS_304_BRUSHED", "WOOD_VENEER_HPL"]],
  ["FLOOR_MARBLE", ["CARRARA_MARBLE", "GRANITE"]],
  ["CEILING_DESIGN", ["STAINLESS_LED_FRAME"]],
  ["DOOR_STYLE", ["CENTRE_OPENING_STAINLESS"]],
].map(([code, options], g) => ({
  id: code,
  code,
  name: code,
  selectionMode: "SINGLE",
  isRequired: true,
  pricingBasis: "FIXED",
  sortOrder: g,
  options: (options as string[]).map((option, i) => ({
    id: option,
    groupId: code,
    code: option,
    name: option,
    sortOrder: i,
  })),
}));

const frontDoor = (widthMm: number, opening: string) => [
  { wall: "FRONT", offsetMm: 150, widthMm, heightMm: 2100, opening },
];

/** A reference names an option in every required group, as seeded references do. */
const finishes = (wall: string, floor: string) =>
  [wall, floor, "STAINLESS_LED_FRAME", "CENTRE_OPENING_STAINLESS"].map((optionId) => ({ optionId }));

const models = [
  {
    id: "ref-passenger-classic",
    code: "REF_PASSENGER_CLASSIC",
    name: "Classic Residence",
    nameAr: "ريزيدنس كلاسيك",
    widthMm: 1100,
    depthMm: 1400,
    heightMm: 2300,
    defaultDoorPlacements: frontDoor(800, "CENTER"),
    elevatorType: "PASSENGER",
    styleCode: "CLASSIC",
    isFeatured: true,
    ratedLoadKg: 630,
    modelOptions: finishes("STAINLESS_304_BRUSHED", "CARRARA_MARBLE"),
  },
  {
    id: "ref-passenger-modern",
    code: "REF_PASSENGER_MODERN",
    name: "Modern Tower",
    nameAr: "تاور مودرن",
    widthMm: 1100,
    depthMm: 1400,
    heightMm: 2300,
    defaultDoorPlacements: frontDoor(800, "CENTER"),
    elevatorType: "PASSENGER",
    styleCode: "MODERN",
    ratedLoadKg: 630,
    modelOptions: finishes("WOOD_VENEER_HPL", "GRANITE"),
  },
  {
    id: "ref-bed-care",
    code: "REF_BED_CARE",
    name: "Care Bed Lift",
    nameAr: "مصعد أسرّة",
    widthMm: 1200,
    depthMm: 2300,
    heightMm: 2300,
    defaultDoorPlacements: frontDoor(1100, "SIDE_2"),
    elevatorType: "BED",
    styleCode: "HEALTHCARE",
    ratedLoadKg: 1275,
    modelOptions: finishes("STAINLESS_304_BRUSHED", "GRANITE"),
  },
];

const styles = [
  { code: "MODERN", name: "Modern", nameAr: "عصري", accent: "#3b4a6b" },
  { code: "CLASSIC", name: "Classic", nameAr: "كلاسيكي", accent: "#7a5a3a" },
  { code: "HEALTHCARE", name: "Healthcare", nameAr: "رعاية صحية", accent: "#4f8a8b" },
];

async function mockApi(page: Page) {
  // Registered first, so every specific route below wins over it: anything
  // else the page asks the API for is simply not found.
  await page.route("**/api/v1/**", (route) =>
    route.fulfill({ status: 404, json: { message: "Not mocked" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({ status: 401, json: { message: "Unauthorized" } }),
  );
  await page.route("**/cabin/catalog", (route) => route.fulfill({ json: { groups } }));
  await page.route("**/cabin/elevator-types", (route) => route.fulfill({ json: elevatorTypes }));
  await page.route("**/cabin/styles", (route) => route.fulfill({ json: styles }));
  await page.route("**/cabin/models*", (route) => {
    const type = new URL(route.request().url()).searchParams.get("type");
    return route.fulfill({
      json: type ? models.filter((m) => m.elevatorType === type) : models,
    });
  });
  await page.route("**/cabin/quote", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.fulfill({
      json: {
        total: 45000,
        currency: "EGP",
        baseAmount: 18000,
        estimatedLeadTimeDays: 21,
        lines: [],
        dimensions: { widthMm: 1100, depthMm: 1400, heightMm: 2300 },
        doorCount: 1,
      },
    });
  });
}

/** Skips the first-visit start screen (as a returning visitor would). */
async function onboarded(page: Page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem("montra-studio-ui")) {
      localStorage.setItem(
        "montra-studio-ui",
        JSON.stringify({ state: { mode: "simple", onboarded: true }, version: 0 }),
      );
    }
  });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("preferred-locale")) localStorage.setItem("preferred-locale", "en");
  });
  await mockApi(page);
});

test("simple flow: start screen → reference → finish → price → order", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/studio");
  await expect(page.getByRole("heading", { name: "What are you designing?" })).toBeVisible();
  await page.getByRole("button", { name: /Passenger lift/ }).click();

  // The start screen covers the (inert) workspace, whose References panel lists the same cards.
  const start = page.getByRole("region", { name: "Start from a reference" });
  await expect(start).toBeVisible();
  // Only the two passenger references are offered for a passenger lift.
  await expect(start.getByRole("heading", { name: "Classic Residence" })).toBeVisible();
  await expect(start.getByRole("heading", { name: "Modern Tower" })).toBeVisible();
  await expect(start.getByRole("heading", { name: "Care Bed Lift" })).toHaveCount(0);
  await start.getByRole("button", { name: "Use this design" }).first().click();

  await expect(page.getByRole("heading", { name: "Start from a reference" })).toHaveCount(0);
  await expect(page.locator("canvas")).toBeVisible();
  // Focus is handed to the active tool-rail button, not dropped to <body>.
  await expect(page.locator("[data-studio-rail] button[aria-pressed='true']")).toBeFocused();

  await page.getByRole("button", { name: "Walls" }).click();
  const wood = page.getByRole("radio", { name: "WOOD_VENEER_HPL" });
  await wood.click();
  await expect(wood).toBeChecked();
  await expect(page.getByText(/45,000/).first()).toBeVisible();

  const order = page.getByRole("button", { name: "Order", exact: true });
  await expect(order).not.toHaveAttribute("aria-disabled", "true");
  await order.click();
  await expect(page).toHaveURL(/\/design-cabin\/review$/);
  expect(errors).toEqual([]);
});

test("pro flow: an oversize car blocks ordering until undone", async ({ page }) => {
  await page.goto("/studio?mode=pro");
  await page.getByRole("button", { name: "Size" }).click();

  await page.getByRole("combobox", { name: "Rated load" }).click();
  await page.getByRole("option", { name: /^630 kg/ }).click();
  await expect(page.getByRole("combobox", { name: "Rated load" })).toContainText("630");

  const order = page.getByRole("button", { name: "Order", exact: true });
  await expect(order).not.toHaveAttribute("aria-disabled", "true");

  const width = page.getByLabel("Width", { exact: true });
  const before = await width.inputValue();
  await width.fill("2000");
  await width.press("Enter");
  await expect(width).toHaveValue("2000");

  const footer = page.locator("footer");
  await expect(footer.getByRole("button", { name: /to fix/ })).toBeVisible();
  await expect(order).toHaveAttribute("aria-disabled", "true");

  // Undo from the workspace, not from inside a text field.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Control+z");
  await expect(width).toHaveValue(before);
  await expect(footer.getByRole("button", { name: /to fix/ })).toHaveCount(0);
  await expect(order).not.toHaveAttribute("aria-disabled", "true");
});

test("type switch: a home lift caps the width at 1400 mm", async ({ page }) => {
  await page.goto("/studio?mode=pro");
  await page.getByRole("button", { name: "Size" }).click();
  await expect(page.getByLabel("Width", { exact: true })).toHaveAttribute("max", "2500");

  await page.getByRole("combobox", { name: "Elevator type" }).click();
  await page.getByRole("option", { name: "Home" }).click();

  await expect(page.getByLabel("Width", { exact: true })).toHaveAttribute("max", "1400");
});

test("anonymous save asks for an account and returns to the studio", async ({ page }) => {
  await onboarded(page);
  await page.goto("/studio");
  await expect(page.locator("canvas")).toBeVisible();

  await page.getByRole("button", { name: "Save", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Create a free account to save" })).toBeVisible();
  const signIn = dialog.getByRole("link", { name: "Sign in" });
  const href = await signIn.getAttribute("href");
  expect(decodeURIComponent(href ?? "")).toBe("/login?redirect=/studio");
});

test("mobile RTL: rail scrolls, canvas shows, no page overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("preferred-locale", "ar"));
  await onboarded(page);
  await page.goto("/studio");

  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("canvas")).toBeVisible();

  const rail = page.getByRole("navigation", { name: "أدوات التصميم" });
  await expect(rail).toBeVisible();
  const strip = await rail.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(strip.scroll).toBeGreaterThan(strip.client);

  const page_ = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    inner: window.innerWidth,
  }));
  expect(page_.scroll).toBeLessThanOrEqual(page_.inner);

  const bounds = await page.locator("canvas").boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
});

test("no WebGL falls back to the Top view plan", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
      if (type.includes("webgl")) return null;
      return getContext.apply(this, [type, ...args] as Parameters<typeof getContext>);
    } as typeof getContext;
  });
  await onboarded(page);
  await page.goto("/studio");

  await expect(page.getByRole("tab", { name: "Top" })).toHaveAttribute("aria-selected", "true");
  const canvasArea = page.getByRole("region", { name: "Top" });
  await expect(canvasArea.locator("svg").first()).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);

  // Asking for 3D again explains why it is not there.
  await page.getByRole("tab", { name: "3D", exact: true }).click();
  await expect(
    page.getByText("3D is unavailable on this device. Use the top or front view."),
  ).toBeVisible();
});

test("the old designer URL redirects to the studio", async ({ page }) => {
  await page.goto("/design-cabin");
  await expect(page).toHaveURL(/\/studio$/);
});

test("a ?tool=references link opens References without the start screen, for that visit only", async ({ page }) => {
  // A first-time visitor (not onboarded), arriving from the home page's "Browse ready designs".
  await page.goto("/studio?tool=references");
  await expect(page.locator("[data-studio-rail] button[aria-pressed='true']")).toHaveAccessibleName(/References/);
  await expect(page.getByRole("heading", { name: "Classic Residence" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What are you designing?" })).toHaveCount(0);
  // The deep link did not mark them onboarded: a plain visit still offers the start screen.
  await page.goto("/studio");
  await expect(page.getByRole("heading", { name: "What are you designing?" })).toBeVisible();
});

test("the Montra badge sits on the studio canvas", async ({ page }) => {
  await onboarded(page);
  await page.goto("/studio");
  const canvas = page.locator("[data-studio-canvas]");
  const badge = canvas.getByTestId("montra-badge");
  await expect(badge).toBeVisible();
  await expect(badge).toContainText("montralift.com");
  // Inside the canvas, so a screenshot of the canvas carries it.
  const [c, b] = [await canvas.boundingBox(), await badge.boundingBox()];
  expect(b!.x).toBeGreaterThanOrEqual(c!.x);
  expect(b!.y + b!.height).toBeLessThanOrEqual(c!.y + c!.height);
  // Decorative: it never takes the canvas's clicks or drags.
  await expect(badge).toHaveCSS("pointer-events", "none");
});

test("a shared design shows the Montra badge too", async ({ page }) => {
  await page.route("**/cabin/shared/*", (route) =>
    route.fulfill({
      json: {
        name: "Lobby car",
        elevatorType: "PASSENGER",
        ratedLoadKg: 630,
        widthMm: 1100,
        depthMm: 1400,
        heightMm: 2300,
        doorPlacements: frontDoor(800, "CENTER"),
        copPlacement: null,
        modelId: null,
        optionIds: ["STAINLESS_304_BRUSHED", "CARRARA_MARBLE", "STAINLESS_LED_FRAME", "CENTRE_OPENING_STAINLESS"],
        updatedAt: "2026-09-28T10:00:00.000Z",
      },
    }),
  );
  await page.goto("/studio/shared/tok-badge");
  const badge = page.locator("[data-studio-canvas]").getByTestId("montra-badge");
  await expect(badge).toBeVisible();
  await expect(badge).toContainText("montralift.com");
});

test("a large finish group browses by search, category, colour and favourites", async ({ page }) => {
  const floors = [
    ["FLR_CARRARA", "Carrara marble", "#eeede9", "STONE", ["veined"]],
    ["FLR_GALAXY", "Black Galaxy granite", "#121212", "STONE", ["speckled"]],
    ["FLR_TRAVERTINE", "Travertine", "#d8c4a0", "STONE", []],
    ["FLR_EMPERADOR", "Emperador dark", "#5b3d2a", "STONE", ["veined"]],
    ["FLR_OAK", "Oak planks", "#c9a676", "WOOD", []],
    ["FLR_WALNUT", "Walnut planks", "#6e4a32", "WOOD", []],
    ["FLR_CHECKER", "Aluminium checker plate", "#c9ced3", "PATTERN", ["heavy-duty"]],
    ["FLR_RUBBER", "Studded rubber", "#55595e", "SOLID", []],
    ["FLR_VINYL", "Hospital vinyl", "#9fb5b0", "SOLID", []],
    ["FLR_WHITE", "Pure white stone", "#ecebe7", "STONE", []],
    ["FLR_ROSA", "Rosa marble", "#efe3dd", "STONE", ["veined"]],
  ] as const;
  const big = groups.map((g) =>
    g.code !== "FLOOR_MARBLE"
      ? g
      : {
          ...g,
          options: floors.map(([code, name, colorHex, category, tags], i) => ({
            id: code,
            groupId: g.id,
            code,
            name,
            sortOrder: i,
            specs: { colorHex, category, tags },
          })),
        },
  );
  await page.route("**/cabin/catalog", (route) => route.fulfill({ json: { groups: big } }));
  await onboarded(page);
  await page.goto("/studio?mode=pro");
  await page.getByRole("button", { name: "Floor" }).click();

  await expect(page.getByText("11 finishes")).toBeVisible();
  await page.getByPlaceholder("Marble, walnut, gold…").fill("veined");
  await expect(page.getByText("3 finishes")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Rosa marble" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Oak planks" })).toHaveCount(0);

  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("button", { name: "Wood", exact: true }).click();
  await expect(page.getByText("2 finishes")).toBeVisible();

  await page.getByRole("button", { name: "Wood", exact: true }).click();
  await page.getByRole("button", { name: "Black", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Black Galaxy granite" })).toBeVisible();
  await expect(page.getByText("1 finishes")).toBeVisible();

  await page.getByRole("button", { name: "Black", exact: true }).click();
  await page.getByRole("radio", { name: "Walnut planks" }).hover();
  await page.getByRole("button", { name: "Add to favourites: Walnut planks" }).click();
  await page.getByRole("button", { name: /Favourites/ }).click();
  await expect(page.getByText("1 finishes")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Walnut planks" })).toBeVisible();
});

test("the material lab previews a finish from its specs", async ({ page }) => {
  const specs = { colorHex: "#eeede9", category: "STONE", procedural: { family: "MARBLE", params: {}, seed: 7 }, tileMm: 1200 };
  const spec = Buffer.from(JSON.stringify(specs)).toString("base64url");
  await page.goto(`/studio/material-lab?name=Carrara&spec=${spec}`);
  await expect(page.getByRole("heading", { name: "Carrara" })).toBeVisible();
  await expect(page.getByText("Generated · MARBLE")).toBeVisible();
  await expect(page.getByText("1200 mm")).toBeVisible();
  await page.goto("/studio/material-lab?spec=not-json");
  await expect(page.getByText("This link does not describe a material.")).toBeVisible();
});

test("placement: a mirror moved over the door is flagged, blocks ordering, and one click fixes it", async ({ page }) => {
  const withFixtures = [
    ...groups,
    ...(["MIRROR", "HANDRAIL"] as const).map((slot, g) => ({
      id: slot,
      code: slot,
      name: slot,
      renderSlot: slot,
      selectionMode: "SINGLE",
      isRequired: false,
      pricingBasis: "FIXED",
      sortOrder: 10 + g,
      options: [{ id: `${slot}_1`, groupId: slot, code: `${slot}_1`, name: `${slot} one`, sortOrder: 0 }],
    })),
  ];
  await page.route("**/cabin/catalog", (route) => route.fulfill({ json: { groups: withFixtures } }));
  await onboarded(page);
  await page.goto("/studio?mode=pro");

  await page.getByRole("button", { name: "Accessories" }).click();
  await page.getByRole("radio", { name: "MIRROR one" }).click();
  await page.getByRole("radio", { name: "HANDRAIL one" }).click();

  await page.getByRole("button", { name: "Placement" }).click();
  await expect(page.getByText("Everything is placed correctly.")).toBeVisible();
  const order = page.getByRole("button", { name: "Order", exact: true });

  const mirrorWall = page.getByRole("radiogroup", { name: "Wall" }).first();
  await mirrorWall.getByRole("radio", { name: "Front" }).click();
  await expect(page.getByText(/door/i).first()).toBeVisible();
  await expect(order).toHaveAttribute("aria-disabled", "true");

  await page.getByRole("button", { name: "Fix" }).first().click();
  await expect(page.getByText("Everything is placed correctly.")).toBeVisible();
  await expect(order).not.toHaveAttribute("aria-disabled", "true");
  await expect(page.getByRole("button", { name: "Back to Montra's recommended placement" })).toBeVisible();
});

/* ------------------------------------------------------------------ immersive */

/** A signed-in customer, so exports open without the account gate (registered last, so it wins). */
async function signedIn(page: Page) {
  await page.route("**/auth/me", (route) =>
    route.fulfill({ json: { id: "u-1", name: "Mona", email: "mona@example.com", role: "CUSTOMER" } }),
  );
}

async function sharedDesign(page: Page) {
  await page.route("**/cabin/shared/*", (route) =>
    route.fulfill({
      json: {
        name: "Lobby car",
        elevatorType: "PASSENGER",
        ratedLoadKg: 630,
        widthMm: 1100,
        depthMm: 1400,
        heightMm: 2300,
        doorPlacements: frontDoor(800, "CENTER"),
        copPlacement: null,
        modelId: null,
        optionIds: ["STAINLESS_304_BRUSHED", "CARRARA_MARBLE", "STAINLESS_LED_FRAME", "CENTRE_OPENING_STAINLESS"],
        updatedAt: "2026-09-28T10:00:00.000Z",
      },
    }),
  );
}

test("walk-in: step inside the cabin, then out with Esc or the button", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await onboarded(page);
  await page.goto("/studio");
  await expect(page.locator("canvas")).toBeVisible();

  const tools = page.getByRole("group", { name: "Immersive views" });
  await tools.getByRole("button", { name: "Walk in" }).click();
  const stepOut = page.getByRole("button", { name: "Step out" });
  await expect(stepOut).toBeVisible();
  await expect(page.getByText(/W A S D or the arrow keys to walk/)).toBeVisible();
  // The view tabs and the entry pill step aside while inside.
  await expect(page.getByRole("tablist", { name: "Views" })).toBeHidden();
  await expect(tools).toHaveCount(0);

  // Look around and take a step: nothing breaks.
  const box = (await page.locator("canvas").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(300);
  await page.keyboard.up("KeyW");

  await page.keyboard.press("Escape");
  await expect(stepOut).toHaveCount(0);
  await expect(page.getByRole("tablist", { name: "Views" })).toBeVisible();
  await expect(tools.getByRole("button", { name: "Walk in" })).toBeVisible();

  await tools.getByRole("button", { name: "Walk in" }).click();
  await stepOut.click();
  await expect(stepOut).toHaveCount(0);
  await expect(page).toHaveURL(/\/studio$/);
  expect(errors).toEqual([]);
});

test("photo mode downloads a branded PNG at twice the view's size", async ({ page }) => {
  test.setTimeout(150_000);
  await signedIn(page);
  await onboarded(page);
  await page.goto("/studio");
  await expect(page.locator("canvas")).toBeVisible();
  const view = await page.locator("canvas").evaluate((c) => ({ width: c.clientWidth, height: c.clientHeight }));

  await page.getByRole("button", { name: "Export" }).click();
  await page.getByRole("menuitem", { name: /Professional photo/ }).click();
  const dialog = page.getByRole("dialog", { name: "Professional photo" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("radio", { name: "2× screen" }).click();
  await expect(dialog.getByRole("radio", { name: "2× screen" })).toHaveAttribute("aria-checked", "true");

  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 120_000 }),
    dialog.getByRole("button", { name: "Render & download" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^montra-cabin-.+-2x\.png$/);
  const png = await readFile((await download.path())!);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect(png.readUInt32BE(16)).toBe(view.width * 2);
  expect(png.readUInt32BE(20)).toBe(view.height * 2);
  await expect(dialog).toBeHidden();
});

test("GLB export downloads a real glTF 2 model", async ({ page }) => {
  await signedIn(page);
  await onboarded(page);
  await page.goto("/studio");
  await expect(page.locator("canvas")).toBeVisible();

  await page.getByRole("button", { name: "Export" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: /3D file \(GLB\)/ }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^montra-cabin-.+\.glb$/);
  const glb = await readFile((await download.path())!);
  expect(glb.subarray(0, 4).toString()).toBe("glTF");
  expect(glb.readUInt32LE(4)).toBe(2);
  expect(glb.readUInt32LE(8)).toBe(glb.length);
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  expect(json.meshes.length).toBeGreaterThan(10);
});

test("AR on a desktop hands over to a phone with a QR code of the ?ar=1 link", async ({ page }) => {
  await sharedDesign(page);
  await page.goto("/studio/shared/tok-ar");
  await expect(page.locator("canvas")).toBeVisible();

  await page.getByRole("button", { name: "See it in your space" }).click();
  const dialog = page.getByRole("dialog", { name: "See it in your space" });
  await expect(dialog.getByRole("img", { name: /QR code/ })).toBeVisible();
  await expect(dialog.locator("[data-ar-link]")).toHaveAttribute("data-ar-link", /\/studio\/shared\/tok-ar\?ar=1$/);
  await expect(dialog.getByRole("button", { name: "Copy link" })).toBeVisible();

  // The phone opens that link: AR is offered straight away.
  await page.goto("/studio/shared/tok-ar?ar=1");
  await expect(page.getByRole("dialog", { name: "See it in your space" })).toBeVisible();
});

test("AR from your own design needs a share link, behind the account gate", async ({ page }) => {
  await onboarded(page);
  await page.goto("/studio");
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "See it in your space" }).click();
  await page.getByRole("button", { name: "Create a phone link" }).click();
  await expect(page.getByRole("heading", { name: "Create a free account to share" })).toBeVisible();
});
