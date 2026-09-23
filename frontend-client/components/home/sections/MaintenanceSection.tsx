"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { SectionHeader } from "@/components/ui/section-header";
import { ServiceTypeCard } from "@/components/services/ServiceTypeCard";
import { EmergencyCallout } from "@/components/services/EmergencyCallout";
import { useI18n } from "@/lib/i18n";

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

/**
 * Maintenance & repair pitch: the three non-installation service types, an
 * emergency callout for urgent breakdowns, and a link into the fault guides.
 */
export function MaintenanceSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  return (
    <section className="py-16 md:py-20">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader
          align="center"
          title={L("صيانة وإصلاح", "Maintenance and repair")}
          className="mx-auto mb-10 max-w-2xl"
        />

        <motion.div {...fadeUp} className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <ServiceTypeCard type="REPAIR" />
          <ServiceTypeCard type="MAINTENANCE_CONTRACT" />
          <ServiceTypeCard type="MODERNIZATION" />
        </motion.div>

        <motion.div {...fadeUp} transition={{ ...fadeUp.transition, delay: 0.05 }} className="mt-8">
          <EmergencyCallout />
        </motion.div>

        <div className="pt-8 text-center">
          <Link
            href="/guides"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            {L("دليل الأعطال الشائعة", "Common fault guides")}
            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </div>
      </div>
    </section>
  );
}
