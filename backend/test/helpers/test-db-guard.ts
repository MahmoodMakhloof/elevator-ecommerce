/**
 * The one check every destructive test path runs before it connects: the
 * target must be a disposable test database, never a dev, staging or
 * production one that happens to be in DATABASE_URL.
 *
 * Disposable means all of: a MySQL URL, a loopback host (or the compose test
 * service), the test port 3307, and a database named montra_test… . Any one
 * missing is a refusal — a lookalike name on a real server, or the real
 * database on the test port, both fail.
 */
const TEST_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]", "mysql-test"]);
const TEST_PORT = "3307";
const TEST_DB = /^montra_test[a-z0-9_]*$/;

export function assertDisposableTestDatabase(rawUrl: string | undefined): { database: string } {
  const fail = (why: string): never => {
    // Never echo the URL: it carries the password.
    throw new Error(`Refusing to touch this database (${why}). Tests need mysql://…@127.0.0.1:3307/montra_test…`);
  };
  if (!rawUrl) return fail("no database URL");
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return fail("unparseable URL");
  }
  if (url.protocol !== "mysql:") fail("not a MySQL URL");
  if (!TEST_HOSTS.has(url.hostname)) fail("host is not a local test host");
  if (url.port !== TEST_PORT) fail(`port is not ${TEST_PORT}`);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!TEST_DB.test(database)) fail("database name is not montra_test…");
  return { database };
}

/** Same rule for a live connection: what the server says it is connected to. */
export function assertDisposableDatabaseName(name: string | null | undefined) {
  if (!name || !TEST_DB.test(name)) {
    throw new Error("Refusing to delete rows: the connected database is not a montra_test… database");
  }
}
