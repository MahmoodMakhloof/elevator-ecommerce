/** Deep-mock factory: every prisma.<model>.<op> becomes a jest.fn(). */
export type MockPrisma = { [model: string]: { [op: string]: jest.Mock } } & {
  $transaction: jest.Mock;
  $queryRaw: jest.Mock;
  $executeRaw: jest.Mock;
};

const OPS = [
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'create',
  'createMany',
  'update',
  'updateMany',
  'upsert',
  'delete',
  'deleteMany',
  'count',
  'aggregate',
  'groupBy',
];

export function createMockPrisma(models: string[]): MockPrisma {
  const mock: any = {
    $transaction: jest.fn(async (arg: any) =>
      typeof arg === 'function' ? arg(mock) : Promise.all(arg),
    ),
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  };
  for (const m of models) {
    mock[m] = Object.fromEntries(OPS.map((op) => [op, jest.fn()]));
  }
  return mock;
}
