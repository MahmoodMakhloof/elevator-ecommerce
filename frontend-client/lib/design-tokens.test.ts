import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const css = readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf8')
const block = (sel: string) => {
  const i = css.indexOf(`${sel} {`)
  return css.slice(i, css.indexOf('\n}', i))
}

describe('design tokens', () => {
  it('primary is the logo blue #0A7BE8 (hsl 209 92% 47%)', () => {
    expect(block(':root')).toMatch(/--primary:\s*209 92% 47%;/)
  })
  it('navy exists and stays navy in dark mode', () => {
    expect(block(':root')).toMatch(/--navy:\s*215 65% 12%;/)
    expect(block('.dark')).toMatch(/--navy:\s*215 65% 1[0-2]%;/)
  })
  it('ink is an alias of navy (no more near-white ink)', () => {
    expect(block(':root')).toMatch(/--ink:\s*var\(--navy\);/)
  })
  it('no dead v3 radius key; default radius wired through --radius-base', () => {
    expect(css).not.toContain('--radius-DEFAULT')
    expect(css).toMatch(/--radius:\s*var\(--radius-base\);/)
  })
  it('defines the type scale utilities', () => {
    for (const u of ['display', 'h1', 'h2', 'h3', 'body', 'small', 'caption'])
      expect(css).toContain(`@utility text-${u} {`)
  })
  it('uses IBM Plex font variables', () => {
    expect(css).toMatch(/--font-sans:\s*var\(--font-plex-arabic\), var\(--font-plex-sans\)/)
  })
})
