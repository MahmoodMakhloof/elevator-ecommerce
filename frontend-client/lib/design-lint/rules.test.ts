import { describe, it, expect } from 'vitest'
import { findViolations } from './rules'

const rules = (s: string) => findViolations(s).map((v) => v.rule)

describe('findViolations', () => {
  it('flags arbitrary hex colors', () => {
    expect(rules('className="bg-[#0B1226]"')).toEqual(['hex'])
    expect(rules('fill="#0A7BE8"')).toEqual(['hex'])
  })
  it('ignores hash links and ids', () => {
    expect(rules('href="#faq"')).toEqual([])
  })
  it('flags Tailwind palette colors but not tokens', () => {
    expect(rules('text-slate-500 bg-blue-600')).toEqual(['palette', 'palette'])
    expect(rules('bg-primary text-muted-foreground bg-success-soft')).toEqual([])
  })
  it('flags big radius and heavy shadow', () => {
    expect(rules('rounded-2xl rounded-t-3xl shadow-2xl shadow-xl')).toEqual(['radius', 'radius', 'shadow', 'shadow'])
    expect(rules('rounded-xl shadow-lg')).toEqual([])
  })
  it('flags hardcoded rtl and px text sizes', () => {
    expect(rules('<div dir="rtl">')).toEqual(['dir'])
    expect(rules('text-[11px]')).toEqual(['textpx'])
    expect(rules('text-[var(--x)]')).toEqual([])
  })

  it('covers variants and negatives', () => {
    expect(rules('rounded-s-2xl rounded-tl-3xl')).toEqual(['radius', 'radius'])
    expect(rules('shadow-2xl/50')).toEqual(['shadow'])
    expect(rules('text-[10.5px]')).toEqual(['textpx'])
    expect(rules("dir='rtl'")).toEqual(['dir'])
    expect(rules('dir={"rtl"}')).toEqual(['dir'])
    expect(rules("dir={'rtl'}")).toEqual(['dir'])
    expect(rules("{ dir: 'rtl' }")).toEqual(['dir'])
    expect(rules('border-t-slate-200')).toEqual(['palette'])
    expect(rules('ring-offset-slate-100 caret-blue-500')).toEqual(['palette', 'palette'])
    expect(rules('bg-white/80')).toEqual(['palette'])
    expect(rules('text-black')).toEqual(['palette'])
    expect(rules('style="color: rgba(0,0,0,.5)"')).toEqual(['rgb'])
    expect(rules('bg-[rgb(1,2,3)]')).toEqual(['rgb'])
    expect(rules("const c = '#fff'")).toEqual(['hex'])
    expect(rules('const c = "#ffff"; x="#11223344"')).toEqual(['hex', 'hex'])
    expect(rules('hsl(var(--primary))')).toEqual([])
    expect(rules('bg-primary/10 text-navy-foreground')).toEqual([])
  })
})
