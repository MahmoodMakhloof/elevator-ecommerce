import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canReply, isSupportCategory, matchesTicketSearch, mergeThread, parseAttachments, serializeAttachments } from '../support'

const msg = (id: string, createdAt: string, extra: Record<string, unknown> = {}) =>
  ({
    id,
    ticketId: 't1',
    authorUserId: 'u1',
    authorRole: 'TRADER',
    authorName: null,
    isMine: true,
    body: id,
    createdAt,
    ticketStatus: 'OPEN',
    ...extra,
  }) as never

test('categories are stable codes', () => {
  assert.equal(isSupportCategory('orders'), true)
  assert.equal(isSupportCategory('طلبات'), false)
  assert.equal(isSupportCategory(undefined), false)
})

test('closed tickets refuse replies', () => {
  assert.equal(canReply('CLOSED'), false)
  for (const s of ['OPEN', 'PENDING', 'RESOLVED']) assert.equal(canReply(s), true)
})

test('ticket search looks at subject and description', () => {
  const ticket = { title: 'Invoice question', message: 'Where is my payout?' }
  assert.equal(matchesTicketSearch(ticket, 'invoice'), true)
  assert.equal(matchesTicketSearch(ticket, 'PAYOUT'), true)
  assert.equal(matchesTicketSearch(ticket, 'cabin'), false)
})

test('merging a polled thread keeps unconfirmed local messages last', () => {
  const server = [msg('b', '2026-09-02T00:00:00Z'), msg('a', '2026-09-01T00:00:00Z')]
  const local = [
    msg('a', '2026-09-01T00:00:00Z'),
    msg('local-1', '2026-09-03T00:00:00Z', { pending: true }),
    msg('local-2', '2026-09-03T00:00:01Z', { failed: true }),
  ]
  const merged = mergeThread(server, local)
  assert.deepEqual(
    merged.map((m: { id: string }) => m.id),
    ['a', 'b', 'local-1', 'local-2'],
  )
})

test('attachments: JSON array, legacy single URL, junk', () => {
  assert.deepEqual(parseAttachments('["https://a/1.jpg","/uploads/2.png"]'), ['https://a/1.jpg', '/uploads/2.png'])
  assert.deepEqual(parseAttachments('https://a/1.jpg'), ['https://a/1.jpg'])
  assert.deepEqual(parseAttachments('/uploads/x.jpg'), ['/uploads/x.jpg'])
  assert.deepEqual(parseAttachments('hello'), [])
  assert.deepEqual(parseAttachments(null), [])
  assert.deepEqual(parseAttachments('[1,"/u/a.jpg"]'), ['/u/a.jpg'])
  assert.equal(serializeAttachments([]), undefined)
  assert.equal(serializeAttachments(['/u/a.jpg', '']), '["/u/a.jpg"]')
})
