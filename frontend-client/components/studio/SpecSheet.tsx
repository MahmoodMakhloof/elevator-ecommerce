import { useMemo } from "react";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { combinedSheet } from "@/lib/cabin/drawings";
import {
  checkRows,
  designRows,
  drawingInputOf,
  isoDate,
  optionRows,
  specRows,
  type PrintPayload,
  type Seg,
} from "@/lib/cabin/export/print-payload";
import { BRAND_COLORS, BRAND_GLYPHS, brandCredit } from "@/lib/cabin/export/brand";
import { toSvgString } from "@/lib/cabin/export/svg";
import { studioText } from "@/lib/cabin/studio-i18n";
import { formatCurrency } from "@/lib/utils";

/*
 * PRINT COLOURS — the one place in the app with fixed colours.
 * A spec sheet is paper: white page, black ink, whatever the viewer's theme.
 * Theme tokens would print a dark page (or white-on-white text) for a visitor
 * in dark mode, so this sheet deliberately uses literal print colours instead
 * of Montra tokens. The on-screen studio never uses these.
 */
const SHEET_CSS = `
.mcs-sheet {
  --ink: #0b1220; --ink-2: #3b4556; --ink-3: #6b7485; --rule: #d5dae2; --rule-2: #e8ebf0;
  --band: #f4f6f9; --brand: #0a3f8f; --ok: #146c3a; --warn: #8a5a00; --err: #b42318;
  color-scheme: light;
  background: #fff; color: var(--ink);
  font-family: var(--font-sans); font-size: 9pt; line-height: 1.45;
  width: 210mm; min-height: 297mm; margin: 0 auto; padding: 12mm; box-sizing: border-box;
  -webkit-print-color-adjust: exact; print-color-adjust: exact;
}
.mcs-sheet *, .mcs-sheet *::before, .mcs-sheet *::after { box-sizing: border-box; }
.mcs-num { direction: ltr; unicode-bidi: isolate; white-space: nowrap; font-variant-numeric: tabular-nums; }
.mcs-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 8mm;
  padding-bottom: 4mm; border-bottom: 0.6mm solid var(--ink); }
.mcs-brand { display: flex; flex-direction: column; gap: 2.5mm; min-width: 0; }
.mcs-kicker { font-size: 7.5pt; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--brand); }
.mcs-sheet[dir="rtl"] .mcs-kicker { letter-spacing: 0; font-size: 8.5pt; }
.mcs-title { margin: 0; font-size: 17pt; line-height: 1.2; font-weight: 700; color: var(--ink); overflow-wrap: anywhere; }
.mcs-meta { display: grid; grid-template-columns: auto auto; gap: 1mm 5mm; margin: 0; font-size: 8.5pt; white-space: nowrap; }
.mcs-meta dt { color: var(--ink-3); }
.mcs-meta dd { margin: 0; font-weight: 700; color: var(--ink); }
.mcs-section { margin-top: 4.5mm; }
.mcs-keep { break-inside: avoid; }
.mcs-h2 { margin: 0 0 2mm; font-size: 8pt; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--ink-2);
  display: flex; align-items: center; gap: 3mm; }
.mcs-sheet[dir="rtl"] .mcs-h2 { letter-spacing: 0; font-size: 9pt; }
.mcs-h2::after { content: ""; flex: 1; height: 0.25mm; background: var(--rule); }
.mcs-hero { display: grid; grid-template-columns: 1fr 1.1fr; gap: 5mm; align-items: start; }
.mcs-hero.mcs-noimg { grid-template-columns: 1fr; }
.mcs-shot { margin: 0; border: 0.25mm solid var(--rule); background: var(--band); }
.mcs-shot img { display: block; width: 100%; height: auto; }
.mcs-shots { display: grid; gap: 3mm; }
.mcs-shot figcaption { padding: 1.2mm 2mm; font-size: 7pt; color: var(--ink-3); border-top: 0.25mm solid var(--rule); background: #fff; }
.mcs-table { width: 100%; border-collapse: collapse; }
.mcs-table th, .mcs-table td { text-align: start; vertical-align: top; padding: 1.3mm 2mm; border-bottom: 0.25mm solid var(--rule-2); }
.mcs-table th { width: 40%; font-weight: 500; color: var(--ink-3); }
.mcs-table td { font-weight: 600; color: var(--ink); }
.mcs-table thead th { width: auto; font-size: 7.5pt; font-weight: 700; color: var(--ink-2); background: var(--band); border-bottom: 0.25mm solid var(--rule); }
.mcs-table tr { break-inside: avoid; }
.mcs-draw { margin: 0; border: 0.25mm solid var(--rule); padding: 3mm; }
.mcs-draw-art { padding: 1mm 0 1.5mm; }
.mcs-draw-art svg { display: block; width: 100%; height: auto; max-height: 66mm; overflow: visible; }
.mcs-draw figcaption { margin-top: 2mm; font-size: 7.5pt; color: var(--ink-3); }
.mcs-cols { display: grid; grid-template-columns: 1.2fr 1fr; gap: 5mm; align-items: start; }
.mcs-checks { list-style: none; margin: 0; padding: 0; break-inside: avoid; }
.mcs-checks li { display: flex; gap: 2mm; align-items: baseline; padding: 1.4mm 0; border-bottom: 0.25mm solid var(--rule-2); break-inside: avoid; }
.mcs-badge { flex: none; min-width: 14mm; text-align: center; padding: 0.3mm 1.5mm; border-radius: 0.8mm;
  font-size: 7pt; font-weight: 700; border: 0.25mm solid currentColor; }
.mcs-badge-ok { color: var(--ok); } .mcs-badge-warning { color: var(--warn); } .mcs-badge-error { color: var(--err); }
.mcs-price { margin-top: 4mm; padding: 3mm 3.5mm; border: 0.4mm solid var(--ink); break-inside: avoid; }
.mcs-price-label { font-size: 7.5pt; font-weight: 700; color: var(--ink-2); }
.mcs-price-amount { margin-top: 0.5mm; font-size: 15pt; font-weight: 700; color: var(--ink); }
.mcs-price-note { margin-top: 1mm; font-size: 7.5pt; color: var(--ink-3); }
.mcs-empty { color: var(--ink-3); font-weight: 500; }
.mcs-foot { margin-top: 6mm; padding-top: 2.5mm; border-top: 0.25mm solid var(--rule); display: flex; justify-content: space-between;
  gap: 6mm; font-size: 7.5pt; color: var(--ink-3); break-inside: avoid; }
.mcs-foot strong { color: var(--ink-2); font-weight: 600; }
@media print {
  .mcs-sheet { width: auto; min-height: 0; margin: 0; padding: 0; }
  /* On paper the credit runs in every page's footer (see pageFooterCss). */
  .mcs-foot-credit { display: none; }
}
`;

/** CSS string literal: quotes and backslashes escaped. */
function cssString(s: string): string {
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** The mark as a tiny data-URL image for the page footer. */
const FOOTER_MARK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 406 387" width="12" height="11.4">` +
    `<path fill="${BRAND_COLORS.wing}" d="${BRAND_GLYPHS.markWings}"/>` +
    `<path fill="${BRAND_COLORS.shaft}" d="${BRAND_GLYPHS.markShafts}"/></svg>`,
)}")`;

/**
 * A footer on every printed page, in the page margin (CSS page-margin boxes):
 * the Montra mark and credit line at the start, "page / pages" at the end.
 */
function pageFooterCss(locale: "ar" | "en"): string {
  const rtl = locale === "ar";
  const box = `font-family: var(--font-sans), sans-serif; font-size: 7pt; color: #6b7485; vertical-align: middle;`;
  const credit = `@bottom-${rtl ? "right" : "left"} { content: ${FOOTER_MARK} "  " ${cssString(brandCredit(locale))}; ${box} }`;
  const page = `@bottom-${rtl ? "left" : "right"} { content: counter(page) " / " counter(pages); ${box} direction: ltr; }`;
  return `@page { ${credit} ${page} }`;
}

function Value({ segs }: { segs: Seg[] }) {
  return (
    <>
      {segs.map((s, i) =>
        typeof s === "string" ? (
          <span key={i}>{s}</span>
        ) : (
          <span key={i} dir="ltr" className="mcs-num">
            {s.n}
          </span>
        ),
      )}
    </>
  );
}

/**
 * The printable A4 cabin specification sheet. Renders only from the export
 * payload, in the language it was exported in (RTL for Arabic; numbers always
 * left-to-right).
 */
export function SpecSheet({ payload: p }: { payload: PrintPayload }) {
  const t = studioText(p.locale);
  const dir = p.locale === "ar" ? "rtl" : "ltr";
  const date = isoDate(p.createdAt);
  const name = p.name || t("design.untitled");

  // toSvgString escapes every label, so the markup is safe to inline.
  const drawing = useMemo(
    () =>
      toSvgString(
        // Name and type already head the sheet (and tiny Arabic SVG text shapes poorly):
        // the drawing's own title block keeps only the date.
        combinedSheet(drawingInputOf(p), { name: "", type: "", date }),
        // The page carries the logo and the credit footer: the drawing keeps only the watermark.
        { brand: { locale: p.locale, titleBlock: false } },
      ),
    [p, date],
  );

  const specs = specRows(p, t);
  const options = optionRows(p);
  const design = designRows(p, t);
  const checks = checkRows(p);

  return (
    <article className="mcs-sheet" dir={dir} lang={p.locale}>
      <style>{SHEET_CSS + pageFooterCss(p.locale)}</style>

      <header className="mcs-head">
        <div className="mcs-brand">
          <MontraLogo size="md" descriptor="Cabin Studio" wordmarkClassName="text-[#0b1220]" descriptorClassName="text-[#6b7485]" />
          <div>
            <div className="mcs-kicker">{t("sheet.title")}</div>
            <h1 className="mcs-title">{name}</h1>
          </div>
        </div>
        <dl className="mcs-meta">
          <dt>{t("sheet.type")}</dt>
          <dd>{p.typeName}</dd>
          <dt>{t("sheet.date")}</dt>
          <dd>
            <span dir="ltr" className="mcs-num">
              {date}
            </span>
          </dd>
        </dl>
      </header>

      <section className={p.snapshot ? "mcs-section mcs-keep mcs-hero" : "mcs-section mcs-keep mcs-hero mcs-noimg"}>
        {p.snapshot && (
          <div className="mcs-shots">
            <figure className="mcs-shot">
              {/* Data URLs made at export time: next/image can't optimise them. */}
              <img src={p.snapshot} alt={t("sheet.view3d")} />
              {p.interior && <figcaption>{t("sheet.viewOutside")}</figcaption>}
            </figure>
            {p.interior && (
              <figure className="mcs-shot">
                <img src={p.interior} alt={t("sheet.viewInside")} />
                <figcaption>{t("sheet.viewInside")}</figcaption>
              </figure>
            )}
          </div>
        )}
        <div>
          <h2 className="mcs-h2">{t("sheet.specs")}</h2>
          <table className="mcs-table">
            <tbody>
              {specs.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  <td>
                    <Value segs={r.value} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {design.length > 0 && (
        <section className="mcs-section mcs-keep">
          <h2 className="mcs-h2">{t("sheet.designDetails")}</h2>
          <table className="mcs-table">
            <tbody>
              {design.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  <td>
                    <Value segs={r.value} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="mcs-section mcs-keep">
        <h2 className="mcs-h2">{t("sheet.drawings")}</h2>
        <figure className="mcs-draw">
          <div className="mcs-draw-art" dir="ltr" dangerouslySetInnerHTML={{ __html: drawing }} />
          <figcaption>{t("sheet.drawingsNote")}</figcaption>
        </figure>
      </section>

      <section className="mcs-section mcs-cols">
        <div>
          <h2 className="mcs-h2">{t("sheet.finishes")}</h2>
          {options.length ? (
            <table className="mcs-table">
              <thead>
                <tr>
                  <th scope="col">{t("sheet.group")}</th>
                  <th scope="col">{t("sheet.selection")}</th>
                </tr>
              </thead>
              <tbody>
                {options.map((o, i) => (
                  <tr key={`${o.group}-${i}`}>
                    <th scope="row">{o.group}</th>
                    <td>{o.option}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mcs-empty">{t("sheet.noOptions")}</p>
          )}
        </div>
        <div>
          <h2 className="mcs-h2">{t("sheet.checks")}</h2>
          <ul className="mcs-checks">
            {checks.map((c, i) => (
              <li key={i}>
                <span className={`mcs-badge mcs-badge-${c.level}`}>{t(`sheet.level.${c.level}`)}</span>
                <span>{c.text}</span>
              </li>
            ))}
          </ul>

          {p.quote && !p.shared && (
            <div className="mcs-price">
              <div className="mcs-price-label">{t("sheet.price")}</div>
              <div className="mcs-price-amount">
                <span dir="ltr" className="mcs-num">
                  {formatCurrency(p.quote.total, p.locale, p.quote.currency)}
                </span>
              </div>
              <div className="mcs-price-note">{t("sheet.priceNote")}</div>
            </div>
          )}
        </div>
      </section>

      <footer className="mcs-foot">
        <strong className="mcs-foot-credit">{brandCredit(p.locale)}</strong>
        <span>{t("eng.disclaimer")}</span>
      </footer>
    </article>
  );
}
