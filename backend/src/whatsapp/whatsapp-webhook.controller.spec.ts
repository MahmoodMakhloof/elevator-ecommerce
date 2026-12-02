import { ForbiddenException, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { WhatsAppWebhookController } from './whatsapp-webhook.controller';
import { readWhatsAppEnv } from './whatsapp.env';

describe('WhatsAppWebhookController (Meta Cloud API)', () => {
  const secret = 'app-secret';
  const env = { ...readWhatsAppEnv({}), enabled: true, appSecret: secret, verifyToken: 'verify-me' };
  const body = {
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              contacts: [{ wa_id: '201111111111', profile: { name: 'أحمد' } }],
              messages: [
                { id: 'wamid.A', from: '201111111111', timestamp: '1700000000', type: 'text', text: { body: 'عندك ماكينة؟' } },
                { id: 'wamid.B', from: '201111111111', type: 'image', image: { id: '987', mime_type: 'image/jpeg', caption: 'دي' } },
              ],
            },
          },
          { field: 'messages', value: { statuses: [{ id: 'wamid.X', status: 'delivered' }] } },
        ],
      },
    ],
  };
  const raw = Buffer.from(JSON.stringify(body));
  const sig = `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`;
  const req = (headers: Record<string, string>, rawBody: Buffer | undefined = raw) =>
    ({ headers, rawBody, body }) as any;

  let inbound: { handleWebhook: jest.Mock };
  beforeEach(() => {
    inbound = { handleWebhook: jest.fn().mockResolvedValue(undefined) };
  });

  it('translates each inbound message and hands it to the inbound router in order', async () => {
    const c = new WhatsAppWebhookController(inbound as any, env);
    await expect(c.webhook(req({ 'x-hub-signature-256': sig }))).resolves.toEqual({ ok: true });
    expect(inbound.handleWebhook).toHaveBeenCalledTimes(2);
    expect(inbound.handleWebhook.mock.calls[0][0]).toEqual({
      event: 'message',
      payload: {
        id: 'wamid.A',
        from: '201111111111@c.us',
        fromMe: false,
        body: 'عندك ماكينة؟',
        hasMedia: false,
        timestamp: 1700000000,
        _data: { pushName: 'أحمد' },
      },
    });
    expect(inbound.handleWebhook.mock.calls[1][0].payload).toMatchObject({
      body: 'دي',
      hasMedia: true,
      media: { url: 'meta-media:987', mimetype: 'image/jpeg' },
    });
  });

  it('answers 503 (Meta retries) when an inbound event could not be stored', async () => {
    inbound.handleWebhook.mockRejectedValue(new Error('db down'));
    const c = new WhatsAppWebhookController(inbound as any, env);
    await expect(c.webhook(req({ 'x-hub-signature-256': sig }))).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects a bad or missing signature with 401', async () => {
    const c = new WhatsAppWebhookController(inbound as any, env);
    await expect(c.webhook(req({ 'x-hub-signature-256': 'sha256=' + 'ab'.repeat(32) }))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(c.webhook(req({}))).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(c.webhook(req({ 'x-hub-signature-256': sig }, null as any))).rejects.toBeInstanceOf(UnauthorizedException);
    expect(inbound.handleWebhook).not.toHaveBeenCalled();
  });

  it('404s while the channel is disabled', async () => {
    const c = new WhatsAppWebhookController(inbound as any, readWhatsAppEnv({}));
    await expect(c.webhook(req({ 'x-hub-signature-256': sig }))).rejects.toBeInstanceOf(NotFoundException);
    expect(() => c.verify('subscribe', 'verify-me', '42')).toThrow(NotFoundException);
  });

  it('echoes the challenge only for the right verify token', () => {
    const c = new WhatsAppWebhookController(inbound as any, env);
    expect(c.verify('subscribe', 'verify-me', '42')).toBe('42');
    expect(() => c.verify('subscribe', 'wrong', '42')).toThrow(ForbiddenException);
    expect(() => c.verify('unsubscribe', 'verify-me', '42')).toThrow(ForbiddenException);
    const noToken = new WhatsAppWebhookController(inbound as any, { ...env, verifyToken: '' });
    expect(() => noToken.verify('subscribe', '', '42')).toThrow(ForbiddenException);
  });
});
