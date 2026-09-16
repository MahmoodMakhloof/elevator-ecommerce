export function printHtmlDocument(html: string) {
  const win = window.open("", "_blank");
  if (!win) return;
  win.onafterprint = () => win.close();
  win.onload = async () => {
    await win.document.fonts.ready;
    await Promise.all(Array.from(win.document.images).map((img) => img.complete ? Promise.resolve() : new Promise<void>((resolve) => { img.onload = () => resolve(); img.onerror = () => resolve(); })));
    if (!win.closed) { win.focus(); win.print(); }
  };
  win.document.write(html);
  win.document.close();
}
