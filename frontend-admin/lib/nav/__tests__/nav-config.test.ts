import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  NAV_ITEMS, NAV_GROUPS, REDIRECT_STUBS, getNavItems, getSidebarGroups,
  isNavItemActive, findActiveItem, resolveBreadcrumbs, canRoleOpen, FINANCE_HOME,
} from "../nav-config";
import { parseStoredJSON } from "../storage";

const DASHBOARD = fileURLToPath(new URL("../../../app/dashboard", import.meta.url));

function staticRoutes(dir: string, base = "/dashboard"): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name.startsWith("[")) continue;
      out.push(...staticRoutes(full, `${base}/${name}`));
    } else if (name === "page.tsx") out.push(base);
  }
  return out;
}

test("hrefs and keys are unique", () => {
  const hrefs = NAV_ITEMS.map((i) => i.href);
  assert.equal(new Set(hrefs).size, hrefs.length, "duplicate href");
  const keys = NAV_ITEMS.map((i) => i.key);
  assert.equal(new Set(keys).size, keys.length, "duplicate key");
});

test("every static page is reachable from the nav or palette", () => {
  const reachable = new Set(NAV_ITEMS.map((i) => i.href.split("?")[0]));
  for (const route of staticRoutes(DASHBOARD)) {
    if (REDIRECT_STUBS.includes(route)) continue;
    assert.ok(reachable.has(route), `${route} is missing from nav-config`);
  }
});

test("every group has at least one sidebar item and every item has a known group", () => {
  const groupKeys = new Set(NAV_GROUPS.map((g) => g.key));
  for (const i of NAV_ITEMS) assert.ok(groupKeys.has(i.group), i.key);
  for (const { items } of getSidebarGroups(true)) assert.ok(items.length > 0);
});

test("superadmin-only destinations are hidden from ordinary admins everywhere", () => {
  const ordinary = getNavItems(false).map((i) => i.href);
  assert.ok(!ordinary.includes("/dashboard/admins"));
  assert.ok(!ordinary.includes("/dashboard/danger-zone"));
  const flat = getSidebarGroups(false).flatMap((g) => g.items.map((i) => i.href));
  assert.ok(!flat.includes("/dashboard/admins"));
  const sup = getNavItems(true).map((i) => i.href);
  assert.ok(sup.includes("/dashboard/admins") && sup.includes("/dashboard/danger-zone"));
});

test("active state picks the most specific match", () => {
  const items = getNavItems(true);
  const on = (p: string, s = "") => findActiveItem(p, s, items)?.key;
  assert.equal(on("/dashboard/cabin-orders/deposits"), "cabin-deposits");
  assert.equal(on("/dashboard/cabin-orders/abc-123"), "cabin-orders");
  assert.equal(on("/dashboard/orders/xyz"), "orders");
  assert.equal(on("/dashboard"), "overview");
  assert.equal(on("/dashboard/commissions/ledger"), "commission-ledger");
  assert.equal(on("/dashboard/settings", "?tab=pricing"), "settings");
  const cabinOrders = items.find((i) => i.key === "cabin-orders")!;
  assert.equal(isNavItemActive(cabinOrders, "/dashboard/cabin-orders/deposits", "", items), false);
});

test("breadcrumbs: group → page → detail", () => {
  assert.deepEqual(resolveBreadcrumbs("/dashboard/orders/abc"), [
    { label: "العمليات" },
    { label: "الطلبات", href: "/dashboard/orders" },
    { label: "تفاصيل" },
  ]);
  assert.deepEqual(resolveBreadcrumbs("/dashboard/items/abc/edit"), [
    { label: "الكتالوج" },
    { label: "الأصناف", href: "/dashboard/items" },
    { label: "تعديل" },
  ]);
  assert.deepEqual(resolveBreadcrumbs("/dashboard/items/new"), [
    { label: "الكتالوج" },
    { label: "الأصناف", href: "/dashboard/items" },
    { label: "صنف جديد" },
  ]);
  assert.deepEqual(resolveBreadcrumbs("/dashboard"), [{ label: "لوحة التحكم" }]);
  assert.deepEqual(resolveBreadcrumbs("/dashboard/settings", "?tab=pricing"), [
    { label: "النظام" },
    { label: "الإعدادات", href: "/dashboard/settings" },
    { label: "العمولات والتسعير" },
  ]);
});

test("corrupted or wrong-shaped storage falls back", () => {
  const isArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
  assert.deepEqual(parseStoredJSON("{not json", ["x"], isArr), ["x"]);
  assert.deepEqual(parseStoredJSON('{"a":1}', ["x"], isArr), ["x"]);
  assert.deepEqual(parseStoredJSON(null, [], isArr), []);
  assert.deepEqual(parseStoredJSON('["a"]', [], isArr), ["a"]);
});

test("FINANCE sees only finance-marked pages and lands on the withdrawals queue", () => {
  const fin = getNavItems(false, "FINANCE").map((i) => i.key);
  assert.ok(fin.includes("wallet-withdrawals") && fin.includes("wallets"));
  assert.ok(!fin.includes("overview") && !fin.includes("orders") && !fin.includes("admins"));
  assert.deepEqual(getSidebarGroups(false, "FINANCE").map((g) => g.group.key), ["finance", "system"]);
  assert.equal(canRoleOpen(FINANCE_HOME, "FINANCE"), true);
  assert.equal(canRoleOpen("/dashboard/wallet/some-user-id", "FINANCE"), true);
  assert.equal(canRoleOpen("/dashboard", "FINANCE"), false);
  assert.equal(canRoleOpen("/dashboard/orders/x", "FINANCE"), false);
  assert.equal(canRoleOpen("/dashboard/orders/x", "ADMIN"), true);
  // ADMIN keeps the full list (the default role).
  assert.equal(getNavItems(true).length, getNavItems(true, "ADMIN").length);
});

test("the withdrawals queue wins over the wallet detail route", () => {
  const items = getNavItems(true);
  assert.equal(findActiveItem("/dashboard/wallet/withdrawals", "", items)?.key, "wallet-withdrawals");
  assert.equal(findActiveItem("/dashboard/wallet/abc", "", items)?.key, "wallets");
});
