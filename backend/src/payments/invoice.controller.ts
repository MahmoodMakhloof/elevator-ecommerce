import {
  Controller,
  Get,
  UseGuards,
  Req,
  Res,
  Param,
  Post,
} from "@nestjs/common";
import type { Response } from "express";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { InvoiceService } from "./invoice.service";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";

@ApiTags("invoices")
@Controller("invoices")
export class InvoiceController {
  constructor(private readonly invoiceService: InvoiceService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "List invoices (role-based filtering)" })
  async listInvoices(@Req() req: any) {
    const userId = req.user?.id;
    const userRole = req.user?.role;
    return this.invoiceService.listInvoices(userId, userRole);
  }

  @Get(":id")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get invoice by ID" })
  async getInvoice(@Param("id") id: string, @Req() req: any) {
    return this.invoiceService.getInvoice(id, {
      userId: req.user?.id,
      role: req.user?.role,
    });
  }

  @Get(":id/html")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get invoice HTML (owner/admin only)" })
  async getInvoiceHTML(@Param("id") id: string, @Req() req: any) {
    // The rendered HTML embeds customer PII; enforce ownership before
    // generating it (generateInvoiceHTML itself is reused by authorized
    // internal callers, so the gate lives here at the route).
    await this.invoiceService.getInvoice(id, {
      userId: req.user?.id,
      role: req.user?.role,
    });
    return this.invoiceService.generateInvoiceHTML(id, { forSupplier: req.user?.role === "TRADER" });
  }

  @Get(":id/pdf")
  @UseGuards(JwtAuthGuard)
  // Each call spins up a headless-Chromium render; cap it per client.
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiBearerAuth()
  @ApiOperation({ summary: "Download invoice as PDF (owner/admin only)" })
  async getInvoicePDF(
    @Param("id") id: string,
    @Req() req: any,
    @Res() res: Response
  ) {
    // PDF embeds customer PII; enforce ownership before rendering.
    const invoice = await this.invoiceService.getInvoice(id, {
      userId: req.user?.id,
      role: req.user?.role,
    });
    const pdf = await this.invoiceService.generateInvoicePDF(id, { forSupplier: req.user?.role === "TRADER" });
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${invoice.invoiceNumber}.pdf"`,
      "Content-Length": pdf.length,
    });
    res.end(pdf);
  }

  @Post(":id/send")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("CUSTOMER", "TRADER", "ADMIN")
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      "Send invoice to customer (order owner, trader of the invoice's sub-order, or admin)",
  })
  async sendInvoice(@Param("id") id: string, @Req() req: any) {
    return this.invoiceService.sendInvoiceToCustomer(id, {
      userId: req.user?.id,
      role: req.user?.role,
    });
  }

  @Get("public/:id")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get invoice + rendered HTML (owner/admin only)" })
  async getPublicInvoice(@Param("id") id: string, @Req() req: any) {
    // Enforce auth + ownership (was previously unauthenticated → PII leak).
    const invoice = await this.invoiceService.getInvoice(id, {
      userId: req.user?.id,
      role: req.user?.role,
    });
    return {
      invoice,
      html: await this.invoiceService.generateInvoiceHTML(id, { forSupplier: req.user?.role === "TRADER" }),
    };
  }
}
