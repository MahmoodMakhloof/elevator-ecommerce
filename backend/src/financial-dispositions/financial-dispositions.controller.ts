import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { FinancialDispositionStatus } from "@prisma/client";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { FinancialDispositionsService } from "./financial-dispositions.service";
import { CompleteDispositionDto, DecideDispositionDto } from "./dto/financial-disposition.dto";

@ApiTags("Financial dispositions")
@Controller("admin/financial-dispositions")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("FINANCE", "ADMIN")
@ApiBearerAuth()
export class FinancialDispositionsController {
  constructor(private readonly service: FinancialDispositionsService) {}

  @Get()
  list(@Query("status") status?: FinancialDispositionStatus) {
    return this.service.list(status);
  }

  @Patch(":id/decide")
  decide(
    @CurrentUser() user: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: DecideDispositionDto,
  ) {
    return this.service.decide(id, user.id, dto);
  }

  @Patch(":id/complete")
  complete(
    @CurrentUser() user: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CompleteDispositionDto,
  ) {
    return this.service.complete(id, user.id, dto.reference);
  }
}
