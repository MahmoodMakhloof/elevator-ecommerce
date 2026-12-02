import { EMPTY_SHA256, UNSIGNED_PAYLOAD, amzDates, canonicalUri, payloadHash, presignUrl, rfc3986, signRequest } from './s3-signer';

/**
 * The remaining worked examples of AWS's "Signature Version 4 for Amazon S3"
 * page (s3-signer.spec.ts has GET object, PUT object and the presigned URL),
 * and the encoding rules they rely on.
 */
describe('SigV4 signer (more AWS vectors and edge cases)', () => {
  const creds = {
    accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
    secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    region: 'us-east-1',
  };
  const now = new Date('2013-05-24T00:00:00Z');

  it('GET bucket lifecycle (a sub-resource without a value)', () => {
    const h = signRequest({ method: 'GET', url: 'https://examplebucket.s3.amazonaws.com/?lifecycle', payloadHash: EMPTY_SHA256, creds, now });
    expect(h.authorization).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, ' +
        'SignedHeaders=host;x-amz-content-sha256;x-amz-date, ' +
        'Signature=fea454ca298b7da1c68078a5d1bdbfbbe0d65c699e0f91ac7a200a0136783543',
    );
  });

  it('GET bucket (list objects) with sorted query parameters', () => {
    const h = signRequest({ method: 'GET', url: 'https://examplebucket.s3.amazonaws.com/?max-keys=2&prefix=J', payloadHash: EMPTY_SHA256, creds, now });
    expect(h.authorization).toMatch(/Signature=34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7$/);
    // Same request, parameters in another order: same signature.
    const swapped = signRequest({ method: 'GET', url: 'https://examplebucket.s3.amazonaws.com/?prefix=J&max-keys=2', payloadHash: EMPTY_SHA256, creds, now });
    expect(swapped.authorization).toBe(h.authorization);
  });

  it('returns the signed headers without Host (fetch sets it)', () => {
    const h = signRequest({ method: 'HEAD', url: 'https://b.r2.cloudflarestorage.com/k', payloadHash: UNSIGNED_PAYLOAD, creds: { ...creds, region: 'auto' }, now });
    expect(Object.keys(h).sort()).toEqual(['authorization', 'x-amz-content-sha256', 'x-amz-date']);
    expect(h['x-amz-date']).toBe('20130524T000000Z');
    expect(h['x-amz-content-sha256']).toBe('UNSIGNED-PAYLOAD');
    expect(h.authorization).toContain('/20130524/auto/s3/aws4_request');
  });

  it('encodes like SigV4 wants (RFC 3986, each path segment once)', () => {
    expect(rfc3986("a b!'()*~-_.")).toBe('a%20b%21%27%28%29%2A~-_.');
    expect(canonicalUri('/test$file.text')).toBe('/test%24file.text');
    expect(canonicalUri('/a%20b/c+d/é')).toBe('/a%20b/c%2Bd/%C3%A9');
    expect(canonicalUri('/folder//x')).toBe('/folder//x');
  });

  it('formats the request date', () => {
    expect(amzDates(new Date('2026-01-02T03:04:05.678Z'))).toEqual({ amzDate: '20260102T030405Z', day: '20260102' });
  });

  it('hashes payloads (empty body = the documented empty hash)', () => {
    expect(payloadHash(undefined)).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(payloadHash('')).toBe(EMPTY_SHA256);
    expect(payloadHash(Buffer.from('Welcome to Amazon S3.'))).toBe(payloadHash('Welcome to Amazon S3.'));
  });

  it('clamps presigned URL lifetimes to 1 second … 7 days', () => {
    const exp = (s: number) => new URL(presignUrl({ url: 'https://b.example.com/k.jpg', expiresSeconds: s, creds, now })).searchParams.get('X-Amz-Expires');
    expect(exp(0)).toBe('1');
    expect(exp(90.9)).toBe('90');
    expect(exp(30 * 86400)).toBe('604800');
  });

  it('signs extra query parameters (e.g. response-cache-control) into presigned URLs', () => {
    const plain = presignUrl({ url: 'https://b.example.com/k.jpg', expiresSeconds: 60, creds, now });
    const withQuery = presignUrl({ url: 'https://b.example.com/k.jpg', expiresSeconds: 60, creds, now, query: { 'response-cache-control': 'no-store' } });
    expect(withQuery).toContain('response-cache-control=no-store');
    expect(new URL(withQuery).searchParams.get('X-Amz-Signature')).not.toBe(new URL(plain).searchParams.get('X-Amz-Signature'));
  });
});
