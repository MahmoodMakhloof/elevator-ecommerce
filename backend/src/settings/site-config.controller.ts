import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "../common/decorators/public.decorator";
import { SettingsFacadeService } from "./settings-facade.service";

/**
 * The storefront's read-only window onto admin settings: contact details,
 * social links and company identity. Anonymous by design — it powers the
 * footer, the WhatsApp button and the site-wide structured data, all of which
 * render for logged-out visitors and crawlers.
 */
@ApiTags("public")
@Controller("public/site-config")
export class SiteConfigController {
  constructor(private readonly facade: SettingsFacadeService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: "Public site contact, social and company settings" })
  async getSiteConfig() {
    const config = await this.facade.getPublicSiteConfig();
    // Which copy the storefront shows («تواصل مع المورّد» vs «مونترا تتابع طلبك») follows
    // the market mode. It is a structured admin setting (never isPublic), so only this one
    // non-secret value is read here, by key, and exposed as `market.mode`.
    const { "market.mode": mode } = await this.facade.getValues(["market.mode"]);
    return { ...config, market: { mode: mode || "{}" } };
  }
}
