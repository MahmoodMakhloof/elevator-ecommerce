import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  NAV_ITEMS, NAV_GROUPS, getNavItems, getSidebarGroups, tabsFor, entryKeyOf,
  isNavItemActive, findActiveItem, resolveBreadcrumbs, canRoleOpen, FINANCE_HOME,
} from "../nav-config";
import { LEGACY_REDIRECTS } from "../legacy-redirects";
import { waitingByPath, waitingInMenu } from "../waiting";
import { NEEDS_ACTION_SOURCES } from "../../dashboard/needs-action";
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
  const routes = staticRoutes(DASHBOARD);
  for (const route of routes) assert.ok(reachable.has(route), `${route} is missing from nav-config`);
  // And the other way round: no entry leads to a page that is not there.
  for (const i of NAV_ITEMS) {
    const path = i.href.split("?")[0];
    if (path !== "/dashboard/countries/EG") assert.ok(routes.includes(path), `${path} has no page`);
  }
});

test("removed pages send old links to a page that exists", () => {
  const routes = new Set([...staticRoutes(DASHBOARD), "/dashboard/countries/EG"]);
  for (const { from, to } of LEGACY_REDIRECTS) {
    assert.ok(!routes.has(from), `${from} still has a page`);
    assert.ok(routes.has(to.split("?")[0]), `${from} → ${to}`);
  }
});

test("a tab belongs to a menu entry of its own group, and both have a short name", () => {
  const byKey = new Map(NAV_ITEMS.map((i) => [i.key, i]));
  for (const i of NAV_ITEMS.filter((x) => x.placement === "tab")) {
    const entry = byKey.get(i.of ?? "");
    assert.equal(entry?.placement, "sidebar", i.key);
    assert.equal(entry?.group, i.group, i.key);
    assert.ok(i.tab && entry?.tab, `${i.key} / ${i.of} need a tab name`);
  }
});

test("the menu stays short: at most eight entries in a group, and the first pages in view", () => {
  for (const { group, items } of getSidebarGroups(true)) assert.ok(items.length <= 8, `${group.key}: ${items.length}`);
  assert.deepEqual(getSidebarGroups(true)[0].items.map((i) => i.key), ["overview", "approvals"]);
});

test("the tab bar shows a menu entry with the pages beside it, on those pages only", () => {
  const items = getNavItems(true);
  const keys = (p: string) => tabsFor(p, items).map((i) => i.key);
  assert.deepEqual(keys("/dashboard/orders"), ["orders", "fulfilment", "order-deposits"]);
  assert.deepEqual(keys("/dashboard/fulfilment"), ["orders", "fulfilment", "order-deposits"]);
  assert.deepEqual(keys("/dashboard/orders/some-id"), []);
  assert.deepEqual(keys("/dashboard/banners"), []);
  // FINANCE sees only the tabs it may open.
  assert.deepEqual(tabsFor("/dashboard/wallet", getNavItems(false, "FINANCE")).map((i) => i.key), ["wallets", "wallet-withdrawals"]);
});

test("what waits is counted on the tab, on its menu entry and on the folded group", () => {
  const waiting = waitingByPath([
    { href: "/dashboard/order-deposits", count: 2 },
    { href: "/dashboard/fulfilment?kind=needsSourcing", count: 1 },
    { href: "/dashboard/fulfilment?kind=deliveryFailed", count: 3 },
    { href: "/dashboard/support", count: 0 },
  ]);
  assert.deepEqual(waiting, { "/dashboard/order-deposits": 2, "/dashboard/fulfilment": 4 });
  const { byEntry, byGroup } = waitingInMenu(waiting, getNavItems(true));
  assert.deepEqual(byEntry, { orders: 6 });
  assert.deepEqual(byGroup, { store: 6 });
});

test("every queue of «تحتاج إجراء» has its page in the menu, so its count shows there", () => {
  const items = getNavItems(true).filter((i) => i.kind === "page" && i.placement !== "palette");
  for (const s of NEEDS_ACTION_SOURCES) assert.ok(items.some((i) => i.href === s.href.split("?")[0]), s.href);
  assert.equal(entryKeyOf(items.find((i) => i.key === "verifications")!), "providers");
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
    { label: "المتجر" },
    { label: "الطلبات", href: "/dashboard/orders" },
    { label: "تفاصيل" },
  ]);
  // A tab names its menu entry on the way.
  assert.deepEqual(resolveBreadcrumbs("/dashboard/order-deposits"), [
    { label: "المتجر" },
    { label: "الطلبات", href: "/dashboard/orders" },
    { label: "عربون طلبات الأصناف" },
  ]);
  assert.deepEqual(resolveBreadcrumbs("/dashboard/items/abc/edit"), [
    { label: "المتجر" },
    { label: "الأصناف", href: "/dashboard/items" },
    { label: "تعديل" },
  ]);
  assert.deepEqual(resolveBreadcrumbs("/dashboard/items/new"), [
    { label: "المتجر" },
    { label: "الأصناف", href: "/dashboard/items" },
    { label: "صنف جديد" },
  ]);
  assert.deepEqual(resolveBreadcrumbs("/dashboard"), [{ label: "لوحة التحكم" }]);
  assert.deepEqual(resolveBreadcrumbs("/dashboard/settings", "?tab=pricing"), [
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
