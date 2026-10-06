"use client";

import type { ChangeEvent } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n";
import { CheckoutStepHeader } from "./CheckoutStepHeader";
import type { CheckoutFormData } from "./types";

/** Step 1 — contact details. State and change handler belong to the checkout page. */
export function ContactSection({
  formData,
  onChange,
}: {
  formData: CheckoutFormData;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
}) {
  const { locale } = useI18n();

  return (
    <section id="checkout-contact" className="scroll-mt-24 p-5 md:p-6">
      <CheckoutStepHeader
        step={1}
        title={locale === "ar" ? "بيانات التواصل" : "Contact details"}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="fullName">
            {locale === "ar" ? "الاسم الكامل" : "Full name"}
          </Label>
          <Input
            id="fullName"
            name="fullName"
            autoComplete="name"
            value={formData.fullName}
            onChange={onChange}
            required
            placeholder={locale === "ar" ? "محمد أحمد" : "John Doe"}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="phone">
            {locale === "ar" ? "رقم الهاتف" : "Phone"}
          </Label>
          <Input
            id="phone"
            name="phone"
            type="tel"
            dir="ltr"
            autoComplete="tel"
            className="rtl:text-end"
            value={formData.phone}
            onChange={onChange}
            required
            placeholder="01xxxxxxxxx"
          />
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="email">
            {locale === "ar" ? "البريد الإلكتروني" : "Email"}
          </Label>
          <Input
            id="email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            className="rtl:text-end"
            value={formData.email}
            onChange={onChange}
            required
            placeholder="name@company.com"
          />
        </div>
      </div>
    </section>
  );
}
