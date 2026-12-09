"use client";

import { useEffect } from "react";
import { captureFirstTouch } from "@/lib/attribution/capture";

/** Remembers where the visitor first came from (UTM / QR / ref code). Renders nothing. */
export function AttributionCapture() {
  useEffect(() => {
    captureFirstTouch();
  }, []);
  return null;
}
