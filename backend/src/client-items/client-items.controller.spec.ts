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
});
