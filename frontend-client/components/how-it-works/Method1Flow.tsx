"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/ui/section-header";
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
  ArrowRight,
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
        <SectionHeader
          align="center"
          className="mx-auto max-w-2xl"
          eyebrow={t.howItWorks.option1.whenToUse}
          title={t.howItWorks.option1.title}
          description={t.howItWorks.option1.description}
        />

        {/* Engineered step rail */}
        <div className="relative">
          {/* Connecting rail (desktop) */}
          <div
            className="pointer-events-none absolute inset-x-0 top-[3.25rem] hidden md:block"
            aria-hidden
          >
            <div className="mx-[16.66%] h-px bg-gradient-to-r from-transparent via-border-strong to-transparent" />
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {steps.map((step, i) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={step.n}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.06, duration: 0.4, ease: "easeOut" }}
                  className="relative"
                >
                  {/* Step index node sitting on the rail */}
                  <div className="relative z-10 mb-5 flex items-center justify-center">
                    <span className="flex size-[3.25rem] items-center justify-center rounded-full border border-border bg-card text-base font-bold tracking-tight text-foreground shadow-sm">
                      <span className="flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
                        {step.n}
                      </span>
                    </span>
                    {i < steps.length - 1 && (
                      <ArrowRight className="absolute size-4 text-border-strong ltr:left-full rtl:right-full md:hidden rtl:rotate-180" />
                    )}
                  </div>

                  <div className="hover-lift relative flex h-full flex-col rounded-lg border border-border bg-card p-6 shadow-sm">
                    <div className="mb-4 flex items-center gap-3">
                      <div className="flex size-11 items-center justify-center rounded-lg bg-accent">
                        <Icon className="size-5 text-primary" />
                      </div>
                      <div>
                        <h3 className="font-semibold leading-tight tracking-tight">
                          {step.title}
                        </h3>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                          {step.sub}
                        </p>
                      </div>
                    </div>

                    {/* Step-specific visual */}
                    {step.n === 1 && (
                      <div className="mt-2 grid grid-cols-3 gap-2 rounded-md border border-border bg-surface/60 p-2">
                        {[Package, Cog, Settings, DoorOpen, ArrowUp, Package].map(
                          (Ic, idx) => (
                            <div
                              key={idx}
                              className="flex aspect-square items-center justify-center rounded-md border border-border bg-card"
                            >
                              <Ic className="size-5 text-muted-foreground" />
                            </div>
                          )
                        )}
                      </div>
                    )}

                    {step.n === 2 && (
                      <div className="mt-2 space-y-2">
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
                      <div className="mt-2 space-y-2">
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
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* CTA */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="text-center"
        >
          <Button variant="electric" size="lg" asChild>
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
