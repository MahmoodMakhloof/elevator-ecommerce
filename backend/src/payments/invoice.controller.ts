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
  async getInvoice(@Param("id") id: string) {
    return this.invoiceService.getInvoice(id);
  }

  @Get(":id/html")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get invoice HTML" })
  async getInvoiceHTML(@Param("id") id: string) {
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
  @ApiOperation({ summary: "Get invoice by public ID (no auth required)" })
  async getPublicInvoice(@Param("id") id: string) {
    // Get invoice without requiring authentication
    const invoice = await this.invoiceService.getInvoice(id);
    return {
      invoice,
      html: await this.invoiceService.generateInvoiceHTML(id),
    };
  }
}
