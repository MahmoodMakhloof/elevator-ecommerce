import { Controller, Get, UseGuards, Req, Param, Post } from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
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
    return this.invoiceService.generateInvoiceHTML(id);
  }

  @Post(":id/send")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER", "ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Send invoice to customer (for traders/admins)" })
  async sendInvoice(@Param("id") id: string) {
    return this.invoiceService.sendInvoiceToCustomer(id);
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
      html: await this.invoiceService.generateInvoiceHTML(id),
    };
  }
}
