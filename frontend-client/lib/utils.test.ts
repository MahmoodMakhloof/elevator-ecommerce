import { describe, it, expect } from 'vitest'
import { cn, TYPE_SCALE } from './utils'

describe('cn() and the type scale', () => {
  it('keeps a type-scale size next to a text colour', () => {
    expect(cn('text-h1', 'text-foreground')).toBe('text-h1 text-foreground')
    expect(cn('text-h2 text-foreground')).toBe('text-h2 text-foreground')
    expect(cn('px-3 text-small font-semibold', 'text-foreground')).toBe('px-3 text-small font-semibold text-foreground')
    for (const u of TYPE_SCALE) expect(cn(`text-${u}`, 'text-muted-foreground')).toBe(`text-${u} text-muted-foreground`)
  })
  it('a later size still wins over an earlier one', () => {
    expect(cn('text-h1', 'text-h2')).toBe('text-h2')
    expect(cn('text-sm', 'text-body')).toBe('text-body')
    expect(cn('text-caption', 'text-lg')).toBe('text-lg')
  })
  it('a later colour still wins over an earlier one', () => {
    expect(cn('text-h3 text-foreground', 'text-primary')).toBe('text-h3 text-primary')
  })
})
