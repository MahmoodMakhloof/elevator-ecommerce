import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { ADMIN_LOCALE } from "./i18n";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(
  amount: number,
  currency: string = "EGP"
): string {
  // Whole pounds everywhere: "75 EGP" not "75.00 EGP" (owner request).
  return new Intl.NumberFormat(ADMIN_LOCALE, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(input?: string | Date): string {
  if (!input) return "";
  return new Intl.DateTimeFormat(ADMIN_LOCALE, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(input));
}
