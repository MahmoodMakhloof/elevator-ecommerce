import { PHONE_PROOF_TTL_MS, issuePhoneProof, verifyPhoneProof } from './phone-proof';

describe('phone proof', () => {
  const SECRET = 'x'.repeat(40);
  const NOW = Date.UTC(2026, 10, 30, 10);

  it('round-trips for the same phone before expiry', () => {
    const { phoneProof } = issuePhoneProof('+201012345678', 'partner-application', NOW, SECRET);
    expect(verifyPhoneProof(phoneProof, '+201012345678', 'partner-application', NOW + 60_000, SECRET)).toBe(true);
  });

  it('rejects another phone, an expired proof, a tampered one and another secret', () => {
    const { phoneProof } = issuePhoneProof('+201012345678', 'partner-application', NOW, SECRET);
    expect(verifyPhoneProof(phoneProof, '+201099999999', 'partner-application', NOW, SECRET)).toBe(false);
    expect(verifyPhoneProof(phoneProof, '+201012345678', 'partner-application', NOW + PHONE_PROOF_TTL_MS + 1, SECRET)).toBe(false);
    expect(verifyPhoneProof(`${phoneProof}x`, '+201012345678', 'partner-application', NOW, SECRET)).toBe(false);
    expect(verifyPhoneProof(phoneProof, '+201012345678', 'partner-application', NOW, 'y'.repeat(40))).toBe(false);
    expect(verifyPhoneProof(undefined, '+201012345678', 'partner-application', NOW, SECRET)).toBe(false);
  });
});
