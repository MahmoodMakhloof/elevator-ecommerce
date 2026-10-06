"use client";

import { ClipboardList, Paperclip } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import type { ServiceRequest } from "@/lib/services/types";
import { RequestCardHeading } from "@/components/services/request/RequestCardHeading";

/**
 * The engineer's inspection findings (INSPECTED and later). Renders nothing
 * when the report hasn't been filed yet — callers gate on `inspectedAt`
 * being set, but this stays defensive in case findings arrive alone.
 */
export function ReportCard({ request }: { request: ServiceRequest }) {
  const { locale } = useI18n();
  const ar = locale === "ar";

  const hasAttachments = (request.reportAttachmentUrls?.length ?? 0) > 0;
  if (!request.reportFindings && !hasAttachments) return null;

  return (
    <Card>
      <CardContent className="space-y-4 p-5 md:p-6">
        <RequestCardHeading icon={ClipboardList} title={ar ? "تقرير المعاينة" : "Inspection report"} />

        {request.reportFindings && (
          <p className="whitespace-pre-line text-body leading-relaxed text-foreground">
            {request.reportFindings}
          </p>
        )}

        {hasAttachments && (
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-caption font-medium text-muted-foreground">
              <Paperclip className="size-3.5" />
              {ar ? "مرفقات" : "Attachments"}
            </p>
            <div className="flex flex-wrap gap-2">
              {request.reportAttachmentUrls!.map((url, idx) => (
                <a
                  key={`${url}-${idx}`}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block size-20 overflow-hidden rounded-md border border-border bg-surface"
                >
                  <img src={url} alt="" className="size-full object-cover" />
                </a>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
