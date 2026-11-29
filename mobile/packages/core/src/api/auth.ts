/** Phone (WhatsApp OTP) sign-in and the current user. Backend: backend/src/auth/auth.controller.ts */

import { http } from './http';
import type { IsoDate } from './types';

export type UserRole = 'CUSTOMER' | 'TRADER' | 'CABIN_MANUFACTURER' | 'ADMIN' | 'FINANCE';
export type ProType = 'TECHNICIAN' | 'COMPANY';

export interface User {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  /** The WhatsApp-verified number used to sign in; null for email-only accounts. */
  loginPhone: string | null;
  locale: string;
  countryCode: string | null;
  proType: ProType | null;
  proCompanyName: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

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

export interface OtpRequestResult {
  sent: true;
  expiresInSeconds: number;
  resendInSeconds: number;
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
}

export interface AuthSession {
  user: User;
  traderProfile: TraderProfile | null;
  token: string;
  isNewUser: boolean;
}

export function requestOtp(phone: string, countryCode: string): Promise<OtpRequestResult> {
  return http.post('/auth/otp/request', { phone, countryCode }, { auth: false });
}

/** `client: 'app'` makes the API return the token in the body instead of a cookie. */
export function verifyOtp(input: VerifyOtpInput): Promise<AuthSession> {
  return http.post('/auth/otp/verify', { ...input, client: 'app' }, { auth: false });
}

/**
 * Email + password sign-in (traders whose account has no verified phone yet).
 * `client: 'app'` returns the token in the body.
 */
export function login(email: string, password: string): Promise<Omit<AuthSession, 'isNewUser'>> {
  return http.post('/auth/login', { email, password, client: 'app' }, { auth: false });
}

export function me(): Promise<User> {
  return http.get('/auth/me');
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
export function updateProfile(input: { name: string }): Promise<User> {
  return http.patch('/auth/me', input);
}

/** Attach a WhatsApp-verified phone to the signed-in account (send the code with requestOtp first). */
export function linkPhone(input: { phone: string; countryCode: string; code: string }): Promise<{ linked: true; phone: string }> {
  return http.post('/auth/otp/link', input);
}
