import "server-only";
import { fetchFromApi } from "@/lib/api/server";
import type { CalculatorConfig } from "./types";

/**
 * The admin's rate card for the calculator pages. Degrades to disabled (the
 * pages then ask for a quote) — a failing API never blanks the page.
 */
export async function fetchCalculatorConfig(): Promise<CalculatorConfig> {
  try {
    const cfg = await fetchFromApi<CalculatorConfig>("/client/calculator/config", undefined, { revalidate: 300 });
    return cfg && cfg.enabled === true && cfg.rates ? cfg : { enabled: false };
  } catch {
    return { enabled: false };
  }
}
