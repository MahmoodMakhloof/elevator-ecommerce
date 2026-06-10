import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number, currency = "EGP") {
  return new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency,
    maximumFractionDigits: 2
  }).format(amount);
}

export function truncate(text = "", length = 120) {
  if (text.length <= length) return text;
  return `${text.slice(0, length)}…`;
}

export function formatDate(input?: string | Date, locale: "ar" | "en" = "en") {
  if (!input) return "";
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(input));
}

