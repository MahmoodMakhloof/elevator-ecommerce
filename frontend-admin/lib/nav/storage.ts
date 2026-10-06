export function parseStoredJSON<T>(raw: string | null, fallback: T, guard: (v: unknown) => v is T): T {
  if (raw == null) return fallback;
  try {
    const v: unknown = JSON.parse(raw);
    return guard(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

export function readStored<T>(key: string, fallback: T, guard: (v: unknown) => v is T): T {
  try {
    return parseStoredJSON(localStorage.getItem(key), fallback, guard);
  } catch {
    return fallback;
  }
}

export function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable — non-critical */
  }
}
