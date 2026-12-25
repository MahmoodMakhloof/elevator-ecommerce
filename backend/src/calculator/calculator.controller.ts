import { BadRequestException, Controller, Get, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "../common/decorators/public.decorator";
import { PrismaService } from "../prisma/prisma.service";
import {
  PublicCalculatorConfig,
  PublicEstimate,
  PublicPriceTable,
  parseEstimateQuery,
  parsePriceTableQuery,
  publicCalculatorConfig,
  publicEstimate,
  publicPriceTable,
} from "./elevator-estimate";
import { ELEVATOR_RATES_KEY, parseStoredElevatorRates } from "./elevator-rates";

/**
 * Anonymous by design: the price calculator shows a range without asking for
 * a phone number or a login. The admin's rate card stays on the server —
 * `config` says which choices are priced (`{ enabled: false }` until an admin
 * fills the card), `estimate` turns one set of choices into a total range,
 * `table` gives those same ranges for a list of floor counts at once.
 */
@ApiTags("public")
@Controller("client/calculator")
export class CalculatorController {
  constructor(private readonly prisma: PrismaService) {}

  private async storedCard(): Promise<string | undefined> {
    const row = await this.prisma.systemSetting.findUnique({ where: { key: ELEVATOR_RATES_KEY } });
    return row?.value;
  }

  @Public()
  @Get("config")
  @ApiOperation({ summary: "Which price calculator choices are priced (enabled:false until an admin fills the card)" })
  async getConfig(): Promise<PublicCalculatorConfig> {
    return publicCalculatorConfig(await this.storedCard());
  }

  @Public()
  @Get("estimate")
  @ApiOperation({ summary: "Price calculator total range for one set of choices (no breakdown)" })
  async getEstimate(@Query() query: Record<string, unknown>): Promise<PublicEstimate> {
    let parsed;
    try {
      parsed = parseEstimateQuery(query);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    return publicEstimate(parsed, parseStoredElevatorRates(await this.storedCard()));
  }

  @Public()
  @Get("table")
  @ApiOperation({ summary: "Price calculator total ranges for a list of floor counts (every priced tier and capacity)" })
  async getTable(@Query() query: Record<string, unknown>): Promise<PublicPriceTable> {
    let parsed;
    try {
      parsed = parsePriceTableQuery(query);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    const row = await this.prisma.systemSetting.findUnique({ where: { key: ELEVATOR_RATES_KEY } });
    return publicPriceTable(parsed, parseStoredElevatorRates(row?.value), row?.updatedAt ?? null);
  }
}
