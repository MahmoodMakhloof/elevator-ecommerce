import { ClientItemsController } from './client-items.controller';

describe('ClientItemsController.findAll — page size is bounded', () => {
  const service = { findAll: jest.fn().mockResolvedValue({ items: [] }) };
  const controller = new ClientItemsController(service as any);
  const lastCall = () => service.findAll.mock.calls.at(-1)[0];

  beforeEach(() => service.findAll.mockClear());

  it('defaults to page 1, limit 20', async () => {
    await controller.findAll();
    expect(lastCall()).toMatchObject({ page: 1, limit: 20 });
  });

  it('caps the limit at 50 (each item runs a pricing query)', async () => {
    await controller.findAll(undefined, undefined, '1', '2000');
    expect(lastCall().limit).toBe(50);
  });

  it('floors limit and page at 1', async () => {
    await controller.findAll(undefined, undefined, '-3', '0');
    expect(lastCall()).toMatchObject({ page: 1, limit: 1 });
  });

  it('falls back on NaN input', async () => {
    await controller.findAll(undefined, undefined, 'abc', 'xyz');
    expect(lastCall()).toMatchObject({ page: 1, limit: 20 });
  });

  it('defaults to the recommended order; only "newest" opts out', async () => {
    await controller.findAll();
    expect(lastCall()).toMatchObject({ sort: 'recommended', inStock: false });

    await controller.findAll(undefined, undefined, undefined, undefined, undefined, undefined, undefined, 'newest');
    expect(lastCall().sort).toBe('newest');

    await controller.findAll(undefined, undefined, undefined, undefined, undefined, undefined, undefined, 'price');
    expect(lastCall().sort).toBe('recommended');
  });

  it('inStock is only honoured as the literal "true"', async () => {
    await controller.findAll(undefined, undefined, undefined, undefined, undefined, undefined, 'true');
    expect(lastCall().inStock).toBe(true);

    await controller.findAll(undefined, undefined, undefined, undefined, undefined, undefined, '1');
    expect(lastCall().inStock).toBe(false);
  });

  it('passes the signed-in user and ids through, and marks personalized responses private', async () => {
    const headers: Record<string, string> = {};
    const res = { setHeader: (k: string, v: string) => (headers[k] = v) };
    const u = undefined;
    await controller.findAll(u, u, u, u, u, u, u, u, 'a,b,a', 'pro-1', res as any);
    expect(service.findAll.mock.calls.at(-1)[1]).toBe('pro-1');
    expect(lastCall().ids).toEqual(['a', 'b']);
    expect(headers).toEqual({ Vary: 'Authorization, Cookie', 'Cache-Control': 'private, no-store' });

    const anon: Record<string, string> = {};
    await controller.findAll(u, u, u, u, u, u, u, u, u, u, { setHeader: (k: string, v: string) => (anon[k] = v) } as any);
    expect(anon).toEqual({ Vary: 'Authorization, Cookie' });
  });
});
