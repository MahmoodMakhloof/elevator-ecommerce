import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHART_COLORS, CHART_GRID, CHART_AXIS } from "../../chart-colors";

test("every token used in CHART_COLORS, CHART_GRID, CHART_AXIS is defined in globals.css :root", () => {
  const css = readFileSync(new URL("../../../app/globals.css", import.meta.url), "utf8");

  // Extract all --X: ... declarations from :root block (lines before @theme inline)
  const rootBlock = css.match(/:root\s*\{([\s\S]*?)\}/)?.[1] || "";
  const definedTokens = new Set<string>();
  for (const match of rootBlock.matchAll(/--([a-z-]+):/g)) {
    definedTokens.add(match[1]);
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
