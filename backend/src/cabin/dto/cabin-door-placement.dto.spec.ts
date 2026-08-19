import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  CabinMarketQuoteDto,
  CreateStandardCabinDesignDto,
} from './cabin-standard-catalog.dto';

/**
 * The configurator is a drag-and-drop canvas, so what it sends is not tidy:
 * doors carry a height, and dragging one produces fractional millimetres.
 * Validation runs globally with `forbidNonWhitelisted: true`, so anything the
 * DTO fails to declare is a 400 the customer cannot do anything about.
 */
const quoteBody = (door: Record<string, unknown>) => ({
  widthMm: 1400,
  depthMm: 1100,
  heightMm: 2300,
  optionIds: ['3f1e4e2a-6a1e-4a4e-9b3a-2c9f9e0d1a2b'],
  doorPlacements: [door],
});

const validateBody = async (body: Record<string, unknown>) => {
  const dto = plainToInstance(CabinMarketQuoteDto, body);
  return validate(dto, { whitelist: true, forbidNonWhitelisted: true });
};

const messagesOf = (errors: any[]): string =>
  JSON.stringify(errors.map((e) => ({ p: e.property, c: e.constraints, ch: e.children })));

describe('CabinMarketQuoteDto — door placements', () => {
  it('accepts the door height the configurator draws', async () => {
    const errors = await validateBody(
      quoteBody({ wall: 'FRONT', offsetMm: 250, widthMm: 900, heightMm: 2070 }),
    );
    expect(messagesOf(errors)).not.toMatch(/heightMm/);
  });

  it('accepts a per-door style override', async () => {
    const errors = await validateBody(
      quoteBody({
        wall: 'FRONT',
        offsetMm: 250,
        widthMm: 900,
        doorStyleId: '3f1e4e2a-6a1e-4a4e-9b3a-2c9f9e0d1a2b',
      }),
    );
    expect(messagesOf(errors)).not.toMatch(/doorStyleId/);
  });

  it('accepts the fractional millimetres a drag produces', async () => {
    const errors = await validateBody(
      quoteBody({ wall: 'FRONT', offsetMm: 249.6203, widthMm: 900.4, heightMm: 2069.7 }),
    );
    expect(messagesOf(errors)).not.toMatch(/offsetMm|widthMm|heightMm/);
  });

  it('rounds fractional millimetres so nothing sub-millimetre is stored', async () => {
    const dto = plainToInstance(
      CabinMarketQuoteDto,
      quoteBody({ wall: 'FRONT', offsetMm: 249.6203, widthMm: 900.4, heightMm: 2069.7 }),
    );
    expect(dto.doorPlacements[0]).toMatchObject({ offsetMm: 250, widthMm: 900, heightMm: 2070 });
  });

  it('still rejects a genuinely unknown property', async () => {
    const errors = await validateBody(
      quoteBody({ wall: 'FRONT', offsetMm: 250, widthMm: 900, colour: 'red' }),
    );
    expect(messagesOf(errors)).toMatch(/colour/);
  });

  it('still rejects a negative offset', async () => {
    const errors = await validateBody(quoteBody({ wall: 'FRONT', offsetMm: -5, widthMm: 900 }));
    expect(messagesOf(errors)).toMatch(/offsetMm/);
  });

  it('still rejects a door with no width', async () => {
    const errors = await validateBody(quoteBody({ wall: 'FRONT', offsetMm: 250, widthMm: 0 }));
    expect(messagesOf(errors)).toMatch(/widthMm/);
  });
});

/**
 * "Continue to review" posts the same doors to a different endpoint, so the same
 * shape has to pass there too — a fix to one DTO that missed the other would
 * simply move the customer's dead end one screen later.
 */
describe('CreateStandardCabinDesignDto — door placements', () => {
  it('accepts the same door the configurator sends to the quote endpoint', async () => {
    const dto = plainToInstance(CreateStandardCabinDesignDto, {
      widthMm: 1400,
      depthMm: 1100,
      heightMm: 2300,
      optionIds: ['3f1e4e2a-6a1e-4a4e-9b3a-2c9f9e0d1a2b'],
      doorPlacements: [
        { wall: 'FRONT', offsetMm: 249.6203, widthMm: 900, heightMm: 2070 },
      ],
    });
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });

    expect(messagesOf(errors)).not.toMatch(/heightMm|offsetMm/);
    expect(dto.doorPlacements![0]).toMatchObject({ offsetMm: 250, heightMm: 2070 });
  });
});
