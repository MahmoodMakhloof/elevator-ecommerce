import { CHANNEL_PRESETS, TECHNICIANS_PRESET, channelState, closeWrites, closedValue, findPreset, openWrites, sameValue } from './channel-presets';
import { SETTINGS_REGISTRY } from '../settings/settings-registry';

describe('channel presets', () => {
  it('only reference registry keys', () => {
    const known = new Set(SETTINGS_REGISTRY.map((d) => d.key));
    for (const p of CHANNEL_PRESETS) {
      for (const s of p.switches) expect(known.has(s.key)).toBe(true);
      for (const k of p.configKeys) expect(known.has(k)).toBe(true);
    }
  });

  it('technicians preset: OPEN = OFFERS, CLOSED = INSTANT', () => {
    expect(findPreset('technicians')).toBe(TECHNICIANS_PRESET);
    expect(channelState(TECHNICIANS_PRESET, { 'services.dispatchMode': 'OFFERS' })).toBe('OPEN');
    expect(channelState(TECHNICIANS_PRESET, { 'services.dispatchMode': 'instant' })).toBe('CLOSED');
  });

  it('close / open writes', () => {
    expect(closeWrites(TECHNICIANS_PRESET, {})).toEqual([{ key: 'services.dispatchMode', value: 'INSTANT' }]);
    expect(openWrites(TECHNICIANS_PRESET)).toEqual([{ key: 'services.dispatchMode', value: 'OFFERS' }]);
  });

  it('a closed value can come from a config key', () => {
    const sw = { key: 'a.b', open: '0', closed: { fromConfig: 'a.percent' } };
    expect(closedValue(sw, { 'a.percent': ' 7 ' })).toBe('7');
  });

  it('sameValue treats boolean spellings alike', () => {
    expect(sameValue('1', 'true')).toBe(true);
    expect(sameValue('0', '')).toBe(true);
    expect(sameValue('1', '0')).toBe(false);
    expect(sameValue('OFFERS', 'offers')).toBe(true);
  });

  it('closing is blocked with no instant supply, allowed otherwise', () => {
    expect(TECHNICIANS_PRESET.closePreconditions({}, { instantSupply: 0 }).map((p) => p.code)).toEqual(['NO_INSTANT_SUPPLY']);
    expect(TECHNICIANS_PRESET.closePreconditions({}, { instantSupply: 3 })).toEqual([]);
  });
});
