/** A same-site path to open after signing in: one leading slash, never «//host», «/\host» or whitespace. */
export const SAFE_PATH = /^\/(?![/\\])[^\\\s]*$/;
