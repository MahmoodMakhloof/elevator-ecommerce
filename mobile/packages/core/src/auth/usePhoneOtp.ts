/**
 * The phone + WhatsApp-code sign-in logic, without any UI: country detection,
 * send / resend (with the server cooldown), the SMS fallback, verify and store
 * the session. `PhoneOtpForm` renders it as one form; the customer app's v2
 * onboarding (A-Phone → A-Otp) renders the two steps as two screens.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import * as authApi from '../api/auth';
import type { AuthSession, DeclaredRole } from '../api/auth';
import type { Country } from '../api/geo';
import { apiErrorMessage, isApiError } from '../api/http';
import { normalizeDigits } from '../format';
import { detectCountry, getCountries } from '../hooks/useGeo';
import { useI18n } from '../i18n/I18nProvider';
import { toast } from '../ui/Toast';
import { useSession } from './session';

export const OTP_CODE_LENGTH = 6;

export interface UsePhoneOtpOptions {
  defaultCountry?: string;
  audience?: 'customer' | 'business';
  /** Message for the business-app 404 (no account with this number). */
  noAccountMessage?: string;
  /**
   * Business app: the number has an account but no business access (403
   * NO_BUSINESS_ACCESS). `kind` says whether it is a service provider's or a
   * customer's account, so the app can show the matching explanation screen.
   * When set, no inline error is shown.
   */
  onNoBusinessAccess?: (kind: 'PROVIDER' | 'CUSTOMER') => void;
}

export interface PhoneOtp {
  countries: Country[];
  countryCode: string;
  setCountryCode: (code: string) => void;
  /** «+20» of the chosen country ('' until the list loads). */
  dial: string;
  phone: string;
  setPhone: (v: string) => void;
  /** Digits (and a leading +) as sent to the API. */
  cleanPhone: string;
  canSend: boolean;
  code: string;
  setCode: (v: string) => void;
  step: 'phone' | 'code';
  setStep: (s: 'phone' | 'code') => void;
  busy: boolean;
  error: string | null;
  setError: (e: string | null) => void;
  resendIn: number;
  smsAvailable: boolean;
  sentBy: authApi.OtpChannel;
  send: (channel?: authApi.OtpChannel) => Promise<boolean>;
  /** Verifies, stores the session and returns it (null on failure: `error` says why). */
  verify: (opts?: { name?: string; code?: string; declaredRole?: DeclaredRole | null }) => Promise<AuthSession | null>;
}

export function usePhoneOtp({ defaultCountry = 'EG', audience, noAccountMessage, onNoBusinessAccess }: UsePhoneOtpOptions = {}): PhoneOtp {
  const { t, locale } = useI18n();
  const signIn = useSession((s) => s.signIn);
  const [countries, setCountries] = useState<Country[]>([]);
  const [countryCode, setCountryCode] = useState(defaultCountry);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  // SMS fallback: offered after the cooldown when the API has it configured.
  const [smsAvailable, setSmsAvailable] = useState(false);
  const [sentBy, setSentBy] = useState<authApi.OtpChannel>('whatsapp');
  // `busy` is state, so two taps (or onComplete + the button) in one frame both see false:
  // this ref lets exactly one send/verify run at a time.
  const inFlight = useRef(false);

  useEffect(() => {
    let alive = true;
    Promise.all([getCountries(true), detectCountry().catch(() => null)])
      .then(([list, geo]) => {
        if (!alive) return;
        setCountries(list);
        if (geo?.detected && list.some((c) => c.code === geo.detected)) setCountryCode(geo.detected);
      })
      .catch(() => {
        // The picker stays on the default; typing "+<code>" still works.
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const dial = countries.find((c) => c.code === countryCode)?.dialCode ?? '';
  const cleanPhone = normalizeDigits(phone).replace(/[^\d+]/g, '');

  const send = useCallback(
    async (channel?: authApi.OtpChannel): Promise<boolean> => {
      if (inFlight.current) return false;
      inFlight.current = true;
      setError(null);
      setBusy(true);
      try {
        const r = await authApi.requestOtp(cleanPhone, countryCode, channel);
        setStep('code');
        setResendIn(r.resendInSeconds);
        setSmsAvailable(!!r.smsAvailable);
        const via = r.channel ?? 'whatsapp';
        setSentBy(via);
        toast.success(via === 'sms' ? t('common.auth.codeSentSms') : t('common.auth.codeSent'));
        return true;
      } catch (err) {
        setError(apiErrorMessage(err, isApiError(err) && err.status === 0 ? t('common.errors.network') : t('common.auth.sendFailed')));
        return false;
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    [cleanPhone, countryCode, t],
  );

  const verify = useCallback(
    async (opts: { name?: string; code?: string; declaredRole?: DeclaredRole | null } = {}): Promise<AuthSession | null> => {
      if (inFlight.current) return null;
      inFlight.current = true;
      setError(null);
      setBusy(true);
      try {
        const session = await authApi.verifyOtp({
          phone: cleanPhone,
          countryCode,
          code: opts.code ?? code,
          name: opts.name?.trim() ? opts.name.trim() : undefined,
          // New accounts only (the server ignores it for an existing one).
          ...(opts.declaredRole ? { declaredRole: opts.declaredRole } : {}),
          locale,
          ...(audience ? { audience } : {}),
        });
        await signIn(session);
        return session;
      } catch (err) {
        const body = isApiError(err) ? (err.body as { code?: unknown; accountKind?: unknown } | undefined) : undefined;
        if (audience === 'business' && onNoBusinessAccess && isApiError(err) && err.status === 403 && body?.code === 'NO_BUSINESS_ACCESS') {
          onNoBusinessAccess(body.accountKind === 'PROVIDER' ? 'PROVIDER' : 'CUSTOMER');
          return null;
        }
        if (audience === 'business' && isApiError(err) && err.status === 404 && noAccountMessage) {
          setError(noAccountMessage);
          return null;
        }
        setError(apiErrorMessage(err, isApiError(err) && err.status === 0 ? t('common.errors.network') : t('common.auth.verifyFailed')));
        return null;
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    [cleanPhone, countryCode, code, locale, audience, noAccountMessage, onNoBusinessAccess, signIn, t],
  );

  return {
    countries,
    countryCode,
    setCountryCode,
    dial,
    phone,
    setPhone,
    cleanPhone,
    canSend: cleanPhone.length >= 6,
    code,
    setCode,
    step,
    setStep,
    busy,
    error,
    setError,
    resendIn,
    smsAvailable,
    sentBy,
    send,
    verify,
  };
}
