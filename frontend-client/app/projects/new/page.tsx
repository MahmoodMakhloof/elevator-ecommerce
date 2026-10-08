"use client";

import { ProjectForm } from "@/components/projects/ProjectForm";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { GuidancePanel } from "@/components/ui/guidance-panel";
import Link from "next/link";
import { FileText, LifeBuoy, ArrowLeft } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";

export default function NewProjectPage() {
  const { t, locale } = useI18n();
  const { contact } = useSiteConfig();
  const helpEmail = contact.supportEmail || contact.email;
  const helpPhone = contact.phonePrimary;
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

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
              "املأ مواصفات مشروعك وفريق مونترا يجهّز لك عرض سعر واحد للمشروع كله لتوريده.",
              "Fill in your project specs and the Montra team prepares one quotation for the whole project to supply it."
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
                    href={`mailto:${helpEmail}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {helpEmail}
                  </a>
                  {L(" أو اتصل على ", " or call ")}
                  <a
                    href={`tel:${(helpPhone ?? "").replace(/[^\d+]/g, "")}`}
                    className="font-medium text-primary hover:underline"
                    dir="ltr"
                  >
                    {helpPhone}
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
