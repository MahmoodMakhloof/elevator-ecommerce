import { isContactProbe } from './search-guard';

describe('isContactProbe', () => {
  it.each(['01012345678', '+201012345678', '٠١٠١٢٣٤٥٦٧٨', '012345', '0101-234'])('flags %s', (w) => {
    expect(isContactProbe(w)).toBe(true);
  });
  it.each(['KM713', 'GAA21', 'باراشوت', '2019', 'MRL-450'])('allows %s', (w) => {
    expect(isContactProbe(w)).toBe(false);
  });
});
