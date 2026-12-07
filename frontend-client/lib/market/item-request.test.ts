import { describe, expect, it } from "vitest";
import { isOwnUploadImage, itemRequestHref, readItemPrefill } from "./item-request";

const CAT = "0b6a8f8e-4f0e-4c1a-9a43-2a1f9f1b2c3d";

describe("isOwnUploadImage", () => {
  it("accepts our uploads, relative or absolute", () => {
    expect(isOwnUploadImage("/uploads/abc-1.webp")).toBe(true);
    expect(isOwnUploadImage("https://api.montralift.com/uploads/abc.jpg")).toBe(true);
  });
  it("refuses other hosts' paths, voice notes, queries and traversal", () => {
    expect(isOwnUploadImage("https://x.com/img/abc.jpg")).toBe(false);
    expect(isOwnUploadImage("/uploads/voice/1-ab.webm")).toBe(false);
    expect(isOwnUploadImage("/uploads/a.jpg?w=1")).toBe(false);
    expect(isOwnUploadImage("/uploads/../a.jpg")).toBe(false);
    expect(isOwnUploadImage("/media/a.jpg")).toBe(false);
    expect(isOwnUploadImage(null)).toBe(false);
  });
});

describe("itemRequestHref → readItemPrefill", () => {
  it("round-trips name, brand, category, quantity and the first own photo", () => {
    const href = itemRequestHref(
      { name: " محرك جرّ ", brand: "Fuji", categoryId: CAT, images: ["https://cdn.other/x.jpg", "/uploads/motor.webp"] },
      3,
    );
    expect(href.startsWith("/market?")).toBe(true);
    const p = readItemPrefill(href.slice("/market".length));
    expect(p).toEqual({ storeItemId: "", title: "محرك جرّ", brand: "Fuji", categoryId: CAT, quantity: 3, photo: "/uploads/motor.webp" });
  });
  it("leaves out what is missing or invalid", () => {
    const p = readItemPrefill(itemRequestHref({ name: "Rope", images: ["https://cdn.other/x.jpg"] }, 0).split("?")[1]);
    expect(p).toEqual({ storeItemId: "", title: "Rope", brand: "", categoryId: "", quantity: 1, photo: null });
    expect(readItemPrefill("title=x&categoryId=a%20b&quantity=99999&photo=https%3A%2F%2Fevil%2Fa.jpg")).toEqual({
      storeItemId: "",
      title: "x",
      brand: "",
      categoryId: "",
      quantity: 10000,
      photo: null,
    });
  });
  it("carries the catalog item id (v11 decision 4) and drops a malformed one", () => {
    const p = readItemPrefill(itemRequestHref({ id: "it-42", name: "Rope" }).split("?")[1]);
    expect(p?.storeItemId).toBe("it-42");
    expect(readItemPrefill("title=x&storeItemId=a%2Fb")?.storeItemId).toBe("");
  });
  it("no title, no prefill", () => {
    expect(readItemPrefill("brand=Fuji")).toBeNull();
  });
});
