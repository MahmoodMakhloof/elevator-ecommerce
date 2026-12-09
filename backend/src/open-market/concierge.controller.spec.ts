import 'reflect-metadata';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { WhatsAppAdminController } from '../whatsapp/whatsapp-admin.controller';
import { ConciergeController } from './concierge.controller';
import { RequestTrackController } from './request-track.controller';
import { IS_PUBLIC_KEY } from '../common/decorators/public.decorator';

describe('concierge permissions', () => {
  it('every concierge route is for ADMIN only, behind the JWT and roles guards', () => {
    expect(Reflect.getMetadata(ROLES_KEY, ConciergeController)).toEqual(['ADMIN']);
    expect(Reflect.getMetadata('__guards__', ConciergeController)).toEqual([JwtAuthGuard, RolesGuard]);
    // the inbox the «افتح طلب» button lives in is admin-only too
    expect(Reflect.getMetadata(ROLES_KEY, WhatsAppAdminController)).toEqual(['ADMIN']);
  });

  it('the customer tracking routes are public by design (the signed token is the credential) and nothing else is', () => {
    const proto = RequestTrackController.prototype as any;
    for (const name of ['view', 'reveal']) expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto[name])).toBe(true);
    expect(Reflect.getMetadata(ROLES_KEY, ConciergeController.prototype.create)).toBeUndefined();
  });
});
