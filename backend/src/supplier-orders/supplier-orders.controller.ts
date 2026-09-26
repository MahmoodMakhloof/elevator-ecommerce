import {
  Controller,
  Post,
  Param,
  UseGuards,
  Body,
  Get,
  Query,
  BadRequestException,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { SupplierOrdersService } from "./supplier-orders.service";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AcceptSupplierOrderDto, RejectSupplierOrderDto } from "./dto/supplier-order-action.dto";

@ApiTags("Supplier Orders")
@Controller("supplier/orders")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("TRADER")
@ApiBearerAuth()
export class SupplierOrdersController {
  constructor(private readonly supplierOrdersService: SupplierOrdersService) {}

  @Get("pending")
  @ApiOperation({ summary: "Get pending order assignments for supplier" })
  getPendingAssignments(@CurrentUser() user: any) {
    return this.supplierOrdersService.getPendingAssignments(user.id);
  }

  @Get("history")
  @ApiOperation({ summary: "Get order assignment history" })
  getHistory(
    @CurrentUser() user: any,
    @Query("status") status?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string
  ) {
    return this.supplierOrdersService.getHistory(user.id, {
      status,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
    });
  }

  @Post(":assignmentId/accept")
  @ApiOperation({ summary: "Accept SubOrder (legacy endpoint - redirects to SubOrders)" })
  async acceptOrder(
    @Param("assignmentId") assignmentId: string,
    @CurrentUser() user: any,
    @Body() body: AcceptSupplierOrderDto
  ) {
    // Redirect to SubOrder accept endpoint
    return this.supplierOrdersService.acceptSubOrder(assignmentId, user.id);
  }

  @Post(":assignmentId/reject")
  @ApiOperation({ summary: "Reject SubOrder (legacy endpoint - redirects to SubOrders)" })
  async rejectOrder(
    @Param("assignmentId") assignmentId: string,
    @CurrentUser() user: any,
    @Body() body: RejectSupplierOrderDto
  ) {
    // Redirect to SubOrder reject endpoint
    if (!body?.reason || body.reason.trim().length === 0) {
      throw new BadRequestException("Rejection reason is required");
    }
    return this.supplierOrdersService.rejectSubOrder(assignmentId, user.id, body.reason);
  }
}
