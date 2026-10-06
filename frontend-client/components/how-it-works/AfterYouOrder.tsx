"use client";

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
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/ui/section-header";
import { FlowDiagram, type FlowStep } from "./FlowDiagram";

interface AfterYouOrderProps {
  locale: string;
  isRTL: boolean;
}

/**
 * The "after you order" stretch of the journey — how payment works, the order
 * status timeline, and returns. This is the part customers ask about most.
 * Copy is inline AR/EN so the two stay in lockstep. Rendered inside the
 * page's `#after` Section, so it brings no section wrapper of its own.
 */
export function AfterYouOrder({ locale, isRTL }: AfterYouOrderProps) {
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const payments = [
    {
      icon: Landmark,
      title: L("تحويل بنكي أو إنستاباي", "Bank transfer or InstaPay"),
      desc: L(
        "حوّل المبلغ كامل على حساب مونترا، وبنأكد الطلب بعد مراجعة الإيصال",
        "Transfer the full amount to Montra's account; we confirm your order once the receipt checks out"
      ),
    },
    {
      icon: Banknote,
      title: L("عربون والباقي عند الاستلام", "Deposit, balance on delivery"),
      desc: L(
        "لو العربون متاح: حوّل جزء دلوقتي والباقي كاش للمندوب",
        "When deposits are on: transfer part now, pay the rest in cash to the courier"
      ),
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
      sub: L("المورد يجهّز طلبك", "Supplier prepares your items"),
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
    <div className="space-y-10 md:space-y-12">
      <SectionHeader
        eyebrow={L("بعد ما تطلب", "After You Order")}
        title={L("الدفع والتتبّع حتى التوصيل", "Payment & tracking, all the way to your door")}
        description={L(
          "بمجرد تأكيد طلبك، تدفع بأمان وتتابع كل خطوة حتى الاستلام — وإذا احتجت إرجاعاً أو استبدالاً نتولّى الأمر مع المورد.",
          "Once your order is placed you pay securely and follow every step to delivery — and if you need a return or exchange, we handle it with the supplier."
        )}
      />

      {/* Payment methods */}
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {payments.map((p) => (
            <Card key={p.title} className="flex h-full items-start gap-4 p-5 md:p-6">
              <span className="flex size-11 shrink-0 items-center justify-center rounded bg-accent">
                <p.icon className="size-5 text-primary" aria-hidden />
              </span>
              <div>
                <h3 className="text-h3 text-foreground">{p.title}</h3>
                <p className="mt-1 text-small text-muted-foreground">{p.desc}</p>
              </div>
            </Card>
          ))}
        </div>

        {/* Deposit + no-unpaid-shipping note */}
        <div className="flex items-start gap-3 rounded-md border border-primary/20 bg-accent p-4">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <p className="text-small text-muted-foreground">
            <span className="font-semibold text-foreground">
              {L("المشاريع الكبيرة:", "Large projects:")}
            </span>{" "}
            {L(
              "قد نطلب دفعة مقدّمة لحجز التوريد وبدء التنفيذ، والباقي عند التوصيل. ومفيش طلب بيتشحن قبل ما الدفع يتأكد.",
              "we may ask for a deposit to reserve stock and start the work, with the balance due on delivery. No order ships before its payment is confirmed."
            )}
          </p>
        </div>
      </div>

      {/* Status timeline */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-h3 text-foreground">
            {L("حالة الطلب خطوة بخطوة", "Your order status, step by step")}
          </h3>
          <Badge variant="outline">
            <FileText aria-hidden />
            {L("موثّق بالكامل", "Fully documented")}
          </Badge>
        </div>
        <FlowDiagram steps={timeline} isRTL={isRTL} />
      </div>

      {/* Returns */}
      <Card className="flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center md:p-6">
        <span className="flex size-12 shrink-0 items-center justify-center rounded bg-accent">
          <RotateCcw className="size-6 text-primary" aria-hidden />
        </span>
        <div className="flex-1">
          <h3 className="text-h3 text-foreground">
            {L("إرجاع واستبدال بدون تعقيد", "Returns & exchanges, made simple")}
          </h3>
          <p className="mt-1 text-small text-muted-foreground">
            {L(
              "في حالة وجود مشكلة بالقطعة، تقدر تطلب الإرجاع أو الاستبدال من صفحة طلباتك خلال فترة الإرجاع، ونتابعها مع المورد نيابة عنك.",
              "If something's wrong with a part, request a return or exchange from your orders within the return window — we follow it up with the supplier on your behalf."
            )}
          </p>
        </div>
      </Card>
    </div>
  );
}
