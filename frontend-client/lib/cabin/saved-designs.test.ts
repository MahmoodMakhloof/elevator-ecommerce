import { describe, expect, it } from "vitest";
import {
  shareUrl,
  sharedCopyName,
  whatsappShareHref,
  authDecision,
  designHash,
  designToInput,
  hasUnsavedWork,
  isStaleDesignError,
  relativeTime,
} from "./saved-designs";
import type { CabinDesign, CabinDesignInput } from "./types";

const input: CabinDesignInput = {
  elevatorType: "PASSENGER",
  widthMm: 1100,
  depthMm: 1400,
  heightMm: 2300,
  doorPlacements: [{ wall: "FRONT", offsetMm: 150, widthMm: 800, heightMm: 2100, opening: "CENTER" }],
  copPlacement: { wall: "FRONT", offsetMm: 1000 },
  optionIds: ["b", "a", "c"],
};

describe("designHash", () => {
  it("ignores key order and option order", () => {
    const reordered: CabinDesignInput = {
      optionIds: ["c", "b", "a"],
      copPlacement: { offsetMm: 1000, wall: "FRONT" },
      doorPlacements: [{ opening: "CENTER", heightMm: 2100, widthMm: 800, offsetMm: 150, wall: "FRONT" }],
      heightMm: 2300,
      depthMm: 1400,
      widthMm: 1100,
      elevatorType: "PASSENGER",
    };
    expect(designHash(reordered, "Villa")).toBe(designHash(input, "Villa"));
  });

  it("treats surrounding whitespace in the name as no change", () => {
    expect(designHash(input, "  Villa ")).toBe(designHash(input, "Villa"));
  });

  it("changes with the name, a dimension, a door or a pick", () => {
    const base = designHash(input, "Villa");
    expect(designHash(input, "Villa 2")).not.toBe(base);
    expect(designHash({ ...input, widthMm: 1200 }, "Villa")).not.toBe(base);
    expect(
      designHash({ ...input, doorPlacements: [{ ...input.doorPlacements[0], offsetMm: 160 }] }, "Villa"),
    ).not.toBe(base);
    expect(designHash({ ...input, optionIds: ["a", "b"] }, "Villa")).not.toBe(base);
    expect(designHash({ ...input, ratedLoadKg: 800 }, "Villa")).not.toBe(base);
  });

  it("changes with any design-control field of the layout", () => {
    const layout = {
      handrail: { walls: ["BACK" as const], heightMm: 900 },
      mirror: null,
      featurePanel: null,
      skirtingMm: 100,
    };
    const base = designHash({ ...input, layout }, "Villa");
    const variants = [
      { walls: { BACK: { optionId: "wood", split: null, glass: false } } },
      { walls: { BACK: { optionId: null, split: { heightMm: 1000, lowerOptionId: null }, glass: false } } },
      { walls: { LEFT: { optionId: null, split: null, glass: true } } },
      { lighting: { temperature: "WARM" as const, brightness: 80, cove: false } },
      { cop: { buttons: "SQUARE" as const, display: "LCD" as const, braille: true } },
      { doorFinishOptionId: "wood" },
      { skirtingOptionId: "steel" },
    ];
    const hashes = variants.map((v) => designHash({ ...input, layout: { ...layout, ...v } }, "Villa"));
    for (const h of hashes) expect(h).not.toBe(base);
    expect(new Set(hashes).size).toBe(variants.length);
  });

  it("keeps door order significant", () => {
    const two: CabinDesignInput = {
      ...input,
      doorPlacements: [
        { wall: "FRONT", offsetMm: 150, widthMm: 800 },
        { wall: "BACK", offsetMm: 150, widthMm: 800 },
      ],
    };
    const swapped = { ...two, doorPlacements: [two.doorPlacements[1], two.doorPlacements[0]] };
    expect(designHash(swapped, "")).not.toBe(designHash(two, ""));
  });

  it("uses the name argument, not a name inside the input", () => {
    expect(designHash({ ...input, name: "Other" }, "Villa")).toBe(designHash(input, "Villa"));
  });

  it("does not mutate the input", () => {
    const copy = structuredClone(input);
    designHash(input, "x");
    expect(input).toEqual(copy);
  });
});

describe("designToInput", () => {
  const design = {
    id: "d1",
    status: "SUBMITTED",
    estimatedPrice: 1,
    currency: "EGP",
    name: "Villa",
    elevatorType: "HOME",
    ratedLoadKg: 320,
    widthMm: 1000,
    depthMm: 1250,
    heightMm: 2200,
    modelId: "m1",
    doorPlacements: [{ id: "x", wall: "FRONT", offsetMm: 100, widthMm: 800, heightMm: 2000, opening: "SWING" }],
    copPlacement: { wall: "LEFT", offsetMm: 200, extra: 1 },
    selections: [
      { groupId: "g1", optionId: "o1" },
      { groupId: "g2", optionId: "o2" },
    ],
    updatedAt: "2026-09-27T00:00:00Z",
  } as unknown as CabinDesign;

  it("keeps only fields the DTO accepts", () => {
    expect(designToInput(design, "Villa (copy)")).toEqual({
      elevatorType: "HOME",
      ratedLoadKg: 320,
      widthMm: 1000,
      depthMm: 1250,
      heightMm: 2200,
      doorPlacements: [{ wall: "FRONT", offsetMm: 100, widthMm: 800, heightMm: 2000, opening: "SWING" }],
      copPlacement: { wall: "LEFT", offsetMm: 200 },
      optionIds: ["o1", "o2"],
      modelId: "m1",
      name: "Villa (copy)",
    });
  });

  it("carries the layout (placement and design choices) into the copy", () => {
    const layout = {
      handrail: { walls: ["BACK"], heightMm: 900 },
      mirror: null,
      featurePanel: null,
      skirtingMm: 100,
      walls: { LEFT: { optionId: "o1", split: { heightMm: 1000, lowerOptionId: null }, glass: false } },
      lighting: { temperature: "WARM", brightness: 70, cove: true },
    };
    expect(designToInput({ ...design, layout } as unknown as CabinDesign).layout).toEqual(layout);
  });

  it("defaults an untyped design to a passenger lift and drops empty extras", () => {
    const out = designToInput({ ...design, elevatorType: undefined, ratedLoadKg: null, modelId: null, copPlacement: null });
    expect(out.elevatorType).toBe("PASSENGER");
    expect(out).not.toHaveProperty("ratedLoadKg");
    expect(out).not.toHaveProperty("modelId");
    expect(out).not.toHaveProperty("copPlacement");
    expect(out).not.toHaveProperty("name");
    expect(out).not.toHaveProperty("layout");
  });
});

describe("isStaleDesignError", () => {
  const err = (status: number, message?: unknown) => ({ response: { status, data: { message } } });
  it("is true for an ordered design (400) or a deleted one (404)", () => {
    expect(isStaleDesignError(err(400, "Only draft designs can be edited"))).toBe(true);
    expect(isStaleDesignError(err(404, "Cabin design not found"))).toBe(true);
  });
  it("is false for validation errors, permissions, network failures", () => {
    expect(isStaleDesignError(err(400, ["widthMm must be an integer"]))).toBe(false);
    expect(isStaleDesignError(err(403))).toBe(false);
    expect(isStaleDesignError(new Error("Network Error"))).toBe(false);
    expect(isStaleDesignError(undefined)).toBe(false);
  });
});

describe("relativeTime", () => {
  const now = Date.parse("2026-09-27T12:00:00Z");
  it("formats the largest whole unit", () => {
    expect(relativeTime("2026-09-27T09:00:00Z", "en", now)).toBe("3 hours ago");
    expect(relativeTime("2026-09-26T12:00:00Z", "en", now)).toBe("yesterday");
    expect(relativeTime("2026-09-13T12:00:00Z", "en", now)).toBe("2 weeks ago");
  });
  it("reads under a minute as now", () => {
    expect(relativeTime("2026-09-27T11:59:40Z", "en", now)).toBe("now");
  });
  it("speaks Arabic", () => {
    expect(relativeTime("2026-09-27T09:00:00Z", "ar", now)).toMatch(/ساعات/);
  });
  it("is empty for a missing or broken date", () => {
    expect(relativeTime(undefined, "en", now)).toBe("");
    expect(relativeTime("nope", "en", now)).toBe("");
  });
});


describe("hasUnsavedWork", () => {
  it("compares hashes for a saved design", () => {
    expect(hasUnsavedWork({ savedHash: "a", currentHash: "a", edited: true, designName: "x" })).toBe(false);
    expect(hasUnsavedWork({ savedHash: "a", currentHash: "b", edited: false, designName: "" })).toBe(true);
  });
  it("an untouched, unnamed, never-saved design has nothing to lose", () => {
    expect(hasUnsavedWork({ savedHash: null, currentHash: "z", edited: false, designName: "  " })).toBe(false);
  });
  it("a never-saved design with edits or a name does", () => {
    expect(hasUnsavedWork({ savedHash: null, currentHash: "z", edited: true, designName: "" })).toBe(true);
    expect(hasUnsavedWork({ savedHash: null, currentHash: "z", edited: false, designName: "Villa" })).toBe(true);
  });
});

describe("authDecision", () => {
  it("allows a signed-in customer", () => {
    expect(authDecision("authenticated", true)).toBe("allow");
  });
  it("gates a known signed-out visitor straight away", () => {
    expect(authDecision("anonymous", false)).toBe("gate");
  });
  it("checks first when the session is unknown or unreachable (never gates prematurely)", () => {
    expect(authDecision("unknown", false)).toBe("check");
    expect(authDecision("unreachable", true)).toBe("check");
    expect(authDecision("authenticated", false)).toBe("check");
  });
});

describe("share links (task 15)", () => {
  it("builds the public page URL from the origin and token", () => {
    expect(shareUrl("https://montralift.com", "AbC_12-xyzAbC_12-xyzAb")).toBe(
      "https://montralift.com/studio/shared/AbC_12-xyzAbC_12-xyzAb",
    );
    expect(shareUrl("http://localhost:3014/", "tok")).toBe("http://localhost:3014/studio/shared/tok");
  });

  it("encodes the whole WhatsApp text, link included", () => {
    const href = whatsappShareHref("بص: https://montralift.com/studio/shared/a?b=1&c");
    expect(href.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(href.slice("https://wa.me/?text=".length))).toBe(
      "بص: https://montralift.com/studio/shared/a?b=1&c",
    );
    expect(href).not.toContain("&c");
  });

  it("names the visitor's copy after the shared design, within 120 chars", () => {
    expect(sharedCopyName("Villa", "Untitled", " (copy)")).toBe("Villa (copy)");
    expect(sharedCopyName("  ", "Untitled", " (copy)")).toBe("Untitled (copy)");
    expect(sharedCopyName(null, "Untitled", " (copy)")).toBe("Untitled (copy)");
    const long = sharedCopyName("x".repeat(200), "Untitled", " (copy)");
    expect(long.length).toBe(120);
    expect(long.endsWith(" (copy)")).toBe(true);
  });
});
