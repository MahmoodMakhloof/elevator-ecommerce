import { MemberAccess } from '../business/member-access';
import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  UseGuards,
  Req,
  Query,
} from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from "@nestjs/swagger";
import { ReturnsService } from "./returns.service";
import { CreateReturnDto } from "./dto/create-return.dto";
import { UpdateReturnStatusDto } from "./dto/update-return-status.dto";
import { AdminUpdateReturnStatusDto } from "./dto/admin-update-return-status.dto";
import { CancelReturnDto } from "./dto/cancel-return.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { ReturnStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { NotFoundException } from "@nestjs/common";
import { parsePageQuery, parseSearchWords, parseStatusList } from "../common/pagination.util";
import { TRADER_RETURN_STATUSES } from "./trader-returns-list.util";

@ApiTags("returns")
@Controller("returns")
export class ReturnsController {
  constructor(
    private readonly returnsService: ReturnsService,
    private readonly prisma: PrismaService
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create return request (CUSTOMER)" })
  async createReturn(@Req() req: any, @Body() dto: CreateReturnDto) {
    const userId = req.user?.id;
    return this.returnsService.createReturnRequest(userId, dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get my returns (CUSTOMER)" })
  async getMyReturns(@Req() req: any) {
    const userId = req.user?.id;
    return this.returnsService.getCustomerReturns(userId);
  }

  @MemberAccess('requests.respond')
  @Get("trader")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get trader returns (TRADER)" })
  @ApiQuery({ name: "status", required: false, description: "One ReturnStatus or a comma-separated list (REQUESTED,UNDER_REVIEW)" })
  @ApiQuery({ name: "search", required: false, description: "Every word (max 5, 100 chars) must match the return number, order number, customer name/phone or an item name" })
  @ApiQuery({ name: "page", required: false, description: "1-based; when given the response is { items, total, page, limit, counts } (counts per status + all, ignoring the status filter)" })
  @ApiQuery({ name: "limit", required: false, description: "Page size (default 20, max 100); used with page" })
  async getTraderReturns(
    @Req() req: any,
    @Query("status") status?: string,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string
  ) {
    const paging = parsePageQuery(page, limit);
    const statuses = parseStatusList(status, TRADER_RETURN_STATUSES);
    const words = parseSearchWords(search);
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: req.user?.id },
      select: { id: true },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    // Without `page` the plain array is returned (the web trader portal reads it).
    return this.returnsService.getTraderReturns(trader.id, { status: statuses, search: words }, paging);
  }

  @Get("admin")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "List returns, paginated, one row per supplier return (ADMIN)" })
  async getAdminReturns(
    @Query("status") status?: ReturnStatus,
    @Query("traderId") traderId?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string
  ) {
    return this.returnsService.getAdminReturns({
      status,
      traderId,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get("admin/all")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get all returns (ADMIN)" })
  async getAllReturns(
    @Query("status") status?: ReturnStatus,
    @Query("traderId") traderId?: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string
  ) {
    return this.returnsService.getAllReturns({
      status,
      traderId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
    });
  }

  @Get("admin/analytics")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get returns analytics (ADMIN)" })
  async getReturnsAnalytics(
    @Query("days") days?: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string
  ) {
    return this.returnsService.getReturnsAnalytics({
      days: days ? parseInt(days) : undefined,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
    });
  }

  @Get("admin/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get one return with refund details (ADMIN)" })
  async getAdminReturn(@Param("id") id: string) {
    return this.returnsService.getAdminReturnById(id);
  }

  @Patch("admin/:id/status")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      "Update return status (ADMIN) — the only way to COMPLETE a return (records refund, reverses commission)",
  })
  async adminUpdateReturnStatus(
    @Param("id") id: string,
    @Req() req: any,
    @Body() dto: AdminUpdateReturnStatusDto
  ) {
    return this.returnsService.adminUpdateReturnStatus(id, req.user?.id, dto);
  }

  @Patch(":id/cancel")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("CUSTOMER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Cancel my return while it is REQUESTED/UNDER_REVIEW (CUSTOMER)" })
  async cancelMyReturn(
    @Param("id") id: string,
    @Req() req: any,
    @Body() dto: CancelReturnDto
  ) {
    return this.returnsService.cancelReturnByCustomer(id, req.user?.id, dto?.notes);
  }

  // A team member naming its business (X-Business-Id) reads the return as that business.
  @MemberAccess('requests.respond')
  @Get(":id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get return by ID" })
  async getReturn(@Param("id") id: string, @Req() req: any) {
    const userId = req.user?.id;
    return this.returnsService.getReturnById(id, userId);
  }

  @MemberAccess('requests.respond')
  @Patch(":id/status")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER")
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      "Update return status (TRADER): REQUESTED→UNDER_REVIEW/APPROVED/REJECTED, UNDER_REVIEW→APPROVED/REJECTED, APPROVED→PROCESSING (goods received)",
  })
  async updateReturnStatus(
    @Param("id") id: string,
    @Req() req: any,
    @Body() dto: UpdateReturnStatusDto
  ) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: req.user?.id },
      select: { id: true },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    return this.returnsService.updateReturnStatus(id, trader.id, dto);
  }

  @Get("order/:orderId")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get returns for a specific order" })
  async getReturnsByOrder(@Param("orderId") orderId: string, @Req() req: any) {
    return this.returnsService.getReturnsByOrder(
      orderId,
      req.user?.id,
      req.user?.role
    );
  }
}

