import { NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { WhatsAppWebhookController } from './whatsapp-webhook.controller';
import { readWhatsAppEnv } from './whatsapp.env';

describe('WhatsAppWebhookController', () => {
  const secret = 'hook-secret';
  const env = { ...readWhatsAppEnv({}), enabled: true, webhookSecret: secret };
  const body = { event: 'message', session: 'default', payload: { from: '201111111111@c.us', body: 'x' } };
  const raw = Buffer.from(JSON.stringify(body));
  const sig = createHmac('sha512', secret).update(raw).digest('hex');
  const req = (headers: Record<string, string>, rawBody: Buffer | undefined = raw) =>
    ({ headers, rawBody, body }) as any;

  let inbound: { handleWebhook: jest.Mock };
  beforeEach(() => {
    inbound = { handleWebhook: jest.fn().mockResolvedValue(undefined) };
  });

  it('accepts a correctly signed webhook and hands the body to the inbound router', async () => {
    const c = new WhatsAppWebhookController(inbound as any, env);
    await expect(c.webhook(req({ 'x-webhook-hmac': sig }))).resolves.toEqual({ ok: true });
    expect(inbound.handleWebhook).toHaveBeenCalledWith(body);
  });

  it('answers 503 (WAHA retries) when the inbound event could not be stored', async () => {
    inbound.handleWebhook.mockRejectedValue(new Error('db down'));
    const c = new WhatsAppWebhookController(inbound as any, env);
    await expect(c.webhook(req({ 'x-webhook-hmac': sig }))).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects a bad or missing signature with 401', async () => {
    const c = new WhatsAppWebhookController(inbound as any, env);
    await expect(c.webhook(req({ 'x-webhook-hmac': 'ab'.repeat(64) }))).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(c.webhook(req({}))).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(c.webhook(req({ 'x-webhook-hmac': sig }, null as any))).rejects.toBeInstanceOf(UnauthorizedException);
    expect(inbound.handleWebhook).not.toHaveBeenCalled();
  });

  it('404s while the channel is disabled', async () => {
    const c = new WhatsAppWebhookController(inbound as any, readWhatsAppEnv({}));
    await expect(c.webhook(req({ 'x-webhook-hmac': sig }))).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects everything when no secret is configured', async () => {
    const c = new WhatsAppWebhookController(inbound as any, { ...env, webhookSecret: '' });
    const unsigned = createHmac('sha512', '').update(raw).digest('hex');
    await expect(c.webhook(req({ 'x-webhook-hmac': unsigned }))).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
