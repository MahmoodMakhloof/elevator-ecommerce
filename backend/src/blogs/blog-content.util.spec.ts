import { slugify, sanitizeBlogHtml } from './blog-content.util';

describe('slugify', () => {
  it('lowercases, hyphenates, strips punctuation', () => {
    expect(slugify('Elevator Door Faults!')).toBe('elevator-door-faults');
  });

  it('collapses repeated separators and trims edges', () => {
    expect(slugify('  Hello   --  World  ')).toBe('hello-world');
  });

  it('falls back to "post" when nothing usable remains', () => {
    expect(slugify('—؟')).toBe('post');
    expect(slugify('')).toBe('post');
  });
});

describe('sanitizeBlogHtml', () => {
  it('strips script tags and on* handlers', () => {
    const dirty = '<p onclick="x()">hi</p><script>alert(1)</script>';
    const clean = sanitizeBlogHtml(dirty);
    expect(clean).toContain('hi');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onclick');
  });

  it('keeps allowed formatting and forces rel on links', () => {
    const clean = sanitizeBlogHtml('<h2>T</h2><a href="https://x.com">l</a>');
    expect(clean).toContain('<h2>');
    expect(clean).toContain('rel="noopener noreferrer"');
  });

  it('drops javascript: urls', () => {
    expect(sanitizeBlogHtml('<a href="javascript:alert(1)">x</a>')).not.toContain(
      'javascript:',
    );
  });

  it('keeps allowed images but drops disallowed tags', () => {
    const clean = sanitizeBlogHtml(
      '<img src="https://x.com/a.png" alt="a"><iframe src="https://x.com"></iframe>',
    );
    expect(clean).toContain('<img');
    expect(clean).not.toContain('<iframe');
  });

  it('returns empty string for falsy input', () => {
    expect(sanitizeBlogHtml('')).toBe('');
    expect(sanitizeBlogHtml(undefined as unknown as string)).toBe('');
  });
});
