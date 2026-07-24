import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

describe('OptionalJwtAuthGuard', () => {
  const guard = new OptionalJwtAuthGuard();

  it('returns the authenticated user when a valid token was present', () => {
    const user = { id: 'u1', role: 'CUSTOMER' };
    expect(guard.handleRequest(null, user)).toEqual(user);
  });

  it('returns undefined (does NOT throw) when there is no user — anonymous is allowed', () => {
    expect(guard.handleRequest(null, false)).toBeUndefined();
  });

  it('returns undefined (does NOT throw) when the token is invalid/expired', () => {
    expect(guard.handleRequest(new Error('jwt expired'), false)).toBeUndefined();
  });
});
