"use client";

import { ProjectForm } from "@/components/projects/ProjectForm";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { GuidancePanel } from "@/components/ui/guidance-panel";
import Link from "next/link";
import {
  FileText,
  CheckCircle2,
  LifeBuoy,
  Sparkles,
  ArrowLeft,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";

export default function NewProjectPage() {
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const tips = [
    {
      icon: FileText,
      title: L("حضّر مواصفاتك", "Prepare your specs"),
      description: L(
        "حدد مواصفات المشروع بدقة للحصول على قائمة مواد دقيقة.",
        "Define your project specifications accurately for a precise BOM."
      ),
    },
    {
      icon: Sparkles,
      title: L("توليد تلقائي", "Auto generation"),
      description: L(
        "نولّد قائمة المواد تلقائياً بناءً على مواصفاتك.",
        "We automatically generate the Bill of Materials from your specs."
      ),
    },
    {
      icon: CheckCircle2,
      title: L("كن محدداً", "Be specific"),
      description: L(
        "كلما كانت التفاصيل أكثر، كانت العروض أدق.",
        "The more detail you provide, the more accurate your quotes."
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="space-y-8">
          {/* Header */}
          <PageHeader
            className="mb-0"
            breadcrumb={
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  className="-ms-2 text-muted-foreground"
                >
                  <Link href="/projects">
                    <ArrowLeft className="size-4 rtl:rotate-180" />
                    {t.projects.myProjects}
                  </Link>
                </Button>
                <Badge variant="electric" className="uppercase tracking-wide">
                  <FileText className="size-3.5" />
                  {t.projects.createNew}
                </Badge>
              </div>
            }
            title={L("إنشاء مشروع تركيب", "Create installation project")}
            description={L(
              "حدد مواصفات المبنى والمصعد. سنقوم بتوليد قائمة المواد تلقائياً وإرسال طلبات عروض أسعار للموردين المعتمدين الذين سيتنافسون على مشروعك.",
              "Define your building and elevator specifications. We'll generate a bill of materials and automatically send RFQs to verified suppliers who will compete for your business."
            )}
          />

          {/* Guidance */}
          <GuidancePanel
            storageKey="projects"
            title={t.guidance.projects.title}
            steps={[
              t.guidance.projects.step1,
              t.guidance.projects.step2,
              t.guidance.projects.step3,
              t.guidance.projects.step4,
              t.guidance.projects.step5,
            ]}
            learnMoreHref="/how-it-works#projects"
          />

          {/* Tips — premium ink panel */}
          <Card className="relative overflow-hidden rounded-lg border-0 bg-ink text-ink-foreground">
            <div className="blueprint-grid pointer-events-none absolute inset-0 opacity-60" />
            <CardContent className="relative p-6 sm:p-8">
              <div className="mb-5 flex items-start gap-3">
                <div className="rounded-lg bg-electric/15 p-2.5 text-electric">
                  <Sparkles className="size-5" />
                </div>
                <div>
                  <h3 className="font-semibold tracking-tight">
                    {L("نصائح لإنشاء مشروعك", "Tips for creating your project")}
                  </h3>
                  <p className="mt-0.5 text-sm text-ink-foreground/70">
                    {L(
                      "اتبع هذه الإرشادات للحصول على أفضل العروض.",
                      "Follow these guidelines to get the best supplier quotes."
                    )}
                  </p>
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                {tips.map((tip) => {
                  const Icon = tip.icon;
                  return (
                    <div
                      key={tip.title}
                      className="flex items-start gap-3 rounded-lg border border-ink-foreground/10 bg-ink-foreground/5 p-4"
                    >
                      <div className="shrink-0 rounded-lg bg-ink-foreground/10 p-2 text-electric">
                        <Icon className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{tip.title}</p>
                        <p className="mt-1 text-xs leading-relaxed text-ink-foreground/65">
                          {tip.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Form */}
          <ProjectForm />

          {/* Help */}
          <Card className="border-dashed">
            <CardContent className="flex items-start gap-4 p-6">
              <div className="shrink-0 rounded-lg bg-accent p-2.5">
                <LifeBuoy className="size-5 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold tracking-tight">
                  {L("تحتاج مساعدة؟", "Need help?")}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                  {L(
                    "إذا لم تكن متأكداً من كيفية تحديد المواصفات أو تحتاج مساعدة، فريق الدعم لدينا هنا لمساعدتك. تواصل معنا على ",
                    "If you're not sure how to structure your specifications or need assistance, our support team is here to help. Contact us at "
                  )}
                  <a
                    href="mailto:support@montra.io"
                    className="font-medium text-primary hover:underline"
                  >
                    support@montra.io
                  </a>
                  {L(" أو اتصل على ", " or call ")}
                  <a
                    href="tel:+201005551212"
                    className="font-medium text-primary hover:underline"
                    dir="ltr"
                  >
                    +20 100 555 1212
                  </a>
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
