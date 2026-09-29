import { isAllowedPdfRequest } from './pdf.util';

describe('isAllowedPdfRequest (PDF renderer network allow-list)', () => {
  it.each([
    'about:blank',
    'data:image/png;base64,AAAA',
    'https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700&display=swap',
    'https://fonts.gstatic.com/s/tajawal/v9/abc.woff2',
  ])('allows %s', (url) => {
    expect(isAllowedPdfRequest(url)).toBe(true);
  });

  it.each([
    'file:///etc/passwd',
    'http://169.254.169.254/latest/meta-data/',
    'http://127.0.0.1:4422/api/v1/health',
    'http://mysql:3306/',
    'http://10.0.0.5/',
    'http://fonts.googleapis.com/css2', // plain http
    'https://fonts.googleapis.com:8443/x', // odd port
    'https://evil.example/x.png',
    'https://fonts.googleapis.com.evil.example/x',
    'not a url',
  ])('blocks %s', (url) => {
    expect(isAllowedPdfRequest(url)).toBe(false);
  });
});
