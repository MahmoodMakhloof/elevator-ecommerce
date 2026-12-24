import { askedFaultCode, carriedFault } from './fault-request';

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
    ['انفرتر ياسكاوا كاتب fault OC', 'OC'],
  ])('«%s» → %s', (text, found) => expect(code(text)).toBe(found));

  it.each(['كود خصم 10', 'كود التفعيل 482913', 'كود الدولة 20', 'عايز ماكينة 10 حصان', '16', '2024', 'عايز كالون باب', 'promo code 15', 'error on the display', 'كود', ''])('«%s» is no fault code', (text) =>
    expect(code(text)).toBeNull(),
  );

  it.each([
    ['رقم الدور بيظهر ويختفي على كارت كاس', 'MOVING'],
    ['رقم الدور بينور ويطفي', 'MOVING'],
    ['الكارت ظاهر عليه شكل غريب', 'SHAPE'],
    ['شاشة الكنترول طالع عليها رمز مش عارفه', 'SHAPE'],
  ])('«%s» is about what the display shows', (text, display) => expect(askedFaultCode(text)).toEqual({ code: '', text, display }));

  it.each(['نور الكابينة بيظهر ويختفي', 'عايز شاشة شكلها حلو للكابينة', 'رقم تليفونكم كام', 'الباب بيعمل صوت غريب'])('«%s» is not', (text) => expect(askedFaultCode(text)).toBeNull());
});

describe('carriedFault', () => {
  const chat = (answer: string, last: string) => [
    { role: 'user', text: 'الكارت كاتب كود 16' },
    { role: 'model', text: answer },
    { role: 'user', text: last },
  ];

  it('the card named after «كارتك نوعه إيه؟» goes with the code before it', () => {
    expect(carriedFault(chat('… كارتك نوعه إيه؟', 'حسين'))).toEqual({ code: '16', text: 'كارت حسين' });
    expect(carriedFault(chat('Which card do you have?', 'KAS'))).toMatchObject({ code: '16', text: 'كارت KAS' });
  });

  it.each([
    ['… كارتك نوعه إيه؟', 'مش عارف'],
    ['… كارتك نوعه إيه؟', 'شكرا'],
    ['… كارتك نوعه إيه؟', 'عايز فني'],
    ['تحب أساعدك تطلب فني؟', 'حسين'],
  ])('«%s» «%s» names none', (answer, last) => expect(carriedFault(chat(answer, last))).toBeNull());
});
