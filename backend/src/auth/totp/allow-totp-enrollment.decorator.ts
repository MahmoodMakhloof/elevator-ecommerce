import { SetMetadata } from '@nestjs/common';

export const ALLOW_TOTP_ENROLLMENT_KEY = 'allowTotpEnrollment';

/**
 * Marks an endpoint an admin may call even while the "two-factor required"
 * setting has them restricted to enrolment (the enrolment endpoints, /auth/me).
 * Everything else is refused by AdminTotpEnforcementGuard.
 */
export const AllowTotpEnrollment = () => SetMetadata(ALLOW_TOTP_ENROLLMENT_KEY, true);
