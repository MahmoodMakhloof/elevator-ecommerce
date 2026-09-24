"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { MontraWordmark } from "@/components/brand/MontraLogo";
import { Barcode } from "@/components/ui/barcode";
import { formatCurrency } from "@/lib/utils";
import type { Project } from "@/lib/types";
import {
  capacityLabel,
  cabinTypeLabel,
  controlTypeLabel,
  doorTypeLabel,
  machineTypeLabel,
  originLabel,
  speedLabel,
} from "@/lib/projects/spec-labels";
import {
  bomCategoryLabel,
  formatDate,
  lifecycleLabels,
  lifecycleStep,
  orderStatusLabel,
  projectCopy,
  projectRef,
  projectStatusKey,
  projectStatusPrintTone,
  unitLabel,
} from "@/lib/projects/project-meta";

type Named = { name?: string | null; nameAr?: string | null };
type PrintItem = Named & { images?: string[] | null; category?: Named | null };

type PrintSpec = {
  id?: string;
  elevatorIndex?: number;
  capacityKg: number;
  speedMps: number;
  stops: number;
  doorType: string;
  machineType: string;
  controlType: string;
  cabinType?: string | null;
  doorOriginPreference?: string | null;
  machineOriginPreference?: string | null;
  features?: string[] | null;
  notes?: string | null;
};

type PrintProject = Partial<Omit<Project, "status">> & {
  status?: Project["status"];
  specifications?: PrintSpec[];
  bomItems?: Array<{
    id?: string;
    quantity: number;
    unit?: string;
    productRole?: string;
    category?: string;
    item?: PrintItem | null;
  }>;
};

type PrintOrder = {
  id?: string;
  orderNumber?: string;
  status?: string;
  createdAt?: string;
  total?: number;
  currency?: string;
  items?: Array<{
    id?: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    item?: PrintItem | null;
  }>;
};

interface PrintProjectTemplateProps {
  project: PrintProject;
  /** Legacy single-order form (project-orders page). */
  order?: PrintOrder;
  /** Every supply order of the project; takes precedence over `order`. */
  orders?: PrintOrder[];
  /** The active Montra quotation, if one is published or accepted. */
  quote?: {
    customerPrice: number;
    deliveryDays: number;
    status: "PUBLISHED" | "ACCEPTED";
    publishedAt: string;
  } | null;
  client?: { name?: string; phone?: string; email?: string } | null;
}

// Brand colours (branding/v2). The print window has no stylesheet, so every
// colour here is a literal.
const INK = "#0b1b33";
const DEEP = "#0A3F8F";
const ELECTRIC = "#0A7BE8";
const MUTED = "#5b6b82";
const LINE = "#dbe3ee";
const SOFT = "#f4f7fb";

/** Mark path data mirrors components/brand/MontraLogo.tsx (fill attrs for print). */
function PrintMark({ size = 46 }: { size?: number }) {
  return (
    <svg viewBox="0 0 406 387" width={size} height={(size * 387) / 406} aria-hidden>
      <path
        fill={ELECTRIC}
        d="M0 0 192 144 192 304.3 160 280.3 160 200 0 80ZM406 0 214 144 214 304.3 246 280.3 246 200 406 80Z"
      />
      <path
        fill={DEEP}
        d="M0 107.5 88 173.5 88 349.5 0 283.5ZM110 190 138 211 138 387 110 366ZM406 107.5 318 173.5 318 349.5 406 283.5ZM296 190 268 211 268 387 296 366Z"
      />
    </svg>
  );
}

const STYLES = `
.mt-doc { font-family: "Segoe UI", Tahoma, Arial, sans-serif; color: ${INK}; font-size: 11.5px; line-height: 1.5; }
.mt-doc * { box-sizing: border-box; }
.mt-doc h2 { font-size: 13px; margin: 0 0 8px; color: ${DEEP}; display: flex; align-items: center; gap: 8px; text-transform: uppercase; letter-spacing: .04em; }
.mt-doc h2::before { content: ""; width: 4px; height: 14px; background: ${ELECTRIC}; border-radius: 2px; }
.mt-doc section { margin-bottom: 16px; break-inside: avoid; }
.mt-doc section.mt-flow { break-inside: auto; }
.mt-doc table { width: 100%; border-collapse: collapse; }
.mt-doc th, .mt-doc td { border: 0; border-bottom: 1px solid ${LINE}; padding: 6px 8px; text-align: start; vertical-align: middle; }
.mt-doc thead th { background: ${INK}; color: #fff; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; border-bottom: 0; }
.mt-doc tbody tr:nth-child(even) td { background: ${SOFT}; }
.mt-doc .num { text-align: center; font-variant-numeric: tabular-nums; }
.mt-doc .end { text-align: end; font-variant-numeric: tabular-nums; }
.mt-doc .kv { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0; border: 1px solid ${LINE}; border-radius: 6px; overflow: hidden; }
.mt-doc .kv > div { padding: 7px 10px; border-bottom: 1px solid ${LINE}; }
.mt-doc .kv > div:nth-child(odd) { border-inline-end: 1px solid ${LINE}; }
.mt-doc .kv dt { font-size: 9.5px; color: ${MUTED}; text-transform: uppercase; letter-spacing: .04em; }
.mt-doc .kv dd { margin: 1px 0 0; font-weight: 600; }
.mt-doc .card { border: 1px solid ${LINE}; border-radius: 6px; padding: 10px 12px; }
.mt-doc .wordmark svg { height: 20px; width: auto; display: block; }
.mt-doc .thumb { width: 38px; height: 38px; object-fit: contain; border: 1px solid ${LINE}; border-radius: 4px; background: #fff; display: block; }
.mt-doc .thumb-empty { width: 38px; height: 38px; border: 1px dashed ${LINE}; border-radius: 4px; }
`;

export function PrintProjectTemplate({
  project,
  order,
  orders,
  quote,
  client,
}: PrintProjectTemplateProps) {
  const { t, locale } = useLanguage();
  const { contact, company } = useSiteConfig();
  const loc = locale === "ar" ? "ar" : "en";
  const copy = projectCopy(loc);
  const isRTL = loc === "ar";

  const ref = projectRef(project?.id);
  const specs = project?.specifications ?? [];
  const bom = project?.bomItems ?? [];
  const allOrders: PrintOrder[] = orders?.length ? orders : order ? [order] : [];
  const status = project?.status ?? "DRAFT";
  const tone = projectStatusPrintTone[status] ?? projectStatusPrintTone.DRAFT;
  const step = project?.status
    ? lifecycleStep({ status: project.status, bomConfirmedAt: project.bomConfirmedAt })
    : -1;
  const steps = lifecycleLabels(loc);
  const money = (v: number | undefined, cur?: string) => formatCurrency(v, loc, cur || "EGP");
  const totalQty = bom.reduce((s, b) => s + (Number(b.quantity) || 0), 0);

  const localName = (o?: Named | null) => (isRTL ? o?.nameAr || o?.name : o?.name) || "";
  const phone = contact?.phonePrimary || "+201016180477";
  const email = contact?.email || "info@montralift.com";
  const website = company?.website || "montralift.com";

  return (
    <div className="mt-doc" dir={isRTL ? "rtl" : "ltr"}>
      <style dangerouslySetInnerHTML={{ __html: STYLES }} />

      {/* ── Letterhead ─────────────────────────────────────────── */}
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 16,
          paddingBottom: 12,
          borderBottom: `3px solid ${INK}`,
        }}
      >
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <PrintMark />
          <div>
            <span className="wordmark" style={{ fill: INK, color: INK, display: "block" }}>
              <MontraWordmark />
            </span>
            <div style={{ fontSize: 10, color: MUTED, marginTop: 4 }}>{copy.tagline}</div>
            <div style={{ fontSize: 10, color: MUTED, marginTop: 2 }} dir="ltr">
              {website} · {email} · {phone}
            </div>
          </div>
        </div>

        <div style={{ textAlign: "end" }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: INK }}>{copy.docTitle}</div>
          <div style={{ fontSize: 10.5, color: MUTED, marginTop: 2 }}>
            {copy.reference}:{" "}
            <b style={{ color: INK, fontFamily: "Consolas, monospace", letterSpacing: ".05em" }} dir="ltr">
              {ref}
            </b>
          </div>
          <div style={{ fontSize: 10.5, color: MUTED }}>
            {copy.issued}: {formatDate(new Date(), loc, true)}
          </div>
          {project?.id && (
            <div style={{ marginTop: 6, display: "inline-block", textAlign: "center" }}>
              <Barcode value={project.id} height={34} />
              <div style={{ fontSize: 8, color: MUTED, fontFamily: "Consolas, monospace" }} dir="ltr">
                {project.id}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* ── Title + status ─────────────────────────────────────── */}
      <section style={{ marginTop: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.25 }}>{project?.name || "—"}</div>
          {project?.description && (
            <div style={{ color: MUTED, marginTop: 2, maxWidth: 480 }}>{project.description}</div>
          )}
        </div>
        <span
          style={{
            background: tone.bg,
            color: tone.fg,
            fontWeight: 700,
            padding: "4px 12px",
            borderRadius: 999,
            whiteSpace: "nowrap",
          }}
        >
          {t.projects.status[projectStatusKey[status]] ?? status}
        </span>
      </section>

      {/* Lifecycle */}
      {step >= 0 && (
        <section style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
          {steps.map((label, i) => (
            <div
              key={label}
              style={{
                borderTop: `3px solid ${i <= step ? ELECTRIC : LINE}`,
                paddingTop: 4,
                fontSize: 10,
                fontWeight: i === step ? 700 : 500,
                color: i <= step ? INK : MUTED,
              }}
            >
              {i + 1}. {label}
            </div>
          ))}
        </section>
      )}

      {/* ── Client + project info ──────────────────────────────── */}
      <section style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 14 }}>
        <div>
          <h2>{copy.client}</h2>
          <dl className="kv" style={{ gridTemplateColumns: "1fr", margin: 0 }}>
            <div style={{ borderInlineEnd: 0 }}>
              <dt>{copy.name}</dt>
              <dd>{client?.name || "—"}</dd>
            </div>
            <div style={{ borderInlineEnd: 0 }}>
              <dt>{copy.phone}</dt>
              <dd dir="ltr" style={{ textAlign: "start" }}>{client?.phone || "—"}</dd>
            </div>
            <div style={{ borderInlineEnd: 0, borderBottom: 0 }}>
              <dt>{copy.email}</dt>
              <dd dir="ltr" style={{ textAlign: "start" }}>{client?.email || "—"}</dd>
            </div>
          </dl>
        </div>
        <div>
          <h2>{copy.projectInfo}</h2>
          <dl className="kv" style={{ margin: 0 }}>
            <div>
              <dt>{t.projectDetails.buildings}</dt>
              <dd>{project?.buildingsCount ?? "—"}</dd>
            </div>
            <div>
              <dt>{t.projectDetails.floorsPerBuilding}</dt>
              <dd>{project?.floorsPerBuilding ?? "—"}</dd>
            </div>
            <div>
              <dt>{t.projectDetails.elevators}</dt>
              <dd>{project?.elevatorsCount ?? "—"}</dd>
            </div>
            <div>
              <dt>{copy.bomStatus}</dt>
              <dd>
                {project?.bomConfirmedAt
                  ? `${copy.bomConfirmedOn} ${formatDate(project.bomConfirmedAt, loc)}`
                  : copy.bomPending}
              </dd>
            </div>
            <div style={{ borderBottom: 0 }}>
              <dt>{copy.created}</dt>
              <dd>{formatDate(project?.createdAt, loc)}</dd>
            </div>
            <div style={{ borderBottom: 0 }}>
              <dt>{copy.lastUpdate}</dt>
              <dd>{formatDate(project?.updatedAt, loc)}</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* ── Specifications ─────────────────────────────────────── */}
      {specs.length > 0 && (
        <section className="mt-flow">
          <h2>{copy.specs}</h2>
          <table>
            <thead>
              <tr>
                {specs.length > 1 && <th>{copy.elevator}</th>}
                <th>{t.projectDetails.capacity}</th>
                <th>{t.projectDetails.speed}</th>
                <th className="num">{t.projectDetails.stops}</th>
                <th>{t.projectDetails.door}</th>
                <th>{t.projectDetails.machine}</th>
                <th>{t.projectDetails.control}</th>
                <th>{copy.cabin}</th>
              </tr>
            </thead>
            <tbody>
              {specs.map((s, i) => (
                <tr key={s.id ?? i}>
                  {specs.length > 1 && <td className="num">{(s.elevatorIndex ?? i) + 1}</td>}
                  <td>{capacityLabel(s.capacityKg, loc)}</td>
                  <td>{speedLabel(s.speedMps, loc)}</td>
                  <td className="num">{s.stops}</td>
                  <td>
                    {doorTypeLabel(s.doorType, loc)}
                    {s.doorOriginPreference && (
                      <div style={{ fontSize: 9.5, color: MUTED }}>
                        {copy.doorOrigin}: {originLabel(s.doorOriginPreference, loc)}
                      </div>
                    )}
                  </td>
                  <td>
                    {machineTypeLabel(s.machineType, loc)}
                    {s.machineOriginPreference && (
                      <div style={{ fontSize: 9.5, color: MUTED }}>
                        {copy.machineOrigin}: {originLabel(s.machineOriginPreference, loc)}
                      </div>
                    )}
                  </td>
                  <td>{controlTypeLabel(s.controlType, loc)}</td>
                  <td>{s.cabinType ? cabinTypeLabel(s.cabinType, loc) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {specs.some((s) => (Array.isArray(s.features) && s.features.length) || s.notes) && (
            <div className="card" style={{ marginTop: 8 }}>
              {specs.map((s, i) =>
                (Array.isArray(s.features) && s.features.length) || s.notes ? (
                  <div key={s.id ?? i} style={{ marginBottom: 4 }}>
                    {specs.length > 1 && <b>{copy.elevator} {(s.elevatorIndex ?? i) + 1}: </b>}
                    {Array.isArray(s.features) && s.features.length > 0 && (
                      <span>
                        <b>{copy.features}:</b> {s.features.join("، ")}{" "}
                      </span>
                    )}
                    {s.notes && (
                      <span>
                        <b>{copy.notes}:</b> {s.notes}
                      </span>
                    )}
                  </div>
                ) : null,
              )}
            </div>
          )}
        </section>
      )}

      {/* ── Bill of materials ──────────────────────────────────── */}
      {bom.length > 0 && (
        <section className="mt-flow">
          <h2>{t.projectDetails.bom.title}</h2>
          <table>
            <thead>
              <tr>
                <th className="num" style={{ width: 28 }}>#</th>
                <th style={{ width: 54 }}>{copy.image}</th>
                <th>{t.projectDetails.bomTable.item}</th>
                <th>{t.projectDetails.bomTable.category}</th>
                <th className="num" style={{ width: 64 }}>{t.projectDetails.bomTable.quantity}</th>
                <th className="num" style={{ width: 56 }}>{t.projectDetails.bomTable.unit}</th>
              </tr>
            </thead>
            <tbody>
              {bom.map((b, i) => {
                const img = Array.isArray(b.item?.images) ? b.item.images[0] : undefined;
                return (
                  <tr key={b.id ?? i}>
                    <td className="num" style={{ color: MUTED }}>{i + 1}</td>
                    <td>
                      {img ? (
                        <img className="thumb" src={img} alt="" />
                      ) : (
                        <div className="thumb-empty" />
                      )}
                    </td>
                    <td style={{ fontWeight: 600 }}>
                      {localName(b.item) || b.productRole || t.projectDetails.bomTable.unknownItem}
                    </td>
                    <td style={{ color: MUTED }}>{localName(b.item?.category) || bomCategoryLabel(b.category, loc)}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{b.quantity}</td>
                    <td className="num">{unitLabel(b.unit, loc)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4} style={{ fontWeight: 700, borderTop: `2px solid ${INK}` }}>
                  {bom.length} {copy.bomLines}
                </td>
                <td className="num" style={{ fontWeight: 700, borderTop: `2px solid ${INK}` }}>
                  {totalQty}
                </td>
                <td style={{ borderTop: `2px solid ${INK}`, fontSize: 9.5, color: MUTED }}>
                  {copy.totalQty}
                </td>
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      {/* ── Montra quotation ───────────────────────────────────── */}
      {quote && (
        <section>
          <h2>{copy.quotation}</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.3fr 1fr 1fr 1fr",
              border: `1px solid ${LINE}`,
              borderRadius: 6,
              overflow: "hidden",
            }}
          >
            {[
              [copy.quotePrice, money(quote.customerPrice)],
              [copy.quoteDelivery, `${quote.deliveryDays} ${copy.days}`],
              [copy.quotePublished, formatDate(quote.publishedAt, loc)],
              [copy.status, quote.status === "ACCEPTED" ? copy.quoteAccepted : copy.quoteOpen],
            ].map(([label, value], i) => (
              <div
                key={label}
                style={{
                  padding: "8px 12px",
                  background: i === 0 ? INK : "#fff",
                  color: i === 0 ? "#fff" : INK,
                  borderInlineStart: i === 0 ? 0 : `1px solid ${LINE}`,
                }}
              >
                <div style={{ fontSize: 9.5, opacity: 0.75, textTransform: "uppercase" }}>{label}</div>
                <div style={{ fontSize: i === 0 ? 17 : 12.5, fontWeight: 700 }}>{value}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── Supply orders ──────────────────────────────────────── */}
      {allOrders.length > 0 && (
        <section className="mt-flow">
          <h2>{copy.orders}</h2>
          {allOrders.map((o, oi) => (
            <div key={o.id ?? oi} style={{ marginBottom: 12, breakInside: "avoid" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  background: SOFT,
                  border: `1px solid ${LINE}`,
                  borderBottom: 0,
                  borderRadius: "6px 6px 0 0",
                  padding: "6px 10px",
                  fontSize: 11,
                }}
              >
                <span>
                  {copy.orderNo}: <b dir="ltr">{o.orderNumber || "—"}</b>
                </span>
                <span>
                  {copy.status}: <b>{orderStatusLabel(o.status, loc)}</b>
                </span>
                <span>
                  {copy.date}: <b>{formatDate(o.createdAt, loc)}</b>
                </span>
              </div>
              {Array.isArray(o.items) && o.items.length > 0 && (
                <table>
                  <thead>
                    <tr>
                      <th className="num" style={{ width: 28 }}>#</th>
                      <th>{t.projectDetails.projectOrder.item}</th>
                      <th className="num" style={{ width: 60 }}>{t.projectDetails.projectOrder.quantity}</th>
                      <th className="end" style={{ width: 100 }}>{t.projectDetails.projectOrder.unitPrice}</th>
                      <th className="end" style={{ width: 110 }}>{t.projectDetails.projectOrder.total}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {o.items.map((it, ii) => (
                      <tr key={it.id ?? ii}>
                        <td className="num" style={{ color: MUTED }}>{ii + 1}</td>
                        <td>{localName(it.item) || "—"}</td>
                        <td className="num">{it.quantity}</td>
                        <td className="end">{money(it.unitPrice, o.currency)}</td>
                        <td className="end" style={{ fontWeight: 600 }}>{money(it.totalPrice, o.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={4} className="end" style={{ fontWeight: 700, borderTop: `2px solid ${INK}` }}>
                        {copy.subtotal}
                      </td>
                      <td className="end" style={{ fontWeight: 800, fontSize: 13, borderTop: `2px solid ${INK}` }}>
                        {money(o.total, o.currency)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          ))}
        </section>
      )}

      {/* ── Signatures ─────────────────────────────────────────── */}
      <section style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, marginTop: 28 }}>
        {[copy.signClient, copy.signMontra].map((label) => (
          <div key={label}>
            <div style={{ borderBottom: `1px solid ${INK}`, height: 40 }} />
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: MUTED, marginTop: 4 }}>
              <span>{label}</span>
              <span>{copy.date}: ____ / ____ / ________</span>
            </div>
          </div>
        ))}
      </section>

      {/* ── Footer ─────────────────────────────────────────────── */}
      <footer
        style={{
          marginTop: 20,
          paddingTop: 8,
          borderTop: `1px solid ${LINE}`,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          fontSize: 9,
          color: MUTED,
        }}
      >
        <span style={{ maxWidth: "70%" }}>{copy.disclaimer}</span>
        <span dir="ltr" style={{ whiteSpace: "nowrap" }}>
          {ref} · © {new Date().getFullYear()} Montra
        </span>
      </footer>
    </div>
  );
}
