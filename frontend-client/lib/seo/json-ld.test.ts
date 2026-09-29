import { describe, expect, it } from "vitest";
import { serializeJsonLd } from "./json-ld";

describe("serializeJsonLd", () => {
  it("cannot close the surrounding script tag", () => {
    const out = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toMatch(/[<>]/);
    expect(out).not.toContain("</script");
  });

  it("escapes ampersands and JS line terminators", () => {
    const out = serializeJsonLd({ a: "x&y", b: "l\u2028m\u2029n" });
    expect(out).not.toMatch(/[&\u2028\u2029]/);
  });

  it("round-trips to the original data", () => {
    const data = { name: "</script> & <b>\u2028\u2029", n: 1, list: ["a", null] };
    expect(JSON.parse(serializeJsonLd(data))).toEqual(data);
  });
});
