import { BadRequestException } from "@nestjs/common";
import {
  LISTINGS_IMPORT_MAX_BYTES,
  listingsImportFileFilter,
  parseImportOptions,
} from "./supplier-listings.controller";

/** The Excel import accepts one spreadsheet of at most 5 MB. */
describe("supplier listings import upload guard", () => {
  const run = (mimetype: string, originalname: string) => {
    const cb = jest.fn();
    listingsImportFileFilter({}, { mimetype, originalname } as any, cb);
    return cb.mock.calls[0];
  };

  it.each([
    ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "listings.xlsx"],
    ["application/vnd.ms-excel", "listings.xls"],
    ["text/csv", "listings.csv"],
    ["application/vnd.ms-excel", "listings.csv"],
  ])("accepts %s %s", (mimetype, name) => {
    expect(run(mimetype, name)).toEqual([null, true]);
  });

  it.each([
    ["application/zip", "listings.xlsx"],
    ["text/html", "evil.html"],
    ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "evil.exe"],
  ])("refuses %s %s", (mimetype, name) => {
    const [err, accept] = run(mimetype, name);
    expect(err).toBeInstanceOf(BadRequestException);
    expect(accept).toBe(false);
  });

  it("caps the upload at 5 MB", () => {
    expect(LISTINGS_IMPORT_MAX_BYTES).toBe(5 * 1024 * 1024);
  });
});

/** The preview's edits arrive as JSON strings in multipart fields. */
describe("parseImportOptions", () => {
  it("returns no options when the fields are absent", () => {
    expect(parseImportOptions({})).toEqual({});
  });

  it("parses unticked rows and per-row edits", () => {
    expect(
      parseImportOptions({
        exclude: "[2,5]",
        overrides: JSON.stringify({ 3: { supplierPrice: 99.5 }, 4: { stock: 0 } }),
      })
    ).toEqual({ exclude: [2, 5], overrides: { 3: { supplierPrice: 99.5 }, 4: { stock: 0 } } });
  });

  it.each([
    [{ exclude: "not json" }],
    [{ exclude: "[0]" }],
    [{ exclude: '["1"]' }],
    [{ exclude: "{}" }],
    [{ overrides: "[]" }],
    [{ overrides: '{"x":{"stock":1}}' }],
    [{ overrides: '{"1":{"supplierPrice":"12"}}' }],
    [{ overrides: '{"1":null}' }],
  ])("rejects malformed edits %j with a 400", (body) => {
    expect(() => parseImportOptions(body)).toThrow(BadRequestException);
  });
});
