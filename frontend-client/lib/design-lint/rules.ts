export type RuleId = 'hex' | 'rgb' | 'palette' | 'radius' | 'shadow' | 'dir' | 'textpx'
export type Violation = { rule: RuleId; match: string }

const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'

const PREFIX =
  'bg|text|border(?:-[trblxyse])?|from|to|via|ring(?:-offset)?|fill|stroke|outline|divide(?:-[xy])?|decoration|placeholder|shadow|accent|caret'

const RULES: [RuleId, RegExp][] = [
  ['hex', /\[#[0-9a-fA-F]{3,8}\]|(?:fill|stroke|color|stopColor)=["']#[0-9a-fA-F]{3,8}["']|["'`]#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})["'`]/g],
  ['rgb', /\b(?:rgba?|hsla?)\((?!\s*var\()/g],
  ['palette', new RegExp(`\\b(?:${PREFIX})-(?:${PALETTE})-\\d{2,3}\\b`, 'g')],
  ['palette', /\b(?:bg|text|border(?:-[trblxyse])?|from|to|via|ring|fill|stroke)-(?:white|black)\b/g],
  ['radius', /\brounded(?:-[a-z]{1,2})?-(?:2xl|3xl|4xl)\b/g],
  ['shadow', /\bshadow-(?:xl|2xl)\b/g],
  ['dir', /\bdir=["']rtl["']|\bdir=\{\s*["']rtl["']\s*\}|\bdir:\s*["']rtl["']/g],
  ['textpx', /\btext-\[\d+(?:\.\d+)?px\]/g],
]

export function findViolations(source: string): Violation[] {
  const out: { rule: RuleId; match: string; index: number }[] = []
  for (const [rule, re] of RULES) {
    for (const m of source.matchAll(re)) out.push({ rule, match: m[0], index: m.index ?? 0 })
  }
  return out.sort((a, b) => a.index - b.index).map(({ rule, match }) => ({ rule, match }))
}
