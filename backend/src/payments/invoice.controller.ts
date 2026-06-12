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
    return this.invoiceService.getInvoiceForUser(id, req.user?.id, req.user?.role);
  }

  @Get(":id/html")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get invoice HTML" })
  async getInvoiceHTML(@Param("id") id: string, @Req() req: any) {
    return this.invoiceService.generateInvoiceHTMLForUser(
      id,
      req.user?.id,
      req.user?.role
    );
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
  @ApiOperation({
    summary:
      "Get a printable invoice document by its unguessable invoice id (share-by-link).",
  })
  async getPublicInvoice(@Param("id") id: string) {
    // Share-by-link access keyed on the unguessable invoice UUID. Return ONLY
    // the rendered document — never the raw invoice object (which would expose
    // structured PII/financial fields and relations to anyone with the link).
    return {
      html: await this.invoiceService.generateInvoiceHTML(id),
    };
  }
}
