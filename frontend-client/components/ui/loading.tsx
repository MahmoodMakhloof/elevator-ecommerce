"use client";

import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-6 w-6 animate-spin text-primary", className)} />;
}

interface ButtonLoadingProps extends ButtonProps {
  label?: string;
}

export function ButtonLoading({ label = "Please wait...", ...props }: ButtonLoadingProps) {
  return (
    <Button disabled {...props}>
      <Loader2 className="me-2 h-4 w-4 animate-spin" />
      {label}
    </Button>
  );
}

