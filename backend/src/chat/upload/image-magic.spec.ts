import { detectImageMime } from './image-magic';

const buf = (...bytes: number[]) => Buffer.from([...bytes, ...new Array(16).fill(0)]);

describe('detectImageMime', () => {
  it('detects JPEG', () => {
    expect(detectImageMime(buf(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
  });
  it('detects PNG', () => {
    expect(detectImageMime(buf(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
  });
  it('detects GIF87a and GIF89a', () => {
    expect(detectImageMime(Buffer.concat([Buffer.from('GIF87a'), Buffer.alloc(8)]))).toBe('image/gif');
    expect(detectImageMime(Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(8)]))).toBe('image/gif');
  });
  it('detects WEBP (RIFF....WEBP)', () => {
    const b = Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WEBP'), Buffer.alloc(8)]);
    expect(detectImageMime(b)).toBe('image/webp');
  });
  it('rejects a RIFF container that is not WEBP (e.g. WAV)', () => {
    const b = Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WAVE'), Buffer.alloc(8)]);
    expect(detectImageMime(b)).toBeNull();
  });
  it('rejects HTML/SVG/script payloads and empty buffers', () => {
    expect(detectImageMime(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(detectImageMime(Buffer.from('<html><script>alert(1)</script>'))).toBeNull();
    expect(detectImageMime(Buffer.alloc(0))).toBeNull();
    expect(detectImageMime(undefined as unknown as Buffer)).toBeNull();
  });
  it('rejects truncated signatures', () => {
    expect(detectImageMime(Buffer.from([0x89, 0x50, 0x4e]))).toBeNull();
  });
});
