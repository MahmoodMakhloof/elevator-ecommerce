import {
  Controller,
  Post,
  Body,
  Get,
  Patch,
  Delete,
  UseGuards,
  HttpCode,
  HttpStatus,
  Req,
  Res,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AttributionService } from '../growth/attribution.service';
import { ReferralService } from '../referral/referral.service';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { RegisterTraderDto } from './dto/register-trader.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import {
  DeleteAccountDto,
  DeletionCodeDto,
  LinkPhoneDto,
  LoginLinkDto,
  PhoneProofDto,
  RequestPhoneOtpDto,
  UpdateLocaleDto,
  VerifyPhoneOtpDto,
} from './dto/phone-otp.dto';
import { AccountDeletionService } from './account-deletion.service';
import { issuePhoneProof } from './otp/phone-proof';
import { localeFromHeader } from '../i18n/i18n';
import { LoginLinkService } from './login-link.service';
import { PhoneAuthService } from './phone-auth.service';
import { EmailVerificationService } from './email-verification.service';
import { VerifyEmailCodeDto } from './dto/verify-email.dto';
import { TotpService } from './totp/totp.service';
import { AllowTotpEnrollment } from './totp/allow-totp-enrollment.decorator';
import { TotpCodeDto, TotpDisableDto, TotpLoginDto } from './totp/totp.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  clearActCookie,
  clearSessionCookie,
  extractSession,
  setSessionCookie,
} from '../common/auth/session-cookie';

/**
 * The session travels only in the httpOnly cookie; echoing the JWT in the JSON
 * body hands it to any script that can read the response (XSS), which is the
 * whole thing httpOnly exists to prevent. No front-end reads it.
 */
function withoutToken<T extends { token?: string }>(result: T): Omit<T, 'token'> {
  const { token, ...rest } = result;
  return rest;
}

/**
 * Credential endpoints are the brute-force surface: there is no CAPTCHA, so
 * the app-wide ThrottlerGuard default (RATE_LIMIT_LIMIT, 100/min/IP) would
 * allow ~6,000 login attempts an hour from a single address. These routes get
 * their own, far tighter per-IP budget; login additionally has a per-account
 * lockout (LoginLockoutService) for guesses spread across many IPs.
 *
 * Env-overridable the same way ORDER_CREATE_RATE_LIMIT is, so ops can tune it
 * and the e2e suite — which signs hundreds of actors in — can raise it.
 */
const AUTH_THROTTLE = {
  default: {
    limit: parseInt(process.env.AUTH_RATE_LIMIT || '5', 10),
    ttl: parseInt(process.env.AUTH_RATE_LIMIT_TTL_MS || '60000', 10),
  },
};

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly phoneAuth: PhoneAuthService,
    private readonly accountDeletion: AccountDeletionService,
    private readonly emailVerification: EmailVerificationService,
    private readonly attribution: AttributionService,
    private readonly referral: ReferralService,
    private readonly totp: TotpService,
    private readonly loginLinks: LoginLinkService,
  ) {}

  @Public()
  @Post('otp/request')
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send a sign-in code to a phone over WhatsApp (or SMS: channel=sms / fallback)' })
  @ApiResponse({ status: 200, description: 'Code sent; `channel` says where, `smsAvailable` whether SMS can be offered' })
  @ApiResponse({ status: 429, description: 'Too many codes for this number' })
  requestOtp(@Body() dto: RequestPhoneOtpDto, @Req() req: Request) {
    // req.ip is the client address nginx saw (trust proxy 1): per-IP daily OTP cap.
    return this.phoneAuth.requestCode(dto.phone, new Date(), localeFromHeader(req.headers['accept-language']), dto.channel, req.ip);
  }

  @Public()
  @Post('otp/proof')
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Prove a phone with its code without signing in; returns a 30-minute phoneProof (join form)' })
  @ApiResponse({ status: 401, description: 'Wrong or expired code' })
  async phoneProof(@Body() dto: PhoneProofDto) {
    await this.phoneAuth.confirmCode(dto.phone, dto.code);
    return { phone: dto.phone, ...issuePhoneProof(dto.phone) };
  }

  // ── Self-service account deletion (App Store 5.1.1(v), Google Play) ──────

  @Get('me/deletion')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'What deleting my account would do, and what blocks it' })
  deletionPreview(@CurrentUser('id') userId: string, @Req() req: Request) {
    return this.accountDeletion.preview(userId, localeFromHeader(req.headers['accept-language']));
  }

  @Post('me/deletion/code')
  @UseGuards(JwtAuthGuard)
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Send the deletion confirmation code to my sign-in phone' })
  deletionCode(@CurrentUser('id') userId: string, @Body() dto: DeletionCodeDto, @Req() req: Request) {
    return this.accountDeletion.sendCode(userId, dto.channel, localeFromHeader(req.headers['accept-language']));
  }

  @Delete('me')
  @UseGuards(JwtAuthGuard)
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete (anonymize) my account; body: code (phone accounts) or password' })
  @ApiResponse({ status: 409, description: 'Blocked: open orders, wallet balance… (`issues` explains)' })
  deleteMe(
    @CurrentUser('id') userId: string,
    @Body() dto: DeleteAccountDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.deleteAccount(userId, dto, req, res);
  }

  /** Same as DELETE /auth/me, for clients that cannot send a body with DELETE. */
  @Post('me/delete')
  @UseGuards(JwtAuthGuard)
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete (anonymize) my account (POST alias of DELETE /auth/me)' })
  deleteMePost(
    @CurrentUser('id') userId: string,
    @Body() dto: DeleteAccountDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.deleteAccount(userId, dto, req, res);
  }

  private async deleteAccount(userId: string, dto: DeleteAccountDto, req: Request, res: Response) {
    const result = await this.accountDeletion.deleteAccount(userId, dto, {
      ip: req.ip,
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
    });
    clearSessionCookie(req, res);
    return result;
  }

  @Public()
  @Post('otp/verify')
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in (or sign up) with a phone and its WhatsApp code' })
  @ApiResponse({ status: 200, description: 'Signed in; `token` in the body only for client=app' })
  @ApiResponse({ status: 401, description: 'Wrong or expired code' })
  async verifyOtp(
    @Body() dto: VerifyPhoneOtpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const locale = dto.locale ?? localeFromHeader(req.headers['accept-language']) ?? undefined;
    const result = await this.phoneAuth.verify(dto.phone, dto.code, dto.name, new Date(), locale, dto.audience, dto.declaredRole, dto.client === 'app' ? 'app' : 'web');
    const r = result as { isNewUser?: boolean; user?: { id?: string } };
    if (r.isNewUser && r.user?.id && dto.attribution) {
      await this.attribution.recordUser(r.user.id, dto.attribution, dto.client === 'app' ? 'APP' : 'WEB');
      // «هات زميلك»: bind the new account to the friend whose code it arrived with.
      await this.referral.bindOnSignup(r.user.id, (dto.attribution as { refCode?: unknown }).refCode, {
        ip: req.ip,
        userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
        deviceId: (dto.attribution as { deviceId?: string }).deviceId ?? null,
      });
    }
    if (dto.client === 'app') return result; // Bearer token kept by the app
    setSessionCookie(req, res, result.token);
    return withoutToken(result);
  }

  @Public()
  @Post('link/consume')
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with the one-time link the WhatsApp bot sent to the account\'s own number' })
  @ApiResponse({ status: 401, description: 'LOGIN_LINK_INVALID: used, expired or unknown' })
  async consumeLoginLink(@Body() dto: LoginLinkDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { session, path } = await this.loginLinks.consume(dto.token);
    setSessionCookie(req, res, session.token);
    return { ...withoutToken(session), path };
  }

  @Patch('me/locale')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Set my language (notifications and messages follow it)' })
  setLocale(@CurrentUser('id') userId: string, @Body() dto: UpdateLocaleDto) {
    return this.phoneAuth.setLocale(userId, dto.locale);
  }

  @Post('otp/link')
  @UseGuards(JwtAuthGuard)
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Attach a WhatsApp-verified phone to the signed-in account' })
  @ApiResponse({ status: 403, description: 'EMAIL_NOT_VERIFIED: an email-registered account verifies its email first' })
  linkPhone(@CurrentUser('id') userId: string, @Body() dto: LinkPhoneDto, @Req() req: Request) {
    return this.phoneAuth.link(userId, dto.phone, dto.code, new Date(), localeFromHeader(req.headers['accept-language']));
  }

  // ── Email verification (security audit 2026-12-07) ──────────────────────

  @Post('email/verify')
  @UseGuards(JwtAuthGuard)
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify my email with the 6-digit code sent to it' })
  @ApiResponse({ status: 200, description: '{ verified: true, emailVerifiedAt }' })
  @ApiResponse({ status: 400, description: 'EMAIL_CODE_INVALID: wrong, used or expired code' })
  verifyEmail(@CurrentUser('id') userId: string, @Body() dto: VerifyEmailCodeDto, @Req() req: Request) {
    return this.emailVerification.verify(userId, dto.code, new Date(), localeFromHeader(req.headers['accept-language']));
  }

  @Post('email/resend')
  @UseGuards(JwtAuthGuard)
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Send a new email verification code (60 s apart, 5 an hour)' })
  @ApiResponse({ status: 200, description: '{ sent, verified, expiresInSeconds?, resendInSeconds? }' })
  @ApiResponse({ status: 429, description: 'EMAIL_CODE_WAIT / EMAIL_CODE_TOO_MANY' })
  resendEmailCode(@CurrentUser('id') userId: string, @Req() req: Request) {
    return this.emailVerification.send(userId, new Date(), localeFromHeader(req.headers['accept-language']));
  }

  @Public()
  @Post('register')
  @Throttle(AUTH_THROTTLE)
  @ApiOperation({ summary: 'Register a new customer' })
  @ApiResponse({ status: 201, description: 'User registered successfully' })
  @ApiResponse({ status: 409, description: 'User already exists' })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.register(dto);
    setSessionCookie(req, res, result.token);
    return withoutToken(result);
  }

  // Suppliers and manufacturers are onboarded BY an admin — the trader portal
  // has no self-signup. These stay admin-only: dropping just the UI would still
  // leave anyone free to self-onboard with a single curl.
  //
  // Neither handler sets a session cookie. The caller here is the admin, so
  // issuing one from the new account's token would overwrite the admin's own
  // session and silently sign them in as the supplier they just created.
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @Post('register-trader')
  @ApiOperation({ summary: 'Create a trader/vendor account (Admin only)' })
  @ApiResponse({ status: 201, description: 'Trader created successfully' })
  @ApiResponse({ status: 403, description: 'Caller is not an admin' })
  @ApiResponse({ status: 409, description: 'User already exists' })
  async registerTrader(@Body() dto: RegisterTraderDto) {
    return withoutToken(await this.authService.registerTrader(dto));
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @Post('register-cabin-manufacturer')
  @ApiOperation({ summary: 'Create a cabin manufacturer account (Admin only)' })
  @ApiResponse({ status: 201, description: 'Cabin manufacturer created successfully' })
  @ApiResponse({ status: 403, description: 'Caller is not an admin' })
  @ApiResponse({ status: 409, description: 'User already exists' })
  async registerCabinManufacturer(@Body() dto: RegisterTraderDto) {
    return withoutToken(await this.authService.registerCabinManufacturer(dto));
  }

  @Public()
  @Post('login')
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login user' })
  @ApiResponse({ status: 200, description: 'Login successful' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // req.ip is the client address nginx saw (trust proxy 1, see configure-app).
    const result = await this.authService.login(dto, req.ip);
    // Admin with two-factor: no session yet, just the challenge to exchange at /auth/login/totp.
    if ('requiresTotp' in result) return result;
    // Mobile apps send the token as a Bearer header and keep it themselves.
    if (dto.client === 'app') return result;
    setSessionCookie(req, res, result.token);
    return withoutToken(result);
  }

  // ── Admin two-factor (TOTP, security audit SEC-11) ───────────────────────

  @Public()
  @Post('login/totp')
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin login step 2: exchange the challenge + authenticator code (or recovery code) for a session' })
  @ApiResponse({ status: 200, description: 'Login successful' })
  @ApiResponse({ status: 401, description: 'Wrong code or expired challenge' })
  @ApiResponse({ status: 429, description: 'Challenge locked after 5 wrong codes' })
  async loginTotp(
    @Body() dto: TotpLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.loginWithTotp(dto, req.ip);
    if (dto.client === 'app') return result;
    setSessionCookie(req, res, result.token);
    return withoutToken(result);
  }

  @Get('totp/status')
  @AllowTotpEnrollment()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'My two-factor state (enabled, recovery codes left, enforcement on, key configured)' })
  totpStatus(@CurrentUser('id') userId: string) {
    return this.totp.status(userId);
  }

  @Post('totp/enroll')
  @AllowTotpEnrollment()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Start two-factor enrolment: returns the otpauth URI, the manual key and a QR data URL' })
  @ApiResponse({ status: 503, description: 'TOTP_KEY_MISSING: the server has no encryption key configured' })
  totpEnroll(@CurrentUser('id') userId: string) {
    return this.totp.beginEnrollment(userId);
  }

  @Post('totp/confirm')
  @AllowTotpEnrollment()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Confirm enrolment with a first code; returns the 10 recovery codes ONCE' })
  async totpConfirm(
    @CurrentUser('id') userId: string,
    @Body() dto: TotpCodeDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.totp.confirmEnrollment(userId, dto.code);
    // Enabling bumped tokenVersion (other sessions end); keep this device signed in.
    setSessionCookie(req, res, await this.authService.reissueSession(userId));
    return result;
  }

  @Post('totp/disable')
  @AllowTotpEnrollment()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Turn two-factor off: current password + a code (or recovery code)' })
  async totpDisable(
    @CurrentUser('id') userId: string,
    @Body() dto: TotpDisableDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.totp.disable(userId, dto);
    setSessionCookie(req, res, await this.authService.reissueSession(userId));
    return result;
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout user' })
  @ApiResponse({ status: 200, description: 'Logged out successfully' })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // An admin working as this customer only leaves the act-as session: the customer's own
    // devices stay signed in, and so does the admin's own storefront session.
    if (clearActCookie(req, res)) return { message: 'Logged out successfully' };
    // Revoke server-side too: a copied/stolen token must not survive logout.
    // tokenVersion is per user, so this also signs out the user's other
    // sessions (other browsers/devices) — accepted trade-off.
    await this.authService.revokeSessions(extractSession(req)?.token);
    clearSessionCookie(req, res);
    return { message: 'Logged out successfully' };
  }

  @Get('me')
  @AllowTotpEnrollment()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user' })
  @ApiResponse({ status: 200, description: 'Current user information' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getMe(@CurrentUser() user: any) {
    const me = await this.authService.getCurrentUser(user.id);
    // Drives the «بتشتغل باسم …» bar on the storefront and the trader portal.
    return user.actingAdmin ? { ...me, actingAdmin: { name: user.actingAdmin.name, until: user.actingAdmin.until } } : me;
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update current user profile' })
  @ApiResponse({ status: 200, description: 'User updated successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async updateMe(
    @CurrentUser() user: any,
    @Body() dto: UpdateUserDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.updateUser(user.id, dto);
    // An email change bumps tokenVersion (revoking every session); hand the
    // caller a replacement cookie so they stay signed in on this device.
    if (result.token) setSessionCookie(req, res, result.token);
    return result.user;
  }

  @Patch('change-password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change password' })
  @ApiResponse({ status: 200, description: 'Password changed successfully' })
  @ApiResponse({ status: 401, description: 'Invalid current password' })
  async changePassword(
    @CurrentUser() user: any,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.changePassword(user.id, dto);
    // Changing the password bumps tokenVersion, which revokes the cookie the
    // caller is holding. Hand them the replacement in the same response or
    // their very next request 401s and they get bounced to /login.
    setSessionCookie(req, res, result.token);
    return withoutToken(result);
  }

  @Public()
  @Post('forgot-password')
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a password reset link' })
  @ApiResponse({ status: 200, description: 'Reset link sent if account exists' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('reset-password')
  @Throttle(AUTH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password using a reset token' })
  @ApiResponse({ status: 200, description: 'Password reset successfully' })
  @ApiResponse({ status: 400, description: 'Invalid or expired token' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }
}

