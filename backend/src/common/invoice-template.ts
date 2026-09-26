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
 * Wrap a document body in the branded Montra shell (letterhead + footer).
 * Returns a complete, self-contained HTML page suitable for print or PDF.
 *
 * Laid out like a printed commercial document rather than a web card: a
 * white A4 sheet with the letterhead (mark, company, contact details) on the
 * reading side and the document type, number and status opposite it. Brand
 * colour is spent in three places only — the top rule, section headings and
 * the amount due — so the page prints cleanly in greyscale too.
 */
export function renderInvoiceShell(opts: InvoiceShellOptions): string {
  const { company } = opts;
  // Phone/email/website are LTR — isolate them so they don't get reordered by
  // the surrounding RTL bidi context.
  const ltr = (v: string) =>
    `<span dir="ltr" style="unicode-bidi:isolate;">${escapeHtml(v)}</span>`;
  const contactLines = [
    company.phone ? `<div>${ltr(company.phone)}</div>` : "",
    company.email ? `<div>${ltr(company.email)}</div>` : "",
    company.website ? `<div>${ltr(company.website)}</div>` : "",
    company.address ? `<div>${escapeHtml(company.address)}</div>` : "",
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
    --brand: #2D55C8; --brand-deep: #1E3A8A;
    --ink: #0F1629; --ink-2: #334155; --muted: #64708A;
    --line: #E3E7EF; --line-strong: #C9D0DD; --tint: #F5F7FB; --desk: #E6E9F0;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  body {
    font-family: 'Tajawal', 'Segoe UI', Tahoma, sans-serif;
    direction: rtl; padding: 32px 16px; background: var(--desk);
    color: var(--ink); font-size: 13.5px; line-height: 1.55;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .sheet {
    max-width: 820px; margin: 0 auto; background: #fff;
    border-top: 5px solid var(--brand); border-radius: 2px;
    box-shadow: 0 1px 2px rgba(15,22,41,.06), 0 18px 48px -20px rgba(15,22,41,.28);
  }

  /* ── Letterhead ── */
  .doc-header {
    display: flex; justify-content: space-between; align-items: flex-start;
    gap: 28px; flex-wrap: wrap; padding: 36px 44px 28px;
    border-bottom: 1px solid var(--line);
  }
  .brand { display: flex; align-items: flex-start; gap: 14px; }
  .brand svg { flex-shrink: 0; margin-top: 2px; }
  .brand .wordmark { font-size: 22px; font-weight: 800; letter-spacing: .16em; line-height: 1; color: var(--ink); }
  .brand .tagline { font-size: 12px; color: var(--muted); margin-top: 6px; font-weight: 500; }
  .brand .contact { margin-top: 12px; font-size: 12px; color: var(--ink-2); line-height: 1.7; }
  .doc-meta { text-align: left; min-width: 200px; }
  .doc-meta .doc-type { font-size: 28px; font-weight: 800; line-height: 1.1; color: var(--ink); }
  .doc-meta .doc-sub { font-size: 10.5px; letter-spacing: .28em; color: var(--muted); margin-top: 4px; }
  .doc-meta .doc-no {
    margin-top: 14px; font-size: 14px; font-weight: 700; color: var(--ink);
    font-variant-numeric: tabular-nums; direction: ltr; unicode-bidi: isolate;
  }

  /* ── Status pill ── */
  .badge {
    display: inline-block; margin-top: 10px; padding: 3px 12px; border-radius: 999px;
    font-size: 12px; font-weight: 700; border: 1px solid transparent;
  }
  .badge--paid { background: #ECFDF3; color: #127A3E; border-color: #B7EBCB; }
  .badge--issued { background: #FFF8EB; color: #A15C07; border-color: #F6DDAA; }
  .badge--overdue { background: #FEF1F1; color: #B42318; border-color: #F7C4C4; }
  .badge--cancelled { background: #F2F4F7; color: #475467; border-color: #D0D5DD; }
  .badge--draft { background: #EEF2FF; color: #3538CD; border-color: #C7D2FE; }

  /* ── Body ── */
  .doc-body { padding: 28px 44px 8px; }
  .info-grid { display: flex; flex-wrap: wrap; margin: 0 0 28px; border: 1px solid var(--line); border-radius: 6px; }
  .info-card { flex: 1; min-width: 220px; padding: 16px 20px; }
  .info-card + .info-card { border-right: 1px solid var(--line); }
  .info-card h3 {
    margin: 0 0 10px; font-size: 12.5px; font-weight: 700; color: var(--brand);
  }
  .info-card .row { display: flex; gap: 10px; margin: 3px 0; font-size: 13px; }
  .info-card .row .k { color: var(--muted); min-width: 96px; flex-shrink: 0; }
  .info-card .row .v { color: var(--ink); font-weight: 500; overflow-wrap: anywhere; }

  /* ── Line items ── */
  table { width: 100%; border-collapse: collapse; margin: 0 0 4px; font-size: 13px; }
  thead th {
    text-align: right; padding: 10px 12px; font-size: 12px; font-weight: 700;
    color: var(--ink-2); background: var(--tint);
    border-top: 1px solid var(--line-strong); border-bottom: 1px solid var(--line-strong);
    white-space: nowrap;
  }
  thead th.num, tbody td.num { text-align: left; font-variant-numeric: tabular-nums; white-space: nowrap; }
  tbody td { padding: 12px; border-bottom: 1px solid var(--line); color: var(--ink); vertical-align: top; }
  tbody tr:last-child td { border-bottom: 1px solid var(--line-strong); }

  /* ── Totals ── */
  .totals { display: flex; justify-content: flex-end; margin-top: 16px; }
  .totals .box { width: 320px; max-width: 100%; }
  .totals .line {
    display: flex; justify-content: space-between; gap: 16px; padding: 7px 12px;
    font-size: 13.5px; color: var(--muted);
  }
  .totals .line .v { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
  .totals .grand {
    display: flex; justify-content: space-between; align-items: baseline; gap: 16px;
    margin-top: 6px; padding: 14px 12px; border-top: 2px solid var(--ink);
    background: var(--tint); font-weight: 800; font-size: 15px; color: var(--ink);
  }
  .totals .grand .v { font-size: 20px; color: var(--brand-deep); font-variant-numeric: tabular-nums; }
  .totals .grand + .grand { margin-top: 0; border-top: 1px solid var(--line); background: transparent; font-size: 14px; }
  .totals .grand + .grand .v { font-size: 16px; }

  .note {
    margin: 24px 0 4px; padding: 12px 16px; background: var(--tint);
    border-right: 3px solid var(--brand); font-size: 13px; color: var(--ink-2);
  }
  .note strong { color: var(--ink); }

  /* ── Footer ── */
  .doc-footer {
    margin-top: 28px; padding: 18px 44px 26px; border-top: 1px solid var(--line);
    display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap;
    color: var(--muted); font-size: 12px;
  }
  .doc-footer .thanks { color: var(--ink); font-weight: 700; font-size: 13px; }
  .doc-footer .ref { direction: ltr; unicode-bidi: isolate; font-variant-numeric: tabular-nums; }

  @media (max-width: 640px) {
    body { padding: 12px 8px; }
    .doc-header { padding: 24px 20px 20px; }
    .doc-meta { text-align: right; }
    .doc-meta .doc-type { font-size: 24px; }
    .doc-body { padding: 20px 20px 4px; overflow-x: auto; }
    .info-card + .info-card { border-right: 0; border-top: 1px solid var(--line); }
    thead th, tbody td { padding: 9px 8px; }
    .totals .box { width: 100%; }
    .doc-footer { padding: 16px 20px 20px; }
  }
  @page { size: A4; margin: 12mm; }
  @media print {
    body { background: #fff; padding: 0; }
    .sheet { box-shadow: none; max-width: 100%; }
    tr, .info-card, .totals { break-inside: avoid; }
  }
</style>
</head>
<body>
  <div class="sheet">
    <header class="doc-header">
      <div class="brand">
        ${montraMarkSvg(40)}
        <div>
          <div class="wordmark">MONTRA</div>
          ${company.tagline ? `<div class="tagline">${escapeHtml(company.tagline)}</div>` : ""}
          ${contactLines.length ? `<div class="contact">${contactLines.join("")}</div>` : ""}
        </div>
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
      <div>
        ${opts.footerNote ? `<div style="margin-bottom:6px;">${escapeHtml(opts.footerNote)}</div>` : ""}
        <div class="thanks">شكراً لتعاملكم مع ${escapeHtml(company.name)}</div>
        <div>مستند صادر إلكترونياً ولا يحتاج إلى توقيع</div>
      </div>
      <div class="ref">${escapeHtml(opts.invoiceNumber)}</div>
    </footer>
  </div>
  ${opts.bodyScript || ""}
</body>
</html>`;
}
