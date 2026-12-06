import { describe, expect, it } from "vitest";
import { arCount } from "./v2-count";

const OFFERS: [string, string, string, string, string] = ["عرض واحد", "عرضان", "عروض", "عرضًا", "عرض"];

describe("arCount (MSA)", () => {
  it("uses the singular and dual words", () => {
    expect(arCount(1, OFFERS)).toBe("عرض واحد");
    expect(arCount(2, OFFERS)).toBe("عرضان");
  });
  it("takes the plural for 3–10 and the accusative singular for 11–99", () => {
    expect(arCount(3, OFFERS)).toBe("3 عروض");
    expect(arCount(10, OFFERS)).toBe("10 عروض");
    expect(arCount(11, OFFERS)).toBe("11 عرضًا");
    expect(arCount(99, OFFERS)).toBe("99 عرضًا");
  });
  it("follows the last two digits past 100", () => {
    expect(arCount(100, OFFERS)).toBe("100 عرض");
    expect(arCount(102, OFFERS)).toBe("102 عرض");
    expect(arCount(103, OFFERS)).toBe("103 عروض");
    expect(arCount(111, OFFERS)).toBe("111 عرضًا");
  });
});
