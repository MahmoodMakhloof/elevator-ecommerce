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
import { PageHeader } from "@/components/ui/page-header";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { PageContainer } from "@/components/layout/PageContainer";
import { TICKET_CATEGORIES as categories } from "@/components/support/ticket-categories";
import {
  ArrowRight,
  Type,
  Tag,
  MessageSquare,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { toast } from "react-hot-toast";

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

  if (!ready) return null;

  const submitLabel = loading
    ? L("جاري الإنشاء...", "Creating...")
    : L("إنشاء التذكرة", "Create ticket");

  return (
    <PageContainer>
      {/* Flow template (bare route): one focused column; on phones the submit
          lives in the sticky bar and targets the form by id, so the same
          handleSubmit + native `required` checks run. */}
      <div className="mx-auto max-w-2xl space-y-6 md:space-y-8">
        <PageHeader
          breadcrumb={
            <Link
              href="/support"
              className="-ms-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-small text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowRight className="size-4 ltr:rotate-180" />
              {L("العودة للتذاكر", "Back to tickets")}
            </Link>
          }
          title={L("إنشاء تذكرة جديدة", "Create a new ticket")}
          description={L(
            "أخبرنا بالمشكلة وسنرد عليك في أقرب وقت.",
            "Tell us what's wrong and we'll get back to you shortly."
          )}
        />

        <Card>
          <CardHeader className="border-b border-border">
            <CardTitle className="text-h3">
              {L("تفاصيل التذكرة", "Ticket details")}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-6 md:p-6">
            <form id="new-ticket-form" onSubmit={handleSubmit} className="space-y-6">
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
                  <SelectTrigger id="category">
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

              <div className="flex items-start gap-2 rounded bg-surface p-3 text-small leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
                <span>
                  {L(
                    "بياناتك آمنة. سيتواصل معك فريق الدعم عبر هذه التذكرة وبريدك الإلكتروني.",
                    "Your details are safe. Our support team will reach you via this ticket and your email."
                  )}
                </span>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 md:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => router.push("/support")}
                  className="md:w-auto"
                >
                  {L("إلغاء", "Cancel")}
                </Button>
                {/* Phones submit from the sticky bar below (one electric CTA on screen). */}
                <Button
                  type="submit"
                  variant="electric"
                  size="lg"
                  disabled={loading}
                  className="hidden md:ms-auto md:inline-flex"
                >
                  {submitLabel}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <StickyActionBar>
        <Button
          type="submit"
          form="new-ticket-form"
          variant="electric"
          size="touch"
          disabled={loading}
        >
          {submitLabel}
        </Button>
      </StickyActionBar>
    </PageContainer>
  );
}
