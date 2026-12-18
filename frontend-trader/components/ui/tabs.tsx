"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

import { useOptionalI18n } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import { useScrollFade } from "@/lib/use-scroll-fade";

/**
 * Radix tabs on tokens. `dir` follows the active locale so arrow-key
 * navigation is reversed in Arabic. TabsList scrolls horizontally on narrow
 * screens instead of overflowing the page.
 */
function Tabs({ className, dir, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  const i18n = useOptionalI18n();
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      dir={dir ?? i18n?.dir}
      className={cn("flex flex-col gap-3", className)}
      {...props}
    />
  );
}

function TabsList({ className, style, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  const [attach, fadeStyle] = useScrollFade<HTMLDivElement>('[data-state="active"]');
  return (
    <TabsPrimitive.List
      ref={attach}
      data-slot="tabs-list"
      className={cn(
        "scrollbar-hide inline-flex h-10 w-fit max-w-full items-center justify-start overflow-x-auto rounded-md border border-border bg-muted p-1 text-muted-foreground",
        className
      )}
      style={{ ...style, ...fadeStyle }}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "inline-flex h-full flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm px-3 text-sm font-medium text-muted-foreground transition-[color,background-color,box-shadow] outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
