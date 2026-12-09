import { HttpException } from '@nestjs/common';
import { TraderLinkService } from './trader-link.service';
import { issueTraderLink } from './trader-link';
import { resetMarketSettingsCache } from './market-settings';

process.env.JWT_SECRET = 'spec-secret-spec-secret-spec-secret-1234';

const D = '3f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b13';
const NOW = new Date('2026-12-10T12:00:00Z');
const HOUR = 3_600_000;
const SETTINGS_ROWS: Array<{ key: string; value: string }> = [];

function build(over: {
  request?: Partial<{ status: string; expiresAt: Date; hiddenAt: Date | null }>;
  offer?: { createdAt: Date; source?: string } | null;
  declinedAt?: Date | null;
  used?: number;
  trader?: Record<string, unknown>;
  settings?: Record<string, string>;
  submit?: () => unknown;
} = {}) {
  resetMarketSettingsCache();
  const rows = Object.entries(over.settings ?? {}).map(([key, value]) => ({ key, value }));
  const prisma: any = {
    systemSetting: { findMany: jest.fn(async () => (rows.length ? rows : SETTINGS_ROWS)) },
    partRequestDispatch: {
      findUnique: jest.fn(async () => ({
        id: D,
        requestId: 'req-1',
        traderId: 'tr-1',
        declinedAt: over.declinedAt ?? null,
        request: { status: 'OPEN', expiresAt: new Date(NOW.getTime() + 48 * HOUR), hiddenAt: null, ...over.request },
        trader: {
          companyName: 'Nour Lifts',
          isActive: true,
          lightAt: new Date('2026-12-01'),
          marketMutedAt: null,
          marketMutedUntil: null,
          anonymizedAt: null,
          user: { name: 'Nour', isActive: true, anonymizedAt: null },
          ...over.trader,
        },
      })),
    },
    partOffer: { findUnique: jest.fn(async () => over.offer ?? null) },
    traderLinkUse: { count: jest.fn(async () => over.used ?? 0), create: jest.fn(async () => ({})) },
  };
  const market: any = {
    traderGetRequest: jest.fn(async () => ({ id: 'req-1', title: 'كارتة', batchSiblings: [{ id: 'other' }], batchSize: 2, requester: { proType: null }, myOffer: null })),
    submitOffer: jest.fn(over.submit ?? (async () => ({ id: 'offer-1' }))),
    declineRequest: jest.fn(async () => ({ declined: true, reason: null })),
  };
  return { svc: new TraderLinkService(prisma, market), prisma, market };
}

const token = (ttl = 72 * HOUR, id = D) => issueTraderLink(id, ttl, NOW.getTime());
const who = { ip: '203.0.113.9', userAgent: 'jest' };
const actions = (prisma: any) => prisma.traderLinkUse.create.mock.calls.map((c: any[]) => c[0].data.action);
const rej = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as HttpException;
  }
  throw new Error('expected a rejection');
};
const body = (e: HttpException) => e.getResponse() as { code?: string };

describe('trader link service', () => {
  it('shows the request like the app does, stamps nothing itself and audits the VIEW', async () => {
    const { svc, market, prisma } = build();
    const out: any = await svc.view(token(), who, NOW);
    expect(market.traderGetRequest).toHaveBeenCalledWith('tr-1', 'req-1', NOW);
    expect(out.link.status).toBe('READY');
    expect(out.link.repliesLeft).toBe(3);
    // One request only: the batch's other items are not exposed.
    expect(out.request.batchSiblings).toBeUndefined();
    expect(out.request.batchSize).toBeUndefined();
    expect(out.trader).toEqual({ name: 'Nour Lifts', light: true });
    expect(out.appUrl).toMatch(/^https:\/\//);
    expect(actions(prisma)).toEqual(['VIEW']);
    // Leak check: neither the token nor the caller's address is echoed or stored raw.
    const stored = JSON.stringify(prisma.traderLinkUse.create.mock.calls);
    expect(stored.includes('203.0.113.9')).toBe(false);
    expect(stored.includes(token())).toBe(false);
    expect(JSON.stringify(out).includes('203.0.113.9')).toBe(false);
  });

  it('an offer Montra entered for the trader (concierge) shows as done, and the link cannot change it', async () => {
    const { svc, market, prisma } = build({ offer: { createdAt: new Date(NOW.getTime() - 5 * 60_000), source: 'CONCIERGE' } });
    const out: any = await svc.view(token(), who, NOW);
    expect(out.link.status).toBe('DONE');
    expect(out.link.editUntil).toBeNull();
    const e = await rej(svc.offer(token(), { options: [{ label: '', price: 100 }] } as never, who, NOW));
    expect(e.getStatus()).toBe(409);
    expect(body(e).code).toBe('LINK_USED');
    expect(market.submitOffer).not.toHaveBeenCalled();
    expect(actions(prisma)).toEqual(['VIEW', 'DENIED_USED']);
  });

  it('the trader’s own recent offer stays editable inside the window', async () => {
    const { svc } = build({ offer: { createdAt: new Date(NOW.getTime() - 5 * 60_000), source: 'TRADER' }, used: 1 });
    const out: any = await svc.view(token(), who, NOW);
    expect(out.link.status).toBe('EDITABLE');
  });

  it('forged, tampered and unknown tokens are a 404 that says nothing', async () => {
    const { svc, prisma } = build();
    const good = token();
    const tampered = good.slice(0, -1) + (good.endsWith('A') ? 'B' : 'A');
    for (const bad of [tampered, 'garbage', `${D.replace(/-/g, '')}.zzzzzz.${'A'.repeat(22)}`]) {
      const e = await rej(svc.view(bad, who, NOW));
      expect(e.getStatus()).toBe(404);
      expect(body(e).code).toBe('LINK_INVALID');
    }
    // Nothing is written for an unauthenticated token (no row to attach it to).
    expect(prisma.traderLinkUse.create).not.toHaveBeenCalled();
  });

  it('an expired token is 410 LINK_EXPIRED', async () => {
    const { svc } = build();
    const e = await rej(svc.view(token(HOUR), who, new Date(NOW.getTime() + 2 * HOUR)));
    expect(e.getStatus()).toBe(410);
    expect(body(e).code).toBe('LINK_EXPIRED');
  });

  it('a closed or expired request kills the link (410) and the attempt is audited', async () => {
    for (const request of [{ status: 'CLOSED' }, { status: 'OPEN', expiresAt: new Date(NOW.getTime() - 1000) }, { hiddenAt: new Date() }]) {
      const { svc, prisma, market } = build({ request });
      const e = await rej(svc.offer(token(), { options: [{ label: '', price: 100 }] } as never, who, NOW));
      expect(e.getStatus()).toBe(410);
      expect(body(e).code).toBe('LINK_CLOSED');
      expect(market.submitOffer).not.toHaveBeenCalled();
      expect(actions(prisma)).toEqual(['DENIED_CLOSED']);
    }
  });

  it('sends the offer through the same submitOffer, never with files, and audits OFFER', async () => {
    const { svc, market, prisma } = build();
    const dto: any = { options: [{ label: '', price: 1200 }], deliveryDays: 2, attachments: ['https://evil/x.pdf'] };
    const out: any = await svc.offer(token(), dto, who, NOW);
    expect(market.submitOffer).toHaveBeenCalledTimes(1);
    const [traderId, requestId, sent] = market.submitOffer.mock.calls[0];
    expect([traderId, requestId]).toEqual(['tr-1', 'req-1']);
    expect(sent.attachments).toBeUndefined();
    expect(sent.deliveryDays).toBe(2);
    expect(actions(prisma)).toEqual(['OFFER']);
    // The link then only edits, inside the window.
    expect(out.link.status).toBe('EDITABLE');
    expect(out.link.repliesLeft).toBe(2);
  });

  it('edits inside the window (EDIT) and dies after it', async () => {
    const sentAt = new Date(NOW.getTime() - 30 * 60_000);
    const a = build({ offer: { createdAt: sentAt }, used: 1 });
    await a.svc.offer(token(), { options: [{ label: '', price: 1100 }] } as never, who, NOW);
    expect(actions(a.prisma)).toEqual(['EDIT']);

    const late = new Date(NOW.getTime() + 2 * HOUR);
    const b = build({ offer: { createdAt: sentAt }, used: 1 });
    const e = await rej(b.svc.offer(token(), { options: [{ label: '', price: 1 }] } as never, who, late));
    expect(e.getStatus()).toBe(409);
    expect(body(e).code).toBe('LINK_USED');
    expect(b.market.submitOffer).not.toHaveBeenCalled();
    expect(actions(b.prisma)).toEqual(['DENIED_USED']);
  });

  it('a zero edit window means send once; replay is refused', async () => {
    const { svc, market } = build({ offer: { createdAt: new Date(NOW.getTime() - 1000) }, used: 1, settings: { 'market.traderLinkEditWindowMinutes': '0' } });
    const e = await rej(svc.offer(token(), { options: [{ label: '', price: 5 }] } as never, who, NOW));
    expect(body(e).code).toBe('LINK_USED');
    expect(market.submitOffer).not.toHaveBeenCalled();
  });

  it('stops at the reply budget even inside the edit window', async () => {
    const { svc, market } = build({ offer: { createdAt: new Date(NOW.getTime() - 60_000) }, used: 3 });
    const e = await rej(svc.offer(token(), { options: [{ label: '', price: 5 }] } as never, who, NOW));
    expect(body(e).code).toBe('LINK_USED');
    expect(market.submitOffer).not.toHaveBeenCalled();
  });

  it('a link made for one dispatch cannot answer another request', async () => {
    const { svc, prisma, market } = build();
    await svc.offer(token(), { options: [{ label: '', price: 9 }] } as never, who, NOW);
    // The request and trader come from the database row of the signed dispatch, not from the caller.
    expect(prisma.partRequestDispatch.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: D } }));
    expect(market.submitOffer.mock.calls[0].slice(0, 2)).toEqual(['tr-1', 'req-1']);
  });

  it('quota exceeded (402) reaches the page untouched and is audited', async () => {
    const quota = new HttpException({ statusCode: 402, code: 'OFFER_QUOTA_EXCEEDED', message: 'quota' }, 402);
    const { svc, prisma } = build({ submit: async () => { throw quota; } });
    const e = await rej(svc.offer(token(), { options: [{ label: '', price: 9 }] } as never, who, NOW));
    expect(e.getStatus()).toBe(402);
    expect(body(e).code).toBe('OFFER_QUOTA_EXCEEDED');
    expect(actions(prisma)).toEqual(['DENIED_QUOTA']);
  });

  it('declines with the existing reasons, once, and an offer already sent cannot be declined', async () => {
    const a = build();
    const out: any = await a.svc.decline(token(), { reason: 'OUT_OF_STOCK' } as never, who, NOW);
    expect(a.market.declineRequest).toHaveBeenCalledWith('tr-1', 'req-1', NOW, { reason: 'OUT_OF_STOCK' });
    expect(actions(a.prisma)).toEqual(['DECLINE']);
    expect(out.link.answered).toBe('DECLINE');

    const b = build({ offer: { createdAt: NOW }, used: 1 });
    const e = await rej(b.svc.decline(token(), {} as never, who, NOW));
    expect(body(e).code).toBe('LINK_USED');
    expect(b.market.declineRequest).not.toHaveBeenCalled();
  });

  it('a removed or disabled trader makes the link dead', async () => {
    for (const trader of [{ isActive: false }, { anonymizedAt: new Date() }, { user: { name: 'x', isActive: false, anonymizedAt: null } }]) {
      const { svc } = build({ trader });
      const e = await rej(svc.view(token(), who, NOW));
      expect(e.getStatus()).toBe(404);
    }
  });

  it('rate limits one IP on one link (429) without touching the database', () => {
    const { svc, prisma } = build();
    const t = token();
    for (let i = 0; i < 40; i++) svc.rateLimit(t, '198.51.100.7', NOW.getTime());
    let status = 0;
    try {
      svc.rateLimit(t, '198.51.100.7', NOW.getTime());
    } catch (e) {
      status = (e as HttpException).getStatus();
    }
    expect(status).toBe(429);
    // Another address, or the same one a minute later, is fine.
    svc.rateLimit(t, '198.51.100.8', NOW.getTime());
    svc.rateLimit(t, '198.51.100.7', NOW.getTime() + 61_000);
    expect(prisma.partRequestDispatch.findUnique).not.toHaveBeenCalled();
  });
  it('app link: resolves the request only for the trader the link was sent to', async () => {
    const { svc, prisma } = build();
    const t = issueTraderLink(D, 72 * HOUR); // real clock: resolveForTrader checks expiry against now
    await expect(svc.resolveForTrader(t, 'tr-1')).resolves.toEqual({ requestId: 'req-1' });
    const other = await rej(svc.resolveForTrader(t, 'tr-2'));
    expect(other.getStatus()).toBe(404);
    expect(body(other).code).toBe('LINK_INVALID');
    const bad = await rej(svc.resolveForTrader(t.slice(0, -2) + 'xx', 'tr-1'));
    expect(body(bad).code).toBe('LINK_INVALID');
    const old = await rej(svc.resolveForTrader(issueTraderLink(D, -HOUR), 'tr-1'));
    expect(old.getStatus()).toBe(410);
    expect(prisma.traderLinkUse.create).not.toHaveBeenCalled();
  });
});
