import { assertDisposableDatabaseName, assertDisposableTestDatabase } from "./test-db-guard";

describe("assertDisposableTestDatabase", () => {
  it("accepts the local test database", () => {
    expect(assertDisposableTestDatabase("mysql://root:pw@127.0.0.1:3307/montra_test_cov")).toEqual({ database: "montra_test_cov" });
    expect(assertDisposableTestDatabase("mysql://root:pw@localhost:3307/montra_test")).toEqual({ database: "montra_test" });
  });

  it.each([
    ["missing", undefined],
    ["garbage", "not a url"],
    ["postgres", "postgresql://u:p@127.0.0.1:3307/montra_test"],
    ["remote host", "mysql://u:p@db.montralift.com:3307/montra_test"],
    ["production port", "mysql://u:p@127.0.0.1:3306/montra_test"],
    ["real database name", "mysql://u:p@127.0.0.1:3307/montra"],
    ["lookalike name", "mysql://u:p@127.0.0.1:3307/montra_prod_test"],
    ["staging", "mysql://u:p@127.0.0.1:3307/montra_staging"],
  ])("refuses %s", (_why, url) => {
    expect(() => assertDisposableTestDatabase(url as string | undefined)).toThrow(/Refusing/);
  });

  it("never puts the password in the error", () => {
    expect(() => assertDisposableTestDatabase("mysql://root:s3cret@10.0.0.5:3307/montra_test")).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("s3cret") }),
    );
  });

  it("checks the database a live connection reports", () => {
    expect(() => assertDisposableDatabaseName("montra_test_cov")).not.toThrow();
    expect(() => assertDisposableDatabaseName("montra")).toThrow(/Refusing/);
    expect(() => assertDisposableDatabaseName(null)).toThrow(/Refusing/);
  });
});
