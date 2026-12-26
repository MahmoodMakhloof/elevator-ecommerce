import { ClientItemsController } from './client-items.controller';

describe('ClientItemsController.findAll — page size is bounded', () => {
  const service = { findAll: jest.fn().mockResolvedValue({ items: [] }) };
  const controller = new ClientItemsController(service as any, {} as any);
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

describe('ClientItemsController — shelves and near products', () => {
  const service = { findAll: jest.fn().mockResolvedValue({ items: [] }), findSimilar: jest.fn().mockResolvedValue([]) };
  const shelves = { all: jest.fn().mockResolvedValue([]), shelf: jest.fn() };
  const controller = new ClientItemsController(service as any, shelves as any);

  it('passes the choices of a shelf on, and none when none is made', async () => {
    const none = Array(11).fill(undefined) as [];
    await controller.findAll(...none, 'italian,10-hp');
    expect(service.findAll.mock.calls.at(-1)[0].facets).toEqual(['italian', '10-hp']);
    await controller.findAll();
    expect(service.findAll.mock.calls.at(-1)[0].facets).toBeUndefined();
  });

  it('answers 404 for a shelf that is not there', async () => {
    shelves.shelf.mockResolvedValue(null);
    await expect(controller.shelf('nothing')).rejects.toThrow('Shelf not found');
  });

  it('bounds how many near products one request prices', async () => {
    await controller.similar('i1', '500');
    expect(service.findSimilar).toHaveBeenCalledWith('i1', 12, undefined);
    await controller.similar('i1');
    expect(service.findSimilar).toHaveBeenLastCalledWith('i1', 8, undefined);
  });
});
