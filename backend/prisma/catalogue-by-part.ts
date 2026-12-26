import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { PrismaClient } from '@prisma/client'

/**
 * The catalogue by part (places of the lift, then its parts): the division lives in one migration, which a running
 * database gets once. A database loaded afterwards from the workbook, whose sheets still have the shelves the products
 * were first filed on, gets it from here, at the end of seed-catalog.ts.
 */
const NAME = 'migrations/20261226120000_catalogue_by_part/migration.sql'

export const catalogueByPartFile = (): string => {
  // From the source, or from dist/prisma in a built image.
  const found = [resolve(__dirname, NAME), resolve(__dirname, '../../prisma', NAME)].find((p) => existsSync(p))
  if (!found) throw new Error(`missing ${NAME}`)
  return found
}

/** The file's statements, one by one: a client runs one at a time. */
export const statementsOf = (sql: string): string[] =>
  sql
    .split('\n')
    .filter((line) => !line.startsWith('--'))
    .join('\n')
    .split(/;[ \t]*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean)

export async function applyCatalogueByPart(prisma: Pick<PrismaClient, '$executeRawUnsafe'>): Promise<number> {
  let rows = 0
  for (const statement of statementsOf(readFileSync(catalogueByPartFile(), 'utf8'))) rows += await prisma.$executeRawUnsafe(statement)
  return rows
}
