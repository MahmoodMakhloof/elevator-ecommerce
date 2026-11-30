import { metaWebhookBody, metaSignature } from '../../test/helpers/meta-webhook.helper';
import { verifyWebhookHmac } from './hmac';

/** The signature Meta sends is over the exact raw bytes: re-serialised JSON must not verify. */
describe('Meta webhook signature over real webhook bodies', () => {
  const secret = 'app-secret-for-tests';
  const raw = metaWebhookBody({ from: '201012345678@c.us', id: 'wamid.1', text: 'عايز ماكينة مونتناري ١٠ حصان' });

  it('verifies the raw body as a Buffer or as the same string', () => {
    const sig = metaSignature(raw, secret);
    expect(verifyWebhookHmac(Buffer.from(raw, 'utf8'), sig, secret)).toBe(true);
    expect(verifyWebhookHmac(raw, sig, secret)).toBe(true);
  });

  it('does not verify a re-serialised body (key order / whitespace / escaping changed)', () => {
    const sig = metaSignature(raw, secret);
    const reserialised = JSON.stringify(JSON.parse(raw), null, 1);
    expect(verifyWebhookHmac(reserialised, sig, secret)).toBe(false);
  });

  it('tolerates surrounding whitespace in the header but not a truncated digest', () => {
    const sig = metaSignature(raw, secret);
    expect(verifyWebhookHmac(raw, `  ${sig}  `, secret)).toBe(true);
    expect(verifyWebhookHmac(raw, sig.slice(0, -2), secret)).toBe(false);
    expect(verifyWebhookHmac(raw, 'sha1=' + sig.slice(7), secret)).toBe(false);
  });
});
