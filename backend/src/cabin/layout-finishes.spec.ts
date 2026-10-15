import { firstNonWallFinish, layoutFinishRefs, layoutOptionIds } from './layout-finishes';

describe('layout finishes', () => {
  const layout = {
    handrail: { walls: ['BACK'], heightMm: 900 },
    mirror: null,
    featurePanel: { wall: 'LEFT', offsetMm: 0, widthMm: 400, optionId: 'fp' },
    skirtingMm: 100,
    walls: {
      RIGHT: { optionId: 'r', split: { heightMm: 900, lowerOptionId: 'r-low' }, glass: false },
      FRONT: { optionId: null, split: null, glass: false },
      BACK: null,
    },
    doorFinishOptionId: 'door',
    skirtingOptionId: 'r',
  };

  it('lists every option id the layout names, with what it finishes', () => {
    expect(layoutFinishRefs(layout)).toEqual([
      { label: 'feature panel finish', id: 'fp' },
      { label: 'right wall finish', id: 'r' },
      { label: 'right wall lower finish', id: 'r-low' },
      { label: 'door finish', id: 'door' },
      { label: 'skirting finish', id: 'r' },
    ]);
    expect(layoutOptionIds(layout)).toEqual(['fp', 'r', 'r-low', 'door']);
  });

  it('names nothing for no layout or an older one', () => {
    expect(layoutFinishRefs(null)).toEqual([]);
    expect(layoutFinishRefs({ handrail: { walls: [], heightMm: 900 }, mirror: null, featurePanel: null })).toEqual([]);
  });

  it('finds the first finish that is not an active wall finish without querying for an empty layout', async () => {
    const prisma = { cabinOption: { findMany: jest.fn().mockResolvedValue([{ id: 'fp' }, { id: 'r' }, { id: 'door' }]) } };
    expect(await firstNonWallFinish(prisma as any, layout)).toEqual({ label: 'right wall lower finish', id: 'r-low' });
    prisma.cabinOption.findMany.mockResolvedValue([{ id: 'fp' }, { id: 'r' }, { id: 'r-low' }, { id: 'door' }]);
    expect(await firstNonWallFinish(prisma as any, layout)).toBeNull();
    prisma.cabinOption.findMany.mockClear();
    expect(await firstNonWallFinish(prisma as any, null)).toBeNull();
    expect(prisma.cabinOption.findMany).not.toHaveBeenCalled();
  });
});
