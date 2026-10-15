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

/* ------------------------------------------------- design control v1 */

/** The catalog plus a mirror and a handrail group (optional, one option each). */
const withFixtureGroups = [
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

test("walls: one wall gets its own finish and two tones, each one undo step", async ({ page }) => {
  await onboarded(page);
  await page.goto("/studio");
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "Walls" }).click();

  const selector = page.getByRole("radiogroup", { name: "Choose a wall" });
  await expect(selector.getByRole("radio", { name: "All walls" })).toBeChecked();
  await selector.getByRole("radio", { name: /^Back wall/ }).click();
  await expect(page.getByRole("heading", { name: "Back wall" })).toBeVisible();

  const finish = page.getByRole("radiogroup", { name: "Wall finish" });
  await expect(finish.getByRole("radio", { name: "Main finish" })).toBeChecked();
  await finish.getByRole("radio", { name: "WOOD_VENEER_HPL" }).click();
  await expect(finish.getByRole("radio", { name: "WOOD_VENEER_HPL" })).toBeChecked();
  await expect(selector.getByRole("radio", { name: /^Back wall · own finish/ })).toBeVisible();

  await page.getByRole("switch", { name: "Two-tone wall" }).click();
  await expect(page.getByRole("switch", { name: "Two-tone wall" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("1000 mm")).toBeVisible();
  const lower = page.getByRole("radiogroup", { name: "Lower band finish" });
  await lower.getByRole("radio", { name: "STAINLESS_304_BRUSHED" }).click();
  await expect(lower.getByRole("radio", { name: "STAINLESS_304_BRUSHED" })).toBeChecked();
  // With two tones the wall's own finish is the upper band.
  await expect(page.getByRole("radiogroup", { name: "Upper band finish" })).toBeVisible();

  // Undo from the workspace: the lower band goes back to the main finish, then the split goes.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Control+z");
  await expect(lower.getByRole("radio", { name: "Main finish" })).toBeChecked();
  await page.keyboard.press("Control+z");
  await expect(page.getByRole("switch", { name: "Two-tone wall" })).toHaveAttribute("aria-checked", "false");

  // Back to all walls: the main finish grid is there again.
  await selector.getByRole("radio", { name: "All walls" }).click();
  await expect(page.getByText(/This finish covers every wall/)).toBeVisible();
});

test("glass wall: not on the door's wall; a mirror on it is flagged, blocks ordering, and the fix moves it", async ({ page }) => {
  await page.route("**/cabin/catalog", (route) => route.fulfill({ json: { groups: withFixtureGroups } }));
  await onboarded(page);
  await page.goto("/studio?mode=pro");

  await page.getByRole("button", { name: "Accessories" }).click();
  await page.getByRole("radio", { name: "MIRROR one" }).click();
  // The customer hangs the mirror on the left wall.
  await page.getByRole("button", { name: "Placement" }).click();
  await page.getByRole("radiogroup", { name: "Wall" }).first().getByRole("radio", { name: "Left" }).click();
  await expect(page.getByText("Everything is placed correctly.")).toBeVisible();

  await page.getByRole("button", { name: "Walls" }).click();
  const selector = page.getByRole("radiogroup", { name: "Choose a wall" });
  const glass = page.getByRole("switch", { name: "Panoramic glass" });

  // The front wall has the door: glass is offered with the reason it can't be.
  await selector.getByRole("radio", { name: /^Front wall/ }).click();
  await expect(glass).toBeDisabled();
  await expect(page.getByText("Not on a wall with a door.")).toBeVisible();

  await selector.getByRole("radio", { name: /^Left wall/ }).click();
  await glass.click();
  await expect(glass).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("The mirror is on the glass left wall — move it to another wall.")).toBeVisible();
  const order = page.getByRole("button", { name: "Order", exact: true });
  await expect(order).toHaveAttribute("aria-disabled", "true");

  await page.getByRole("button", { name: "Fix" }).first().click();
  await expect(page.getByText("The mirror is on the glass left wall — move it to another wall.")).toHaveCount(0);
  await expect(glass).toHaveAttribute("aria-checked", "true");
  await expect(order).not.toHaveAttribute("aria-disabled", "true");
});

test("lighting mood and panel details are kept with the design across a reload", async ({ page }) => {
  await onboarded(page);
  await page.goto("/studio?mode=pro");

  await page.getByRole("button", { name: "Ceiling" }).click();
  const colour = page.getByRole("radiogroup", { name: "Light colour" });
  await colour.getByRole("radio", { name: "Warm" }).click();
  await expect(colour.getByRole("radio", { name: "Warm" })).toBeChecked();
  await expect(page.getByText("3000 K")).toBeVisible();
  await page.getByRole("switch", { name: "Cove light around the ceiling" }).click();
  await expect(page.getByRole("switch", { name: "Cove light around the ceiling" })).toHaveAttribute("aria-checked", "true");

  await page.getByRole("button", { name: "Control panel" }).click();
  await page.getByRole("radiogroup", { name: "Buttons" }).getByRole("radio", { name: "Square" }).click();
  await page.getByRole("radiogroup", { name: "Display" }).getByRole("radio", { name: "TFT colour" }).click();
  await page.getByRole("switch", { name: "Braille on the buttons" }).click();
  await expect(page.getByRole("radiogroup", { name: "Display" }).getByRole("radio", { name: "TFT colour" })).toBeChecked();

  await page.reload();
  await page.getByRole("button", { name: "Control panel" }).click();
  await expect(page.getByRole("radiogroup", { name: "Buttons" }).getByRole("radio", { name: "Square" })).toBeChecked();
  await expect(page.getByRole("switch", { name: "Braille on the buttons" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Ceiling" }).click();
  await expect(page.getByRole("radiogroup", { name: "Light colour" }).getByRole("radio", { name: "Warm" })).toBeChecked();

  // Simple mode keeps the light colour and the cove, not the brightness.
  await page.getByRole("radio", { name: "Simple", exact: true }).click();
  await expect(page.getByRole("radiogroup", { name: "Light colour" })).toBeVisible();
  await expect(page.getByText("Brightness")).toHaveCount(0);
});

test("tapping a wall on the 3D cabin opens that wall's controls", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await onboarded(page);
  await page.goto("/studio");
  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  // Let the scene build and the camera settle.
  await page.waitForTimeout(1200);
  const box = (await canvas.boundingBox())!;
  // The right wall fills the right half of the default three-quarter view.
  await page.mouse.click(box.x + box.width * 0.64, box.y + box.height * 0.42);
  await expect(page.locator("#studio-inspector-title")).toHaveText("Walls");
  await expect(
    page.getByRole("radiogroup", { name: "Choose a wall" }).getByRole("radio", { name: /^Right wall/ }),
  ).toBeChecked();
  await expect(page.getByRole("heading", { name: "Right wall" })).toBeVisible();
});

/* ------------------------------------------------- design control v2 (Pro depth) */

test("pro v2: panels, mirror shape, ceiling lights, floor border and the landing frame — each one undo step, kept across a reload", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/cabin/catalog", (route) => route.fulfill({ json: { groups: withFixtureGroups } }));
  await onboarded(page);
  await page.goto("/studio?mode=pro");
  await expect(page.locator("canvas")).toBeVisible();

  await page.getByRole("button", { name: "Accessories" }).click();
  await page.getByRole("radio", { name: "MIRROR one" }).click();

  // Walls: the back wall in four panels with V-groove joints.
  await page.getByRole("button", { name: "Walls" }).click();
  await page.getByRole("radiogroup", { name: "Choose a wall" }).getByRole("radio", { name: /^Back wall/ }).click();
  await page.getByRole("button", { name: /^Panels & joints/ }).click();
  await page.getByRole("switch", { name: "Divide into panels" }).click();
  await expect(page.getByRole("button", { name: /^Panels & joints 3 panels · V-groove/ })).toBeVisible();
  const count = page.getByLabel("Panels", { exact: true });
  await count.fill("4");
  await count.press("Enter");
  await expect(page.getByRole("button", { name: /^Panels & joints 4 panels · V-groove/ })).toBeVisible();

  // Placement: an arched mirror (offered in Simple too).
  await page.getByRole("button", { name: "Placement" }).click();
  const shape = page.getByRole("radiogroup", { name: "Mirror shape" });
  await shape.getByRole("radio", { name: "Arch" }).click();
  await expect(shape.getByRole("radio", { name: "Arch" })).toBeChecked();

  // Ceiling: linear light strips instead of the ceiling's own lights.
  await page.getByRole("button", { name: "Ceiling" }).click();
  await page.getByRole("button", { name: /^Light layout/ }).click();
  await page.getByRole("switch", { name: "Choose the light layout" }).click();
  await page.getByRole("radiogroup", { name: "Layout" }).getByRole("radio", { name: "Linear" }).click();
  await expect(page.getByRole("button", { name: /^Light layout Linear ×2/ })).toBeVisible();

  // Floor: a 150 mm border typed to the millimetre, and a checker pattern.
  await page.getByRole("button", { name: "Floor", exact: true }).click();
  await page.getByRole("button", { name: /^Border & pattern/ }).click();
  const border = page.getByRole("spinbutton", { name: "Border width" });
  await border.fill("150");
  await border.press("Enter");
  await page.getByRole("radiogroup", { name: "Pattern" }).getByRole("radio", { name: "Checker" }).click();
  await expect(page.getByRole("button", { name: /^Border & pattern 150 mm border · Checker/ })).toBeVisible();

  // Landing: a portal frame; its elevation is drawn in the panel. Undo takes it back, redo returns it.
  await page.getByRole("button", { name: "Landing", exact: true }).click();
  const frame = page.getByRole("radiogroup", { name: "Door frame at the landing" });
  await frame.getByRole("radio", { name: "Portal" }).click();
  await expect(frame.getByRole("radio", { name: "Portal" })).toBeChecked();
  await expect(page.locator("[data-landing-drawing] svg")).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Control+z");
  await expect(frame.getByRole("radio", { name: "Portal" })).not.toBeChecked();
  await page.keyboard.press("Control+Shift+z");
  await expect(frame.getByRole("radio", { name: "Portal" })).toBeChecked();

  await expect(page.getByRole("button", { name: "Order", exact: true })).not.toHaveAttribute("aria-disabled", "true");

  // Everything is kept with the design across a reload.
  await page.reload();
  await page.getByRole("button", { name: "Landing", exact: true }).click();
  await expect(page.getByRole("radiogroup", { name: "Door frame at the landing" }).getByRole("radio", { name: "Portal" })).toBeChecked();
  await page.getByRole("button", { name: "Floor", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Border & pattern 150 mm border · Checker/ })).toBeVisible();
  await page.getByRole("button", { name: "Walls" }).click();
  await page.getByRole("radiogroup", { name: "Choose a wall" }).getByRole("radio", { name: /^Back wall/ }).click();
  await expect(page.getByRole("button", { name: /^Panels & joints 4 panels/ })).toBeVisible();

  // Simple mode keeps the mirror shape and the landing frame, not the Pro groups.
  await page.getByRole("radio", { name: "Simple", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Panels & joints/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Placement" }).click();
  await expect(page.getByRole("radiogroup", { name: "Mirror shape" }).getByRole("radio", { name: "Arch" })).toBeChecked();
  await page.getByRole("button", { name: "Landing", exact: true }).click();
  await expect(page.getByRole("radiogroup", { name: "Door frame at the landing" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Call buttons/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});
