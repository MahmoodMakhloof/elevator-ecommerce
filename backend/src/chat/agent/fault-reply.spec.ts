import { faultReply, onlyAboutCode, saysWhatWasFound, withoutOwnCauses, type FaultFound } from './fault-reply';

const code = (n: string, board = 'كارت كاس KAS', meaningAr = 'مشكلة في أمان الكالون') => ({ code: n, board, meaningAr, meaningEn: 'Door lock safety problem', page: `https://montralift.com/fault-codes/kas/control-card/${n}` });
const found = (over: Partial<FaultFound> = {}): FaultFound => ({ board: 'NAMED', boards: ['كارت كاس KAS'], codes: [code('16')], library: 'https://montralift.com/fault-codes', ...over });
const asked = { code: '16', text: '' };

describe('faultReply', () => {
  it('the meaning word for word, on the card it belongs to', () => {
    expect(faultReply(asked, found(), 'ar')!.text.split('\n')[0]).toBe('كود 16 على كارت كاس KAS معناه: مشكلة في أمان الكالون.');
    expect(faultReply({ code: 'KAS 4', text: '' }, found({ codes: [code('04')] }), 'ar')!.text).toContain('كود 04 على');
    expect(faultReply(asked, found(), 'en')!.text.split('\n')[0]).toBe('Code 16 on كارت كاس KAS means: Door lock safety problem.');
    expect(faultReply(asked, found(), 'ar')!.links).toEqual([{ title: 'كود 16 على كارت كاس KAS', url: 'https://montralift.com/fault-codes/kas/control-card/16' }]);
  });

  it('a card nobody named: the meaning is for this card only, and it asks which one', () => {
    const r = faultReply(asked, found({ board: 'UNKNOWN' }), 'ar')!.text;
    expect(r).toContain('على كارت كاس KAS معناه');
    expect(r).toContain('كارتك نوعه إيه؟');
    const two = faultReply(asked, found({ board: 'UNKNOWN', codes: [code('16'), code('16', 'كارت آخر', 'معنى آخر')] }), 'ar')!.text;
    expect(two).toContain('- كارت كاس KAS: مشكلة في أمان الكالون\n- كارت آخر: معنى آخر');
  });

  it('never a meaning for a card or a code the library does not have', () => {
    const other = faultReply(asked, found({ board: 'OTHER', codes: [] }), 'ar')!.text;
    expect(other).toContain('مش هخمّن معناه');
    const none = faultReply({ code: '40', text: '' }, found({ codes: [] }), 'ar')!.text;
    expect(none).toContain('كود 40 مش موجود في الأكواد اللي عندنا (كارت كاس KAS)');
    for (const r of [other, none]) expect(r).not.toContain('معناه:');
    expect(faultReply(asked, found({ boards: [], codes: [] }), 'ar')).toBeNull();
  });

  it('what the display does, and a shape nobody can read', () => {
    const moving = faultReply({ code: '', text: '', display: 'MOVING' }, found({ codes: [{ ...code('02'), meaningAr: 'الباب مفتوح' }] }), 'ar')!;
    expect(moving.text).toContain('رقم الدور اللي بيظهر ويختفي على كارت كاس KAS معناه: الباب مفتوح.');
    const shape = faultReply({ code: '', text: '', display: 'SHAPE' }, found({ codes: [] }), 'ar')!;
    expect(shape.text).toContain('اضغط الخطوط المنوّرة');
    expect(shape.links[0].url).toBe('https://montralift.com/fault-codes');
  });
});

describe('the model’s answer about a code', () => {
  it('a message about more than the code is the model’s', () => {
    for (const q of ['كارت كاس ظاهر عليه كود 16', 'عايز اعرف معنى كود 16', 'كود 16 معناه ايه؟', 'المصعد واقف وكاتب كود 16']) expect([q, onlyAboutCode(q)]).toEqual([q, true]);
    for (const q of ['كود 16 وعايز اشتري كالون', 'غيرت الكالون ولسه كود 16', 'بكام كارت كاس بدل اللي عليه كود 16']) expect([q, onlyAboutCode(q)]).toEqual([q, false]);
  });

  it('may go out with the library’s meaning, or saying there is none', () => {
    expect(saysWhatWasFound('كود 16 معناه **مشكلة في أمان الكالون**.', found())).toBe(true);
    expect(saysWhatWasFound('كود 16 يدل على مشكلة في دوائر التحكم.', found())).toBe(false);
    expect(saysWhatWasFound('الكود ده مش موجود في المكتبة لسه.', found({ codes: [] }))).toBe(true);
    expect(saysWhatWasFound('كود 40 معناه عطل في الانفرتر.', found({ codes: [] }))).toBe(false);
  });

  it('loses the causes and fixes it adds', () => {
    expect(withoutOwnCauses('المعنى كذا.\n**السبب المحتمل:** سلك.\n- الحل: غيّره.\nالسبب إن الباب مفتوح مش مؤكد.')).toBe('المعنى كذا.\nالسبب إن الباب مفتوح مش مؤكد.');
  });
});
