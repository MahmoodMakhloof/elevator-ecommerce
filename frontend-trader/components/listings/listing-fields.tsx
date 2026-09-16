"use client";

import * as React from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseWholeNumber, type WholeNumberResult } from "@/lib/catalog";
import { useI18n, type Messages } from "@/lib/i18n";

export interface ListingNumbers {
  supplierPrice: string;
  stock: string;
  leadTimeDays: string;
}

export type ListingNumberErrors = Partial<Record<keyof ListingNumbers, string>>;

export interface ParsedListingNumbers {
  supplierPrice: number;
  stock: number;
  leadTimeDays: number;
}

function messageFor(
  result: Extract<WholeNumberResult, { ok: false }>,
  t: Messages,
  minMessage: string,
): string {
  switch (result.error) {
    case "required":
      return t.validation.required;
    case "number":
      return t.validation.number;
    case "integer":
      return t.validation.integer;
    case "min":
      return minMessage;
  }
}

/**
 * Validate price (whole pounds, >= 1), stock and lead time (whole, >= 0).
 * Returns the parsed numbers or per-field localized errors.
 */
export function validateListingNumbers(
  values: ListingNumbers,
  t: Messages,
): { ok: true; value: ParsedListingNumbers } | { ok: false; errors: ListingNumberErrors } {
  const price = parseWholeNumber(values.supplierPrice, 1);
  const stock = parseWholeNumber(values.stock, 0);
  const lead = parseWholeNumber(values.leadTimeDays, 0);
  const errors: ListingNumberErrors = {};
  if (!price.ok) errors.supplierPrice = messageFor(price, t, t.listings.priceMin);
  if (!stock.ok) errors.stock = messageFor(stock, t, t.validation.nonNegativeNumber);
  if (!lead.ok) errors.leadTimeDays = messageFor(lead, t, t.validation.nonNegativeNumber);
  if (price.ok && stock.ok && lead.ok) {
    return { ok: true, value: { supplierPrice: price.value, stock: stock.value, leadTimeDays: lead.value } };
  }
  return { ok: false, errors };
}

interface NumberFieldProps {
  id: string;
  label: string;
  hint: string;
  value: string;
  min: number;
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  inputRef?: React.Ref<HTMLInputElement>;
}

function NumberField({ id, label, hint, value, min, error, disabled, onChange, inputRef }: NumberFieldProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>
        {label}
        <span className="text-destructive" aria-hidden="true">*</span>
      </Label>
      <Input
        ref={inputRef}
        id={id}
        type="number"
        inputMode="numeric"
        step={1}
        min={min}
        dir="ltr"
        className="text-start"
        value={value}
        disabled={disabled}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${errorId} ${hintId}` : hintId}
        onChange={(e) => onChange(e.target.value)}
      />
      {error ? (
        <p id={errorId} className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
      <p id={hintId} className="text-xs leading-relaxed text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}

export interface ListingFieldsProps {
  values: ListingNumbers;
  errors: ListingNumberErrors;
  disabled?: boolean;
  onChange: (field: keyof ListingNumbers, value: string) => void;
  /** Focus target for the stock field (used after a stock conflict). */
  stockRef?: React.Ref<HTMLInputElement>;
}

/** Price, stock and lead-time inputs shared by the new and edit listing forms. */
export function ListingFields({ values, errors, disabled, onChange, stockRef }: ListingFieldsProps) {
  const { t } = useI18n();
  const baseId = React.useId();
  return (
    <div className="flex flex-col gap-5">
      <NumberField
        id={`${baseId}-price`}
        label={t.listings.supplierPrice}
        hint={t.listings.supplierPriceHint}
        value={values.supplierPrice}
        min={1}
        error={errors.supplierPrice}
        disabled={disabled}
        onChange={(v) => onChange("supplierPrice", v)}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <NumberField
          id={`${baseId}-stock`}
          label={t.listings.stock}
          hint={t.listings.stockHint}
          value={values.stock}
          min={0}
          error={errors.stock}
          disabled={disabled}
          onChange={(v) => onChange("stock", v)}
          inputRef={stockRef}
        />
        <NumberField
          id={`${baseId}-lead`}
          label={t.listings.leadTimeDays}
          hint={t.listings.leadTimeHint}
          value={values.leadTimeDays}
          min={0}
          error={errors.leadTimeDays}
          disabled={disabled}
          onChange={(v) => onChange("leadTimeDays", v)}
        />
      </div>
    </div>
  );
}
