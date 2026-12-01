import { duplicateDecision, uploadFilename } from './used-duplicates';

describe('used duplicates', () => {
  it('reads the file name of an upload', () => {
    expect(uploadFilename('https://api.montralift.com/uploads/1700-ab12.jpg?x=1')).toBe('1700-ab12.jpg');
    expect(uploadFilename('/uploads/a.png')).toBe('a.png');
    expect(uploadFilename('https://x/uploads/../')).toBeNull();
  });
  it('blocks the same seller, flags another seller', () => {
    const existing = [
      { listingId: 'L1', sellerUserId: 'me', sha256: 'h1', live: true },
      { listingId: 'L2', sellerUserId: 'other', sha256: 'h2', live: false },
    ];
    expect(duplicateDecision(['h1'], existing, 'me')).toEqual({ block: true, listingId: 'L1' });
    expect(duplicateDecision(['h2'], existing, 'me')).toEqual({ block: false, flagOf: 'L2' });
    expect(duplicateDecision(['h1'], [{ ...existing[0], live: false }], 'me')).toEqual({ block: false, flagOf: null });
    expect(duplicateDecision(['h3'], existing, 'me')).toEqual({ block: false, flagOf: null });
  });
});
