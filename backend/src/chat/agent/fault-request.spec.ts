import { askedFaultCode } from './fault-request';

const code = (t: string) => askedFaultCode(t)?.code ?? null;

describe('askedFaultCode', () => {
  it.each([
    ['كارت كاس ظاهر عليه كود 16', '16'],
    ['الكارت طالع عليه كود رقم ٤', '4'],
    ['ايه معنى كود العطل E35؟', 'E35'],
    ['Error: Er 45', 'Er 45'],
    ['error 07 on the inverter', '07'],
    ['E04', 'E04'],
    ['خطأ 12', '12'],
  ])('«%s» → %s', (text, found) => expect(code(text)).toBe(found));

  it.each(['كود خصم 10', 'كود التفعيل 482913', 'كود الدولة 20', 'عايز ماكينة 10 حصان', '16', '2024', 'عايز كالون باب', 'promo code 15', ''])('«%s» is no fault code', (text) =>
    expect(code(text)).toBeNull(),
  );
});
