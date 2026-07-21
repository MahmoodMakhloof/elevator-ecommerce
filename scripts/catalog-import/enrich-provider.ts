import { GoogleGenAI } from '@google/genai'
import { GEMINI_MODEL } from './config'
import { toEnglishName, transliterate } from './glossary'
import type { FamilyCopy } from './types'

export interface FamilyEnrichInput {
  baseNameAr: string
  brandAr: string | null
  categoryNameAr: string
  variantAxis: string | null
  sampleNamesAr: string[]
}

export interface EnrichmentProvider {
  enrichFamily(input: FamilyEnrichInput): Promise<FamilyCopy>
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    nameEn: { type: 'string' },
    descriptionAr: { type: 'string' },
    descriptionEn: { type: 'string' },
    keywords: { type: 'array', items: { type: 'string' } },
    specKeys: { type: 'array', items: { type: 'string' } },
  },
  required: ['nameEn', 'descriptionAr', 'descriptionEn', 'keywords', 'specKeys'],
} as const

const prompt = (i: FamilyEnrichInput): string => `
أنت كاتب محتوى تقني متخصص في قطع غيار المصاعد الكهربائية في السوق المصري.

الفئة: ${i.categoryNameAr}
اسم المنتج الأساسي: ${i.baseNameAr}
الماركة: ${i.brandAr ?? 'غير محددة'}
أمثلة على المقاسات المتاحة: ${i.sampleNamesAr.slice(0, 6).join(' | ')}

اكتب:
1. nameEn: اسم إنجليزي تجاري دقيق للمنتج (بدون المقاس).
2. descriptionAr: وصف عربي من 60 إلى 90 كلمة يشرح الاستخدام، الخامة، ومعايير الجودة،
   موجّه لفنيي وشركات تركيب المصاعد. لا تخترع أرقام مواصفات غير معطاة. لا تذكر أي اسم شركة منافسة.
3. descriptionEn: نفس المحتوى بالإنجليزية من 60 إلى 90 كلمة.
4. keywords: من 5 إلى 8 كلمات مفتاحية مختلطة عربي/إنجليزي يبحث بها المشترون.
5. specKeys: أسماء الخصائص التقنية المناسبة لهذا المنتج بالإنجليزية.

أعد النتيجة بصيغة JSON فقط.`

export class GeminiProvider implements EnrichmentProvider {
  private client: GoogleGenAI

  constructor(apiKey: string) {
    this.client = new GoogleGenAI({ apiKey })
  }

  async enrichFamily(input: FamilyEnrichInput): Promise<FamilyCopy> {
    let lastError: unknown
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await this.client.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt(input),
          config: {
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA as unknown as Record<string, unknown>,
            temperature: 0.7,
          },
        })
        const parsed = JSON.parse(res.text ?? '{}') as FamilyCopy
        if (!parsed.nameEn || !parsed.descriptionAr || !parsed.descriptionEn) {
          throw new Error('incomplete generation')
        }
        return {
          nameEn: parsed.nameEn.trim(),
          descriptionAr: parsed.descriptionAr.trim(),
          descriptionEn: parsed.descriptionEn.trim(),
          keywords: (parsed.keywords ?? []).map((k) => k.trim()).filter(Boolean),
          specKeys: (parsed.specKeys ?? []).map((k) => k.trim()).filter(Boolean),
        }
      } catch (err) {
        lastError = err
        await new Promise((r) => setTimeout(r, 1500 * attempt))
      }
    }
    throw new Error(`enrichment failed: ${String(lastError)}`)
  }
}

/**
 * Deterministic, key-free default. Composes copy from the family's own facts via the
 * domain glossary. Formulaic by design — the honest trade for needing no external API.
 */
export class TemplateProvider implements EnrichmentProvider {
  async enrichFamily(i: FamilyEnrichInput): Promise<FamilyCopy> {
    // toEnglishName strips dangling unit words and romanises anything the glossary
    // doesn't cover, so nameEn/brandEn/categoryEn are always pure Latin script — never
    // untranslated Arabic leaking into the non-null Item.name column.
    const nameEn = toEnglishName(i.baseNameAr) || transliterate(i.baseNameAr)
    const brandAr = i.brandAr?.trim() || null
    const brandEn = brandAr ? toEnglishName(brandAr) || transliterate(brandAr) : null
    const categoryEn = toEnglishName(i.categoryNameAr) || transliterate(i.categoryNameAr)

    const brandClauseAr = brandAr ? ` من إنتاج ${brandAr}` : ''
    const brandClauseEn = brandEn ? ` supplied by ${brandEn}` : ''
    const axisClauseAr = i.variantAxis
      ? ` ويتوفر البند بأكثر من مقاس ليناسب اختلاف أحمال وسرعات التشغيل.`
      : ''
    const axisClauseEn = i.variantAxis
      ? ' The part is available in multiple sizes to suit different operating loads and speeds.'
      : ''

    const descriptionAr =
      `${i.baseNameAr}${brandClauseAr} ضمن فئة ${i.categoryNameAr} لقطع غيار المصاعد الكهربائية. ` +
      `يُستخدم هذا البند في أعمال التركيب والصيانة وفق المواصفات القياسية المتعارف عليها في السوق المصري، ` +
      `ويُورَّد بحالة جديدة وجاهزة للتركيب.${axisClauseAr} ` +
      `للاستفسار عن التوافق مع موديل مصعد بعينه يرجى التواصل مع فريق المبيعات.`

    const descriptionEn =
      `${nameEn}${brandClauseEn}, part of the ${categoryEn} category of elevator spare parts. ` +
      `It is used in installation and maintenance work to the standard specifications common in the ` +
      `Egyptian market, and is supplied new and ready to install.${axisClauseEn} ` +
      `Contact the sales team to confirm compatibility with a specific elevator model.`

    const keywords = [
      i.baseNameAr, nameEn, i.categoryNameAr,
      ...(brandAr ? [brandAr] : []), ...(brandEn ? [brandEn] : []),
      'قطع غيار مصاعد', 'elevator spare parts',
    ].filter((k) => k.trim().length > 0)

    return {
      nameEn,
      descriptionAr: descriptionAr.replace(/\s+/g, ' ').trim(),
      descriptionEn: descriptionEn.replace(/\s+/g, ' ').trim(),
      keywords: [...new Set(keywords)],
      specKeys: i.variantAxis ? [i.variantAxis] : [],
    }
  }
}

/** Gemini when a key is present, otherwise the deterministic template generator. */
export const selectProvider = (): EnrichmentProvider => {
  const apiKey = process.env.GEMINI_API_KEY
  if (apiKey) {
    console.log('enrichment provider: Gemini')
    return new GeminiProvider(apiKey)
  }
  console.log('enrichment provider: template (no GEMINI_API_KEY set)')
  return new TemplateProvider()
}
