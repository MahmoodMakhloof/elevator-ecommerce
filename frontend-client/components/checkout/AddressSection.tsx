"use client";

import type { ChangeEvent } from "react";
import { BookmarkPlus, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CheckoutStepHeader } from "./CheckoutStepHeader";
import type { CheckoutFormData, CheckoutSection, SavedAddress } from "./types";

/**
 * Step 2 — delivery address. Presentational: every handler (apply/delete a
 * saved address, governorate → destination section, save address) is the
 * checkout page's, passed in unchanged.
 */
export function AddressSection({
  formData,
  onChange,
  sections,
  onGovernorateChange,
  savedAddresses,
  onApplySavedAddress,
  onDeleteSavedAddress,
  showSaveAddress,
  onShowSaveAddress,
  addressLabel,
  onAddressLabelChange,
  savingAddress,
  onSaveAddress,
}: {
  formData: CheckoutFormData;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  sections: CheckoutSection[];
  onGovernorateChange: (value: string) => void;
  savedAddresses: SavedAddress[];
  onApplySavedAddress: (address: SavedAddress) => void;
  onDeleteSavedAddress: (id: string) => void;
  showSaveAddress: boolean;
  onShowSaveAddress: (show: boolean) => void;
  addressLabel: string;
  onAddressLabelChange: (value: string) => void;
  savingAddress: boolean;
  onSaveAddress: () => void;
}) {
  const { locale } = useI18n();

  return (
    <section id="checkout-address" className="scroll-mt-24 p-5 md:p-6">
      <CheckoutStepHeader
        step={2}
        title={locale === "ar" ? "عنوان التوصيل" : "Delivery address"}
      />

      {savedAddresses.length > 0 && (
        <div className="mb-5">
          <p className="mb-2 text-small font-medium text-muted-foreground">
            {locale === "ar" ? "عناوينك المحفوظة" : "Your saved addresses"}
          </p>
          <ul className="flex flex-wrap gap-2">
            {savedAddresses.map((address) => {
              const active =
                formData.street === address.street &&
                formData.city === address.city;
              return (
                <li
                  key={address.id}
                  className={cn(
                    "flex min-w-0 max-w-full items-center rounded border bg-card transition-colors",
                    active
                      ? "border-primary bg-accent/40"
                      : "border-border hover:border-primary/50"
                  )}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    aria-pressed={active}
                    onClick={() => onApplySavedAddress(address)}
                    className="h-11 min-w-0 flex-1 justify-start gap-2 overflow-hidden pe-1 ps-3 text-start font-normal hover:bg-transparent"
                  >
                    {active && <Check className="text-primary" />}
                    <span className="shrink-0 font-semibold">{address.label}</span>
                    <span className="min-w-0 max-w-48 truncate text-muted-foreground">
                      {address.street}
                    </span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={locale === "ar" ? "حذف العنوان" : "Delete address"}
                    onClick={() => onDeleteSavedAddress(address.id)}
                    className="h-11 w-11 shrink-0 text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
                  >
                    <X />
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-6">
        <div className="space-y-1.5 md:col-span-6">
          <Label htmlFor="street">
            {locale === "ar" ? "الشارع / العنوان" : "Street address"}
          </Label>
          <Input
            id="street"
            name="street"
            autoComplete="street-address"
            value={formData.street}
            onChange={onChange}
            required
            placeholder={
              locale === "ar"
                ? "اسم الشارع، رقم المبنى"
                : "Street name, building no."
            }
          />
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="destinationSectionId">
            {locale === "ar" ? "المحافظة" : "Governorate"}
          </Label>
          <Select
            value={formData.destinationSectionId}
            onValueChange={onGovernorateChange}
            required
          >
            <SelectTrigger id="destinationSectionId">
              <SelectValue
                placeholder={
                  locale === "ar" ? "اختر المحافظة" : "Select governorate"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {sections.map((section) => (
                <SelectItem key={section.id} value={section.id}>
                  {locale === "ar"
                    ? section.nameAr || section.name
                    : section.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="city">
            {locale === "ar" ? "المدينة" : "City"}
          </Label>
          <Input
            id="city"
            name="city"
            autoComplete="address-level2"
            value={formData.city}
            onChange={onChange}
            required
          />
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="postalCode">
            {locale === "ar" ? "الرمز البريدي" : "Postal code"}
            <span className="ms-1 font-normal text-muted-foreground">
              {locale === "ar" ? "(اختياري)" : "(optional)"}
            </span>
          </Label>
          <Input
            id="postalCode"
            name="postalCode"
            autoComplete="postal-code"
            inputMode="numeric"
            value={formData.postalCode}
            onChange={onChange}
          />
        </div>
      </div>

      {/* Save for next time — tucked away until asked for */}
      <div className="mt-4">
        {showSaveAddress ? (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="min-w-0 flex-1 sm:max-w-xs"
              aria-label={locale === "ar" ? "اسم العنوان" : "Address label"}
              placeholder={
                locale === "ar"
                  ? "اسم العنوان (المخزن، الموقع...)"
                  : "Label (warehouse, site...)"
              }
              value={addressLabel}
              onChange={(e) => onAddressLabelChange(e.target.value)}
            />
            <Button
              type="button"
              size="lg"
              variant="outline"
              disabled={savingAddress}
              onClick={onSaveAddress}
            >
              {locale === "ar" ? "حفظ" : "Save"}
            </Button>
            <Button
              type="button"
              size="lg"
              variant="ghost"
              onClick={() => onShowSaveAddress(false)}
            >
              {locale === "ar" ? "إلغاء" : "Cancel"}
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="link"
            onClick={() => onShowSaveAddress(true)}
            className="h-11 px-0"
          >
            <BookmarkPlus />
            {locale === "ar"
              ? "احفظ العنوان ده للطلبات الجاية"
              : "Save this address for next time"}
          </Button>
        )}
      </div>
    </section>
  );
}
