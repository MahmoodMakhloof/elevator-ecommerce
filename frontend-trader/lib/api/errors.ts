/**
 * Turn any thrown value (axios error, Error, string…) into text a supplier can
 * read. Pages must never render `err.message` from axios — that is how
 * "Request failed with status code 500" ended up on screen.
 *
 *   } catch (err) {
 *     toast.error(getErrorMessage(err, t));
 *   }
 *
 * Resolution order:
 *   1. Known backend messages / codes  -> specific localized text
 *   2. A backend message already written for humans in the active language
 *      (Arabic text when the UI is Arabic; a short non-technical sentence when
 *      the UI is English) -> shown as-is
 *   3. HTTP status / network condition -> generic localized text
 *   4. `fallback` (if given) or t.errors.generic
 *
 * Pure module (no axios / React import) so it is unit-testable with tsx.
 */

import type { Messages } from "../i18n/types";

type ErrorsDict = Messages["errors"];

interface ErrorLike {
  message?: unknown;
  code?: unknown;
  isAxiosError?: unknown;
  request?: unknown;
  response?: {
    status?: number;
    data?: unknown;
  };
}

interface BackendBody {
  message?: unknown;
  code?: unknown;
  error?: unknown;
}

const ARABIC = /[؀-ۿ]/;

/** Messages the backend throws verbatim (English) -> dictionary key. */
const KNOWN_MESSAGES: Array<[RegExp, keyof ErrorsDict]> = [
  [/^invalid credentials$/i, "invalidCredentials"],
  [/current password is incorrect/i, "currentPasswordIncorrect"],
  [/current password is required/i, "currentPasswordRequired"],
  [/invalid or expired reset token/i, "invalidResetToken"],
  [/(already exists|already in use)/i, "emailInUse"],
  [/account (is )?(inactive|disabled|deactivated|suspended)/i, "accountInactive"],
  [/insufficient stock|out of stock/i, "insufficientStock"],
  [/(invalid status transition|cannot (transition|change status|move)|invalid transition)/i, "invalidStatusTransition"],
  [/credit.*block|blocked.*credit/i, "creditBlocked"],
  [/too many requests|throttl/i, "tooManyRequests"],
];

const KNOWN_CODES: Record<string, keyof ErrorsDict> = {
  INSUFFICIENT_STOCK: "insufficientStock",
  INVALID_CREDENTIALS: "invalidCredentials",
  CREDIT_BLOCKED: "creditBlocked",
  INVALID_STATUS_TRANSITION: "invalidStatusTransition",
};

/** Things that mean the message was written for developers, not people. */
const TECHNICAL =
  /prisma|sql|typeerror|referenceerror|undefined|null\b|exception|stack|econn|request failed with status|status code|must be (a|an) |should not (exist|be empty)|property |uuid|objectid|cannot read|unexpected token|internal server error|bad request|forbidden resource|unauthorized/i;

function asErrorLike(err: unknown): ErrorLike | null {
  return err !== null && typeof err === "object" ? (err as ErrorLike) : null;
}

/** HTTP status of a failed request, if there was a response. */
export function getErrorStatus(err: unknown): number | undefined {
  const status = asErrorLike(err)?.response?.status;
  return typeof status === "number" ? status : undefined;
}

/** The backend's `message` (first entry if it is a validation array). */
export function getBackendMessage(err: unknown): string | undefined {
  const data = asErrorLike(err)?.response?.data as BackendBody | undefined;
  const message = data?.message;
  if (typeof message === "string") return message;
  if (Array.isArray(message) && typeof message[0] === "string") return message[0];
  return undefined;
}

function isArabicDict(t: { errors: ErrorsDict }): boolean {
  return ARABIC.test(t.errors.generic);
}

export function getErrorMessage(
  err: unknown,
  t: { errors: ErrorsDict },
  fallback?: string,
): string {
  const e = t.errors;
  const generic = fallback ?? e.generic;
  const errorLike = asErrorLike(err);
  if (!errorLike) return generic;

  const response = errorLike.response;
  const status = getErrorStatus(err);
  const data = (response?.data ?? undefined) as BackendBody | undefined;
  const backendCode = typeof data?.code === "string" ? data.code : undefined;
  const rawMessage = data?.message;
  const message = getBackendMessage(err);

  // 1. Known codes and messages.
  if (backendCode && KNOWN_CODES[backendCode]) return e[KNOWN_CODES[backendCode]];
  if (message) {
    for (const [pattern, key] of KNOWN_MESSAGES) {
      if (pattern.test(message)) return e[key];
    }
  }

  // No response at all: network / timeout / cancelled.
  if (!response) {
    const code = typeof errorLike.code === "string" ? errorLike.code : "";
    if (code === "ECONNABORTED" || code === "ETIMEDOUT") return e.timeout;
    if (code === "ERR_NETWORK" || errorLike.isAxiosError || errorLike.request) {
      return e.network;
    }
    // A plain Error thrown by our own code: never show its developer text.
    return generic;
  }

  // 2. Human-written backend text in the active language.
  if (message && typeof rawMessage === "string" && status && status < 500) {
    const arabicUi = isArabicDict(t);
    const looksHuman = message.length <= 220 && !TECHNICAL.test(message);
    if (arabicUi && ARABIC.test(message)) return message;
    if (!arabicUi && looksHuman && !ARABIC.test(message)) return message;
  }

  // 3. Status-based text.
  switch (status) {
    case 400:
    case 422:
      return fallback ?? e.badRequest;
    case 401:
      return e.sessionExpired;
    case 403:
      return e.forbidden;
    case 404:
      return fallback ?? e.notFound;
    case 409:
      return e.conflict;
    case 413:
      return e.payloadTooLarge;
    case 429:
      return e.tooManyRequests;
    case 502:
    case 503:
    case 504:
      return e.serviceUnavailable;
  }
  if (status && status >= 500) return e.server;
  return generic;
}
