import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Response } from "express";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { Public } from "../../common/decorators/public.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { CreateProjectDto } from "../dto/create-project.dto";
import { ProjectsService } from "../projects.service";
import { BomToolService } from "./bom-tool.service";

function sendXlsx(res: Response, file: { buffer: Buffer; filename: string; mime: string }) {
  res.setHeader("Content-Type", file.mime);
  res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(file.buffer);
}

/**
 * The free spec→BOM tool (docs/BOM_TOOL.md). Registered before
 * ProjectsController so `projects/bom/*` is never read as `projects/:id`.
 *
 * Guests: POST bom/preview + POST bom/export-excel (no project is saved; the
 * client keeps the lines locally). Signed-in: the saved-project routes below
 * plus the existing /projects CRUD and BOM line editing.
 */
@ApiTags("projects")
@Controller("projects")
export class BomToolController {
  constructor(
    private readonly projectsService: ProjectsService,
    private readonly bomTool: BomToolService,
  ) {}

  @Post("bom/preview")
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: "Guest BOM preview from specs (nothing is saved)" })
  preview(@Body() dto: CreateProjectDto) {
    return this.projectsService.previewBom(dto);
  }

  @Post("bom/export-excel")
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: "Excel (.xlsx) of BOM lines sent in the body (guest export); ?format=base64 → JSON for the app share sheet" })
  async exportGuest(
    @Body() body: { name?: string; lines?: unknown[]; lang?: string },
    @Query("format") format: string | undefined,
    @Res() res: Response,
  ) {
    const file = await this.bomTool.exportGuest(body ?? {});
    if (format === "base64") {
      res.setHeader("Cache-Control", "private, no-store");
      res.json({ filename: file.filename, mime: file.mime, size: file.buffer.length, base64: file.buffer.toString("base64") });
      return;
    }
    sendXlsx(res, file);
  }

  @Post("bom/estimate")
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: "«تقديري» cost of guest BOM lines from public catalog prices: body { lines: [{ key, itemId?, quantity }] }" })
  estimateGuest(@Body() body: { lines?: unknown[] }) {
    return this.bomTool.estimateGuest(body ?? {});
  }

  @Get(":id/bom-estimate")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: "«تقديري» cost of my project's BOM (lines keyed by bom item id, with raw catalog ids)" })
  estimateProject(@Param("id") id: string, @CurrentUser() user: any) {
    return this.bomTool.estimateProject(id, user.id);
  }

  @Get(":id/bom.xlsx")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: "Excel (.xlsx) of my project's BOM" })
  async exportProject(
    @Param("id") id: string,
    @CurrentUser() user: any,
    @Query("lang") lang: string | undefined,
    @Res() res: Response,
  ) {
    sendXlsx(res, await this.bomTool.exportProject(id, user.id, lang));
  }

  @Get(":id/bom-export")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: "My project's BOM sheet as base64 JSON (mobile share sheet)" })
  async exportProjectBase64(@Param("id") id: string, @CurrentUser() user: any, @Query("lang") lang?: string) {
    const file = await this.bomTool.exportProject(id, user.id, lang);
    return { filename: file.filename, mime: file.mime, size: file.buffer.length, base64: file.buffer.toString("base64") };
  }

  @Post(":id/tender-prefill")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: "Pre-fill for «convert to tender»: title, description, services, lines and the BOM sheet attachment" })
  tenderPrefill(
    @Param("id") id: string,
    @CurrentUser() user: any,
    @Body() body: { includeLines?: boolean; lang?: string },
  ) {
    return this.bomTool.tenderPrefill(id, user.id, body ?? {});
  }
}
