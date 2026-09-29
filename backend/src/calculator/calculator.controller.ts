import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "../common/decorators/public.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { ELEVATOR_RATES_KEY, PublicCalculatorConfig, publicCalculatorConfig } from "./elevator-rates";

/**
 * Anonymous by design: the price calculator shows a range without asking for
 * a phone number or a login. It serves the admin's rate card only once it can
 * price something; until then `{ enabled: false }` and the page asks for a
 * quote instead.
 */
@ApiTags("public")
@Controller("client/calculator")
export class CalculatorController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get("config")
  @ApiOperation({ summary: "Elevator price calculator rate card (enabled:false until an admin fills it)" })
  async getConfig(): Promise<PublicCalculatorConfig> {
    const row = await this.prisma.systemSetting.findUnique({ where: { key: ELEVATOR_RATES_KEY } });
    return publicCalculatorConfig(row?.value);
  }
}
