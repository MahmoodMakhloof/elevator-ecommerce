import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell, toCsv } from "../csv";

test("formula-looking cells are neutralised", () => {
  for (const evil of ["=HYPERLINK(\"http://x\",\"y\")", "+1+1", "-2+3", "@SUM(A1)", "\t=1", "\r=1"]) {
    assert.ok(csvCell(evil).startsWith(`"'`), evil);
  }
});

test("quotes are doubled and every cell is quoted", () => {
  assert.equal(csvCell('He said "hi"'), '"He said ""hi"""');
  assert.equal(csvCell("باب أوتوماتيك"), '"باب أوتوماتيك"');
  assert.equal(csvCell(12), '"12"');
  assert.equal(csvCell(null), "");
});

test("rows join into CSV", () => {
  assert.equal(toCsv([["a", "b"], ["=x", 'q"']]), '"a","b"\n"\'=x","q"""');
});
