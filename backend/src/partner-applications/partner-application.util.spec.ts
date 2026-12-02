import { rejectionReason, storedPhoneForms } from './partner-application.util';

describe('partner application helpers', () => {
  it('returns only the last rejection line of the admin notes', () => {
    expect(rejectionReason(null)).toBeNull();
    expect(rejectionReason('اتصلت به يوم الأحد')).toBeNull();
    expect(rejectionReason('ملاحظة داخلية\nسبب الرفض: خارج التخصص')).toBe('خارج التخصص');
    expect(rejectionReason('سبب الرفض: أ\nسبب الرفض: ب')).toBe('ب');
    expect(rejectionReason('سبب الرفض:   ')).toBeNull();
  });

  it('matches legacy local Egyptian rows too', () => {
    expect(storedPhoneForms('+201012345678')).toEqual(['+201012345678', '01012345678']);
    expect(storedPhoneForms('+966512345678')).toEqual(['+966512345678']);
  });
});
