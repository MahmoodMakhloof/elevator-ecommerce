"use client";

import * as React from "react";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { cn } from "@/lib/utils";

const RadioGroup = RadioGroupPrimitive.Root;

interface RadioGroupItemProps
  extends React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Item> {
  label?: string;
  description?: string;
}

const RadioGroupItem = React.forwardRef<
  React.ElementRef<typeof RadioGroupPrimitive.Item>,
  RadioGroupItemProps
>(({ className, label, description, ...props }, ref) => {
  return (
    <label className="flex cursor-pointer flex-col gap-1 rounded-2xl border border-border/70 p-4 hover:border-primary">
      <div className="flex items-center gap-3">
        <RadioGroupPrimitive.Item
          ref={ref}
          className={cn(
            "h-5 w-5 rounded-full border border-border text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            className
          )}
          {...props}
        >
          <RadioGroupPrimitive.Indicator className="flex h-full w-full items-center justify-center">
            <span className="h-2.5 w-2.5 rounded-full bg-primary" />
          </RadioGroupPrimitive.Indicator>
        </RadioGroupPrimitive.Item>
        {label && <span className="font-medium">{label}</span>}
      </div>
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </label>
  );
});
RadioGroupItem.displayName = "RadioGroupItem";

export { RadioGroup, RadioGroupItem };

