import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';

const hostFor = (json: jest.Mock) => {
  const status = jest.fn().mockReturnValue({ json });
  return {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ method: 'POST', url: '/api/v1/orders' }),
    }),
    _status: status,
  } as any;
};

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;
  let json: jest.Mock;
  let host: any;

  beforeEach(() => {
    filter = new AllExceptionsFilter();
    json = jest.fn();
    host = hostFor(json);
  });

  it('keeps the machine-readable detail a hand-written exception carries', () => {
    // Without this the storefront only ever saw a string, so it could not tell
    // an out-of-stock rejection from any other 400, nor which line was short.
    filter.catch(
      new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        code: 'INSUFFICIENT_STOCK',
        message: 'عذراً، «حذاء دليل» غير متوفر في المخزون حالياً.',
        unavailableItems: [{ itemId: 'i1', available: 0, requested: 1 }],
      }),
      host,
    );

    expect(host._status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        error: 'Bad Request',
        code: 'INSUFFICIENT_STOCK',
        message: 'عذراً، «حذاء دليل» غير متوفر في المخزون حالياً.',
        unavailableItems: [{ itemId: 'i1', available: 0, requested: 1 }],
        path: '/api/v1/orders',
      }),
    );
  });

  it('still returns the plain envelope for a string exception', () => {
    filter.catch(new NotFoundException('Order not found'), host);

    expect(host._status).toHaveBeenCalledWith(404);
    const body = json.mock.calls[0][0];
    expect(body).toMatchObject({
      statusCode: 404,
      message: 'Order not found',
    });
    expect(Object.keys(body).sort()).toEqual([
      'error',
      'message',
      'path',
      'statusCode',
      'timestamp',
    ]);
  });

  it('never lets an exception body override the response envelope', () => {
    filter.catch(
      new BadRequestException({
        statusCode: 200,
        message: 'nope',
        path: '/somewhere-else',
      }),
      host,
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400, path: '/api/v1/orders' }),
    );
  });

  it('hides unexpected error detail in production', () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const prodFilter = new AllExceptionsFilter();

    prodFilter.catch(new Error('connection string leaked'), host);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        message: 'Internal server error',
      }),
    );
    process.env.NODE_ENV = previous;
  });
});
