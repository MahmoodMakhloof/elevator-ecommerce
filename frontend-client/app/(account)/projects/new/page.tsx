"use client";

import { ProjectForm } from "@/components/projects/ProjectForm";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { GuidancePanel } from "@/components/ui/guidance-panel";
import { PageContainer } from "@/components/layout/PageContainer";
import Link from "next/link";
import { LifeBuoy, ArrowRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";

export default function NewProjectPage() {
  const { t, locale } = useI18n();
  const { contact } = useSiteConfig();
  const helpEmail = contact.supportEmail || contact.email;
  const helpPhone = contact.phonePrimary;
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  return (
    <PageContainer>
      {/* Flow template: one focused column, the step indicator lives in
          ProjectForm, and its primary action sits in a sticky bar on phones. */}
      <div className="mx-auto max-w-3xl space-y-6 md:space-y-8">
        {/* Montra-centred copy: customers never deal with suppliers — Montra
            reviews the BOM and publishes one quote (was "let verified
            suppliers compete to supply it"). */}
        <PageHeader
          breadcrumb={
            <Link
              href="/projects"
              className="-ms-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-small text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowRight className="size-4 ltr:rotate-180" />
              {t.projects.myProjects}
            </Link>
          }
          title={L("إنشاء مشروع تركيب", "Create installation project")}
          description={L(
            "اكتب مواصفات مشروعك، وفريق مونترا الهندسي هيراجع قائمة المواد ويبعتلك عرض سعر واحد شامل.",
            "Enter your project specs — Montra's engineering team reviews the bill of materials and sends you one all-inclusive quote."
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
          <CardContent className="flex items-start gap-4 p-5 md:p-6">
            <div className="shrink-0 rounded-md bg-accent p-2.5">
              <LifeBuoy className="size-5 text-primary" />
            </div>
            <div className="min-w-0">
              <h2 className="text-body font-semibold text-foreground">
                {L("تحتاج مساعدة؟", "Need help?")}
              </h2>
              <p className="mt-1 text-small leading-relaxed text-muted-foreground">
                {L(
                  "إذا لم تكن متأكداً من كيفية تحديد المواصفات أو تحتاج مساعدة، فريق الدعم لدينا هنا لمساعدتك. تواصل معنا على ",
                  "If you're not sure how to structure your specifications or need assistance, our support team is here to help. Contact us at "
                )}
                <a
                  href={`mailto:${helpEmail}`}
                  className="break-all font-medium text-primary hover:underline"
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
    </PageContainer>
  );
}
