import { BadRequestException, Injectable, Logger, NotFoundException, Optional } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { TenderFilesService } from "../../tenders/tender-files.service";
import {
  BomSheetLang,
  MAX_BOM_EXPORT_LINES,
  buildBomWorkbook,
} from "../../excel/excel.service";
import {
  BomRowLike,
  TenderLineItem,
  bomFileName,
  normalizeGuestLines,
  projectReference,
  toSheetLines,
  toTenderItems,
} from "./bom-lines";

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export interface TenderAttachmentRef {
  /** TenderFile id (tenders module). */
  id?: string;
  url: string;
  name: string;
  size: number;
  mime: string;
}

/** Body of POST /projects/:id/tender-prefill — what the tender form is pre-filled with. */
export interface TenderPrefill {
  sourceProjectId: string;
  title: string;
  description: string;
  /** Tender services (B's TenderService enum); the user may add INSTALLATION etc. */
  services: string[];
  /** Optional structured lines (the tender form may drop them). */
  items: TenderLineItem[];
  /** The exported BOM sheet stored in own storage; empty when storing failed (see bomExcel). */
  attachments: TenderAttachmentRef[];
  /** Always present: authenticated download of the same sheet, for a client-side upload fallback. */
  bomExcel: { downloadPath: string; name: string; mime: string };
}

export function normalizeLang(lang: unknown): BomSheetLang {
  return String(lang ?? "").toLowerCase().startsWith("en") ? "en" : "ar";
}

/**
 * Free BOM tool (docs/BOM_TOOL.md): Excel export of a saved project or of a
 * guest's local lines, and the "convert to tender" pre-fill.
 */
@Injectable()
export class BomToolService {
  private readonly logger = new Logger(BomToolService.name);

  constructor(
    private readonly prisma: PrismaService,
    // The tenders module owns tender file storage/serving (tenders/<file>,
    // /api/v1/tender-files/<file>); we only hand it the generated buffer.
    @Optional() private readonly tenderFiles?: TenderFilesService,
  ) {}

  private async ownedProject(projectId: string, userId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, installerId: userId },
      include: {
        specifications: { orderBy: { elevatorIndex: "asc" }, take: 1 },
        bomItems: {
          orderBy: { createdAt: "asc" },
          include: { item: { select: { id: true, name: true, nameAr: true } } },
        },
      },
    });
    if (!project) throw new NotFoundException("Project not found");
    return project;
  }

  private summary(project: any, lang: BomSheetLang): Array<[string, string | number]> {
    const spec = project.specifications?.[0];
    const ar = lang === "ar";
    const rows: Array<[string, string | number]> = [
      [ar ? "عدد المباني" : "Buildings", project.buildingsCount],
      [ar ? "الأدوار لكل مبنى" : "Floors per building", project.floorsPerBuilding],
      [ar ? "عدد المصاعد" : "Elevators", project.elevatorsCount],
    ];
    if (spec) {
      rows.push(
        [ar ? "الحمولة (كجم)" : "Capacity (kg)", spec.capacityKg],
        [ar ? "السرعة (م/ث)" : "Speed (m/s)", Number(spec.speedMps)],
        [ar ? "عدد الوقفات" : "Stops", spec.stops],
        [ar ? "نوع الباب" : "Door type", String(spec.doorType ?? "")],
        [ar ? "نوع الماكينة" : "Machine type", String(spec.machineType ?? "")],
        [ar ? "نوع التحكم" : "Control type", String(spec.controlType ?? "")],
      );
    }
    return rows;
  }

  async exportProject(projectId: string, userId: string, langInput?: unknown) {
    const lang = normalizeLang(langInput);
    const project = await this.ownedProject(projectId, userId);
    if (!project.bomItems.length) throw new BadRequestException("The project has no BOM lines to export");
    const reference = projectReference(project.id);
    const buffer = buildBomWorkbook(toSheetLines(project.bomItems as BomRowLike[], lang), {
      projectName: project.name,
      reference,
      description: project.description,
      summary: this.summary(project, lang),
    }, lang);
    return { buffer, filename: bomFileName(reference), mime: XLSX_MIME };
  }

  /** Guest export: lines come from the browser/app (no project saved). */
  exportGuest(body: { name?: unknown; lines?: unknown; lang?: unknown }) {
    const lang = normalizeLang(body?.lang);
    let rows: BomRowLike[];
    try {
      rows = normalizeGuestLines(body?.lines, MAX_BOM_EXPORT_LINES);
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
    const name = typeof body?.name === "string" && body.name.trim() ? body.name.trim().slice(0, 150) : lang === "ar" ? "مشروع مصعد" : "Elevator project";
    const buffer = buildBomWorkbook(toSheetLines(rows, lang), { projectName: name }, lang);
    return { buffer, filename: bomFileName("bom"), mime: XLSX_MIME };
  }

  /**
   * Pre-fill for «حوّلها لمناقصة». The exported sheet is stored as the user's
   * own tender file (TenderFilesService.storeBuffer: private, quota-checked,
   * attachable by its uploader only) and returned as an attachment. If that
   * fails (quota, storage down), attachments is empty and the client can use
   * bomExcel.downloadPath to fetch the sheet and upload it itself.
   */
  async tenderPrefill(projectId: string, userId: string, opts: { includeLines?: unknown; lang?: unknown } = {}): Promise<TenderPrefill> {
    const lang = normalizeLang(opts.lang);
    const project = await this.ownedProject(projectId, userId);
    const includeLines = opts.includeLines !== false && opts.includeLines !== "false";
    const items = includeLines ? toTenderItems(project.bomItems as BomRowLike[], lang) : [];

    const exported = project.bomItems.length ? await this.exportProject(projectId, userId, lang) : null;
    const attachments: TenderAttachmentRef[] = [];
    if (exported && this.tenderFiles) {
      try {
        const stored = await this.tenderFiles.storeBuffer(userId, exported.buffer, exported.filename);
        attachments.push({ id: stored.id, url: stored.url, name: stored.name, size: stored.size, mime: stored.mime });
      } catch (err) {
        this.logger.warn(`BOM sheet for project ${projectId} not stored for the tender: ${(err as Error).message}`);
      }
    }

    const reference = projectReference(project.id);
    return {
      sourceProjectId: project.id,
      title: project.name.slice(0, 150),
      description: (project.description ?? "").trim() ||
        (lang === "ar"
          ? `توريد مواد مشروع المصاعد «${project.name}» (${reference}) وفق قائمة المواد المرفقة.`
          : `Supply of elevator materials for "${project.name}" (${reference}) per the attached BOM.`),
      services: ["SUPPLY"],
      items,
      attachments,
      bomExcel: {
        downloadPath: `/projects/${project.id}/bom.xlsx?lang=${lang}`,
        name: exported?.filename ?? bomFileName(reference),
        mime: XLSX_MIME,
      },
    };
  }
}
