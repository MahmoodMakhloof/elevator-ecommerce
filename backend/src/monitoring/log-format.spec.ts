import { formatJsonLine, logFormat, scrubLogMessage } from './log-format';

describe('log format', () => {
  it('json by default in production, pretty elsewhere, LOG_FORMAT wins', () => {
    expect(logFormat({ NODE_ENV: 'production' } as any)).toBe('json');
    expect(logFormat({ NODE_ENV: 'development' } as any)).toBe('pretty');
    expect(logFormat({ NODE_ENV: 'production', LOG_FORMAT: 'pretty' } as any)).toBe('pretty');
    expect(logFormat({ LOG_FORMAT: 'JSON' } as any)).toBe('json');
  });

  it('scrubs phones, e-mails and tokens from strings, objects and errors', () => {
    expect(scrubLogMessage('OTP sent to +201001234567 for a@b.com')).toBe('OTP sent to [phone] for [email]');
    const o: any = scrubLogMessage({ phone: '+201001234567', note: 'call 01001234567', id: 'r1' });
    expect(o).toEqual({ phone: '[Filtered]', note: 'call [phone]', id: 'r1' });
    const e: any = scrubLogMessage(new Error('Bearer abc.def.ghi failed'));
    expect(e.message).toBe('Bearer [Filtered] failed');
    expect(scrubLogMessage(42)).toBe(42);
  });

  it('keeps upload keys and UUID-shaped ids (their digit runs are not phones); still masks real phones next to them', () => {
    expect(scrubLogMessage('stored uploads/1733480000000-12345678.jpg for +201001234567')).toBe('stored uploads/1733480000000-12345678.jpg for [phone]');
    expect(scrubLogMessage('voice /uploads/voice/1733480000000-ab.m4a')).toBe('voice /uploads/voice/1733480000000-ab.m4a');
    expect(scrubLogMessage('doc private-uploads/1733480000000-55.pdf?sig=abc')).toBe('doc private-uploads/1733480000000-55.pdf?sig=[Filtered]');
    expect(scrubLogMessage('request 12345678-1234-4abc-8def-123456789012 by 01001234567')).toBe('request 12345678-1234-4abc-8def-123456789012 by [phone]');
    expect(scrubLogMessage({ url: '/uploads/1733480000000-1.jpg' })).toEqual({ url: '/uploads/1733480000000-1.jpg' });
  });

  it('one JSON object per line', () => {
    const line = formatJsonLine({ level: 'warn', context: 'Market', message: 'slow', now: new Date('2026-12-06T00:00:00Z'), pid: 7 });
    expect(line.endsWith('\n')).toBe(true);
    expect(JSON.parse(line)).toEqual({ time: '2026-12-06T00:00:00.000Z', level: 'warn', msg: 'slow', pid: 7, context: 'Market' });
    expect(JSON.parse(formatJsonLine({ level: 'log', message: { a: 1 }, pid: 1 })).msg).toBe('{"a":1}');
  });
});
