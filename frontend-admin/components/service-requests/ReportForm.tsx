"use client";

import { useRef, useState } from "react";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { ClipboardList, Loader2, Paperclip, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { ServiceRequest } from "@/lib/service-requests";

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return msg;
  }
  return fallback;
}

export function ReportForm({ request, onSaved }: { request: ServiceRequest; onSaved: () => void }) {
  const [findings, setFindings] = useState(request.reportFindings ?? "");
  const [attachments, setAttachments] = useState<string[]>(request.reportAttachmentUrls ?? []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const result = await apiClient.uploadImage(file);
      setAttachments((prev) => [...prev, result.url]);
    } catch (err) {
      toast.error(errorMessage(err, "تعذّر رفع المرفق"));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (findings.trim().length < 10) {
      toast.error("اكتب تقرير معاينة لا يقل عن 10 أحرف");
      return;
    }
    setSaving(true);
    try {
      await apiClient.recordServiceReport(request.id, {
        findings: findings.trim(),
        attachmentUrls: attachments,
      });
      toast.success("تم حفظ تقرير المعاينة");
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, "تعذّر حفظ التقرير"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ClipboardList className="h-4 w-4" /> تقرير المعاينة
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="findings">نتيجة المعاينة</Label>
          <Textarea
            id="findings"
            value={findings}
            onChange={(e) => setFindings(e.target.value)}
            rows={6}
            disabled={saving}
            placeholder="اكتب ملاحظات المهندس عن حالة البئر، الماكينة، الأسلاك..."
          />
        </div>

        <div className="space-y-2">
          <Label>مرفقات (اختياري)</Label>
          {attachments.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {attachments.map((url, i) => (
                <div key={i} className="group relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`مرفق ${i + 1}`} className="aspect-square w-full rounded-md border border-border object-cover" />
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    onClick={() => removeAttachment(i)}
                    aria-label={`حذف المرفق ${i + 1}`}
                    className="absolute end-1 top-1 size-7 rounded-full opacity-0 shadow-sm transition group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleUpload(file);
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={uploading}
            onClick={() => fileInput.current?.click()}
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
            إضافة مرفق
          </Button>
        </div>

        <Button onClick={handleSubmit} disabled={saving || uploading}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          حفظ تقرير المعاينة
        </Button>
      </CardContent>
    </Card>
  );
}
