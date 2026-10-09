"use client";

import { CalendarClock, Phone, User } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { formatCairoDate } from "@/lib/services/labels";
import type { ServiceRequest } from "@/lib/services/types";

/** SCHEDULED-status card: the confirmed visit date plus the assigned engineer's contact. */
export function VisitCard({ request }: { request: ServiceRequest }) {
  const { locale } = useI18n();
  const ar = locale === "ar";

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex items-start gap-2">
          <CalendarClock className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              {ar ? "ميعاد المعاينة" : "Inspection visit"}
            </h2>
            {request.scheduledAt ? (
              <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
                {formatCairoDate(request.scheduledAt, ar ? "ar" : "en")}
              </p>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {ar ? "هيتحدد قريبًا" : "To be confirmed"}
              </p>
            )}
          </div>
        </div>

        {(request.engineerName || request.engineerPhone) && (
          <div className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-2">
            {request.engineerName && (
              <div className="flex items-center gap-2 text-sm">
                <User className="size-4 shrink-0 text-muted-foreground" />
                <span className="text-muted-foreground">{ar ? "المهندس" : "Engineer"}</span>
                <span className="font-medium text-foreground">{request.engineerName}</span>
              </div>
            )}
            {request.engineerPhone && (
              <a
                href={`tel:${request.engineerPhone}`}
                className="flex items-center gap-2 text-sm hover:text-primary"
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
