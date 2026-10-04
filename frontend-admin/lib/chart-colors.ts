/** Chart series colours from base :root tokens (light/dark aware). Never hex in charts. */
export const CHART_COLORS = ["primary", "electric", "success", "warning", "muted-foreground"].map((t) => `hsl(var(--${t}))`) as readonly string[];
export const CHART_GRID = "hsl(var(--border))";
export const CHART_AXIS = "hsl(var(--muted-foreground))";
