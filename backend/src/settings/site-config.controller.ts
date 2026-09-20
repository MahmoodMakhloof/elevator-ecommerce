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
  getSiteConfig() {
    return this.facade.getPublicSiteConfig();
  }
}
