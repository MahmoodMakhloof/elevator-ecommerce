"use client";

import { printElement } from "@/lib/print";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";

interface PrintableProjectDetailsProps {
  project: any;
  offer?: any;
  order?: any;
  children: React.ReactNode;
}

export function PrintableProjectDetails({
  project,
  offer,
  order,
  children,
}: PrintableProjectDetailsProps) {
  const { t, locale } = useLanguage();
  const printRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    if (printRef.current) printElement(printRef.current, `${project.name} - ${t.projectDetails.title}`, locale);
  };

  return (
    <>
      <Button onClick={handlePrint} variant="outline" className="no-print">
        <Printer className="size-4" />
        {t.common.print}
      </Button>
      <div ref={printRef} className="hidden print:block">
        {children}
      </div>
    </>
  );
}
