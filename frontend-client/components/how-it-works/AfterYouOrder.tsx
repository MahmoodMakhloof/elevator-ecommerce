"use client";

import { motion } from "framer-motion";
import {
  Landmark,
  Banknote,
  CheckCircle2,
  Cog,
  Truck,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
  FileText,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/ui/section-header";
import { FlowDiagram, type FlowStep } from "./FlowDiagram";

interface AfterYouOrderProps {
  locale: string;
  isRTL: boolean;
}

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

/**
 * The "after you order" stretch of the journey — how payment works, the order
 * status timeline, and returns. This is the part customers ask about most and
 * was missing from the page. Copy is inline AR/EN so the two stay in lockstep.
 */
export function AfterYouOrder({ locale, isRTL }: AfterYouOrderProps) {
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const payments = [
    {
      icon: Landmark,
      title: L("تحويل بنكي أو إنستاباي", "Bank transfer or InstaPay"),
      desc: L("على حساب مونترا، وبنأكد الطلب بعد مراجعة الإيصال", "To Montra's account; we confirm your order once the receipt checks out"),
    },
    {
      icon: Banknote,
      title: L("عربون والباقي عند الاستلام", "Deposit, balance on delivery"),
      desc: L("لو العربون متاح: حوّل جزء دلوقتي والباقي كاش للمندوب", "When deposits are on: transfer part now, pay the rest in cash to the courier"),
    },
  ];

  const timeline: FlowStep[] = [
    {
      icon: CheckCircle2,
      title: L("تم التأكيد", "Confirmed"),
      sub: L("استلمنا الدفع", "Payment received"),
      tone: "success",
    },
    {
      icon: Cog,
      title: L("قيد التجهيز", "Processing"),
      sub: L("بنجهّز طلبك", "We prepare your order"),
    },
    {
      icon: Truck,
      title: L("تم الشحن", "Shipped"),
      sub: L("في الطريق مع تتبّع", "On the way, with tracking"),
    },
    {
      icon: PackageCheck,
      title: L("تم التوصيل", "Delivered"),
      sub: L("بإذن تسليم وموثّق", "With a signed delivery note"),
      tone: "success",
    },
  ];

  return (
    <div className="space-y-12">
      <motion.div {...fadeUp} className="mb-2">
        <SectionHeader
          align="center"
          className="mx-auto max-w-2xl"
          eyebrow={L("بعد ما تطلب", "After You Order")}
          title={L("الدفع والتتبّع حتى التوصيل", "Payment & tracking, all the way to your door")}
          description={L(
            "بمجرد تأكيد طلبك، تدفع بأمان وتتابع كل خطوة حتى الاستلام — وإذا احتجت إرجاعاً أو استبدالاً إحنا بنتابعه لحد ما يتحل.",
            "Once your order is placed you pay securely and follow every step to delivery — and if you need a return or exchange, we follow it through until it's resolved."
          )}
        />
      </motion.div>

      {/* Payment methods */}
      <motion.div {...fadeUp} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {payments.map((p, i) => (
            <Card key={i} className="hover-lift h-full">
              <CardContent className="flex items-start gap-4 p-5">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent">
                  <p.icon className="size-5 text-primary" />
                </div>
                <div>
                  <h4 className="font-semibold leading-tight tracking-tight">{p.title}</h4>
                  <p className="mt-1 text-sm text-muted-foreground">{p.desc}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Deposit note */}
        <div className="flex items-start gap-3 rounded-lg border border-primary/20 bg-accent p-4">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
          <p className="text-sm leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground">
              {L("المشاريع الكبيرة:", "Large projects:")}
            </span>{" "}
            {L(
              "قد نطلب دفعة مقدّمة لحجز التوريد وبدء التنفيذ، والباقي عند التوصيل.",
              "we may ask for a deposit to reserve stock and start the work, with the balance due on delivery."
            )}
          </p>
        </div>
      </motion.div>

      {/* Status timeline */}
      <motion.div {...fadeUp} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold tracking-tight">
            {L("حالة الطلب خطوة بخطوة", "Your order status, step by step")}
          </h3>
          <Badge variant="outline" className="gap-1.5">
            <FileText className="size-3.5" />
            {L("موثّق بالكامل", "Fully documented")}
          </Badge>
        </div>
        <FlowDiagram steps={timeline} isRTL={isRTL} />
      </motion.div>

      {/* Returns */}
      <motion.div {...fadeUp}>
        <Card>
          <CardContent className="flex flex-col items-start gap-4 p-4 sm:flex-row sm:items-center">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent">
              <RotateCcw className="size-6 text-primary" />
            </div>
            <div className="flex-1">
              <h4 className="font-semibold tracking-tight">
                {L("إرجاع واستبدال بدون تعقيد", "Returns & exchanges, made simple")}
              </h4>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {L(
                  "في حالة وجود مشكلة بالقطعة، تقدر تطلب الإرجاع أو الاستبدال من صفحة طلباتك خلال فترة الإرجاع، وإحنا بنتابعها نيابة عنك لحد ما تتحل.",
                  "If something's wrong with a part, request a return or exchange from your orders within the return window — we follow it through on your behalf until it's resolved."
                )}
              </p>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
