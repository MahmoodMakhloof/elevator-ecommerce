import "server-only";
import { fetchFromApi } from "@/lib/api/server";
import { estimateSearch } from "./estimate";
import type {
  CalculatorBuildingType,
  CalculatorConfig,
  CalculatorEstimate,
  EstimateQuery,
  EstimateResponse,
  PriceTableResponse,
} from "./types";

/**
 * Which calculator choices are priced. Degrades to disabled (the pages then
 * ask for a quote) — a failing API never blanks the page.
 */
export async function fetchCalculatorConfig(): Promise<CalculatorConfig> {
  try {
    const cfg = await fetchFromApi<CalculatorConfig>("/client/calculator/config", undefined, { revalidate: 300 });
    return cfg && cfg.enabled === true && cfg.options ? cfg : { enabled: false };
  } catch {
    return { enabled: false };
  }
}

/** The total range for the page's preset, so the first estimate is in the HTML. */
export async function fetchCalculatorEstimate(query: EstimateQuery): Promise<CalculatorEstimate | null> {
  try {
    const res = await fetchFromApi<EstimateResponse>(`/client/calculator/estimate?${estimateSearch(query)}`, undefined, {
      revalidate: 300,
    });
    return res?.priced ? res : null;
  } catch {
    return null;
  }
}

/** Total ranges for several floor counts at once, for the price tables printed in the HTML. */
export async function fetchPriceTable(
  buildingType: CalculatorBuildingType,
  floors: number[],
): Promise<Extract<PriceTableResponse, { enabled: true }> | null> {
  try {
    const res = await fetchFromApi<PriceTableResponse>(
      `/client/calculator/table?buildingType=${buildingType}&floors=${floors.join(",")}`,
      undefined,
      { revalidate: 300 },
    );
    return res?.enabled && res.rows.length ? res : null;
  } catch {
    return null;
  }
}
