"use client";

import { useCallback } from "react";
import { toast as hotToast } from "react-hot-toast";

type ToastVariant = "default" | "destructive";

type ToastOptions = {
  title?: string;
  description?: string;
  variant?: ToastVariant;
};

export function useToast() {
  const toast = useCallback((options: ToastOptions) => {
    const { title, description, variant = "default" } = options;
    const message = description || title;

    if (!message) {
      return;
    }

    if (variant === "destructive") {
      hotToast.error(message, { id: title ?? message });
    } else {
      hotToast.success(message, { id: title ?? message });
    }
  }, []);

  return { toast };
}
