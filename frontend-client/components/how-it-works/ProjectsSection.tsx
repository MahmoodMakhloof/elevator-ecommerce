"use client";

import Link from "next/link";
import {
  ArrowRight,
  ArrowUp,
  Boxes,
  Cpu,
  CreditCard,
  DoorOpen,
  FileText,
  ListChecks,
  Package,
  Receipt,
  Truck,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";
import { FlowDiagram, type FlowStep } from "./FlowDiagram";
import { ANCHOR_SCROLL_MARGIN } from "./HowItWorksNav";

/** #projects — path 2: a project with an auto-generated BOM, then the BOM detail. */
export function ProjectsSection() {
  const { t, locale, dir } = useI18n();
  const isRTL = dir === "rtl";
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const steps: FlowStep[] = [
    { icon: FileText, title: L("أدخل مواصفات المشروع", "Enter project specs"), sub: L("الحمولة والأدوار والسرعة", "Capacity, floors, speed") },
    {
      icon: Boxes,
      title: L("قائمة مواد تلقائية", "Auto-BOM built"),
      sub: L("من مواصفاتك، بدون مجهود", "From your specs, no manual work"),
      highlight: true,
    },
    { icon: Receipt, title: L("مونترا بتجهّز عرض السعر", "Montra prepares your quote"), sub: L("عرض سعر نهائي واحد", "One final quote") },
    { icon: ListChecks, title: L("راجع ووافق", "Review & accept"), sub: L("السعر ومدة التوريد قدامك", "Price and lead time up front") },
    { icon: CreditCard, title: L("أكّد وادفع", "Confirm & pay"), sub: L("مقدّم للطلبات الكبيرة", "Deposit for big orders") },
    { icon: Truck, title: L("تابع حتى التوصيل", "Track to delivery"), sub: L("بمستندات كاملة", "Full documentation") },
  ];

  const bom = [
    { name: L("محرك جر 1000 كجم", "Traction Motor 1000kg"), qty: "1" },
    { name: L("كابل فولاذي 8mm", "Steel Cable 8mm"), qty: "120m" },
    { name: L("لوحة تحكم VVVF", "VVVF Control Panel"), qty: "1" },
    { name: L("باب أوتوماتيك", "Automatic Door"), qty: "6" },
  ];

  const projectTypes = [
    { icon: Users, text: L("أسانسير ركاب (Passenger Elevator)", "Passenger Elevator") },
    { icon: Package, text: L("مصعد بضائع (Freight Lift)", "Freight Lift") },
    { icon: DoorOpen, text: L("مصعد بانوراما (Panoramic Elevator)", "Panoramic Elevator") },
    { icon: ArrowUp, text: L("تحديث مصاعد قديمة (Modernization)", "Elevator Modernization") },
  ];

  return (
    <Section id="projects" className={ANCHOR_SCROLL_MARGIN}>
      <SectionHeader
        eyebrow={t.howItWorks.option2.whenToUse}
        title={L("أنشئ مشروعك واستلم عرض سعر واحد", "Create your project, get one quote")}
        description={L(
          "ارفع قائمة المواد ومونترا تبعتلك عرض سعر نهائي تراجعه وتوافق عليه",
          "Upload your BOM; Montra sends one final quote to review and accept"
        )}
      />

      <FlowDiagram steps={steps} isRTL={isRTL} className="mt-8 md:mt-10" />

      <div className="mt-6">
        <Button asChild size="touch" className="w-full sm:w-auto">
          <Link href="/projects/new">
            {t.howItWorks.createProject}
            <ArrowRight className="size-5 rtl:rotate-180" aria-hidden />
          </Link>
        </Button>
      </div>

      {/* Auto-BOM detail: text, then a sample BOM (beside it from md up). */}
      <div className="mt-14 grid items-center gap-8 md:mt-20 md:grid-cols-2 md:gap-10">
        <div className="max-w-[68ch] space-y-5">
          <div className="space-y-3">
            <Badge variant="outline">{L("مشاريع المصاعد", "Elevator Projects")}</Badge>
            <h3 className="text-h3 text-foreground">
              {L("نظام BOM تلقائي لمشاريع تركيب المصاعد", "Automated BOM System for Elevator Installation Projects")}
            </h3>
          </div>
          <p className="text-body text-muted-foreground">
            {L(
              "حدد مواصفات المصعد المطلوب (الحمولة، عدد الأدوار، السرعة) ودع النظام يولد قائمة مواد كاملة (Bill of Materials) تشمل جميع القطع المطلوبة للتركيب. وبعدها فريق مونترا بيراجع قائمة المواد ويبعتلك عرض سعر نهائي واحد.",
              "Specify your elevator requirements (capacity, floors, speed) and let the system generate a complete Bill of Materials including all parts needed for installation. Montra's team then reviews your BOM and sends you one final quote."
            )}
          </p>
          <div className="space-y-3">
            <h4 className="text-body font-semibold text-foreground">
              {L("أنواع المشاريع المدعومة:", "Supported Project Types:")}
            </h4>
            <ul className="grid gap-3">
              {projectTypes.map((type) => (
                <li key={type.text} className="flex items-center gap-3 text-small text-muted-foreground">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded bg-accent">
                    <type.icon className="size-4 text-primary" aria-hidden />
                  </span>
                  {type.text}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <Card className="p-5 md:p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded bg-accent">
              <Cpu className="size-5 text-primary" aria-hidden />
            </span>
            <span className="text-body font-semibold text-foreground">{L("نظام BOM الذكي", "Smart BOM System")}</span>
          </div>
          <ul className="mt-5 space-y-2">
            {bom.map((item) => (
              <li
                key={item.name}
                className="flex items-center justify-between gap-3 rounded border border-border bg-surface p-3"
              >
                <span className="text-small text-foreground">{item.name}</span>
                <Badge variant="outline">{item.qty}</Badge>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
            <span className="text-small font-medium text-muted-foreground">{L("إجمالي القطع", "Total Items")}</span>
            <span className="text-h3 text-primary">
              47 {L("قطعة", "items")}
            </span>
          </div>
        </Card>
      </div>
    </Section>
  );
}
