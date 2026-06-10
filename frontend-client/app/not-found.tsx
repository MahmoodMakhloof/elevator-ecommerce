"use client";

import Link from "next/link";
import { Home, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export default function NotFound() {
  const { t } = useI18n();

  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-background px-4 py-16">
      <div className="mx-auto flex max-w-md flex-col items-center text-center">
        <p
          className="text-[7rem] font-bold leading-none tracking-tight text-border-strong sm:text-[9rem]"
          aria-hidden="true"
        >
          404
        </p>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {t.notFound.title}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          {t.notFound.description}
        </p>
        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Button variant="electric" size="lg" asChild>
            <Link href="/">
              <Home className="size-4" />
              {t.notFound.backHome}
            </Link>
          </Button>
          <Button variant="outline" size="lg" asChild>
            <Link href="/items">
              <Search className="size-4" />
              {t.notFound.browseParts}
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
