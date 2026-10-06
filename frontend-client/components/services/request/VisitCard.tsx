"use client";

import { CalendarClock, Phone, User } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { formatCairoDate } from "@/lib/services/labels";
import { RequestCardHeading } from "@/components/services/request/RequestCardHeading";
import type { ServiceRequest } from "@/lib/services/types";

/** SCHEDULED-status card: the confirmed visit date plus the assigned engineer's contact. */
export function VisitCard({ request }: { request: ServiceRequest }) {
  const { locale } = useI18n();
  const ar = locale === "ar";

  return (
    <Card>
      <CardContent className="space-y-4 p-5 md:p-6">
        <RequestCardHeading icon={CalendarClock} title={ar ? "ميعاد المعاينة" : "Inspection visit"} />
        <div className="ps-13">
          {request.scheduledAt ? (
            <p className="text-h3 tabular-nums text-foreground">
              {formatCairoDate(request.scheduledAt, ar ? "ar" : "en")}
            </p>
          ) : (
            <p className="text-small text-muted-foreground">
              {ar ? "هيتحدد قريبًا" : "To be confirmed"}
            </p>
          )}
        </div>

        {(request.engineerName || request.engineerPhone) && (
          <div className="grid gap-x-3 border-t border-border pt-3 sm:grid-cols-2">
            {request.engineerName && (
              <div className="flex min-h-11 items-center gap-2 text-small">
                <User className="size-4 shrink-0 text-muted-foreground" />
                <span className="text-muted-foreground">{ar ? "المهندس" : "Engineer"}</span>
                <span className="font-medium text-foreground">{request.engineerName}</span>
              </div>
            )}
            {request.engineerPhone && (
              <a
                href={`tel:${request.engineerPhone}`}
                className="-mx-1 flex min-h-11 items-center gap-2 rounded px-1 text-small transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Phone className="size-4 shrink-0 text-muted-foreground" />
                <span className="font-medium text-foreground" dir="ltr">
                  {request.engineerPhone}
                </span>
              </a>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
