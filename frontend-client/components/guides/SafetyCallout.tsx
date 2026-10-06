import { AlertTriangle } from 'lucide-react'

export function SafetyCallout({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null
  return (
    <aside className="my-6 rounded-md border border-warning/40 bg-warning-soft p-5 md:my-8">
      <div className="mb-3 flex items-center gap-2 font-bold text-warning">
        <AlertTriangle className="h-5 w-5" />
        تنبيهات أمان
      </div>
      <ul className="list-disc space-y-2 ps-5 text-small leading-7 text-foreground/80">
        {warnings.map((w, i) => <li key={i}>{w}</li>)}
      </ul>
    </aside>
  )
}
