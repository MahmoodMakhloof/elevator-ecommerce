"use client";

import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

interface BarcodeProps {
  value: string;
  /** Width of the narrowest bar in px. 1px ≈ 0.26mm on paper — scanner-safe. */
  barWidth?: number;
  height?: number;
  color?: string;
  className?: string;
}

/**
 * Code 128 barcode rendered as plain SVG attributes (no CSS), so it survives
 * being copied into the stylesheet-less print window by `printElement`.
 */
export function Barcode({
  value,
  barWidth = 1,
  height = 44,
  color = "#0b1b33",
  className,
}: BarcodeProps) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!ref.current || !value) return;
    try {
      JsBarcode(ref.current, value, {
        format: "CODE128",
        width: barWidth,
        height,
        margin: 0,
        displayValue: false,
        background: "transparent",
        lineColor: color,
      });
    } catch {
      // An unencodable value leaves the SVG empty rather than breaking the page.
    }
  }, [value, barWidth, height, color]);

  return <svg ref={ref} className={className} role="img" aria-label={value} />;
}
