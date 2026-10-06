import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const css = readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf8')
const block = (sel: string) => {
  const i = css.indexOf(`${sel} {`)
  return css.slice(i, css.indexOf('\n}', i))
}

describe('design tokens', () => {
  it('primary is the logo blue darkened for AA (hsl 209 92% 43%: 4.59:1 on background, white text 4.87:1)', () => {
    expect(block(':root')).toMatch(/--primary:\s*209 92% 43%;/)
    expect(block(':root')).toMatch(/--primary-hover:\s*211 88% 36%;/)
  })
  it('logo keeps the exact brand duotone in both themes', () => {
    expect(block(':root')).toMatch(/--logo-wing:\s*209\.5 91\.7% 47\.5%;/) // #0A7BE8
    expect(block(':root')).toMatch(/--logo-shaft:\s*216\.1 86\.9% 30%;/) // #0A3F8F
    expect(block('.dark')).toMatch(/--logo-wing:\s*209\.7 100% 65\.5%;/) // #4FA8FF
    expect(block('.dark')).toMatch(/--logo-shaft:\s*212\.9 75\.2% 49%;/) // #1F74DB
    expect(css).toContain('--color-logo-wing: hsl(var(--logo-wing));')
    expect(css).toContain('--color-logo-shaft: hsl(var(--logo-shaft));')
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
