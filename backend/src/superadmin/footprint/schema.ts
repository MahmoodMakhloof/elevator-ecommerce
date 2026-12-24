import { Prisma } from '@prisma/client';

/** What the raw queries need to know about a model, read from the generated client. */
export interface ModelInfo {
  table: string;
  /** The single-column primary key; null for the one join table that has two. */
  pk: string | null;
  /** Rows MySQL removes together with a row of this model (onDelete: Cascade). */
  cascades: Array<{ model: string; column: string }>;
}

const models = Prisma.dmmf.datamodel.models;

export const MODELS: ReadonlyMap<string, ModelInfo> = new Map(
  models.map((m) => [
    m.name,
    {
      table: m.dbName ?? m.name,
      pk: m.fields.find((f) => f.isId)?.name ?? null,
      cascades: models.flatMap((child) =>
        child.fields
          .filter((f) => f.type === m.name && f.relationFromFields?.length === 1 && f.relationOnDelete === 'Cascade')
          .map((f) => ({ model: child.name, column: f.relationFromFields![0] })),
      ),
    },
  ]),
);

export function modelInfo(name: string): ModelInfo & { pk: string } {
  const info = MODELS.get(name);
  if (!info?.pk) throw new Error(`No single-key model ${name}`);
  return info as ModelInfo & { pk: string };
}
