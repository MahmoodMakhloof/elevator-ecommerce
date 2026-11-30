import 'reflect-metadata';
import { dtoErrors, validateAs } from '../../../test/helpers/validate-dto';
import {
  AdminPartRequestQueryDto,
  CreatePartRequestDto,
  RateOfferDto,
  RegisterDeviceDto,
  SetServedCountriesDto,
  SubmitOfferDto,
  TraderInboxQueryDto,
} from './open-market.dto';

/** Request bodies of the open market, through the app's global ValidationPipe. */
describe('open-market DTOs', () => {
  describe('CreatePartRequestDto', () => {
    const ok = { title: 'ماكينة مونتناري 10 حصان', countryCode: 'EG' };

    it('accepts a minimal request and normalises country and text', async () => {
      const dto = await validateAs(CreatePartRequestDto, { ...ok, title: '  ماكينة مونتناري  ', countryCode: ' sa ', city: ' منوف ' });
      expect(dto.countryCode).toBe('SA');
      expect(dto.title).toBe('ماكينة مونتناري');
      expect(dto.city).toBe('منوف');
    });

    it('requires a delivery country as ISO2', async () => {
      expect(await dtoErrors(CreatePartRequestDto, { title: ok.title })).not.toEqual([]);
      for (const countryCode of ['EGY', 'E', '20', 'مصر', '']) {
        expect(await dtoErrors(CreatePartRequestDto, { ...ok, countryCode })).not.toEqual([]);
      }
    });

    it('limits photos, quantity and specs', async () => {
      expect(await dtoErrors(CreatePartRequestDto, { ...ok, images: Array(7).fill('https://x/y.jpg') })).not.toEqual([]);
      expect(await dtoErrors(CreatePartRequestDto, { ...ok, images: Array(6).fill('https://x/y.jpg') })).toEqual([]);
      expect(await dtoErrors(CreatePartRequestDto, { ...ok, quantity: 0 })).not.toEqual([]);
      expect(await dtoErrors(CreatePartRequestDto, { ...ok, specs: { horsepower: 10, speed: '1 m/s', agentOnly: true } })).toEqual([]);
      expect(await dtoErrors(CreatePartRequestDto, { ...ok, specs: { horsepower: -1 } })).not.toEqual([]);
      expect(await dtoErrors(CreatePartRequestDto, { ...ok, specs: { colour: 'red' } })).not.toEqual([]);
    });

    it('refuses unknown fields, a non-UUID region and an unknown source', async () => {
      expect(await dtoErrors(CreatePartRequestDto, { ...ok, userId: 'someone-else' })).not.toEqual([]);
      expect(await dtoErrors(CreatePartRequestDto, { ...ok, regionId: 'cairo' })).not.toEqual([]);
      expect(await dtoErrors(CreatePartRequestDto, { ...ok, source: 'SMS' })).not.toEqual([]);
    });
  });

  describe('SubmitOfferDto (price options)', () => {
    const opt = (price: unknown, label?: string) => ({ ...(label !== undefined ? { label } : {}), price });

    it('accepts one to five options, the first without a label', async () => {
      expect(await dtoErrors(SubmitOfferDto, { options: [opt(85000)] })).toEqual([]);
      expect(await dtoErrors(SubmitOfferDto, { options: [opt(85000), opt(99000, 'سرعتين'), opt(1, 'a'), opt(2, 'b'), opt(3, 'c')] })).toEqual([]);
    });

    it('refuses no options, six options, zero or negative prices and more than 3 decimals', async () => {
      expect(await dtoErrors(SubmitOfferDto, { options: [] })).not.toEqual([]);
      expect(await dtoErrors(SubmitOfferDto, {})).not.toEqual([]);
      expect(await dtoErrors(SubmitOfferDto, { options: Array.from({ length: 6 }, (_, i) => opt(i + 1)) })).not.toEqual([]);
      expect(await dtoErrors(SubmitOfferDto, { options: [opt(0)] })).not.toEqual([]);
      expect(await dtoErrors(SubmitOfferDto, { options: [opt(-10)] })).not.toEqual([]);
      expect(await dtoErrors(SubmitOfferDto, { options: [opt(1.2345)] })).not.toEqual([]);
      expect(await dtoErrors(SubmitOfferDto, { options: [opt(12.345)] })).toEqual([]); // KWD
    });

    it('refuses labels over 80 characters and unknown option fields', async () => {
      expect(await dtoErrors(SubmitOfferDto, { options: [opt(5, 'x'.repeat(81))] })).not.toEqual([]);
      expect(await dtoErrors(SubmitOfferDto, { options: [{ price: 5, currency: 'USD' }] })).not.toEqual([]);
    });

    it('checks warranty, delivery and validity', async () => {
      const base = { options: [opt(100)] };
      expect(await dtoErrors(SubmitOfferDto, { ...base, warrantyMonths: 12, deliveryDays: 0, isAgent: true, validUntil: '2026-12-02T10:00:00Z' })).toEqual([]);
      expect(await dtoErrors(SubmitOfferDto, { ...base, warrantyMonths: 121 })).not.toEqual([]);
      expect(await dtoErrors(SubmitOfferDto, { ...base, deliveryDays: 366 })).not.toEqual([]);
      expect(await dtoErrors(SubmitOfferDto, { ...base, validUntil: 'tomorrow' })).not.toEqual([]);
    });
  });

  describe('countries and devices', () => {
    it('takes upper-case ISO2 export countries only', async () => {
      expect(await dtoErrors(SetServedCountriesDto, { countryCodes: ['SA', 'LY'] })).toEqual([]);
      expect(await dtoErrors(SetServedCountriesDto, { countryCodes: [] })).toEqual([]);
      expect(await dtoErrors(SetServedCountriesDto, { countryCodes: ['sa'] })).not.toEqual([]);
      expect(await dtoErrors(SetServedCountriesDto, { countryCodes: Array(31).fill('SA') })).not.toEqual([]);
    });

    it('registers ios / android devices only', async () => {
      expect(await dtoErrors(RegisterDeviceDto, { token: 'ExponentPushToken[abc]', platform: 'ios' })).toEqual([]);
      expect(await dtoErrors(RegisterDeviceDto, { token: 'ExponentPushToken[abc]', platform: 'web' })).not.toEqual([]);
    });
  });

  describe('RateOfferDto', () => {
    it.each([1, 5])('accepts %s stars', async (rating) => {
      expect(await dtoErrors(RateOfferDto, { rating })).toEqual([]);
    });
    it.each([0, 6, 4.5])('refuses %s stars', async (rating) => {
      expect(await dtoErrors(RateOfferDto, { rating })).not.toEqual([]);
    });
  });

  describe('query DTOs', () => {
    it('reads noOffers=false as false (implicit conversion would make it true)', async () => {
      expect((await validateAs(AdminPartRequestQueryDto, { noOffers: 'false' }, 'query')).noOffers).toBe(false);
      expect((await validateAs(AdminPartRequestQueryDto, { noOffers: 'true' }, 'query')).noOffers).toBe(true);
    });

    it('converts paging and caps the page size', async () => {
      const q = await validateAs(TraderInboxQueryDto, { page: '2', limit: '50', tab: 'offered' }, 'query');
      expect(q).toMatchObject({ page: 2, limit: 50, tab: 'offered' });
      expect(await dtoErrors(TraderInboxQueryDto, { limit: '101' }, 'query')).not.toEqual([]);
      expect(await dtoErrors(TraderInboxQueryDto, { tab: 'all' }, 'query')).not.toEqual([]);
    });
  });
});
