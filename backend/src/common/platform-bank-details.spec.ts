import {
  PLATFORM_BANK_REQUIRED_FIELDS,
  isValidInstapayLink,
  normalizePlatformBankDetails,
  validatePlatformBankDetailsValue,
} from "./platform-settings.util";

/**
 * The platform's own bank account. Every "transfer to us" screen renders it
 * verbatim, so a half-filled record must read as "not configured" rather than
 * as an account somebody might try to pay into.
 */
describe("platform bank details", () => {
  const full = {
    bankName: "بنك مصر",
    accountName: "Montra Lift",
    accountNumber: "1234567890",
    iban: "EG380003000123456789012345",
    instapay: "montra@instapay",
    notes: "اكتب رقم الطلب في خانة الملاحظات",
  };

  describe("normalizePlatformBankDetails", () => {
    it("returns null when nothing has been filled in", () => {
      expect(normalizePlatformBankDetails(null)).toBeNull();
      expect(normalizePlatformBankDetails({})).toBeNull();
      expect(normalizePlatformBankDetails({ bankName: "   " })).toBeNull();
    });

    it("refuses anything that is not a plain object", () => {
      expect(normalizePlatformBankDetails("bank")).toBeNull();
      expect(normalizePlatformBankDetails([full])).toBeNull();
    });

    it("fills every field and marks a complete account configured", () => {
      const details = normalizePlatformBankDetails(full)!;
      expect(details).toMatchObject(full);
      expect(details.isConfigured).toBe(true);
    });

    it("is not configured while any field needed to transfer is missing", () => {
      for (const field of PLATFORM_BANK_REQUIRED_FIELDS) {
        const details = normalizePlatformBankDetails({ ...full, [field]: "" })!;
        expect(details.isConfigured).toBe(false);
      }
    });

    it("drops a tampered InstaPay link on read instead of serving it", () => {
      const details = normalizePlatformBankDetails({ ...full, instapayLink: "javascript:alert(1)" })!;
      expect(details.instapayLink).toBe("");
      expect(details.isConfigured).toBe(true);
    });

    it("keeps a valid InstaPay link", () => {
      const details = normalizePlatformBankDetails({
        ...full,
        instapayLink: "https://ipn.eg/S/montra/instapay/AbC123",
      })!;
      expect(details.instapayLink).toBe("https://ipn.eg/S/montra/instapay/AbC123");
    });

    it("stays configured without the optional fields", () => {
      const details = normalizePlatformBankDetails({
        bankName: full.bankName,
        accountName: full.accountName,
        accountNumber: full.accountNumber,
      })!;
      expect(details.isConfigured).toBe(true);
      expect(details.iban).toBe("");
      expect(details.notes).toBe("");
    });

    it("trims stray whitespace and accepts a numeric account number", () => {
      const details = normalizePlatformBankDetails({
        ...full,
        accountNumber: 1234567890,
        bankName: "  بنك مصر  ",
      })!;
      expect(details.bankName).toBe("بنك مصر");
      expect(details.accountNumber).toBe("1234567890");
    });
  });

  describe("validatePlatformBankDetailsValue", () => {
    it("clears the setting for an empty value", () => {
      expect(validatePlatformBankDetailsValue("")).toBe("");
      expect(validatePlatformBankDetailsValue("{}")).toBe("");
      expect(validatePlatformBankDetailsValue("null")).toBe("");
    });

    it("rejects malformed JSON instead of storing an unreadable account", () => {
      expect(() => validatePlatformBankDetailsValue("{bankName:")).toThrow(/JSON/);
      expect(() => validatePlatformBankDetailsValue('"بنك مصر"')).toThrow();
      expect(() => validatePlatformBankDetailsValue("[]")).toThrow();
    });

    it("rejects a typo'd field name rather than silently dropping it", () => {
      expect(() =>
        validatePlatformBankDetailsValue(JSON.stringify({ ...full, acountNumber: "1" })),
      ).toThrow(/acountNumber/);
    });

    it("rejects a non-text value", () => {
      expect(() =>
        validatePlatformBankDetailsValue(JSON.stringify({ ...full, notes: { a: 1 } })),
      ).toThrow(/notes/);
    });

    it("stores a normalised record, not the admin's raw typing", () => {
      const stored = JSON.parse(
        validatePlatformBankDetailsValue(JSON.stringify({ bankName: " بنك مصر ", accountName: "Montra Lift" })),
      );
      expect(stored).toEqual({
        bankName: "بنك مصر",
        accountName: "Montra Lift",
        accountNumber: "",
        iban: "",
        instapay: "",
        instapayLink: "",
        notes: "",
      });
      // isConfigured is derived on read, never persisted.
      expect(stored.isConfigured).toBeUndefined();
    });

    it("stores a valid InstaPay link", () => {
      const stored = JSON.parse(
        validatePlatformBankDetailsValue(
          JSON.stringify({ ...full, instapayLink: "https://ipn.eg/S/montra/instapay/AbC123" }),
        ),
      );
      expect(stored.instapayLink).toBe("https://ipn.eg/S/montra/instapay/AbC123");
    });

    it("refuses a link that is not an https InstaPay link", () => {
      for (const bad of ["http://ipn.eg/S/x", "javascript:alert(1)", "https://ipn.eg.evil.com/x"]) {
        expect(() =>
          validatePlatformBankDetailsValue(JSON.stringify({ ...full, instapayLink: bad })),
        ).toThrow(/إنستاباي/);
      }
    });
  });

  describe("isValidInstapayLink", () => {
    it.each([
      "https://ipn.eg/S/montra/instapay/AbC123",
      "https://IPN.EG/S/montra/instapay/AbC123",
      "https://pay.instapay.com.eg/montra",
      "  https://ipn.eg/S/montra/instapay/AbC123  ",
    ])("accepts %s", (url) => {
      expect(isValidInstapayLink(url)).toBe(true);
    });

    it.each([
      "",
      "http://ipn.eg/S/montra/instapay/AbC123",
      "javascript:alert(1)",
      "data:text/html,hi",
      "https://ipn.eg.evil.com/S/x",
      "https://evil.com/?u=https://ipn.eg/S/x",
      "https://ipn.eg@evil.com/S/x",
      "https://user:pw@ipn.eg/S/x",
      "https://ipn.eg:8443/S/x",
      "https://instapay.com.eg.evil.com/x",
      "https://notinstapay.com.eg/x",
      "ipn.eg/S/x",
      `https://ipn.eg/${"a".repeat(600)}`,
    ])("rejects %s", (url) => {
      expect(isValidInstapayLink(url)).toBe(false);
    });

    it("rejects non-strings without throwing", () => {
      expect(isValidInstapayLink(undefined as any)).toBe(false);
      expect(isValidInstapayLink(42 as any)).toBe(false);
    });
  });
});
