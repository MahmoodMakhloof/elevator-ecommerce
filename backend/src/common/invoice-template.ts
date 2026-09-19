import { escapeHtml } from "./html.util";

/**
 * Shared, on-brand HTML shell for all Montra documents (customer invoices,
 * commission invoices). Centralizing the logo, company block, palette and
 * A4/print styling keeps every document consistent and the per-service code
 * focused on its own body (info grid + items + totals).
 *
 * Brand tokens mirror the marketplace design system ("Elevated Premium
 * Industrial"): indigo primary #2D55C8, electric accent #1A8FFF, navy ink
 * #0F1629, scrim header #111C3E. The Montra mark is embedded as the exact
 * inline SVG vector from the client lockup so it stays crisp in print/PDF and
 * needs no external asset.
 */

export interface InvoiceCompanyInfo {
  name: string;
  tagline?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
}

/**
 * Montra "M" monogram (v2 duotone) — identical vector to
 * components/brand/MontraLogo.tsx. Flat fills, so it prints cleanly.
 */
const MARK_WINGS =
  "M0 0 192 144 192 304.3 160 280.3 160 200 0 80ZM406 0 214 144 214 304.3 246 280.3 246 200 406 80Z";
const MARK_SHAFTS =
  "M0 107.5 88 173.5 88 349.5 0 283.5ZM110 190 138 211 138 387 110 366ZM406 107.5 318 173.5 318 349.5 406 283.5ZM296 190 268 211 268 387 296 366Z";

/**
 * The brand mark as standalone SVG markup, sized in px (width).
 *
 * Gradient, not two flat fills. The canonical asset
 * (branding/montra-logo-v2/montra-mark.svg) paints this same path data with a
 * single #0A84F0 -> #0050B0 ramp; this copy had drifted to a flat two-tone
 * approximation, so every invoice and delivery note went out off-brand.
 *
 * `idSuffix` keeps the gradient id unique when a document embeds the mark more
 * than once — duplicate ids are legal but the first definition wins, so two
 * differently-sized marks would otherwise share one gradient.
 */
export function montraMarkSvg(size = 34, idSuffix = ""): string {
  const gradientId = `montraGrad${idSuffix}`;
  return `<svg viewBox="0 0 406 387" width="${size}" height="${Math.round(
    (size * 387) / 406
  )}" role="img" aria-label="Montra" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="${gradientId}" x1="121.8" y1="0" x2="284.2" y2="387" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#0A84F0"/>
      <stop offset="1" stop-color="#0050B0"/>
    </linearGradient>
  </defs>
  <path fill="url(#${gradientId})" d="${MARK_WINGS}"/>
  <path fill="url(#${gradientId})" d="${MARK_SHAFTS}"/>
</svg>`;
}

/** Format an amount as Egyptian pounds with thousands separators. */
export function formatEGP(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0;
  // Whole pounds on every document — customer prices are stored as whole
  // pounds, and "75.00 ج.م" was only noise (owner request).
  const formatted = new Intl.NumberFormat("en-EG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);
  return `${formatted} ج.م`;
}

/**
 * The subtotal / VAT / total lines of an invoice, in whole pounds, guaranteed
 * to add up.
 *
 * Net and VAT are stored to the piastre and always sum to the total, but
 * rounding each line on its own for display can show net + VAT a pound over
 * the total (1381.50 + 193.50 = 1575 prints as 1382 + 194 = 1576) — exactly
 * the sum a customer checks. So the total and VAT are rounded, and the net
 * shown is whatever remains. Display only: stored amounts are untouched.
 */
export function displayVatBreakdown(
  total: number,
  vatAmount: number,
): { subtotal: number; vatAmount: number; total: number } {
  const shownTotal = Math.round(Number.isFinite(total) ? total : 0);
  const shownVat = Math.round(Number.isFinite(vatAmount) ? vatAmount : 0);
  return { subtotal: shownTotal - shownVat, vatAmount: shownVat, total: shownTotal };
}

/** Format a date for the document header in Arabic-Egypt locale. */
export function formatInvoiceDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("ar-EG", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

type BadgeTone = "issued" | "paid" | "overdue" | "cancelled" | "draft";

const STATUS_META: Record<string, { ar: string; tone: BadgeTone }> = {
  DRAFT: { ar: "مسودة", tone: "draft" },
  ISSUED: { ar: "غير مدفوعة", tone: "issued" },
  PENDING: { ar: "معلقة", tone: "issued" },
  PAID: { ar: "مدفوعة", tone: "paid" },
  OVERDUE: { ar: "متأخرة", tone: "overdue" },
  CANCELLED: { ar: "ملغاة", tone: "cancelled" },
};

/** Translated, color-coded status pill (fixes raw English status leaking in). */
export function statusBadge(status: string | null | undefined): string {
  const meta = STATUS_META[(status || "").toUpperCase()] || {
    ar: escapeHtml(status || "—"),
    tone: "draft" as BadgeTone,
  };
  return `<span class="badge badge--${meta.tone}">${meta.ar}</span>`;
}

export interface InvoiceShellOptions {
  /** Arabic document type, e.g. "فاتورة" or "فاتورة عمولة". */
  documentTitle: string;
  /** Latin subtitle under the type, e.g. "INVOICE". */
  documentSubtitle?: string;
  invoiceNumber: string;
  /** Pre-rendered status pill (use statusBadge()). */
  statusHtml?: string;
  company: InvoiceCompanyInfo;
  /** Caller-supplied body (info grid + table + totals). Already escaped. */
  bodyHtml: string;
  /** Optional note shown above the standard footer. */
  footerNote?: string;
  /** Optional raw <script> markup appended before </body> (e.g. barcode init). */
  bodyScript?: string;
}

/**
 * Wrap a document body in the branded Montra shell (header band + footer).
 * Returns a complete, self-contained HTML page suitable for print or PDF.
 */
export function renderInvoiceShell(opts: InvoiceShellOptions): string {
  const { company } = opts;
  // Phone/email/website are LTR — isolate them so they don't get reordered by
  // the surrounding RTL bidi context.
  const ltr = (v: string) =>
    `<span dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(v)}</span>`;
  const contactBits = [
    company.phone ? ltr(company.phone) : "",
    company.email ? ltr(company.email) : "",
    company.website ? ltr(company.website) : "",
  ].filter(Boolean);

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(opts.documentTitle)} ${escapeHtml(opts.invoiceNumber)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">
<style>
  :root {
    --brand: #2D55C8; --brand-deep: #1E3A8A; --electric: #1A8FFF;
    --ink: #0F1629; --muted: #5B6478; --line: #E2E6F0; --bg: #F4F6FB;
    --scrim-a: #16213F; --scrim-b: #243463;
  }
  * { box-sizing: border-box; }
  body {
    font-family: 'Tajawal', 'Segoe UI', Tahoma, sans-serif;
    direction: rtl; margin: 0; padding: 24px; background: var(--bg);
    color: var(--ink); -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .sheet {
    max-width: 820px; margin: 0 auto; background: #fff; border-radius: 16px;
    overflow: hidden; box-shadow: 0 12px 40px -12px rgba(15,22,41,.18);
    border: 1px solid var(--line);
  }
  /* ── Header band ── */
  .doc-header {
    background: linear-gradient(135deg, var(--scrim-a), var(--scrim-b));
    color: #fff; padding: 28px 36px; display: flex; justify-content: space-between;
    align-items: flex-start; gap: 20px; flex-wrap: wrap;
  }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand .logo-tile {
    background: #fff; border-radius: 12px; padding: 9px; display: flex;
    align-items: center; justify-content: center; box-shadow: 0 4px 14px -4px rgba(0,0,0,.4);
  }
  .brand .wordmark { font-size: 24px; font-weight: 800; letter-spacing: .14em; line-height: 1; }
  .brand .tagline { font-size: 11.5px; color: #c7d2ec; margin-top: 5px; font-weight: 500; }
  .doc-meta { text-align: left; }
  .doc-meta .doc-type { font-size: 21px; font-weight: 800; line-height: 1.1; }
  .doc-meta .doc-sub { font-size: 10px; letter-spacing: .22em; color: #aebbdc; text-transform: uppercase; margin-top: 2px; }
  .doc-meta .doc-no { font-family: 'Courier New', monospace; font-size: 14px; margin-top: 10px; color: #e7ecf9; }
  /* ── Badge ── */
  .badge { display: inline-block; padding: 4px 13px; border-radius: 999px; font-size: 12.5px; font-weight: 700; margin-top: 10px; }
  .badge--paid { background: #DCFCE7; color: #15803D; }
  .badge--issued { background: #FEF3C7; color: #B45309; }
  .badge--overdue { background: #FEE2E2; color: #B91C1C; }
  .badge--cancelled { background: #E5E7EB; color: #4B5563; }
  .badge--draft { background: #E0E7FF; color: #3730A3; }
  /* ── Body ── */
  .doc-body { padding: 32px 36px 12px; }
  .info-grid { display: flex; flex-wrap: wrap; gap: 24px; margin-bottom: 28px; }
  .info-card {
    flex: 1; min-width: 220px; background: #F8FAFE; border: 1px solid var(--line);
    border-radius: 12px; padding: 16px 18px;
  }
  .info-card h3 {
    margin: 0 0 10px; font-size: 11px; font-weight: 700; letter-spacing: .08em;
    text-transform: uppercase; color: var(--brand);
  }
  .info-card .row { display: flex; gap: 6px; margin: 4px 0; font-size: 13.5px; }
  .info-card .row .k { color: var(--muted); min-width: 92px; }
  .info-card .row .v { color: var(--ink); font-weight: 500; }
  /* ── Items table ── */
  table { width: 100%; border-collapse: collapse; margin: 4px 0 8px; font-size: 13.5px; }
  thead th {
    background: #EDF1FE; color: var(--brand-deep); font-weight: 700; text-align: right;
    padding: 11px 14px; border-bottom: 2px solid #D5DEF6; white-space: nowrap;
  }
  thead th.num, tbody td.num { text-align: left; font-variant-numeric: tabular-nums; }
  tbody td { padding: 11px 14px; border-bottom: 1px solid var(--line); color: var(--ink); }
  tbody tr:nth-child(even) td { background: #FAFBFE; }
  /* ── Totals ── */
  .totals { display: flex; justify-content: flex-start; margin-top: 18px; }
  .totals .box { width: 320px; max-width: 100%; }
  .totals .line { display: flex; justify-content: space-between; padding: 9px 4px; font-size: 14px; color: var(--muted); }
  .totals .line .v { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
  .totals .grand {
    display: flex; justify-content: space-between; align-items: center; margin-top: 8px;
    padding: 14px 16px; border-radius: 12px; background: linear-gradient(135deg, var(--brand), var(--brand-deep));
    color: #fff; font-weight: 800; font-size: 17px;
  }
  .totals .grand .v { font-variant-numeric: tabular-nums; }
  .note { margin: 22px 0 4px; padding: 14px 16px; background: #F8FAFE; border: 1px solid var(--line); border-radius: 10px; font-size: 13px; color: var(--muted); }
  .note strong { color: var(--ink); }
  /* ── Footer ── */
  .doc-footer {
    margin-top: 22px; padding: 20px 36px; border-top: 1px solid var(--line);
    text-align: center; color: var(--muted); font-size: 12.5px; background: #FBFCFE;
  }
  .doc-footer .contact { color: var(--brand-deep); font-weight: 600; margin-bottom: 4px; }
  @page { size: A4; margin: 12mm; }
  @media print {
    body { background: #fff; padding: 0; }
    .sheet { box-shadow: none; border: none; border-radius: 0; max-width: 100%; }
  }
</style>
</head>
<body>
  <div class="sheet">
    <header class="doc-header">
      <div class="brand">
        <span class="logo-tile">${montraMarkSvg(30)}</span>
        <span>
          <div class="wordmark">MONTRA</div>
          ${company.tagline ? `<div class="tagline">${escapeHtml(company.tagline)}</div>` : ""}
        </span>
      </div>
      <div class="doc-meta">
        <div class="doc-type">${escapeHtml(opts.documentTitle)}</div>
        ${opts.documentSubtitle ? `<div class="doc-sub">${escapeHtml(opts.documentSubtitle)}</div>` : ""}
        <div class="doc-no">${escapeHtml(opts.invoiceNumber)}</div>
        ${opts.statusHtml || ""}
      </div>
    </header>
    <main class="doc-body">
      ${opts.bodyHtml}
    </main>
    <footer class="doc-footer">
      ${opts.footerNote ? `<div style="margin-bottom:8px;">${escapeHtml(opts.footerNote)}</div>` : ""}
      ${contactBits.length ? `<div class="contact">${contactBits.join("  ·  ")}</div>` : ""}
      ${company.address ? `<div>${escapeHtml(company.address)}</div>` : ""}
      <div style="margin-top:6px;">شكراً لتعاملكم مع ${escapeHtml(company.name)}</div>
    </footer>
  </div>
  ${opts.bodyScript || ""}
</body>
</html>`;
}
