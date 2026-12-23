import { test } from 'node:test'
import assert from 'node:assert/strict'
import { interpolate } from '../i18n/interpolate'
import { counted, hasNoun } from '../i18n/nouns'
import { messages } from '../i18n/messages'

test('an Arabic noun agrees with the number before it', () => {
  const say = (n: number) => interpolate('{n#صنف}', { n })
  assert.deepEqual([0, 1, 2, 3, 10, 11, 99, 100, 103].map(say), [
    '0 صنف',
    'صنف واحد',
    'صنفان',
    '3 أصناف',
    '10 أصناف',
    '11 صنفًا',
    '99 صنفًا',
    '100 صنف',
    '103 أصناف',
  ])
})

test('the dual changes after a preposition or as an object', () => {
  assert.equal(interpolate('إضافة {n#صنف:gen}', { n: 2 }), 'إضافة صنفين')
  assert.equal(interpolate('مجاني: {n#عرض جديد:gen}', { n: 2 }), 'مجاني: عرضين جديدين')
  assert.equal(interpolate('إضافة {n#صنف:gen}', { n: 5 }), 'إضافة 5 أصناف')
})

test('a number that is already formatted, and English', () => {
  assert.equal(counted('منتج', '1,250'), '1,250 منتجًا')
  assert.equal(interpolate('{n#item}, {m#new product}', { n: 1, m: '1,250' }), '1 item, 1,250 new products')
  assert.equal(interpolate('{n#item}', {}), '{n#item}')
})

test('every noun the Arabic messages use has its forms', () => {
  const used: string[] = []
  const walk = (v: unknown) => {
    if (typeof v === 'string') for (const m of v.matchAll(/\{\w+#([^{}]+)\}/g)) used.push(m[1])
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  walk(messages.ar)
  assert.ok(used.length > 15)
  assert.deepEqual(used.filter((noun) => !hasNoun(noun)), [])
})
