import type { TFunction } from '@montra/core';

/** Translate an API enum value, falling back to the raw value for codes the catalog does not know yet. */
export function tOr(t: TFunction, key: string, fallback: string): string {
  const text = t(key);
  return text === key ? fallback : text;
}
