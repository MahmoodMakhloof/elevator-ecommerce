import * as XLSX from "xlsx";
import { buildBomWorkbook, sanitizeSheetText, MAX_BOM_EXPORT_LINES } from "../../excel/excel.service";
import {
  bomFileName,
  flattenSpecs,
  normalizeGuestLines,
  projectReference,
  toSheetLines,
  toTenderItems,
} from "./bom-lines";
import { BomToolService, XLSX_MIME, normalizeLang } from "./bom-tool.service";
import { estimateBom, estimateRange, itemIdsToPrice, normalizeEstimateLines } from "./bom-estimate";

const rows = [
  {
    category: "DOOR",
    productRole: "Landing door",
    quantity: 6,
    unit: "PCS",
    requiredAttributes: { "العرض": 80, "النوع": "AUTOMATIC", empty: "", nested: { a: 1 } },
    itemId: "item-1",
    item: { id: "item-1", name: "Auto door 80cm", nameAr: "باب أوتوماتيك 80 سم" },
  },
  { category: "RAIL", productRole: "Guide rails", quantity: 48, unit: "M", requiredAttributes: null, itemId: null, item: null },
];

function readSheet(buffer: Buffer, index = 0): unknown[][] {
  const wb = XLSX.read(buffer, { type: "buffer" });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[index]], { header: 1 }) as unknown[][];
}

describe("bom-lines", () => {
  it("flattens scalar specs and skips empty / nested values", () => {
    expect(flattenSpecs(rows[0].requiredAttributes)).toBe("العرض: 80; النوع: AUTOMATIC");
    expect(flattenSpecs(null)).toBe("");
    expect(flattenSpecs({ "": "free text" })).toBe("free text");
  });

  it("maps rows to localized sheet lines", () => {
    const [door, rail] = toSheetLines(rows, "ar");
    expect(door).toEqual({ role: "Landing door", itemName: "باب أوتوماتيك 80 سم", category: "الأبواب", quantity: 6, unit: "قطعة", specs: "العرض: 80; النوع: AUTOMATIC" });
    expect(rail.unit).toBe("متر");
    expect(toSheetLines(rows, "en")[0].itemName).toBe("Auto door 80cm");
  });

  it("builds tender items with raw catalog ids only for resolved lines", () => {
    const items = toTenderItems(rows, "en");
    expect(items[0]).toEqual({ itemId: "item-1", name: "Auto door 80cm", specs: "Landing door — العرض: 80; النوع: AUTOMATIC", quantity: 6, unit: "PCS" });
    expect(items[1]).toEqual({ name: "Guide rails", quantity: 48, unit: "M" });
    expect(toTenderItems([{ ...rows[1], quantity: 0 }], "en")).toHaveLength(0);
  });

  it("references and file names are ASCII-safe", () => {
    expect(projectReference("1a2b3c4d-5e6f-0000-0000-000000000000")).toBe("PRJ-1A2B3C4D");
    expect(bomFileName("PRJ-1A2B3C4D")).toBe("montra-bom-prj-1a2b3c4d.xlsx");
    expect(bomFileName("مشروع")).toBe("montra-bom-project.xlsx");
  });

  it("validates guest lines", () => {
    expect(() => normalizeGuestLines("x", 10)).toThrow("array");
    expect(() => normalizeGuestLines([], 10)).toThrow("empty");
    expect(() => normalizeGuestLines([{ name: "a", quantity: 1 }, { name: "b", quantity: 1 }], 1)).toThrow("at most 1");
    expect(() => normalizeGuestLines([{ name: "a", quantity: -1 }], 10)).toThrow("quantity");
    expect(() => normalizeGuestLines([{ quantity: 2 }], 10)).toThrow("name");
    const [line] = normalizeGuestLines([{ name: "  Door ", quantity: "3", specs: "80 cm" }], 10);
    expect(line).toMatchObject({ productRole: "Door", quantity: 3, unit: "PCS", requiredAttributes: { "": "80 cm" } });
  });
});

describe("BOM workbook", () => {
  it("neutralises formula injection in user text", () => {
    expect(sanitizeSheetText("=HYPERLINK(\"http://x\")")).toBe("'=HYPERLINK(\"http://x\")");
    expect(sanitizeSheetText("+1")).toBe("'+1");
    expect(sanitizeSheetText("-cmd")).toBe("'-cmd");
    expect(sanitizeSheetText("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(sanitizeSheetText("\t=1")).toBe("'\t=1");
    expect(sanitizeSheetText("باب")).toBe("باب");
    expect(sanitizeSheetText(null)).toBe("");
  });

  it("writes headers, lines, empty price columns and a project sheet, with no formulas", () => {
    const buffer = buildBomWorkbook(
      toSheetLines([{ ...rows[0], productRole: "=cmd|' /C calc'!A0" }], "ar"),
      { projectName: "@evil", reference: "PRJ-1", summary: [["الحمولة", 630]] },
      "ar",
    );
    const lines = readSheet(buffer);
    expect(lines[0]).toEqual(["م", "البند", "الصنف", "الفئة", "الكمية", "الوحدة", "المواصفات", "سعر الوحدة", "الإجمالي", "ملاحظات"]);
    expect(lines[1].slice(0, 7)).toEqual([1, "'=cmd|' /C calc'!A0", "باب أوتوماتيك 80 سم", "الأبواب", 6, "قطعة", "العرض: 80; النوع: AUTOMATIC"]);
    const project = readSheet(buffer, 1);
    expect(project[0]).toEqual(["المشروع", "'@evil"]);
    expect(project[2]).toEqual(["الحمولة", 630]);
    const wb = XLSX.read(buffer, { type: "buffer", cellFormula: true });
    const anyFormula = Object.values(wb.Sheets).some((s: any) => Object.keys(s).some((k) => !k.startsWith("!") && s[k].f));
    expect(anyFormula).toBe(false);
  });

  it("refuses oversized exports", () => {
    const many = Array.from({ length: MAX_BOM_EXPORT_LINES + 1 }, () => ({ role: "x", quantity: 1, unit: "PCS" }));
    expect(() => buildBomWorkbook(many, { projectName: "p" })).toThrow("limited");
  });
});

describe("BomToolService", () => {
  const project = {
    id: "1a2b3c4d-0000-0000-0000-000000000000",
    installerId: "u1",
    name: "Tower A",
    description: null,
    buildingsCount: 1,
    floorsPerBuilding: 6,
    elevatorsCount: 2,
    specifications: [{ capacityKg: 630, speedMps: 1, stops: 6, doorType: "AUTOMATIC", machineType: "GEARLESS", controlType: "PLC" }],
    bomItems: rows,
  };
  const prisma = { project: { findFirst: jest.fn() } };
  const tenderFiles = { storeBuffer: jest.fn() };
  const service = new BomToolService(prisma as any, tenderFiles as any);

  beforeEach(() => {
    prisma.project.findFirst.mockReset();
    tenderFiles.storeBuffer.mockReset();
  });

  it("scopes every read to the owner (404 otherwise)", async () => {
    prisma.project.findFirst.mockResolvedValue(null);
    await expect(service.exportProject(project.id, "intruder")).rejects.toThrow("Project not found");
    expect(prisma.project.findFirst.mock.calls[0][0].where).toEqual({ id: project.id, installerId: "intruder" });
  });

  it("exports the saved BOM as xlsx", async () => {
    prisma.project.findFirst.mockResolvedValue(project);
    const file = await service.exportProject(project.id, "u1", "en");
    expect(file.mime).toBe(XLSX_MIME);
    expect(file.filename).toBe("montra-bom-prj-1a2b3c4d.xlsx");
    expect(readSheet(file.buffer)[1][2]).toBe("Auto door 80cm");
  });

  it("refuses to export an empty BOM", async () => {
    prisma.project.findFirst.mockResolvedValue({ ...project, bomItems: [] });
    await expect(service.exportProject(project.id, "u1")).rejects.toThrow("no BOM lines");
  });

  it("tender prefill: SUPPLY, lines, and the sheet stored privately as an attachment", async () => {
    prisma.project.findFirst.mockResolvedValue(project);
    tenderFiles.storeBuffer.mockImplementation(async (_u: string, buf: Buffer, name: string) => ({ id: "tf1", url: "/api/v1/tender-files/1-ab.xlsx", name, size: buf.length, mime: XLSX_MIME }));
    const prefill = await service.tenderPrefill(project.id, "u1", { lang: "ar" });
    expect(prefill.services).toEqual(["SUPPLY"]);
    expect(prefill.title).toBe("Tower A");
    expect(prefill.description).toContain("PRJ-1A2B3C4D");
    expect(prefill.items).toHaveLength(2);
    expect(prefill.sourceProjectId).toBe(project.id);
    const [uploader, body, name] = tenderFiles.storeBuffer.mock.calls[0];
    expect(uploader).toBe("u1");
    expect(Buffer.isBuffer(body)).toBe(true);
    expect(name).toBe("montra-bom-prj-1a2b3c4d.xlsx");
    expect(prefill.attachments).toEqual([{ id: "tf1", url: "/api/v1/tender-files/1-ab.xlsx", name, size: body.length, mime: XLSX_MIME }]);
    expect(prefill.bomExcel.downloadPath).toBe(`/projects/${project.id}/bom.xlsx?lang=ar`);
  });

  it("tender prefill degrades to the download path when storage refuses, and can omit lines", async () => {
    prisma.project.findFirst.mockResolvedValue(project);
    tenderFiles.storeBuffer.mockRejectedValue(new Error("Daily upload limit reached"));
    const prefill = await service.tenderPrefill(project.id, "u1", { includeLines: false });
    expect(prefill.attachments).toEqual([]);
    expect(prefill.items).toEqual([]);
    expect(prefill.bomExcel.name).toBe("montra-bom-prj-1a2b3c4d.xlsx");
  });

  it("guest export validates lines (400) and returns a workbook", async () => {
    await expect(service.exportGuest({ lines: [] })).rejects.toThrow("empty");
    const file = await service.exportGuest({ name: "My building", lines: [{ name: "Door", quantity: 2, unit: "SET" }], lang: "en" });
    expect(readSheet(file.buffer)[1].slice(0, 6)).toEqual([1, "Door", "", "", 2, "set"]);
    expect(normalizeLang("en-US")).toBe("en");
    expect(normalizeLang(undefined)).toBe("ar");
  });
});

describe("BOM estimate («تقديري»)", () => {
  const prices = new Map([
    ["a", { unitPrice: 1000, stock: 10 }],
    ["b", { unitPrice: 250.555, stock: 1 }],
    ["c", { unitPrice: null, stock: 0 }],
  ]);

  it("prices catalog lines, leaves the rest «غير متاح», and gives a ± range", () => {
    const est = estimateBom(
      [
        { key: "l1", itemId: "a", quantity: 2 },
        { key: "l2", itemId: "b", quantity: 4 },
        { key: "l3", itemId: "c", quantity: 1 },
        { key: "l4", itemId: null, quantity: 3 },
      ],
      prices,
    );
    expect(est.lines[0]).toEqual({ key: "l1", itemId: "a", source: "CATALOG", unitPrice: 1000, total: 2000, inStock: true });
    expect(est.lines[1]).toMatchObject({ source: "CATALOG", unitPrice: 250.56, total: 1002.24, inStock: false });
    expect(est.lines[2]).toMatchObject({ source: "NONE", unitPrice: null, total: null });
    expect(est.lines[3]).toMatchObject({ source: "NONE", itemId: null });
    expect(est.summary).toMatchObject({ currency: "EGP", subtotal: 3002.24, pricedLines: 2, unpricedLines: 2, totalLines: 4, marketHistory: "UNAVAILABLE" });
    expect(est.summary.low).toBe(Math.floor(3002.24 * 0.9));
    expect(est.summary.high).toBe(Math.ceil(3002.24 * 1.1));
  });

  it("range is clamped and safe on bad input", () => {
    expect(estimateRange(0)).toEqual({ low: 0, high: 0 });
    expect(estimateRange(NaN)).toEqual({ low: 0, high: 0 });
    expect(estimateRange(100, 0)).toEqual({ low: 100, high: 100 });
    expect(estimateRange(100, 5)).toEqual({ low: 10, high: 190 });
  });

  it("only prices distinct ids of lines with a quantity", () => {
    expect(itemIdsToPrice([{ key: "1", itemId: "a", quantity: 1 }, { key: "2", itemId: "a", quantity: 2 }, { key: "3", itemId: "b", quantity: 0 }, { key: "4", quantity: 1 }])).toEqual(["a"]);
  });

  it("validates the estimate body", () => {
    expect(() => normalizeEstimateLines("x")).toThrow("array");
    expect(() => normalizeEstimateLines([{ quantity: 1 }, { quantity: 1 }], 1)).toThrow("at most 1");
    expect(() => normalizeEstimateLines([{ quantity: -2 }])).toThrow("quantity");
    expect(normalizeEstimateLines([{ itemId: "x' OR 1", quantity: 2 }, { key: " k ", itemId: "id-1", quantity: "3" }])).toEqual([
      { key: "l1", itemId: null, quantity: 2 },
      { key: "k", itemId: "id-1", quantity: 3 },
    ]);
  });

  it("service: regular public price via the pricing engine, failures → «غير متاح», estimate columns in the export only", async () => {
    const engine = {
      getItemPrice: jest.fn(async (id: string, clientId?: string) => {
        expect(clientId).toBeUndefined();
        if (id === "item-1") return { finalPrice: 500, stockAvailability: { totalStock: 100, lowestLeadTime: 1 } };
        throw new Error("No active supplier listings found for this item");
      }),
    };
    const prisma = { project: { findFirst: jest.fn() } };
    const tenderFiles = { storeBuffer: jest.fn(async (_u: string, buf: Buffer, name: string) => ({ id: "t", url: "/x", name, size: buf.length, mime: XLSX_MIME })) };
    const svc = new BomToolService(prisma as any, tenderFiles as any, engine as any);
    const est = await svc.estimateGuest({ lines: [{ key: "a", itemId: "item-1", quantity: 6 }, { key: "b", itemId: "gone", quantity: 1 }] });
    expect(est.lines.map((l) => l.total)).toEqual([3000, null]);
    expect(est.summary).toMatchObject({ subtotal: 3000, low: 2700, high: 3300 });
    await expect(svc.estimateGuest({ lines: "nope" })).rejects.toThrow("array");

    const project = { id: "p1", installerId: "u1", name: "P", description: null, specifications: [], bomItems: rows.map((r, i) => ({ ...r, id: `bi${i}` })) };
    prisma.project.findFirst.mockResolvedValue(project);
    const own = await svc.estimateProject("p1", "u1");
    expect(own.lines.map((l) => [l.key, l.itemId, l.total])).toEqual([["bi0", "item-1", 3000], ["bi1", null, null]]);

    const sheet = readSheet((await svc.exportProject("p1", "u1", "ar")).buffer);
    expect(sheet[0].slice(10)).toEqual(["سعر الوحدة (تقديري)", "الإجمالي (تقديري)"]);
    expect(sheet[1].slice(10)).toEqual([500, 3000]);
    expect(sheet[2].slice(10)).toEqual(["غير متاح", "غير متاح"]);
    expect(readSheet((await svc.exportProject("p1", "u1", "ar")).buffer, 1).some((r) => r[0] === "التكلفة التقديرية")).toBe(true);

    await svc.tenderPrefill("p1", "u1", { lang: "ar" });
    const attached = readSheet(tenderFiles.storeBuffer.mock.calls[0][1]);
    expect(attached[0]).toHaveLength(10); // bidders price from scratch: no estimate in the tender sheet
  });
});
