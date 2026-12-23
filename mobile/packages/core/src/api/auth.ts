/** Phone (WhatsApp OTP) sign-in and the current user. Backend: backend/src/auth/auth.controller.ts */

import { appAttributionPayload } from '../attribution';
import { realName } from '../auth/names';
import { http } from './http';
import type { IsoDate } from './types';

export type UserRole = 'CUSTOMER' | 'TRADER' | 'CABIN_MANUFACTURER' | 'ADMIN' | 'FINANCE';
export type ProType = 'TECHNICIAN' | 'COMPANY';

export interface User {
  id: string;
  name: string;
  email: string | null;
  /** Set once the email was proven with the emailed 6-digit code; older APIs omit it. */
  emailVerifiedAt?: IsoDate | null;
  phone: string | null;
  /** The WhatsApp-verified number used to sign in; null for email-only accounts. */
  loginPhone: string | null;
  locale: string;
  countryCode: string | null;
  proType: ProType | null;
  proCompanyName: string | null;
  /** Set when an admin approved the pro verification (older APIs omit it). */
  proVerifiedAt?: IsoDate | null;
  /** The user's ServiceProviderProfile id (business app «خدمات» mode); older APIs omit it. */
  serviceProviderId?: string | null;
  role: UserRole;
  isActive: boolean;
  /** What the person says they are (unverified, informational; verification is `proType`). */
  declaredRole?: DeclaredRole | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

/** Backend auth/declared-role.ts: «فني» / «شركة مصاعد» / «مالك عقار / مدير مبنى». */
export type DeclaredRole = 'TECHNICIAN' | 'COMPANY' | 'OWNER';
export const DECLARED_ROLES: readonly DeclaredRole[] = ['TECHNICIAN', 'COMPANY', 'OWNER'];

/**
 * Supplier / cabin-factory profile (TraderProfile row). Only the fields the
 * apps read are typed; the API sends more.
 */
export interface TraderProfile {
  id: string;
  companyName: string;
  logo?: string | null;
  isVerified?: boolean;
  isActive?: boolean;
  countryCode?: string;
  rating?: number;
  phone?: string | null;
  [key: string]: unknown;
}

export type OtpChannel = 'whatsapp' | 'sms';

export interface OtpRequestResult {
  sent: true;
  expiresInSeconds: number;
  resendInSeconds: number;
  /** Where the code went (WhatsApp, or SMS when asked or as the server-side fallback). Older APIs omit it. */
  channel?: OtpChannel;
  /** The API can send by SMS: offer «أرسل برسالة SMS» after the cooldown. */
  smsAvailable?: boolean;
}

export interface VerifyOtpInput {
  /** As typed: local ("0101…") with `countryCode`, or international with "+". */
  phone: string;
  /** ISO2 of the dial-code picker, used to read local numbers. */
  countryCode: string;
  code: string;
  /** Only used when the number has no account yet. */
  name?: string;
  locale?: string;
  /**
   * 'business': an unknown number gets 404 instead of a new customer account
   * (the business app; traders and factories register on the trader portal).
   */
  audience?: 'customer' | 'business';
  /** New accounts only (optional): what the person says they are. */
  declaredRole?: DeclaredRole;
}

export interface AuthSession {
  user: User;
  traderProfile: TraderProfile | null;
  token: string;
  isNewUser: boolean;
  /**
   * audience 'business' only: the businesses this account may act for, most
   * recent first (the owner's own, or a team member's SALES/ACCOUNTS ones).
   */
  memberships?: import('./business').MemberBusiness[];
}

/** `user.name` is the person's own name or '' (never «عميل مونترا»): every screen reads it from here. */
const named = <T extends { user: User }>(session: T): T => ({ ...session, user: { ...session.user, name: realName(session.user.name) } });

export function requestOtp(phone: string, countryCode: string, channel?: OtpChannel): Promise<OtpRequestResult> {
  return http.post('/auth/otp/request', { phone, countryCode, ...(channel ? { channel } : {}) }, { auth: false });
}

/**
 * Proves a phone with its code WITHOUT signing in (business app join form).
 * Returns the E.164 number and a 30-minute proof token.
 */
export function proveOtp(input: { phone: string; countryCode: string; code: string }): Promise<{ phone: string; phoneProof: string; expiresAt: IsoDate }> {
  return http.post('/auth/otp/proof', input, { auth: false });
}

// ── Self-service account deletion (App Store 5.1.1(v) / Google Play) ──────

export interface AccountDeletionIssue {
  code: string;
  severity: 'BLOCK' | 'WARN';
  count: number;
  /** Already in the user's language. */
  message: string;
}

export interface AccountDeletionPreview {
  canDelete: boolean;
  /** 'otp': a code to the sign-in phone; 'password': email-only accounts. */
  confirmWith: 'otp' | 'password';
  /** Masked sign-in phone. */
  phone: string | null;
  issues: AccountDeletionIssue[];
}

export function accountDeletionPreview(): Promise<AccountDeletionPreview> {
  return http.get('/auth/me/deletion');
}

export function sendAccountDeletionCode(channel?: OtpChannel): Promise<OtpRequestResult> {
  return http.post('/auth/me/deletion/code', channel ? { channel } : {});
}

/** Anonymizes the account server-side and revokes every session; sign out locally afterwards. */
export function deleteAccount(input: { code?: string; password?: string }): Promise<{ deleted: true }> {
  return http.post('/auth/me/delete', input);
}

/** `client: 'app'` makes the API return the token in the body instead of a cookie. */
export async function verifyOtp(input: VerifyOtpInput): Promise<AuthSession> {
  // First touch (campaign deep link): the server stores it only when this creates the account.
  const attribution = await appAttributionPayload();
  return named(await http.post<AuthSession>('/auth/otp/verify', { ...(attribution ? { attribution } : {}), ...input, client: 'app' }, { auth: false }));
}

/**
 * Email + password sign-in (traders whose account has no verified phone yet).
 * `client: 'app'` returns the token in the body.
 */
export async function login(email: string, password: string): Promise<Omit<AuthSession, 'isNewUser'>> {
  return named(await http.post<Omit<AuthSession, 'isNewUser'>>('/auth/login', { email, password, client: 'app' }, { auth: false }));
}

/**
 * Email + password sign-up (customer accounts, same endpoint as the website's
 * /register email tab). The API answers with a cookie only (RegisterDto has no
 * `client` field and rejects unknown ones), so call `login` right after it to
 * get the token. 409: the email already has an account.
 */
export function register(input: { name: string; email: string; password: string; phone?: string }): Promise<{ user: Partial<User> }> {
  return http.post('/auth/register', input, { auth: false });
}

export async function me(): Promise<User> {
  const user = await http.get<User>('/auth/me');
  return { ...user, name: realName(user.name) };
}

/** TRADER / CABIN_MANUFACTURER only (GET /traders/me). */
export function myTraderProfile(): Promise<TraderProfile> {
  return http.get('/traders/me');
}

export function setLocale(locale: string): Promise<{ locale: string }> {
  return http.patch('/auth/me/locale', { locale });
}

/**
 * Only the display name: an email change revokes every session and the
 * replacement token is sent as a cookie the app never sees.
 */
export function updateProfile(input: { name?: string; declaredRole?: DeclaredRole | null }): Promise<User> {
  return http.patch('/auth/me', input);
}

/**
 * Change the sign-in email (PATCH /auth/me, same call as the trader portal's
 * Settings › Account). The current password is required. 400: password missing
 * or wrong; 409: the email belongs to another account. Success bumps the
 * user's tokenVersion: every session (this one too) is revoked and the
 * replacement is sent as a cookie only, so sign in again right after with
 * `login(newEmail, currentPassword)` inside `holdSessionWhile`.
 */
export function changeEmail(input: { email: string; currentPassword: string }): Promise<User> {
  return http.patch('/auth/me', input);
}

/**
 * Change the password (PATCH /auth/change-password, the portal's Settings ›
 * Security). 401: the current password is wrong (call it inside
 * `holdSessionWhile` so that 401 does not sign the user out). Success revokes
 * every session like `changeEmail`: sign in again with the new password.
 */
export function changePassword(input: { currentPassword: string; newPassword: string }): Promise<{ message: string }> {
  return http.patch('/auth/change-password', input);
}

/** Attach a WhatsApp-verified phone to the signed-in account (send the code with requestOtp first). */
/** POST /auth/email/verify: the 6-digit code emailed at sign-up (linking a phone waits for it). */
export function verifyEmail(code: string): Promise<{ verified: true; emailVerifiedAt: IsoDate }> {
  return http.post('/auth/email/verify', { code });
}

/** POST /auth/email/resend: a new code (60 s apart, 5 an hour). */
export function resendEmailCode(): Promise<{ sent: boolean; verified: boolean; resendInSeconds?: number }> {
  return http.post('/auth/email/resend', {});
}

export function linkPhone(input: { phone: string; countryCode: string; code: string }): Promise<{ linked: true; phone: string }> {
  return http.post('/auth/otp/link', input);
}
