import { describe, expect, it } from "vitest";
import { shelfPicture } from "./shelf-picture";

describe("shelfPicture", () => {
  const live = "https://montralift.com/images/categories/door-cams.webp?v=1";

  it("reads the catalogue's own pictures from this site, small in a tile", () => {
    expect(shelfPicture(live)).toBe("/images/categories/door-cams-s.webp?v=1");
    expect(shelfPicture(live, "full")).toBe("/images/categories/door-cams.webp?v=1");
    expect(shelfPicture("/images/categories/doors-s.webp", "full")).toBe("/images/categories/doors.webp");
  });

  it("shows a picture put in the admin panel as it is, without its white border", () => {
    expect(shelfPicture("https://api.montralift.com/uploads/categories/x.webp")).toBe("/trimmed/uploads/categories/x.webp");
    expect(shelfPicture("https://cdn.example.com/images/categories/doors.webp")).toBe("https://cdn.example.com/images/categories/doors.webp");
  });

  it("is nothing for a category without a picture", () => {
    expect(shelfPicture(null)).toBeNull();
    expect(shelfPicture("")).toBeNull();
  });
});
