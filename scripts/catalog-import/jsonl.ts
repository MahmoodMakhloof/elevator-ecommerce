import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const ensureDir = (file: string): void => {
  mkdirSync(dirname(file), { recursive: true })
}

export const readJsonl = <T>(file: string): T[] => {
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as T)
}

export const writeJsonl = <T>(file: string, rows: T[]): void => {
  ensureDir(file)
  writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''), 'utf8')
}

export const appendJsonl = <T>(file: string, row: T): void => {
  ensureDir(file)
  appendFileSync(file, JSON.stringify(row) + '\n', 'utf8')
}
