import { OPEN_SCOPE, areaDecision, cleanWaitlistPhone, isSectionOpen, parseHiddenSections, parsePilotScope, parseRegions } from './pilot-rules';

describe('pilot rules', () => {
  it('opens everything by default and on broken values', () => {
    expect(parseHiddenSections(undefined)).toEqual([]);
    expect(parseHiddenSections('not json')).toEqual([]);
    expect(parseRegions('{bad')).toEqual({});
    expect(parseRegions('[]')).toEqual({});
    expect(isSectionOpen(OPEN_SCOPE, 'tenders')).toBe(true);
    expect(areaDecision(OPEN_SCOPE, 'EG', 'r1')).toBe('OPEN');
  });

  it('keeps only known sections, case-insensitive, without duplicates', () => {
    expect(parseHiddenSections('["Tenders","used","used","nope"]')).toEqual(['tenders', 'used']);
  });

  it('hides a section', () => {
    const s = parsePilotScope({ 'pilot.hiddenSections': '["used"]' });
    expect(isSectionOpen(s, 'used')).toBe(false);
    expect(isSectionOpen(s, 'market')).toBe(true);
  });

  it('limits countries and regions', () => {
    const s = parsePilotScope({ 'pilot.regions': '{"eg":["cairo","giza"],"SA":[],"x1":["a"]}' });
    expect(Object.keys(s.regions).sort()).toEqual(['EG', 'SA']);
    expect(areaDecision(s, 'EG', 'cairo')).toBe('OPEN');
    expect(areaDecision(s, 'eg', 'alex')).toBe('REGION_CLOSED');
    expect(areaDecision(s, 'EG', null)).toBe('OPEN');
    expect(areaDecision(s, 'SA', 'riyadh')).toBe('OPEN');
    expect(areaDecision(s, 'KW', null)).toBe('COUNTRY_CLOSED');
  });

  it('cleans waitlist phones', () => {
    expect(cleanWaitlistPhone(' +20 101-234 5678 ')).toBe('+201012345678');
    expect(cleanWaitlistPhone('123')).toBeNull();
    expect(cleanWaitlistPhone('abc')).toBeNull();
  });
});
