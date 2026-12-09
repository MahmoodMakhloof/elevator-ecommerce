import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { localeFromHeader } from '../i18n/i18n';
import { PilotSection } from './pilot-rules';
import { PilotService } from './pilot.service';

export const PILOT_SECTION_KEY = 'pilotSection';

/**
 * Marks a create endpoint as belonging to a pilot section (docs/PILOT.md):
 * refused with PILOT_SECTION_CLOSED while the section is hidden, and with
 * PILOT_OUT_OF_AREA when the body's countryCode / regionId is outside the
 * pilot regions. Endpoints without the decorator are never touched.
 */
export const PilotGate = (section: PilotSection) => SetMetadata(PILOT_SECTION_KEY, section);

@Injectable()
export class PilotGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly pilot: PilotService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const section = this.reflector.getAllAndOverride<PilotSection | undefined>(PILOT_SECTION_KEY, [context.getHandler(), context.getClass()]);
    if (!section) return true;
    const req = context.switchToHttp().getRequest();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const locale = req.user?.locale ?? localeFromHeader(req.headers?.['accept-language']);
    await this.pilot.assertOpen(section, { countryCode: str(body.countryCode), regionId: str(body.regionId) }, locale);
    return true;
  }
}
