import type { Metadata } from 'next'
import { ALL_GUIDES } from '@/content/guides'
import { GuideHubGrid } from '@/components/guides/GuideHubGrid'

export const metadata: Metadata = {
  title: 'دليل صيانة المصاعد — تشخيص وإصلاح الأعطال | Montra',
  description:
    'دليل عملي شامل لفنّي المصاعد: تشخيص وإصلاح أعطال المصاعد الكهربائية والميكانيكية خطوة بخطوة، مع تحذيرات الأمان وقطع الغيار المناسبة من Montra.',
  alternates: { canonical: 'https://montralift.com/دليل-صيانة-المصاعد' },
}

export default function GuidesHubPage() {
  return (
    <main dir="rtl" className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-3 text-2xl font-extrabold md:text-3xl">دليل صيانة المصاعد</h1>
      <p className="mb-8 max-w-2xl leading-8 text-muted-foreground">
        مرجع عملي لفنّيي ومهندسي صيانة المصاعد. كل عطل متشرح بطريقة منظّمة: تحديد العطل، حصره، سببه،
        إصلاحه، ومتابعته — مع تنبيهات الأمان وقطع الغيار اللازمة.
      </p>
      <GuideHubGrid guides={ALL_GUIDES} />
    </main>
  )
}
