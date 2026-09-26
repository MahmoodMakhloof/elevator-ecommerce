import { isReceiptUrlFor, receiptPathFor } from "./files-receipt-url";

/**
 * API_PREFIX is configured as "/api/v1" in every .env (Nest's setGlobalPrefix
 * accepts either form). Joining it naively produced "//api/v1/…", which no
 * stored receipt URL ends with — so every customer got a 404 opening their
 * own bank-transfer or wallet receipt.
 */
describe("receiptPathFor", () => {
  const prev = process.env.API_PREFIX;
  afterEach(() => {
    if (prev === undefined) delete process.env.API_PREFIX;
    else process.env.API_PREFIX = prev;
  });

  it.each(["/api/v1", "api/v1", "/api/v1/", undefined])(
    "builds a single-slash path when API_PREFIX is %p",
    (prefix) => {
      if (prefix === undefined) delete process.env.API_PREFIX;
      else process.env.API_PREFIX = prefix;
      expect(receiptPathFor("1-ab.png")).toBe("/api/v1/files/receipts/1-ab.png");
    },
  );

  it("matches a stored absolute receipt URL when the prefix has a leading slash", () => {
    process.env.API_PREFIX = "/api/v1";
    expect(
      isReceiptUrlFor("https://api.montralift.com/api/v1/files/receipts/1-ab.png", "1-ab.png"),
    ).toBe(true);
  });
});
