import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { findViolations } from './rules'

const ROOT = path.resolve(__dirname, '../..')
const BASELINE = path.join(__dirname, 'baseline.json')
// Legitimate exceptions: 3D material data, print sheets, the <html dir> root.
const ALLOW = [/^components\/cabin\//, /^lib\/cabin\//, /^components\/studio\/SpecSheet/, /^components\/projects\/PrintProjectTemplate/, /^app\/studio\/print\//, /^app\/layout\.tsx$/, /^lib\/design-lint\//]

function scan(): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const dir of ['app', 'components']) {
    for (const rel of readdirSync(path.join(ROOT, dir), { recursive: true }) as string[]) {
      const file = `${dir}/${rel}`.replaceAll('\\', '/')
      if (!/\.(tsx|ts)$/.test(file) || /\.test\.tsx?$/.test(file) || ALLOW.some((r) => r.test(file))) continue
      const n = findViolations(readFileSync(path.join(ROOT, file), 'utf8')).length
      if (n) counts[file] = n
    }
  }
  return counts
}

describe('design drift guard', () => {
  it('no file gains design-token violations (ratchet)', () => {
    const now = scan()
    if (process.env.UPDATE_DESIGN_BASELINE) writeFileSync(BASELINE, JSON.stringify(now, null, 2) + '\n')
    const base: Record<string, number> = JSON.parse(readFileSync(BASELINE, 'utf8'))
    const worse = Object.entries(now).filter(([f, n]) => n > (base[f] ?? 0)).map(([f, n]) => `${f}: ${base[f] ?? 0} → ${n}`)
    expect(worse, `New design violations (use tokens; see MONTRA_DESIGN_SYSTEM.md):\n${worse.join('\n')}`).toEqual([])
  })
})
