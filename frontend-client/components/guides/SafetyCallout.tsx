import { AlertTriangle } from 'lucide-react'

export function SafetyCallout({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null
  return (
    <aside dir="rtl" className="my-8 rounded-xl border border-amber-300/60 bg-amber-50 p-5 dark:border-amber-500/30 dark:bg-amber-950/30">
      <div className="mb-3 flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
        <AlertTriangle className="h-5 w-5" />
        تنبيهات أمان
      </div>
      <ul className="list-disc space-y-2 pr-5 text-sm leading-7 text-amber-900 dark:text-amber-100">
        {warnings.map((w, i) => <li key={i}>{w}</li>)}
      </ul>
    </aside>
  )
}
