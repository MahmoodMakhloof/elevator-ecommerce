import { PilotGuard } from './pilot.guard';

function ctx(section: string | undefined, body: Record<string, unknown> = {}) {
  const reflector = { getAllAndOverride: () => section } as any;
  const context = {
    getType: () => 'http',
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => ({ body, headers: {}, user: { locale: 'en' } }) }),
  } as any;
  return { reflector, context };
}

describe('PilotGuard', () => {
  it('ignores endpoints without a section', async () => {
    const assertOpen = jest.fn();
    const { reflector, context } = ctx(undefined);
    await expect(new PilotGuard(reflector, { assertOpen } as any).canActivate(context)).resolves.toBe(true);
    expect(assertOpen).not.toHaveBeenCalled();
  });

  it('checks the section and the place from the body', async () => {
    const assertOpen = jest.fn(async () => undefined);
    const { reflector, context } = ctx('market', { countryCode: ' eg ', regionId: 'r1' });
    await expect(new PilotGuard(reflector, { assertOpen } as any).canActivate(context)).resolves.toBe(true);
    expect(assertOpen).toHaveBeenCalledWith('market', { countryCode: 'eg', regionId: 'r1' }, 'en');
  });

  it('lets the refusal through', async () => {
    const assertOpen = jest.fn(async () => {
      throw new Error('closed');
    });
    const { reflector, context } = ctx('used');
    await expect(new PilotGuard(reflector, { assertOpen } as any).canActivate(context)).rejects.toThrow('closed');
  });
});
