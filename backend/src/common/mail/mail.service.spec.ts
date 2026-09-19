const sendMail = jest.fn();
const createTransport = jest.fn(() => ({ sendMail, verify: jest.fn() }));

jest.mock("nodemailer", () => ({ createTransport }));

import { MailService } from "./mail.service";

/**
 * Transactional email. Until this existed, forgotPassword hashed and stored a
 * reset token and then dropped it on the floor — a customer who forgot their
 * password could never recover the account, and POST /invoices/:id/send
 * returned success while doing nothing.
 *
 * The service is provider-agnostic on purpose: any SMTP host (SendGrid,
 * Mailgun, Resend, SES, Gmail) is just env config, so switching providers
 * never touches a call site.
 */
describe("MailService", () => {
  const baseEnv = {
    SMTP_HOST: "smtp.example.com",
    SMTP_PORT: "587",
    SMTP_USER: "apikey",
    SMTP_PASS: "secret",
    MAIL_FROM: "Montra <no-reply@montralift.com>",
  };

  let env: NodeJS.ProcessEnv;

  beforeEach(() => {
    env = { ...process.env };
    jest.clearAllMocks();
    sendMail.mockResolvedValue({ messageId: "<abc@montralift.com>" });
  });

  afterEach(() => {
    process.env = env;
  });

  const withEnv = (overrides: Record<string, string | undefined>) => {
    for (const [k, v] of Object.entries(overrides)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    return new MailService();
  };

  it("reports itself unconfigured when SMTP_HOST is absent", () => {
    const service = withEnv({ ...baseEnv, SMTP_HOST: undefined });
    expect(service.isConfigured).toBe(false);
    expect(createTransport).not.toHaveBeenCalled();
  });

  it("builds a transport once SMTP_HOST is set", () => {
    const service = withEnv(baseEnv);
    expect(service.isConfigured).toBe(true);
    expect(createTransport).toHaveBeenCalledTimes(1);
  });

  it("sends through the transport with the configured From", async () => {
    const service = withEnv(baseEnv);
    await service.send({
      to: "buyer@example.com",
      subject: "مرحبا",
      html: "<p>hi</p>",
    });

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "buyer@example.com",
        subject: "مرحبا",
        html: "<p>hi</p>",
        from: baseEnv.MAIL_FROM,
      }),
    );
  });

  it("reports a send failure instead of throwing into the caller", async () => {
    const service = withEnv(baseEnv);
    sendMail.mockRejectedValue(new Error("550 mailbox unavailable"));

    // A bounced notification must never fail the business operation that
    // triggered it (placing an order, resetting a password).
    await expect(
      service.send({ to: "x@example.com", subject: "s", html: "h" }),
    ).resolves.toEqual({ sent: false, reason: "550 mailbox unavailable" });
  });

  it("no-ops (without throwing) when SMTP is not configured", async () => {
    const service = withEnv({ ...baseEnv, SMTP_HOST: undefined });

    await expect(
      service.send({ to: "x@example.com", subject: "s", html: "h" }),
    ).resolves.toEqual({ sent: false, reason: "SMTP is not configured" });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("derives secure=true from port 465 and false otherwise", () => {
    withEnv({ ...baseEnv, SMTP_PORT: "465" });
    expect(createTransport).toHaveBeenLastCalledWith(
      expect.objectContaining({ port: 465, secure: true }),
    );

    withEnv({ ...baseEnv, SMTP_PORT: "587" });
    expect(createTransport).toHaveBeenLastCalledWith(
      expect.objectContaining({ port: 587, secure: false }),
    );
  });

  it("lets SMTP_SECURE override the port-derived default", () => {
    withEnv({ ...baseEnv, SMTP_PORT: "2525", SMTP_SECURE: "true" });
    expect(createTransport).toHaveBeenLastCalledWith(
      expect.objectContaining({ port: 2525, secure: true }),
    );
  });
});
