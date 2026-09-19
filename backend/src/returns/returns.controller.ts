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
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { ReturnsService } from "./returns.service";
import { CreateReturnDto } from "./dto/create-return.dto";
import { UpdateReturnStatusDto } from "./dto/update-return-status.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { ReturnStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { NotFoundException } from "@nestjs/common";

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

  @Get("trader")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get trader returns (TRADER)" })
  async getTraderReturns(
    @Req() req: any,
    @Query("status") status?: ReturnStatus
  ) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId: req.user?.id },
      select: { id: true },
    });

    if (!trader) {
      throw new NotFoundException("Trader profile not found");
    }

    return this.returnsService.getTraderReturns(trader.id, { status });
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

  @Get(":id")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get return by ID" })
  async getReturn(@Param("id") id: string, @Req() req: any) {
    const userId = req.user?.id;
    return this.returnsService.getReturnById(id, userId);
  }

  // Declared before :id/status so "admin" is never swallowed by the :id param.
  @Patch("admin/:id/status")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      "Drive any return, including completing it (ADMIN). COMPLETED is the money step: it reverses commission, restores stock and refunds the buyer.",
  })
  async adminUpdateReturnStatus(
    @Param("id") id: string,
    @Req() req: any,
    @Body() dto: UpdateReturnStatusDto
  ) {
    return this.returnsService.adminUpdateReturnStatus(id, dto, req.user?.id);
  }

  @Patch(":id/cancel")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("CUSTOMER")
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      "Withdraw your own return request (CUSTOMER), while it is still REQUESTED or UNDER_REVIEW",
  })
  async cancelReturn(@Param("id") id: string, @Req() req: any) {
    return this.returnsService.cancelReturnByCustomer(id, req.user?.id);
  }

  @Patch(":id/status")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update return status (TRADER)" })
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

    return this.returnsService.updateReturnStatus(
      id,
      trader.id,
      dto,
      req.user?.id,
    );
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

