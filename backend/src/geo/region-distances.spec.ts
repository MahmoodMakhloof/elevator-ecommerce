import { regionDistances } from './region-distances';

const regions = [
  { id: 'cairo', latitude: 30.0444, longitude: 31.2357 },
  { id: 'giza', latitude: 30.0131, longitude: 31.2089 },
  { id: 'blank', latitude: null, longitude: null },
];

function db() {
  const calls: unknown[] = [];
  return {
    calls,
    region: {
      findMany: async (args: { where: { id: { in: string[] } } }) => {
        calls.push(args);
        return regions.filter((r) => args.where.id.in.includes(r.id));
      },
    },
  };
}

describe('regionDistances', () => {
  it('one query; km per key; unknown region or coordinates → null', async () => {
    const d = db();
    const out = await regionDistances(d, 'cairo', [
      ['t1', 'giza'],
      ['t2', 'cairo'],
      ['t3', 'blank'],
      ['t4', null],
      ['t5', 'gone'],
    ]);
    expect(d.calls).toHaveLength(1);
    expect(out.get('t1')).toBe(4);
    expect(out.get('t2')).toBe(0);
    expect(out.get('t3')).toBeNull();
    expect(out.get('t4')).toBeNull();
    expect(out.get('t5')).toBeNull();
  });

  it('no origin region → every key null, no query', async () => {
    const d = db();
    const out = await regionDistances(d, null, [['t1', 'giza']]);
    expect(out.get('t1')).toBeNull();
    expect(d.calls).toHaveLength(0);
  });
});
