import { GoneException, HttpException, NotFoundException } from '@nestjs/common';
import { RequestTrackService } from './request-track.service';
import { issueTrackLink } from './request-track-link';

process.env.JWT_SECRET = 'spec-secret-spec-secret-spec-secret-1234';

const R = '3f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b13';
const NOW = new Date('2026-12-10T12:00:00Z');
const HOUR = 3_600_000;
const who = { ip: '203.0.113.9' };

function build(over: { user?: Record<string, unknown>; request?: boolean; offerRequestId?: string | null } = {}) {
  const prisma: any = {
    partRequest: {
      findUnique: jest.fn(async () =>
        over.request === false ? null : { id: R, userId: 'u-shadow', user: { isActive: true, anonymizedAt: null, isShadow: true, claimedAt: null, ...over.user } },
      ),
    },
    partOffer: { findUnique: jest.fn(async () => (over.offerRequestId === null ? null : { requestId: over.offerRequestId ?? R })) },
  };
  const market: any = {
    getMyRequest: jest.fn(async () => ({ id: R, userId: 'u-shadow', title: 'كارتة', offers: [{ id: 'o1', contact: null, contacted: false }] })),
    revealContact: jest.fn(async () => ({ phone: '+201000000000' })),
  };
  return { svc: new RequestTrackService(prisma, market), prisma, market };
}
const token = (ttl = 72 * HOUR, id = R) => issueTrackLink(id, ttl, NOW.getTime());
const rej = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as HttpException;
  }
  throw new Error('expected a rejection');
};
const code = (e: HttpException) => (e.getResponse() as { code?: string }).code;

describe('request tracking page', () => {
  it('shows the customer view of THEIR request through the same service call, without their account id', async () => {
    const { svc, market } = build();
    const out: any = await svc.view(token(), who, NOW);
    expect(market.getMyRequest).toHaveBeenCalledWith('u-shadow', R, NOW);
    expect(out.request.userId).toBeUndefined();
    expect(out.request.offers[0].contact).toBeNull();
    expect(out.link.claimable).toBe(true);
    expect(typeof out.link.expiresAt).toBe('string');
  });

  it('a claimed account is not offered the claim again', async () => {
    const { svc } = build({ user: { isShadow: true, claimedAt: new Date('2026-12-09') } });
    expect(((await svc.view(token(), who, NOW)) as any).link.claimable).toBe(false);
  });

  it('forged or other-purpose tokens are 404, expired ones 410, and nothing is read for them', async () => {
    const { svc, prisma, market } = build();
    const good = token();
    const forged = good.slice(0, -2) + (good.endsWith('AA') ? 'BB' : 'AA');
    expect(code(await rej(svc.view(forged, who, NOW)))).toBe('LINK_INVALID');
    expect(code(await rej(svc.view('garbage', who, NOW)))).toBe('LINK_INVALID');
    const e = await rej(svc.view(token(HOUR), who, new Date(NOW.getTime() + 2 * HOUR)));
    expect(e).toBeInstanceOf(GoneException);
    expect(code(e)).toBe('LINK_EXPIRED');
    expect(prisma.partRequest.findUnique).not.toHaveBeenCalled();
    expect(market.getMyRequest).not.toHaveBeenCalled();
  });

  it('a deleted request or a disabled / anonymised customer stops the link', async () => {
    expect(await rej(build({ request: false }).svc.view(token(), who, NOW))).toBeInstanceOf(NotFoundException);
    expect(await rej(build({ user: { isActive: false } }).svc.view(token(), who, NOW))).toBeInstanceOf(GoneException);
    expect(await rej(build({ user: { anonymizedAt: new Date() } }).svc.view(token(), who, NOW))).toBeInstanceOf(GoneException);
  });

  it('contact is revealed only by the explicit call, for an offer of THIS request, as the customer', async () => {
    const { svc, market } = build();
    const out = await svc.reveal(token(), 'offer-1', who, NOW);
    expect(out).toEqual({ phone: '+201000000000' });
    expect(market.revealContact).toHaveBeenCalledWith('u-shadow', 'offer-1');
  });

  it('refuses another request\'s offer or an unknown one, without revealing anything', async () => {
    const other = build({ offerRequestId: '9f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b13' });
    expect(code(await rej(other.svc.reveal(token(), 'offer-x', who, NOW)))).toBe('OFFER_NOT_FOUND');
    expect(other.market.revealContact).not.toHaveBeenCalled();
    const none = build({ offerRequestId: null });
    expect(code(await rej(none.svc.reveal(token(), 'offer-x', who, NOW)))).toBe('OFFER_NOT_FOUND');
    expect(none.market.revealContact).not.toHaveBeenCalled();
  });

  it('rate-limits one ip on one link', async () => {
    const { svc } = build();
    const t = token();
    for (let i = 0; i < 60; i++) await svc.view(t, who, NOW);
    const e = await rej(svc.view(t, who, NOW));
    expect(e.getStatus()).toBe(429);
  });
});
