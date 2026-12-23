// Run: node --experimental-strip-types --test mobile/apps/business/src/features/trader/bulk/bulk-pricing.test.mjs
// (no test runner in mobile/; node:test, Node >= 22.6). Same rules as the portal's quick edit (frontend-trader/lib/quick-edit.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { adjustRows, bulkLines, catalogRows, changedRows, groupCatalog, isChanged, markSaved, mergeServerRows, rowError } from './bulkPricing.ts';

const mine = (itemId, price, stock, edit = {}) => ({ itemId, price, stock, editPrice: String(price), editStock: String(stock), ...edit });
const added = (itemId, editPrice = '', editStock = '') => ({ itemId, price: 0, stock: 0, editPrice, editStock, fromCatalog: true });

test('a catalog item left blank is neither changed nor sent', () => {
  assert.equal(isChanged(added('a')), false);
  assert.deepEqual(changedRows([added('a'), mine('b', 10, 2)]), []);
});

test('a catalog item goes out with both price and stock, zero stock included', () => {
  assert.deepEqual(changedRows([added('a', '150', '7'), added('b', '90', '0')]), [
    { itemId: 'a', supplierPrice: 150, stock: 7 },
    { itemId: 'b', supplierPrice: 90, stock: 0 },
  ]);
});

test('a half-filled row waits: blank is not zero', () => {
  assert.equal(rowError(added('a', '150', '')), 'noStock');
  assert.equal(rowError(added('a', '', '4')), 'noPrice');
  assert.equal(rowError(mine('b', 10, 2, { editStock: '' })), 'noStock');
  assert.deepEqual(changedRows([added('a', '150', ''), added('b', '', '4'), mine('c', 10, 2, { editStock: ' ' })]), []);
});

test('typed wrong is an error of its own', () => {
  assert.equal(rowError(added('a', '0', '4')), 'price');
  assert.equal(rowError(added('a', '10', '1.5')), 'stock');
  assert.equal(rowError(mine('b', 10, 2)), null);
});

test('a percentage moves my products only, from the typed price when there is one', () => {
  const rows = adjustRows([added('a'), added('b', '100', '1'), mine('c', 200, 3), mine('d', 50, 1, { editPrice: '80' }), mine('e', 10, 1)], new Set(['a', 'b', 'c', 'd']), 10);
  assert.deepEqual(rows.map((r) => r.editPrice), ['', '100', '220', '88', '10']);
});

const cat = [
  { id: 'i3', name: 'ج', categoryId: 'c2', categoryName: 'كروت' },
  { id: 'i1', name: 'ب', categoryId: 'c1', categoryName: 'أبواب' },
  { id: 'i2', name: 'أ', categoryId: 'c1', categoryName: 'أبواب' },
];

test('the catalog is grouped by category in name order, without what is on the screen', () => {
  const groups = groupCatalog(cat, new Set(['i1']), 'ar');
  assert.deepEqual(groups.map((g) => [g.name, g.items.map((i) => i.id)]), [['أبواب', ['i2']], ['كروت', ['i3']]]);
  assert.deepEqual(catalogRows(groups, new Set(['c2'])), [added('i3')]);
});

test('a reload keeps the items still to price and drops the ones that became products', () => {
  const rows = mergeServerRows([added('a', '5', ''), added('b', '9', '1'), mine('c', 1, 1)], [mine('b', 9, 1), mine('c', 2, 1)]);
  assert.deepEqual(rows.map((r) => [r.itemId, !!r.fromCatalog, r.editPrice]), [['a', true, '5'], ['b', false, '9'], ['c', false, '2']]);
  assert.deepEqual(mergeServerRows(null, [mine('c', 2, 1)]).length, 1);
});

test('a refresh keeps what is typed and not saved yet, and only that', () => {
  const rows = mergeServerRows([mine('a', 1, 1, { editPrice: '7' }), mine('b', 2, 2), added('c', '9', '')], [mine('a', 1, 4), mine('b', 3, 2), mine('c', 5, 6)]);
  assert.deepEqual(rows.map((r) => [r.itemId, r.price, r.editPrice, r.editStock]), [['a', 1, '7', '4'], ['b', 3, '3', '2'], ['c', 5, '9', '6']]);
  // Refused by the server, then the quiet refresh: the typed price is still there to correct.
  const sent = [mine('a', 1, 1, { editPrice: '900' })];
  const after = mergeServerRows(markSaved(sent, changedRows(sent), new Set(['a'])), [mine('a', 1, 1)]);
  assert.equal(after[0].editPrice, '900');
});

test('after a save the saved rows are products and a refused one keeps what was typed', () => {
  const rows = [added('a', '5', '2'), added('b', '9', '1'), added('c'), mine('d', 1, 1, { editPrice: '3' })];
  const next = markSaved(rows, changedRows(rows), new Set(['b']));
  assert.deepEqual(next.map((r) => [r.itemId, !!r.fromCatalog, r.price, r.editPrice, r.editStock]), [['a', false, 5, '5', '2'], ['b', true, 0, '9', '1'], ['c', true, 0, '', ''], ['d', false, 3, '3', '1']]);
  assert.deepEqual(changedRows(next).map((r) => r.itemId), ['b']);
});

test('titles show only while there are catalog items', () => {
  const plain = bulkLines([mine('a', 1, 1), mine('b', 1, 1)], () => '', 'منتجاتك');
  assert.deepEqual(plain.map((l) => [l.key, l.first, l.last]), [['a', true, false], ['b', false, true]]);
  const names = { x: 'أبواب', y: 'أبواب', z: 'كروت' };
  const mixed = bulkLines([added('x'), added('y'), added('z'), mine('a', 1, 1)], (id) => names[id] ?? '', 'منتجاتك');
  assert.deepEqual(mixed.map((l) => l.title ?? l.row.itemId), ['أبواب', 'x', 'y', 'كروت', 'z', 'منتجاتك', 'a']);
  assert.deepEqual(mixed.filter((l) => 'title' in l).map((l) => l.count), [2, 1, 1]);
});
