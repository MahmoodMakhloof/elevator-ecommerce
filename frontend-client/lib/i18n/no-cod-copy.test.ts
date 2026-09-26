import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * There is no cash on delivery (2026-09-26). The only honest "at the door"
 * copy left is the DEPOSIT balance ("والباقي عند الاستلام" / "balance on
 * delivery"); nothing may promise paying the whole order on arrival.
 */
const FILES = [
  "lib/i18n/translations.ts",
  "app/terms/TermsContent.tsx",
  "app/terms/page.tsx",
  "components/how-it-works/AfterYouOrder.tsx",
  "components/shared/ValuePillars.tsx",
];

describe("no cash-on-delivery promises in customer copy", () => {
  it.each(FILES)("%s", (file) => {
    const text = readFileSync(path.resolve(__dirname, "../..", file), "utf8");
    expect(text).not.toMatch(/ودفع عند الاستلام|الدفع عند الاستلام \/|الدفع نقداً عند الاستلام|cash on delivery —|and cash on delivery|Cash on delivery \/|Vodafone Cash|فودافون كاش|Fawry|فوري"/);
  });
});
