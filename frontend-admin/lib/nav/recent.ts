export const RECENT_KEY = "montra-admin-recent";
export const RECENT_MAX = 6;

export function pushRecent(list: string[], key: string, max = RECENT_MAX): string[] {
  return [key, ...list.filter((k) => k !== key)].slice(0, max);
}

export const isStringList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");
