"use client";

import { useState } from "react";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { Ban, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";

function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const msg = (err.response?.data as { message?: string } | undefined)?.message;
    if (msg) return msg;
  }
  return fallback;
}

export function CancelDialog({ requestId, onCancelled }: { requestId: string; onCancelled: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const handleCancel = async () => {
    if (reason.trim().length < 3) {
      toast.error("اكتب سبب الإلغاء");
      return;
    }
    setSaving(true);
    try {
      await apiClient.cancelServiceRequest(requestId, reason.trim());
      toast.success("تم إلغاء الطلب");
      setOpen(false);
      setReason("");
      onCancelled();
    } catch (err) {
      toast.error(errorMessage(err, "تعذّر إلغاء الطلب"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setReason(""); }}>
      <DialogTrigger asChild>
        <Button variant="outline" className="border-destructive text-destructive hover:bg-destructive/10">
          <Ban className="h-4 w-4" /> إلغاء الطلب
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>إلغاء طلب الخدمة</DialogTitle>
          <DialogDescription>سيتم إخطار العميل بالإلغاء. اكتب السبب.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="cancel-reason">سبب الإلغاء</Label>
          <Textarea
            id="cancel-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            disabled={saving}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
            تراجع
          </Button>
          <Button variant="destructive" onClick={handleCancel} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            تأكيد الإلغاء
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
