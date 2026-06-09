"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowLeft, LifeBuoy } from "lucide-react";
import Link from "next/link";
import { toast } from "react-hot-toast";

const categories: { value: string; ar: string; en: string }[] = [
  { value: "Order Issue", ar: "مشكلة في الطلب", en: "Order Issue" },
  { value: "Payment Problem", ar: "مشكلة في الدفع", en: "Payment Problem" },
  { value: "Product Quality", ar: "جودة المنتج", en: "Product Quality" },
  { value: "Shipping Delay", ar: "تأخير الشحن", en: "Shipping Delay" },
  { value: "Account Issue", ar: "مشكلة في الحساب", en: "Account Issue" },
  { value: "Technical Support", ar: "الدعم الفني", en: "Technical Support" },
  { value: "Other", ar: "أخرى", en: "Other" },
];

export default function NewTicketPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    category: "",
    message: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push("/login?redirect=/support/new");
      return;
    }

    setLoading(true);
    try {
      await apiClient.createTicket(formData);
      toast.success(L("تم إنشاء التذكرة بنجاح", "Ticket created successfully"));
      router.push("/support");
    } catch (error: any) {
      toast.error(
        error.response?.data?.message ||
          L("فشل إنشاء التذكرة", "Failed to create ticket")
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-2xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="space-y-8">
          <div className="space-y-4">
            <Button
              variant="ghost"
              size="sm"
              asChild
              className="-ms-2 text-muted-foreground"
            >
              <Link href="/support">
                <ArrowLeft className="size-4 rtl:rotate-180" />
                {L("العودة للتذاكر", "Back to tickets")}
              </Link>
            </Button>
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-xl bg-accent">
                <LifeBuoy className="size-5 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  {L("إنشاء تذكرة جديدة", "Create a new ticket")}
                </h1>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {L(
                    "أخبرنا بالمشكلة وسنرد عليك في أقرب وقت.",
                    "Tell us what's wrong and we'll get back to you shortly."
                  )}
                </p>
              </div>
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{L("تفاصيل التذكرة", "Ticket details")}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="title">{L("العنوان", "Title")} *</Label>
                  <Input
                    id="title"
                    placeholder={L(
                      "وصف موجز للمشكلة",
                      "Brief description of your issue"
                    )}
                    value={formData.title}
                    onChange={(e) =>
                      setFormData({ ...formData, title: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="category">{L("الفئة", "Category")}</Label>
                  <Select
                    value={formData.category}
                    onValueChange={(value) =>
                      setFormData({ ...formData, category: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue
                        placeholder={L("اختر فئة", "Select a category")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((cat) => (
                        <SelectItem key={cat.value} value={cat.value}>
                          {L(cat.ar, cat.en)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="message">{L("الرسالة", "Message")} *</Label>
                  <Textarea
                    id="message"
                    placeholder={L(
                      "صف مشكلتك بالتفصيل...",
                      "Describe your issue in detail..."
                    )}
                    value={formData.message}
                    onChange={(e) =>
                      setFormData({ ...formData, message: e.target.value })
                    }
                    rows={8}
                    required
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <Button type="submit" disabled={loading}>
                    {loading
                      ? L("جاري الإنشاء...", "Creating...")
                      : L("إنشاء التذكرة", "Create ticket")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => router.push("/support")}
                  >
                    {L("إلغاء", "Cancel")}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
