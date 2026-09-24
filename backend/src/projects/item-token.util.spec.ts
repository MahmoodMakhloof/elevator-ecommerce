import { BadRequestException } from "@nestjs/common";
import {
  __resetItemTokenKey,
  isItemToken,
  resolveItemRef,
  sealItemToken,
} from "./item-token.util";
import { maskBomItemForClient, maskItemForClient } from "./project-privacy";

describe("item-token.util", () => {
  const OLD_SECRET = process.env.JWT_SECRET;

  beforeAll(() => {
    process.env.JWT_SECRET = "test-secret-that-is-long-enough-123456";
    __resetItemTokenKey();
  });

  afterAll(() => {
    process.env.JWT_SECRET = OLD_SECRET;
    __resetItemTokenKey();
  });

  it("round-trips a token back to the item id for the same project", () => {
    const token = sealItemToken("project-1", "item-42");
    expect(isItemToken(token)).toBe(true);
    expect(token).not.toContain("item-42");
    expect(resolveItemRef("project-1", token)).toBe("item-42");
  });

  it("is deterministic per (project, item) so clients can compare selections", () => {
    expect(sealItemToken("project-1", "item-42")).toBe(
      sealItemToken("project-1", "item-42"),
    );
    expect(sealItemToken("project-1", "item-42")).not.toBe(
      sealItemToken("project-1", "item-43"),
    );
    expect(sealItemToken("project-1", "item-42")).not.toBe(
      sealItemToken("project-2", "item-42"),
    );
  });

  it("rejects a token minted for a different project", () => {
    const token = sealItemToken("project-1", "item-42");
    expect(() => resolveItemRef("project-2", token)).toThrow(BadRequestException);
  });

  it("rejects a corrupted token", () => {
    const token = sealItemToken("project-1", "item-42");
    expect(() =>
      resolveItemRef("project-1", token.slice(0, -4) + "AAAA"),
    ).toThrow(BadRequestException);
  });

  it("passes raw (non-token) references through unchanged", () => {
    expect(resolveItemRef("project-1", "raw-uuid")).toBe("raw-uuid");
  });

  describe("privacy helper integration", () => {
    const item = {
      id: "item-42",
      categoryId: "cat-1",
      name: "ACME Turbo Motor X9",
      category: { id: "cat-1", name: "Motors", nameAr: "محركات" },
    };

    it("maskItemForClient replaces the raw id with a resolvable token", () => {
      const masked = maskItemForClient(item, null, "project-1");
      expect(masked.id).not.toBe("item-42");
      expect(masked.name).toBe(item.name);
      expect(resolveItemRef("project-1", masked.id)).toBe("item-42");
    });

    it("maskBomItemForClient tokenizes both itemId and the nested item id consistently", () => {
      const masked = maskBomItemForClient({
        id: "bom-1",
        projectId: "project-1",
        itemId: "item-42",
        productRole: "Traction machine",
        item,
      });
      expect(masked.itemId).toBe(masked.item.id);
      expect(resolveItemRef("project-1", masked.itemId)).toBe("item-42");
      expect(JSON.stringify(masked)).not.toContain("item-42");
      expect(masked.item.name).toBe(item.name);
      expect(masked.item.supplierListings).toBeUndefined();
    });

    it("maskItemForClient keeps only the first catalog image", () => {
      const masked = maskItemForClient(
        { ...item, images: ["/uploads/a.jpg", "/uploads/b.jpg"] },
        null,
        "project-1",
      );
      expect(masked.images).toEqual(["/uploads/a.jpg"]);
      expect(maskItemForClient(item, null, "project-1").images).toEqual([]);
    });
  });
});
