"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ShoppingCart,
  CheckCircle2,
  Search,
  Package,
  Cog,
  Settings,
  DoorOpen,
  ArrowUp,
  Users,
  Cpu,
  Clock,
} from "lucide-react";

interface Method1FlowProps {
  t: any;
  locale: string;
  isRTL: boolean;
}

export function Method1Flow({ t, locale, isRTL }: Method1FlowProps) {
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const steps = [
    {
      n: 1,
      icon: Search,
      title: L("تصفح واطلب", "Browse & order"),
      sub: L("ابحث عن القطع المطلوبة", "Find the parts you need"),
    },
    {
      n: 2,
      icon: Cpu,
      title: L("توزيع تلقائي", "Auto assignment"),
      sub: L("أفضل الموردين تلقائياً", "Best traders automatically"),
    },
    {
      n: 3,
      icon: CheckCircle2,
      title: L("التوصيل", "Delivery"),
      sub: L("توصيل مستقل لكل مورد", "Independent delivery per trader"),
    },
  ];

  return (
    <section className="relative mx-auto max-w-6xl">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="space-y-12"
      >
        {/* Header */}
        <div className="mx-auto max-w-2xl space-y-4 text-center">
          <Badge variant="outline">{t.howItWorks.option1.whenToUse}</Badge>
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
            {t.howItWorks.option1.title}
          </h2>
          <p className="leading-relaxed text-muted-foreground">
            {t.howItWorks.option1.description}
          </p>
        </div>

        {/* Steps */}
        <div className="grid gap-6 md:grid-cols-3">
          {steps.map((step, i) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.n}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.04, duration: 0.4, ease: "easeOut" }}
                className="hover-lift relative flex h-full flex-col rounded-xl border border-border bg-card p-6 shadow-sm"
              >
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex size-11 items-center justify-center rounded-lg bg-accent">
                    <Icon className="size-5 text-primary" />
                  </div>
                  <span className="text-2xl font-semibold tracking-tight text-muted-foreground/40">
                    0{step.n}
                  </span>
                </div>
                <h3 className="font-semibold tracking-tight">{step.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{step.sub}</p>

                {/* Step-specific visual */}
                {step.n === 1 && (
                  <div className="mt-5 grid grid-cols-3 gap-2">
                    {[Package, Cog, Settings, DoorOpen, ArrowUp, Package].map(
                      (Ic, idx) => (
                        <div
                          key={idx}
                          className="flex aspect-square items-center justify-center rounded-lg border border-border bg-surface"
                        >
                          <Ic className="size-5 text-muted-foreground" />
                        </div>
                      )
                    )}
                  </div>
                )}

                {step.n === 2 && (
                  <div className="mt-5 space-y-2">
                    {[
                      { name: L("مورد أ", "Trader A"), rating: "4.9" },
                      { name: L("مورد ب", "Trader B"), rating: "4.8" },
                    ].map((trader, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded-lg border border-border bg-surface p-3"
                      >
                        <div className="flex items-center gap-2">
                          <div className="flex size-7 items-center justify-center rounded-md bg-accent">
                            <Users className="size-3.5 text-primary" />
                          </div>
                          <span className="text-sm font-medium">{trader.name}</span>
                        </div>
                        <Badge variant="success">★ {trader.rating}</Badge>
                      </div>
                    ))}
                  </div>
                )}

                {step.n === 3 && (
                  <div className="mt-5 space-y-2">
                    {[
                      {
                        label: L("طلب فرعي 1", "Sub-Order 1"),
                        status: L("تم التوصيل", "Delivered"),
                        icon: CheckCircle2,
                        tone: "text-success",
                      },
                      {
                        label: L("طلب فرعي 2", "Sub-Order 2"),
                        status: L("في الطريق", "In Transit"),
                        icon: Clock,
                        tone: "text-warning",
                      },
                    ].map((d, idx) => {
                      const DIcon = d.icon;
                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-lg border border-border bg-surface p-3"
                        >
                          <div className="flex items-center gap-2.5">
                            <DIcon className={`size-4 ${d.tone}`} />
                            <span className="text-sm font-medium">{d.label}</span>
                          </div>
                          <span className={`text-sm font-medium ${d.tone}`}>
                            {d.status}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>

        {/* CTA */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="text-center"
        >
          <Button size="lg" asChild>
            <Link href="/items">
              <ShoppingCart className="size-5" />
              {t.howItWorks.startShopping}
            </Link>
          </Button>
        </motion.div>
      </motion.div>
    </section>
  );
}
