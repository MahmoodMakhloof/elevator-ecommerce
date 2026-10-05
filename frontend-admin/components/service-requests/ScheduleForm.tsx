"use client";

import { useState } from "react";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { CalendarClock, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient } from "@/lib/api/client";
import { ServiceRequest } from "@/lib/service-requests";

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return msg;
  }
  return fallback;
}

/** ISO string -> value a <input type="datetime-local"> accepts, in the
 * browser's local time (there is no timezone-aware datetime-local input). */
function toLocalInputValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ScheduleForm({ request, onSaved }: { request: ServiceRequest; onSaved: () => void }) {
  const isReschedule = request.status === "SCHEDULED";
  const [scheduledAt, setScheduledAt] = useState(() => toLocalInputValue(request.scheduledAt));
  const [engineerName, setEngineerName] = useState(request.engineerName ?? "");
  const [engineerPhone, setEngineerPhone] = useState(request.engineerPhone ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (!scheduledAt) {
      toast.error("اختر ميعاد الزيارة");
      return;
    }
    if (engineerName.trim().length < 2) {
      toast.error("اكتب اسم المهندس");
      return;
    }
    setSaving(true);
    try {
      await apiClient.scheduleServiceVisit(request.id, {
        scheduledAt: new Date(scheduledAt).toISOString(),
        engineerName: engineerName.trim(),
        engineerPhone: engineerPhone.trim() || undefined,
      });
      toast.success(isReschedule ? "تم تحديث الميعاد" : "تم تحديد الميعاد");
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, "تعذّر حفظ الميعاد"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarClock className="h-4 w-4" /> {isReschedule ? "إعادة جدولة الزيارة" : "تحديد ميعاد الزيارة"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="scheduledAt">ميعاد الزيارة</Label>
          <Input
            id="scheduledAt"
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            disabled={saving}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="engineerName">اسم المهندس</Label>
            <Input
              id="engineerName"
              value={engineerName}
              onChange={(e) => setEngineerName(e.target.value)}
              disabled={saving}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="engineerPhone">تليفون المهندس (اختياري)</Label>
            <Input
              id="engineerPhone"
              dir="ltr"
              value={engineerPhone}
              onChange={(e) => setEngineerPhone(e.target.value)}
              disabled={saving}
            />
          </div>
        </div>
        <Button onClick={handleSubmit} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {isReschedule ? "إعادة جدولة" : "تحديد الميعاد"}
        </Button>
      </CardContent>
    </Card>
  );
}
