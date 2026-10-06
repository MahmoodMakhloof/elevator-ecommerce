import { test } from "node:test";
import assert from "node:assert/strict";
import { THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from "../theme-constants";

function run(stored: string | null, prefersDark: boolean, throws = false) {
  const classes = new Set<string>();
  const ctx = {
    localStorage: { getItem: () => { if (throws) throw new Error("blocked"); return stored; } },
    matchMedia: () => ({ matches: prefersDark }),
    document: { documentElement: { classList: { add: (c: string) => classes.add(c) } } },
  };
  new Function("localStorage", "matchMedia", "document", THEME_INIT_SCRIPT)(
    ctx.localStorage, ctx.matchMedia, ctx.document,
  );
  return classes.has("dark");
}

test("storage key is admin-scoped", () => {
  assert.equal(THEME_STORAGE_KEY, "montra-admin-theme");
});

test("saved choice wins over the system", () => {
  assert.equal(run("dark", false), true);
  assert.equal(run("light", true), false);
});

test("no saved choice follows the system", () => {
  assert.equal(run(null, true), true);
  assert.equal(run(null, false), false);
});

test("blocked storage never throws and stays light", () => {
  assert.equal(run(null, false, true), false);
});
