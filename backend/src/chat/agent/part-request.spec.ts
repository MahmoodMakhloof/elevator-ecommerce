import { askedPart } from './part-request';

const first = (text: string) => askedPart(text, { first: true })?.phrase ?? null;
const later = (text: string) => askedPart(text, { first: false })?.phrase ?? null;

describe('askedPart', () => {
  it.each([
    ['عايز كالون باب', 'كالون باب'],
    ['محتاج انفرتر', 'انفرتر'],
    ['عندكم واير 8 مم؟', 'واير 8 مم'],
    ['بكام موتور 10 حصان', 'موتور 10 حصان'],
    ['لو سمحت عايز كونتاكتور للمصعد', 'كونتاكتور'],
    ['السلام عليكم، عندكم ماكينة جيرلس؟', 'ماكينه جيرلس'],
    ['I need a door lock', 'door lock'],
  ])('«%s» asks for «%s»', (text, phrase) => {
    expect(first(text)).toBe(phrase);
    expect(later(text)).toBe(phrase);
  });

  it('a name alone is a request only as the first thing said: later it can be the answer to a question', () => {
    expect(first('كالون باب')).toBe('كالون باب');
    expect(later('شنايدر')).toBeNull();
    expect(later('11 كيلو')).toBeNull();
  });

  it.each([
    'الشحن بكام للمنصورة',
    'طلبي وصل فين',
    'المصعد بيقف بين الأدوار',
    'الباب مش بيقفل',
    'عايز اعمل صيانة للاسانسير',
    'بكام تركيب اسانسير 5 أدوار',
    'عايز شركة تعمل صيانة',
    'عايز ابيع ماكينة مستعملة',
    'ايه هو الانفرتر؟',
    'الفرق بين الجير والجيرلس ايه',
    'محتاج مساعدة',
    'عايز عرض سعر',
    'عايز رقم تليفون',
    'كود E04',
    'عايز اسانسير',
    'أسعار المصاعد',
    'وش أسعار المصاعد عندكم؟',
    'بكام الاسانسيرات؟',
    'سعر مصعد كامل',
    'how much are elevators',
    'هلا',
    'شكرا',
    '',
  ])('leaves «%s» to the model', (text) => expect(first(text)).toBeNull());

  it('a size with no part is no request, and neither is a long story', () => {
    expect(first('عايز 10 حصان')).toBeNull();
    expect(first(`عايز كالون ${'باب '.repeat(40)}`)).toBeNull();
  });
});
