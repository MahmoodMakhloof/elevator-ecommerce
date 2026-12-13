import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHART_COLORS, CHART_GRID, CHART_AXIS } from "../../chart-colors";

test("every token used in CHART_COLORS, CHART_GRID, CHART_AXIS is defined in a :root block", () => {
  // Shared tokens come from packages/tokens via tokens.generated.css (imported by
  // globals.css); app-only tokens stay in globals.css. Either may define them.
  const definedTokens = new Set<string>();
  for (const file of ["../../../app/tokens.generated.css", "../../../app/globals.css"]) {
    const css = readFileSync(new URL(file, import.meta.url), "utf8");
    for (const block of css.matchAll(/:root\s*\{([\s\S]*?)\}/g)) {
      for (const match of block[1].matchAll(/--([a-z0-9-]+):/g)) definedTokens.add(match[1]);
    }
  }

  // Extract all var(--X) references from the chart constants
  const chartUsage = [CHART_COLORS, [CHART_GRID, CHART_AXIS]].flat();
  const referencedTokens = new Set<string>();
  for (const usage of chartUsage) {
    const matches = usage.match(/var\(--([a-z-]+)\)/g) || [];
    for (const match of matches) {
      const token = match.match(/--([a-z-]+)/)?.[1];
      if (token) referencedTokens.add(token);
    }
  }

  // Assert every referenced token is defined in :root
  for (const token of referencedTokens) {
    assert.ok(
      definedTokens.has(token),
      `Token --${token} is used in CHART_COLORS/CHART_GRID/CHART_AXIS but not defined in :root`,
    );
  }
});
