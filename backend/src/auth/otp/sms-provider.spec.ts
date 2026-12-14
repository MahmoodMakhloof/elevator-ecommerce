import { buildSmsRequest, linkNoteText, linkSmsText, otpSmsText, readSmsConfig, sendSms } from './sms-provider';

describe('readSmsConfig', () => {
  it('is disabled by default and when settings are incomplete', () => {
    expect(readSmsConfig({})).toBeNull();
    expect(readSmsConfig({ SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: 'AC1' })).toBeNull();
    expect(readSmsConfig({ SMS_PROVIDER: 'http' })).toBeNull();
    expect(readSmsConfig({ SMS_PROVIDER: 'http', SMS_HTTP_URL: 'https://x', SMS_HTTP_HEADERS: '[1]' })).toBeNull();
    expect(readSmsConfig({ SMS_PROVIDER: 'carrier-pigeon' })).toBeNull();
  });
});

describe('buildSmsRequest', () => {
  it('builds a Twilio Messages call with basic auth', () => {
    const cfg = readSmsConfig({ SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: 'Montra' })!;
    const req = buildSmsRequest(cfg, '+201012345678', 'hello', '123456');
    expect(req.url).toBe('https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json');
    expect(req.init.headers.authorization).toBe(`Basic ${Buffer.from('AC1:tok').toString('base64')}`);
    const body = new URLSearchParams(req.init.body);
    expect(body.get('To')).toBe('+201012345678');
    expect(body.get('From')).toBe('Montra');
    expect(body.get('Body')).toBe('hello');
  });

  it('prefers a messaging service over a sender', () => {
    const cfg = readSmsConfig({ SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: 'X', TWILIO_MESSAGING_SERVICE_SID: 'MG1' })!;
    const body = new URLSearchParams(buildSmsRequest(cfg, '+201012345678', 'hi', '1').init.body);
    expect(body.get('MessagingServiceSid')).toBe('MG1');
    expect(body.get('From')).toBeNull();
  });

  it('fills a generic JSON template with escaped values', () => {
    const cfg = readSmsConfig({
      SMS_PROVIDER: 'http',
      SMS_HTTP_URL: 'https://gw.example/send?to={{to_digits}}',
      SMS_HTTP_HEADERS: '{"Authorization":"Bearer k"}',
    })!;
    const req = buildSmsRequest(cfg, '+201012345678', 'say "hi"', '123456');
    expect(req.url).toBe('https://gw.example/send?to=201012345678');
    expect(req.init.headers.Authorization).toBe('Bearer k');
    expect(JSON.parse(req.init.body!)).toEqual({ to: '+201012345678', message: 'say "hi"' });
  });

  it('url-encodes form templates and supports GET', () => {
    const form = readSmsConfig({
      SMS_PROVIDER: 'http',
      SMS_HTTP_URL: 'https://gw.example/send',
      SMS_HTTP_CONTENT_TYPE: 'application/x-www-form-urlencoded',
      SMS_HTTP_BODY: 'to={{to}}&msg={{text}}',
    })!;
    expect(buildSmsRequest(form, '+20101', 'a b', '1').init.body).toBe('to=%2B20101&msg=a%20b');
    const get = readSmsConfig({ SMS_PROVIDER: 'http', SMS_HTTP_URL: 'https://gw.example/s?m={{text}}', SMS_HTTP_METHOD: 'get' })!;
    const req = buildSmsRequest(get, '+20101', 'رمز', '1');
    expect(req.init.method).toBe('GET');
    expect(req.init.body).toBeUndefined();
    expect(req.url).toContain(encodeURIComponent('رمز'));
  });
});

describe('sendSms', () => {
  const cfg = readSmsConfig({ SMS_PROVIDER: 'http', SMS_HTTP_URL: 'https://gw.example/send' })!;

  it('resolves on 2xx', async () => {
    const fetchImpl = jest.fn(async () => ({ ok: true, status: 200, text: async () => '' })) as any;
    await sendSms(cfg, '+201012345678', otpSmsText('123456', 'ar'), '123456', fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('throws without leaking the code', async () => {
    const fetchImpl = jest.fn(async () => ({ ok: false, status: 400, text: async () => 'bad request for 123456' })) as any;
    await expect(sendSms(cfg, '+201012345678', 'x', '123456', fetchImpl)).rejects.toThrow(/400: bad request for \*\*\*\*\*\*/);
  });
});

describe('otpSmsText', () => {
  it('puts the code first, in the user language', () => {
    expect(otpSmsText('123456', 'en')).toMatch(/^123456 is your Montra code/);
    expect(otpSmsText('123456', null)).toMatch(/^123456 رمز الدخول إلى مونترا/);
  });
});

describe('link-code wording (linking an external system)', () => {
  it('says the code is for linking Montra ERP and must not be shared (Arabic first)', () => {
    const ar = linkSmsText('123456');
    expect(ar).toContain('123456');
    expect(ar).toContain('ربط نظام خارجي');
    expect(ar).toContain('لا تشاركه');
    const en = linkSmsText('123456', 'en');
    expect(en).toMatch(/link an external system \(Montra ERP\)/);
    expect(en).toMatch(/Do not share/);
    expect(linkNoteText()).toContain('ربط نظام خارجي');
    expect(linkNoteText('en')).toMatch(/external system/);
  });
  it('is distinct from the login code message', () => {
    expect(linkSmsText('1')).not.toBe(otpSmsText('1'));
  });
});
