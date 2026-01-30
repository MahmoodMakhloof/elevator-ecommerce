"use client";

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
  const { t } = useLanguage();
  const printRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    const printContent = printRef.current;
    if (!printContent) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const styles = `
      <style>
        @media print {
          @page {
            size: A4;
            margin: 20mm;
          }
          body {
            font-family: Arial, sans-serif;
            color: #000;
            background: #fff;
          }
          .no-print {
            display: none !important;
          }
          .print-header {
            text-align: center;
            margin-bottom: 30px;
            border-bottom: 2px solid #000;
            padding-bottom: 20px;
          }
          .print-section {
            margin-bottom: 25px;
            page-break-inside: avoid;
          }
          .print-section h2 {
            font-size: 18px;
            font-weight: bold;
            margin-bottom: 10px;
            border-bottom: 1px solid #ccc;
            padding-bottom: 5px;
          }
          .print-section h3 {
            font-size: 16px;
            font-weight: bold;
            margin-bottom: 8px;
          }
          .print-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 10px;
          }
          .print-table th,
          .print-table td {
            border: 1px solid #ddd;
            padding: 8px;
            text-align: left;
          }
          .print-table th {
            background-color: #f5f5f5;
            font-weight: bold;
          }
          .print-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 15px;
            margin-top: 10px;
          }
          .print-grid-item {
            padding: 10px;
            border: 1px solid #ddd;
            border-radius: 4px;
          }
          .print-grid-item label {
            font-weight: bold;
            display: block;
            margin-bottom: 5px;
            font-size: 12px;
            color: #666;
          }
          .print-grid-item value {
            display: block;
            font-size: 14px;
          }
          .print-footer {
            margin-top: 40px;
            text-align: center;
            font-size: 12px;
            color: #666;
            border-top: 1px solid #ccc;
            padding-top: 20px;
          }
        }
      </style>
    `;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${project.name} - ${t.projectDetails.title}</title>
          ${styles}
        </head>
        <body>
          ${printContent.innerHTML}
        </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();
    
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };

  return (
    <>
      <Button
        onClick={handlePrint}
        variant="outline"
        className="no-print"
      >
        <Printer className="mr-2 h-4 w-4" />
        {t.common.print}
      </Button>
      <div ref={printRef} className="hidden print:block">
        {children}
      </div>
    </>
  );
}
