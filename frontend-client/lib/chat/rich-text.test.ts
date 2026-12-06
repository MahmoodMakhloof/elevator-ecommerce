import { describe, expect, it } from "vitest";
import { groupBlocks, parseRichText } from "./rich-text";

describe("parseRichText", () => {
  it("bold and line breaks", () => {
    expect(parseRichText("مرحبًا **أحمد**\nسطر ثانٍ")).toEqual([{ kind: "p", spans: [{ text: "مرحبًا " }, { text: "أحمد", bold: true }, { text: "\nسطر ثانٍ" }] }]);
  });
  it("the server's allowed tags become blocks", () => {
    expect(parseRichText("<b>تم</b><ul><li>واحد</li><li>اثنان</li></ul>")).toEqual([
      { kind: "p", spans: [{ text: "تم", bold: true }] },
      { kind: "li", spans: [{ text: "واحد" }] },
      { kind: "li", spans: [{ text: "اثنان" }] },
    ]);
  });
  it("never keeps markup: other tags are dropped, entities stay text", () => {
    expect(parseRichText("<script>alert(1)</script><img src=x onerror=y>نص")).toEqual([{ kind: "p", spans: [{ text: "alert(1)نص" }] }]);
    expect(parseRichText("a &lt;b&gt; &amp;")).toEqual([{ kind: "p", spans: [{ text: "a <b> &" }] }]);
  });
  it("headings, numbered and dashed lists; unmatched markers dropped", () => {
    expect(parseRichText("# عنوان\n1. أول\n- ثانٍ")).toEqual([
      { kind: "p", spans: [{ text: "عنوان", bold: true }] },
      { kind: "li", spans: [{ text: "أول" }] },
      { kind: "li", spans: [{ text: "ثانٍ" }] },
    ]);
    expect(parseRichText("**غير مغلق")).toEqual([{ kind: "p", spans: [{ text: "غير مغلق" }] }]);
    expect(parseRichText(null)).toEqual([]);
  });
  it("groups list items", () => {
    expect(groupBlocks(parseRichText("p\n- a\n- b\nq")).map((x) => x.kind)).toEqual(["p", "ul", "p"]);
  });
});
