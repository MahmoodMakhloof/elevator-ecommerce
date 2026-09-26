import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildPrintDocument, PRINT_FRAME_CSP, PRINT_FRAME_SANDBOX } from '../print'

const DOC = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>DN</title>
<script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"></script>
</head><body><svg id="barcode"></svg><p>note: </body> inside text</p></body></html>`

test('sandbox never combines allow-scripts with allow-same-origin', () => {
  const tokens = PRINT_FRAME_SANDBOX.split(/\s+/)
  assert.ok(tokens.includes('allow-scripts'))
  assert.ok(tokens.includes('allow-modals'), 'print() needs allow-modals in a sandbox')
  assert.ok(!tokens.includes('allow-same-origin'))
  assert.ok(!tokens.some((t) => t.startsWith('allow-top-navigation')))
  assert.ok(!tokens.includes('allow-popups'))
})

test('CSP limits external scripts to JsBarcode and blocks network calls', () => {
  assert.match(PRINT_FRAME_CSP, /script-src 'unsafe-inline' https:\/\/cdn\.jsdelivr\.net\/npm\/jsbarcode@3\.11\.5\/(;|$)/)
  assert.match(PRINT_FRAME_CSP, /connect-src 'none'/)
  assert.match(PRINT_FRAME_CSP, /form-action 'none'/)
  assert.match(PRINT_FRAME_CSP, /base-uri 'none'/)
  assert.doesNotMatch(PRINT_FRAME_CSP, /"/)
})

test('CSP meta goes right after <head>, before any script', () => {
  const out = buildPrintDocument(DOC, 'tok')
  const meta = out.indexOf('http-equiv="Content-Security-Policy"')
  assert.ok(meta > out.indexOf('<head>'))
  assert.ok(meta < out.indexOf('<script'))
  assert.ok(meta < out.indexOf('<meta charset'))
})

test('print bootstrap is appended before the last </body> with its token', () => {
  const out = buildPrintDocument(DOC, 'job-123')
  const boot = out.indexOf('"job-123"')
  assert.ok(boot > out.indexOf('inside text'))
  assert.ok(boot < out.toLowerCase().lastIndexOf('</body>'))
  assert.match(out, /window\.print\(\)/)
})

test('documents without <head>/<body> still get CSP first and bootstrap last', () => {
  const out = buildPrintDocument('<p>x</p>', 't')
  assert.ok(out.startsWith('<meta http-equiv="Content-Security-Policy"'))
  assert.ok(out.trimEnd().endsWith('</script>'))
})
