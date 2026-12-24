import { trappedReply } from './emergency';

describe('trappedReply', () => {
  it.each([
    'انا محبوس في الاسانسير',
    'أنا واختي محبوسين في الأسانسير من ربع ساعة',
    'في ناس محتجزة في المصعد',
    'الاسانسير وقف واتحبسنا جواه',
    'اعمل ايه لو اتحبست في الاسانسير؟',
    'ابني انحبس في المصعد',
    'احنا عالقين في الكابينة',
    'الاسانسير وقف بيا بين الدورين',
    'الأسانسير واقف بينا ومش عارفين نخرج',
  ])('%s → the safety steps', (text) => {
    const reply = trappedReply(text, 'ar');
    expect(reply).toContain('سلامتك الأول');
    expect(reply).toContain('180');
    expect(reply).toContain('ماتفتحش الباب بالقوة');
  });

  it('answers in English when written in English', () => {
    expect(trappedReply("I'm stuck in the elevator", 'en')).toMatch(/Do not force the door/);
    expect(trappedReply('we are trapped in the lift', 'en')).toMatch(/180/);
    expect(trappedReply('انا محبوس في الاسانسير', 'en')).toContain('سلامتك الأول');
  });

  it.each([
    'عايز جهاز طوارئ عشان محدش يتحبس في الاسانسير',
    'بكام جهاز الانقاذ اللي بيشتغل لما حد يتحبس في المصعد؟',
    'الاسانسير بيقف بين الدورين',
    'الاسانسير واقف ومش بيطلع',
    'محبوس في البيت',
    'عايز كابينة استانلس',
    '',
  ])('%s → left to the model', (text) => expect(trappedReply(text, 'ar')).toBeNull());
});
