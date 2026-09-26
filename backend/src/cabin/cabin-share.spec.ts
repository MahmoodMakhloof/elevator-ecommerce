import { newShareToken, toSharedDesignView } from './cabin-share';

it('makes 22-char url-safe unique tokens', () => {
  const a = newShareToken(), b = newShareToken();
  expect(a).toMatch(/^[A-Za-z0-9_-]{22}$/);
  expect(a).not.toBe(b);
});

it('strips owner, price, manufacturer and token from the shared view', () => {
  const view = toSharedDesignView({
    id: 'd1', userId: 'u1', user: { email: 'x' }, manufacturerId: 'm', estimatedPrice: 5, shareToken: 't', status: 'DRAFT',
    name: 'Lobby', elevatorType: 'PASSENGER', ratedLoadKg: 630, widthMm: 1100, depthMm: 1400, heightMm: 2300,
    doorPlacements: [], copPlacement: null, modelId: null, updatedAt: new Date('2026-09-27'),
    selections: [{ groupId: 'g', optionId: 'o', option: { id: 'o', code: 'C', name: 'N' } }],
  } as any);
  for (const k of ['userId', 'user', 'manufacturerId', 'estimatedPrice', 'shareToken', 'status', 'id']) expect(view).not.toHaveProperty(k);
  expect(view).toMatchObject({ name: 'Lobby', elevatorType: 'PASSENGER', widthMm: 1100, optionIds: ['o'] });
});
