import { Controller, Get, UseGuards, Req, Param } from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { InvoiceService } from "./invoice.service";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";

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
}
