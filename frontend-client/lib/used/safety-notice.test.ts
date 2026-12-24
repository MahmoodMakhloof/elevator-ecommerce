import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { SafetyNotice } from '@/components/used/kit'
import { I18nProvider } from '@/lib/i18n/context'

const notice = (documents: number) => renderToStaticMarkup(createElement(I18nProvider, null, createElement(SafetyNotice, { documents })))

// Seen on the first real listing (UL-UJZD7V, 2026-12-24): no file was uploaded, and the page said Montra had reviewed one.
it('says Montra reviewed the documents only when the seller uploaded some', () => {
  expect(notice(1)).toContain('راجعت مونترا المستندات المرفوعة فقط')
  expect(notice(0)).not.toContain('راجعت مونترا')
  expect(notice(0)).toContain('لم يرفع البائع شهادة فحص')
})

it('never vouches for the part', () => {
  for (const n of [0, 2]) expect(notice(n)).toMatch(/لا تضمن (?:مونترا )?حالة القطعة/)
})
