import { BadRequestException, Controller, Get, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "../common/decorators/public.decorator";
import { PrismaService } from "../prisma/prisma.service";
import {
  PublicCalculatorConfig,
  PublicEstimate,
  PublicPriceList,
  parseEstimateQuery,
  publicCalculatorConfig,
  publicEstimate,
  publicPriceList,
} from "./elevator-estimate";
import { ELEVATOR_RATES_KEY, parseStoredElevatorRates } from "./elevator-rates";

/**
 * Anonymous by design: the price calculator shows a range without asking for a phone number or a login. `price-list` is
 * the owner's published list, which the site and the app work every price out of; `config` (which choices are priced) and
 * `estimate` (one total range) answer apps that have not been updated from the same list. All say `enabled: false` until
 * an admin writes a price.
 */
@ApiTags("public")
@Controller("client/calculator")
export class CalculatorController {
  constructor(private readonly prisma: PrismaService) {}

  private stored() {
    return this.prisma.systemSetting.findUnique({ where: { key: ELEVATOR_RATES_KEY }, select: { value: true, updatedAt: true } });
  }

  @Public()
  @Get("price-list")
  @ApiOperation({ summary: "The published lift price list: packages, cabins, floors, doors and machine (prices of whole lifts only)" })
  async getPriceList(): Promise<PublicPriceList> {
    const row = await this.stored();
    return publicPriceList(parseStoredElevatorRates(row?.value), row?.updatedAt ?? null);
  }

  @Public()
  @Get("config")
  @ApiOperation({ summary: "Which price calculator choices are priced (enabled:false until an admin fills the card)" })
  async getConfig(): Promise<PublicCalculatorConfig> {
    return publicCalculatorConfig((await this.stored())?.value);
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
    return publicEstimate(parsed, parseStoredElevatorRates((await this.stored())?.value));
  }
}
