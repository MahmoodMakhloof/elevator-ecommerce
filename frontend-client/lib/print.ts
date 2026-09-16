export function printElement(
  element: HTMLElement,
  title: string,
  locale: string,
) {
  const win = window.open("", "_blank");
  if (!win) return;
  win.document
    .write(`<!DOCTYPE html><html lang="${locale === "ar" ? "ar" : "en"}" dir="${locale === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 12mm; }
    body { font-family: Arial, sans-serif; color: #111; background: white; margin: 0; }
    * { box-sizing: border-box; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    table { width: 100%; border-collapse: collapse; } th,td { padding: 8px; border: 1px solid #ddd; text-align: start; }
    thead { display: table-header-group; } tr, img { break-inside: avoid; }
    img { max-width: 100%; } .no-print { display: none !important; }
    .print-section { margin-bottom: 20px; } .print-header { margin-bottom: 20px; }
    .print-grid { display: grid; grid-template-columns: repeat(2,1fr); gap: 12px; }
    .print-footer { margin-top: 24px; text-align: center; font-size: 12px; }
  </style></head><body>${element.innerHTML}</body></html>`);
  win.document.title = title;
  win.onafterprint = () => win.close();
  win.onload = async () => {
    await win.document.fonts.ready;
    await Promise.all(
      Array.from(win.document.images).map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.onload = () => resolve();
              img.onerror = () => resolve();
            }),
      ),
    );
    if (!win.closed) {
      win.focus();
      win.print();
    }
  };
  win.document.close();
}
