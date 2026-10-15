/** Arabic-Indic (٠-٩) and Persian (۰-۹) digits → 0-9. */
function latinDigits(s: string): string {
  return s.replace(/[٠-٩۰-۹]/g, (d) => {
    const code = d.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

/**
 * An Egyptian mobile as people type it ("+20 ١٠٩ ٨٧٦ ٥٤٣٢", "0020 109-876-5432",
 * "1098765432") → "01098765432". Anything else is returned trimmed and
 * unchanged so validation rejects it with its original value.
 */
export function normaliseEgyptianMobile(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const compact = latinDigits(raw).replace(/[\s\-().]/g, '');
  let digits = compact;
  if (digits.startsWith('+20')) digits = '0' + digits.slice(3);
  else if (digits.startsWith('0020')) digits = '0' + digits.slice(4);
  else if (/^20\d{10}$/.test(digits)) digits = '0' + digits.slice(2);
  else if (/^1\d{9}$/.test(digits)) digits = '0' + digits;
  return /^\d+$/.test(digits) ? digits : raw.trim();
}

export const EGYPTIAN_MOBILE = /^01[0125]\d{8}$/;
