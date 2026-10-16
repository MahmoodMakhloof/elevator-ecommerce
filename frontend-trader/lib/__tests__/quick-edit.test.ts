import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addCatalog,
  chunk,
  evaluateRow,
  groupByCategory,
  rowsToSave,
  type QuickRow,
} from '../quick-edit'

const row = (itemId: string, over: Partial<QuickRow> = {}): QuickRow => ({
  itemId,
  name: itemId,
  secondary: '',
  images: null,
  categoryId: 'c1',
  categoryName: 'Doors',
  listing: null,
  ...over,
})
const listed = (itemId: string, price: number, stock: number, over: Partial<QuickRow> = {}) =>
  row(itemId, { listing: { id: `l-${itemId}`, price, stock, status: 'ACTIVE' }, ...over })

test('a catalog item with nothing typed is empty: not sold, not saved', () => {
  assert.deepEqual(
    { ...evaluateRow(row('a'), undefined) },
    { state: 'empty', priceText: '', stockText: '', price: null, stock: null, changed: false },
  )
})

test('price and stock make a ready row; Arabic digits and thousands separators are read', () => {
  for (const price of ['١٬٢٥٠', '1,250', '1250']) {
    const e = evaluateRow(row('a'), { price, stock: '٧' })
    assert.deepEqual([e.state, e.price, e.stock, e.changed], ['ready', 1250, 7, true], price)
  }
})

test('only one of price/stock is a warning: a price alone saves with stock 0, a stock alone is not saved', () => {
  const priceOnly = evaluateRow(row('a'), { price: '90' })
  assert.deepEqual([priceOnly.state, priceOnly.changed], ['noStock', true])
  const stockOnly = evaluateRow(row('a'), { stock: '5' })
  assert.deepEqual([stockOnly.state, stockOnly.changed], ['noPrice', false])
})

test('bad values are invalid: zero or negative price, fractional or negative stock, text', () => {
  for (const draft of [{ price: '0' }, { price: '-3' }, { price: 'abc' }, { price: '5', stock: '1.5' }, { price: '5', stock: '-1' }]) {
    assert.equal(evaluateRow(row('a'), draft).state, 'invalid', JSON.stringify(draft))
  }
})

test('a listing is unchanged until a value differs; erasing its price is "cleared", not saved', () => {
  const l = listed('a', 100, 4)
  assert.equal(evaluateRow(l, undefined).state, 'unchanged')
  assert.equal(evaluateRow(l, { price: '100', stock: '4' }).state, 'unchanged')
  assert.deepEqual([evaluateRow(l, { price: '120' }).state, evaluateRow(l, { price: '120' }).changed], ['ready', true])
  assert.equal(evaluateRow(l, { price: '' }).state, 'cleared')
  assert.equal(evaluateRow(l, { stock: '' }).state, 'noStock')
  // Erasing the stock of a listing that already has 0 changes nothing.
  assert.equal(evaluateRow(listed('b', 100, 0), { stock: '' }).state, 'unchanged')
})

test('rowsToSave sends changed rows with a price, in grid order; blank stock goes as null', () => {
  const rows = [listed('l1', 100, 4), row('n1'), row('n2'), row('n3'), listed('l2', 50, 1)]
  const save = rowsToSave(rows, {
    l1: { price: '110' },
    n1: { price: '20', stock: '3' },
    n2: { stock: '9' }, // no price: left out
    n3: { price: '15' }, // no stock: saved with null
    l2: { price: '' }, // cleared: left out
  })
  assert.deepEqual(save, [
    { itemId: 'l1', supplierPrice: 110, stock: 4 },
    { itemId: 'n1', supplierPrice: 20, stock: 3 },
    { itemId: 'n3', supplierPrice: 15, stock: null },
  ])
})

test('groupByCategory sorts categories and rows by name', () => {
  const groups = groupByCategory(
    [
      row('b', { categoryId: 'c2', categoryName: 'Ropes' }),
      row('z', { categoryId: 'c1', categoryName: 'Doors' }),
      row('a', { categoryId: 'c2', categoryName: 'Ropes' }),
      row('m', { categoryId: 'c1', categoryName: 'Doors' }),
    ],
    'en',
  )
  assert.deepEqual(
    groups.map((g) => [g.name, g.rows.map((r) => r.itemId)]),
    [
      ['Doors', ['m', 'z']],
      ['Ropes', ['a', 'b']],
    ],
  )
})

test('addCatalog adds all or chosen categories, never an item already in the grid', () => {
  const current = [listed('a', 10, 1), row('b')]
  const catalog = [
    row('a'),
    row('b'),
    row('c', { categoryId: 'c2' }),
    row('d', { categoryId: 'c3' }),
    row('c', { categoryId: 'c2' }),
  ]
  assert.deepEqual(addCatalog(current, catalog, null).map((r) => r.itemId), ['a', 'b', 'c', 'd'])
  assert.deepEqual(addCatalog(current, catalog, ['c3']).map((r) => r.itemId), ['a', 'b', 'd'])
  assert.equal(addCatalog(current, [row('a')], null), current)
})

test('chunk splits a big save into batches', () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]])
  assert.deepEqual(chunk([], 400), [])
})
