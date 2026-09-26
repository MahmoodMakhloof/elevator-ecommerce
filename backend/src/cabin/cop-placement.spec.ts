import {
  COP_CORNER_MM,
  COP_DOOR_GAP_MM,
  COP_WIDTH_MM,
  copPlacementProblem,
  defaultCopPlacement,
} from './cop-placement';

const dims = { widthMm: 1400, depthMm: 1100 };
const centreDoor = { wall: 'FRONT', offsetMm: 250, widthMm: 900 };

describe('copPlacementProblem', () => {
  const narrowDoor = { wall: 'FRONT', offsetMm: 200, widthMm: 700 };

  it('accepts a panel beside the door with the frame gap kept', () => {
    const offsetMm = narrowDoor.offsetMm + narrowDoor.widthMm + COP_DOOR_GAP_MM;
    expect(copPlacementProblem({ wall: 'FRONT', offsetMm }, [narrowDoor], dims)).toBeNull();
  });

  it('refuses a panel that runs off the end of its wall', () => {
    expect(copPlacementProblem({ wall: 'LEFT', offsetMm: dims.depthMm - COP_WIDTH_MM + 1 }, [], dims)).toMatch(
      /does not fit/,
    );
  });

  it('refuses a panel inside a door or its frame gap', () => {
    expect(copPlacementProblem({ wall: 'FRONT', offsetMm: 500 }, [centreDoor], dims)).toMatch(/overlaps a door/);
    // Touching the door edge still leaves no room for the frame.
    expect(
      copPlacementProblem({ wall: 'FRONT', offsetMm: narrowDoor.offsetMm + narrowDoor.widthMm }, [narrowDoor], dims),
    ).toMatch(/overlaps a door/);
  });

  it('ignores doors on other walls', () => {
    expect(copPlacementProblem({ wall: 'LEFT', offsetMm: 400 }, [centreDoor], dims)).toBeNull();
  });
});

describe('defaultCopPlacement', () => {
  it('puts the panel beside the door, on the side with more room', () => {
    const door = { wall: 'FRONT', offsetMm: 100, widthMm: 800 };
    expect(defaultCopPlacement([door], dims)).toEqual({
      wall: 'FRONT',
      offsetMm: door.offsetMm + door.widthMm + COP_DOOR_GAP_MM,
    });

    const mirrored = { wall: 'FRONT', offsetMm: 500, widthMm: 800 };
    expect(defaultCopPlacement([mirrored], dims)).toEqual({
      wall: 'FRONT',
      offsetMm: mirrored.offsetMm - COP_DOOR_GAP_MM - COP_WIDTH_MM,
    });
  });

  it('moves to the side wall, in the corner by the door, when the door wall is too full', () => {
    // Centred door on the front wall: right side wall, at its front end.
    expect(defaultCopPlacement([centreDoor], dims)).toEqual({
      wall: 'RIGHT',
      offsetMm: dims.depthMm - COP_WIDTH_MM - COP_CORNER_MM,
    });
    // A door on the back wall, nearer the left: left side wall, at its back end.
    const backDoor = { wall: 'BACK', offsetMm: 100, widthMm: 1100 };
    expect(defaultCopPlacement([backDoor], dims)).toEqual({ wall: 'LEFT', offsetMm: COP_CORNER_MM });
  });

  it('has nothing to place for a cabin without a door', () => {
    expect(defaultCopPlacement([], dims)).toBeNull();
  });
});
