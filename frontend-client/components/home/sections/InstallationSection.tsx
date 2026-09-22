"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/section-header";
import { ServiceSteps } from "@/components/services/ServiceSteps";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { serviceMinFee } from "@/lib/services/labels";
import { getInstallationSteps } from "@/lib/services/installationSteps";
import { formatCurrency } from "@/lib/utils";

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

/**
 * New-installation pitch: the four-step journey (shared with
 * `app/services/installation/InstallationContent.tsx`), the survey fee, and
 * a booking CTA — so a visitor who never clicks into the full service page
 * still understands the offer and can start it from the home page.
 */
export function InstallationSection() {
  const { locale } = useI18n();
  const config = useSiteConfig();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const minFee = serviceMinFee(config, "NEW_INSTALLATION");
  const steps = getInstallationSteps(L);
  const feeLabel =
    minFee != null
      ? `${L("المعاينة من", "Survey from")} ${formatCurrency(minFee)}`
      : L("السعر حسب المحافظة", "Price depends on the governorate");

  return (
    <section className="border-y border-border bg-surface py-16 md:py-20">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader
          align="center"
          eyebrow={L("تركيب أسانسير جديد", "New elevator installation")}
          eyebrowVariant="electric"
          title={L("ركّب أسانسير جديد", "Install a new elevator")}
          description={L(
            "معاينة هندسية أولاً، وبعدها عرض سعر واضح — ورسوم المعاينة بتتخصم من التنفيذ.",
            "An engineering survey first, then a clear quote — the survey fee is deducted from the execution cost."
          )}
          className="mx-auto mb-10 max-w-2xl"
        />

        <motion.div {...fadeUp}>
          <ServiceSteps steps={steps} />
        </motion.div>

        <div className="mt-8 flex flex-col items-center gap-4 text-center">
          <Badge variant="electric" className="bg-electric/10 text-sm font-semibold">
            {feeLabel}
          </Badge>
          <div className="flex flex-wrap justify-center gap-3">
            <Button size="lg" variant="electric" asChild>
              <Link href="/services/book?type=NEW_INSTALLATION">
                {L("احجز معاينة", "Book a survey")}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/services/installation">{L("اعرف أكتر", "Learn more")}</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
