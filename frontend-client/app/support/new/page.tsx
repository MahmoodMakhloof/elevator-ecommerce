"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { useRequireAuth } from "@/hooks/use-require-auth";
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
import {
  ArrowLeft,
  LifeBuoy,
  Type,
  Tag,
  MessageSquare,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { readSupportRef, refCategory, type TicketRef } from "@/lib/support-ref";
import { useV10 } from "@/lib/i18n/v10";

const categories: { value: string; ar: string; en: string }[] = [
  { value: "Quote Request", ar: "طلب عرض سعر", en: "Quote Request" },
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
  // Gate up front (same as /support) so visitors never type into a form
  // they can't submit; the redirect param brings them back after login.
  const { ready } = useRequireAuth();
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    category: "",
    message: "",
  });
  const [prefilled, setPrefilled] = useState(false);
  const v10 = useV10();
  // Opened from an order / request / job / tender / cabin page: the ticket carries `ref`.
  const [ref, setRef] = useState<(TicketRef & { label: string | null }) | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const r = readSupportRef(window.location.search);
    if (!r) return;
    setRef(r);
    setFormData((prev) => (prev.category ? prev : { ...prev, category: refCategory(r.type) }));
  }, []);

  // Prefill from a "Request a quote" link on an item's page, e.g.
  // /support/new?itemId=...&itemName=.... Read from window (not
  // useSearchParams) to avoid a Suspense boundary requirement, matching the
  // pattern in app/login/page.tsx. Runs once so it never clobbers edits.
  useEffect(() => {
    if (prefilled || typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const itemName = sp.get("itemName");
    if (!itemName) return;
    const itemId = sp.get("itemId");
    setFormData({
      title:
        locale === "ar" ? `طلب عرض سعر: ${itemName}` : `Quote request: ${itemName}`,
      category: "Quote Request",
      message:
        locale === "ar"
          ? `أرغب في الحصول على عرض سعر للمنتج التالي:\n\nالمنتج: ${itemName}${
              itemId ? `\nمعرّف المنتج: ${itemId}` : ""
            }\n\n`
          : `I'd like a price quote for the following item:\n\nItem: ${itemName}${
              itemId ? `\nItem ID: ${itemId}` : ""
            }\n\n`,
    });
    setPrefilled(true);
  }, [prefilled, locale]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiClient.createTicket({ ...formData, ...(ref ? { ref: { type: ref.type, id: ref.id } } : {}) });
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

  if (!ready) return null;

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-2xl px-3 sm:px-5 lg:px-8 py-8 lg:py-16">
        <div className="space-y-5">
          {/* Header */}
          <div className="space-y-5">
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
            <div className="flex items-center gap-4">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                <LifeBuoy className="size-6" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  {L("إنشاء تذكرة جديدة", "Create a new ticket")}
                </h1>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {L(
                    "أخبرنا بالمشكلة وسنرد عليك في أقرب وقت. نتابع طلبات المتجر والكبائن، ونستقبل بلاغات إساءة الاستخدام في الصفقات المباشرة مع التجار والفنيين.",
                    "Tell us what's wrong and we'll get back to you shortly. We follow up on store and cabin orders, and take abuse reports about direct deals with traders and technicians."
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Form card */}
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle>{L("تفاصيل التذكرة", "Ticket details")}</CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <form onSubmit={handleSubmit} className="space-y-4">
                {ref ? (
                  <p data-testid="support-ref" className="m-0 flex flex-wrap items-center gap-2 rounded-md bg-action-soft px-3 py-2 text-[13px] text-action-text">
                    <span className="font-semibold">{v10.support.about}:</span>
                    <span>{v10.support.refs[ref.type]?.(ref.label ?? "") ?? ref.type}</span>
                  </p>
                ) : null}
                <div className="space-y-2">
                  <Label htmlFor="title" className="flex items-center gap-1.5">
                    <Type className="size-3.5 text-muted-foreground" />
                    {L("العنوان", "Title")}
                    <span className="text-destructive">*</span>
                  </Label>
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
                  <Label htmlFor="category" className="flex items-center gap-1.5">
                    <Tag className="size-3.5 text-muted-foreground" />
                    {L("الفئة", "Category")}
                  </Label>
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
                  <Label htmlFor="message" className="flex items-center gap-1.5">
                    <MessageSquare className="size-3.5 text-muted-foreground" />
                    {L("الرسالة", "Message")}
                    <span className="text-destructive">*</span>
                  </Label>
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

                <div className="flex items-start gap-2 rounded-md bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
                  <span>
                    {L(
                      "بياناتك آمنة. سيتواصل معك فريق الدعم عبر هذه التذكرة وبريدك الإلكتروني.",
                      "Your details are safe. Our support team will reach you via this ticket and your email."
                    )}
                  </span>
                </div>

                <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => router.push("/support")}
                    className="sm:w-auto"
                  >
                    {L("إلغاء", "Cancel")}
                  </Button>
                  <Button
                    type="submit"
                    variant="electric"
                    disabled={loading}
                    className="sm:ms-auto"
                  >
                    {loading
                      ? L("جاري الإنشاء...", "Creating...")
                      : L("إنشاء التذكرة", "Create ticket")}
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
